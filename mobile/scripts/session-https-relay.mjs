import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { isLocalAddress } from './status-relay.mjs';

const spring = "http://127.0.0.1:18444";
const accountSpring = 'http://127.0.0.1:18448';
const purchaseSpring = 'http://127.0.0.1:18460';
const simulationSpring = 'http://127.0.0.1:18464';
const paymentsRoute = '/api/payments';
const paymentPath = /^\/api\/payments\/[a-f0-9]{64}$/;
const completePath = /^\/api\/payments\/simulation\/[a-f0-9]{64}\/complete$/;
const reviewPath = /^\/api\/reviews\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const cartRoute = '/api/cart';
const cartItemsRoute = '/api/cart/items';
const ordersRoute = '/api/orders';
const itemId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const orderPath = /^\/api\/orders\/(?:[A-Za-z0-9]{20}|[a-f0-9]{64})$/;
const idempotencyPattern = /^[A-Za-z0-9-]{16,128}$/;
const statusRoute = '/api/status';
const loginRoute = '/api/auth/login';
const refreshRoute = '/api/auth/refresh';
const logoutRoute = '/api/auth/logout';
const profileRoute = '/api/users/profile';
const registerRoute = '/api/auth/register';
const accountPosts = new Set([registerRoute, '/api/auth/resend-verification', '/api/auth/forgot-password']);
const methods = new Map([
  [statusRoute, 'GET'],
  [loginRoute, 'POST'],
  [refreshRoute, 'POST'],
  [logoutRoute, 'POST'],
  [profileRoute, 'GET'],
]);
const safeStatuses = new Set([400, 401, 403, 404, 409, 423, 422, 429, 500, 503]);
const maxBody = 2048;
const maxReply = 64 * 1024;
const refreshPattern = /^[0-9a-f]{64}$/;

function answer(res, status, data, cookie, retryAfter) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(cookie ? { 'Set-Cookie': cookie } : {}),
    ...(retryAfter ? { 'Retry-After': retryAfter } : {}),
  });
  res.end(status === 204 ? undefined : JSON.stringify(data));
}

function requestCookie(header) {
  if (typeof header !== 'string' || header.length > 4096) return null;
  const matches = header.split(';').map(entry => entry.trim()).filter(entry => entry.startsWith('refreshToken='));
  if (matches.length !== 1) return null;
  return refreshPattern.test(matches[0].slice('refreshToken='.length)) ? matches[0] : null;
}

function responseCookie(cookies, clearing) {
  if (cookies.length !== 1 || cookies[0].length > 512) return null;
  const cookie = cookies[0];
  const [pair, ...attributes] = cookie.split(';').map(entry => entry.trim());
  if (!pair.startsWith('refreshToken=')) return null;
  const value = pair.slice('refreshToken='.length);
  if (clearing ? value !== '' : !refreshPattern.test(value)) return null;

  const seen = new Map();
  const permitted = new Set(['httponly', 'secure', 'samesite', 'path', 'max-age', 'expires']);
  for (const attribute of attributes) {
    const separator = attribute.indexOf('=');
    const key = (separator === -1 ? attribute : attribute.slice(0, separator)).toLowerCase();
    if (!permitted.has(key) || seen.has(key)) return null;
    seen.set(key, separator === -1 ? null : attribute.slice(separator + 1));
  }
  const maxAge = seen.get('max-age') ?? '';
  if (seen.get('httponly') !== null || seen.get('secure') !== null ||
      seen.get('path') !== '/' || seen.get('samesite')?.toLowerCase() !== 'strict' ||
      !/^\d{1,8}$/.test(maxAge) || (clearing ? Number(maxAge) !== 0 : Number(maxAge) < 1)) {
    return null;
  }
  return cookie;
}

function lengthOf(req) {
  if (req.headers['transfer-encoding']) return -1;
  const value = req.headers['content-length'] ?? '0';
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) return -1;
  return Number(value);
}

async function jsonPayload(req, length, path, accountEnabled, loginEmail) {
  if (length < 1 || length > maxBody ||
      req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return null;
  const buffer = Buffer.alloc(length);
  let offset = 0;
  for await (const chunk of req) {
    if (offset + chunk.length > length) return null;
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  if (offset !== length) return null;
  try {
    const data = JSON.parse(buffer.toString('utf8'));
    if (!data || Array.isArray(data) || typeof data !== 'object') return null;
    if (path === cartItemsRoute) {
      const { productId, quantity } = data;
      if (Object.keys(data).length !== 2 || typeof productId !== 'string' || !itemId.test(productId) ||
          !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return null;
      return JSON.stringify({ productId, quantity });
    }
    if (path === ordersRoute) {
      const address = data.shippingAddress;
      if (Object.keys(data).length !== 1 || !address || typeof address !== 'object' || Array.isArray(address)) return null;
      const required = { recipient: 100, line1: 180, city: 100, postalCode: 24, countryCode: 2 };
      if (Object.keys(address).some(key => !Object.hasOwn(required, key) && key !== 'line2') ||
          Object.entries(required).some(([key, limit]) =>
            typeof address[key] !== 'string' || !address[key].trim() || address[key].length > limit) ||
          !/^[A-Z]{2}$/.test(address.countryCode) ||
          (address.line2 !== undefined && (typeof address.line2 !== 'string' || address.line2.length > 180))) return null;
      return JSON.stringify({ shippingAddress: address });
    }
    if (path === paymentsRoute) {
      if (Object.keys(data).length !== 2 || typeof data.orderId !== 'string' ||
          !orderPath.test(ordersRoute + '/' + data.orderId) || data.method !== 'SIMULATED') return null;
      return JSON.stringify({ orderId: data.orderId, method: 'SIMULATED' });
    }
    if (completePath.test(path)) {
      if (Object.keys(data).length !== 1 || !['SUCCEEDED', 'FAILED'].includes(data.outcome)) return null;
      return JSON.stringify({ outcome: data.outcome });
    }
    if (reviewPath.test(path)) {
      if (!Object.keys(data).every(key => key === 'rating' || key === 'comment') ||
          !Number.isInteger(data.rating) || data.rating < 1 || data.rating > 5 ||
          (data.comment !== undefined && (typeof data.comment !== 'string' || data.comment.length > 2000))) return null;
      return JSON.stringify({ rating: data.rating, ...(data.comment !== undefined && { comment: data.comment }) });
    }
    const name = value => typeof value === 'string' && value.trim().length >= 2 && value.length <= 50;
    if (path === profileRoute) {
      const { firstName, lastName, phoneNumber } = data;
      if (Object.keys(data).length !== 3 || !name(firstName) || !name(lastName) ||
          typeof phoneNumber !== 'string' || !/^(?:\+?[0-9]{7,15})?$/.test(phoneNumber)) return null;
      return JSON.stringify({ firstName, lastName, phoneNumber });
    }
    const { email, password, firstName, lastName } = data;
    if (typeof email !== 'string' || email.length > 120 || !/^[^\s@]+@[^\s@]+$/.test(email)) return null;
    const normalized = email.trim().toLowerCase();
    if (accountEnabled ? !normalized.endsWith('@example.test') : loginEmail && normalized !== loginEmail) return null;
    const count = Object.keys(data).length;
    if (path !== loginRoute && path !== registerRoute) return count === 1 ? JSON.stringify({ email: normalized }) : null;
    if (typeof password !== 'string' || !password.trim() || password.length > 64) return null;
    if (path === registerRoute) {
      if (count !== 4 || !name(firstName) || !name(lastName)) return null;
      return JSON.stringify({ email: normalized, password, firstName, lastName });
    }
    return count === 2 ? JSON.stringify({ email: normalized, password }) : null;
  } catch {
    return null;
  }
}

async function readSpring(path, options, upstream = spring) {
  const response = await fetch(upstream + path, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  });
  const verificationError = response.status === 403 && (path === loginRoute || path === refreshRoute);
  if ((!response.ok && !verificationError) || response.status === 204 || (response.status === 200 && completePath.test(path))) {
    await response.body?.cancel().catch(() => undefined);
    return { status: response.status, cookies: response.headers.getSetCookie(), retryAfter: response.headers.get('retry-after') };
  }
  if (!response.body || Number(response.headers.get('content-length')) > maxReply ||
      response.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('Unexpected upstream response');
  }

  const chunks = [];
  let total = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxReply) throw new Error('Upstream response too large');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return {
    status: response.status,
    cookies: response.headers.getSetCookie(),
    data: JSON.parse(Buffer.concat(chunks).toString('utf8')),
  };
}

function purchaseMethods(path) {
  if (path === cartRoute) return ['GET'];
  if (path === cartItemsRoute) return ['PUT', 'DELETE'];
  if (path === ordersRoute) return ['GET', 'POST'];
  if (orderPath.test(path)) return ['GET', 'DELETE'];
  return null;
}

function simulationMethods(path) {
  if (path === paymentsRoute || completePath.test(path)) return ['POST'];
  if (paymentPath.test(path) || (path.endsWith('/mine') && reviewPath.test(path.slice(0, -5)))) return ['GET'];
  if (reviewPath.test(path)) return ['POST', 'DELETE'];
  return null;
}

export function createSessionRelay({ key, cert, allowedIP, origin, sessionEnabled = false, accountEnabled = false, purchaseEnabled = false, simulationEnabled = false, loginEmail, requestUpstream = (path, options) => readSpring(path, options, simulationEnabled ? simulationSpring : purchaseEnabled ? purchaseSpring : accountEnabled ? accountSpring : spring) }) {
  if (!isLocalAddress(allowedIP)) throw new Error('Une seule IPv4 privée est requise');
  return createServer({
    key, cert, minVersion: 'TLSv1.2', headersTimeout: 4000, requestTimeout: 6000,
    connectionsCheckingInterval: 1000, keepAliveTimeout: 2000, maxHeaderSize: 8192,
  }, async (req, res) => {
    if (req.socket.remoteAddress !== allowedIP || (req.headers.origin && req.headers.origin !== origin)) {
      return answer(res, 403, { error: 'Accès refusé' });
    }

    const target = req.url ?? '';
    const queryIndex = target.indexOf('?');
    const path = queryIndex === -1 ? target : target.slice(0, queryIndex);
    const purchase = sessionEnabled && purchaseEnabled ? purchaseMethods(path) : null;
    const simulation = sessionEnabled && simulationEnabled ? simulationMethods(path) : null;
    let upstreamPath = path;
    if (queryIndex !== -1) {
      if (!purchase || path !== cartItemsRoute || req.method !== 'DELETE') {
        return answer(res, 404, { error: 'Route indisponible' });
      }
      const query = new URLSearchParams(target.slice(queryIndex + 1));
      const id = query.get('productId');
      if ([...query].length !== 1 || !id || !itemId.test(id)) return answer(res, 400, { error: 'Produit invalide' });
      upstreamPath += '?productId=' + encodeURIComponent(id);
    } else if (purchase && path === cartItemsRoute && req.method === 'DELETE') {
      return answer(res, 400, { error: 'Produit manquant' });
    }
    const accountRoute = sessionEnabled && accountEnabled && (accountPosts.has(path) || (path === profileRoute && req.method === 'PUT'));
    const fallback = accountRoute ? (path === profileRoute ? 'PUT' : 'POST') : methods.get(path);
    const allowed = simulation ?? purchase ?? (fallback ? [fallback] : []);
    const method = req.method;
    if (!allowed.length || (!sessionEnabled && path !== statusRoute)) {
      return answer(res, 404, { error: 'Route indisponible' });
    }
    if (!method || !allowed.includes(method)) {
      res.setHeader('Allow', allowed.join(', '));
      return answer(res, 405, { error: 'Méthode refusée' });
    }
    const length = lengthOf(req);
    const creating = (path === ordersRoute || path === paymentsRoute) && method === 'POST';
    const creatingReview = !!simulation && reviewPath.test(path) && method === 'POST';
    const acceptsBody = path === loginRoute || accountRoute || creating || creatingReview || (!!simulation && completePath.test(path)) || (path === cartItemsRoute && method === 'PUT');
    if (length < 0 || (acceptsBody ? length > maxBody : length !== 0)) {
      return answer(res, length > maxBody ? 413 : 400, { error: 'Corps refusé' });
    }

    const headers = { Accept: 'application/json' };
    let body;
    try {
      if (acceptsBody) {
        body = await jsonPayload(req, length, path, accountEnabled, loginEmail);
        if (!body) return answer(res, 400, { error: 'Données de connexion invalides' });
        headers['Content-Type'] = 'application/json';
      }
      if (path === refreshRoute || path === logoutRoute) {
        const cookie = requestCookie(req.headers.cookie);
        if (!cookie) return answer(res, 401, { error: 'Session absente' });
        headers.Cookie = cookie;
      } else if (path === profileRoute || purchase || simulation) {
        const authorization = req.headers.authorization;
        if (!authorization || authorization.length > 4096 ||
            !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)) {
          return answer(res, 401, { error: 'Authentification requise' });
        }
        headers.Authorization = authorization;
      }

      if (creating) {
        const key = req.headers['idempotency-key'];
        if (typeof key !== 'string' || !idempotencyPattern.test(key)) return answer(res, 400, { error: 'Clé de commande invalide' });
        headers['Idempotency-Key'] = key;
      }
      const { status, cookies = [], data, retryAfter } = await requestUpstream(upstreamPath, { method, headers, body });
      if (safeStatuses.has(status)) {
        const code = status === 403 && typeof data?.message === 'string' &&
          data.message.startsWith("Votre adresse email n'est pas encore vérifiée.")
          ? 'EMAIL_VERIFICATION_REQUIRED' : undefined;
        return answer(res, status, { error: 'Requête refusée par le service', ...(code && { code }) }, undefined, status === 429 && /^\d{1,5}$/.test(retryAfter ?? '') ? retryAfter : undefined);
      }
      if (status !== (path === logoutRoute || (simulation && reviewPath.test(path) && method === 'DELETE') ? 204 : path === registerRoute || creating || creatingReview ? 201 : 200) && !(simulation && method === 'GET' && path.endsWith('/mine') && status === 204)) throw new Error('Unexpected status');

      let cookie;
      if (path === loginRoute || path === refreshRoute || path === logoutRoute) {
        cookie = responseCookie(cookies, path === logoutRoute);
        if (!cookie) throw new Error('Unexpected cookie attributes');
      }
      if (path === registerRoute && (cookies.length || data?.accessToken != null)) throw new Error('Unexpected registration session');
      if (path === statusRoute) {
        if (data?.application !== 'SecureTech' || data.status !== 'UP') {
          throw new Error('Unexpected status response');
        }
        return answer(res, 200, { application: 'SecureTech', status: 'UP' });
      }
      if (simulation && completePath.test(path) && status === 200) {
        res.writeHead(200, { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end();
      }
      return answer(res, status, data, cookie);
    } catch {
      answer(res, 502, { error: 'Service temporairement indisponible' });
    }
  });
}

if (import.meta.main) {
  const bindIP = process.env.RELAY_BIND_IP;
  const allowedIP = process.env.RELAY_ALLOWED_IP;
  const tlsDir = process.env.SECURETECH_TLS_DIR;
  const port = Number(process.env.RELAY_PORT ?? 18443);
  const sessionEnabled = process.env.SECURETECH_SESSION_PROBE === '1';
  const loopback = bindIP === '127.0.0.1' && allowedIP === '127.0.0.1';
  const loginEmail = process.env.SECURETECH_SESSION_TEST_EMAIL;
  const accountEnabled = process.env.SECURETECH_ACCOUNT_PROBE === '1';
  const purchaseEnabled = accountEnabled && process.env.SECURETECH_PURCHASE_PROBE === '1';
  const simulationEnabled = purchaseEnabled && process.env.SECURETECH_SIMULATION_PROBE === '1';
  const phoneSession = process.env.SECURETECH_SESSION_LAN === '1' &&
    !bindIP?.startsWith('127.') && !allowedIP?.startsWith('127.') &&
    bindIP !== allowedIP && (accountEnabled || /^mobile-lab-[0-9a-f]{12}@example\.test$/.test(loginEmail ?? ''));
  if (!tlsDir || !isLocalAddress(bindIP) || !isLocalAddress(allowedIP) ||
      !Number.isInteger(port) || port < 1024 || port > 65535 ||
      (sessionEnabled && !loopback && !phoneSession)) {
    console.error('Configuration HTTPS locale invalide.');
    process.exit(1);
  }
  try {
    const origin = 'https://' + bindIP + ':' + port;
    const relay = createSessionRelay({
      key: readFileSync(join(tlsDir, 'server.key')),
      cert: readFileSync(join(tlsDir, 'server.pem')),
      allowedIP, origin, sessionEnabled, accountEnabled, purchaseEnabled, simulationEnabled, loginEmail,
    });
    relay.on('error', () => {
      console.error('Impossible de démarrer le relais HTTPS.');
      process.exitCode = 1;
    });
    relay.listen(port, bindIP, () => console.log('Relais HTTPS ' + origin + (sessionEnabled ? ' (session de test)' : ' (statut uniquement)')));
  } catch {
    console.error('Impossible de charger la configuration TLS.');
    process.exit(1);
  }
}
