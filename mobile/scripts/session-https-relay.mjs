import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { isLocalAddress } from './status-relay.mjs';

const spring = "http://127.0.0.1:18444";
const accountSpring = "http://127.0.0.1:18448";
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
const safeStatuses = new Set([400, 401, 403, 404, 409, 423, 429, 503]);
const maxBody = 2048;
const maxReply = 64 * 1024;
const refreshPattern = /^[0-9a-f]{64}$/;

function answer(res, status, data, cookie) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(cookie ? { 'Set-Cookie': cookie } : {}),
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
  if ((!response.ok && !verificationError) || response.status === 204) {
    await response.body?.cancel().catch(() => undefined);
    return { status: response.status, cookies: response.headers.getSetCookie() };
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

export function createSessionRelay({ key, cert, allowedIP, origin, sessionEnabled = false, accountEnabled = false, loginEmail, requestUpstream = (path, options) => readSpring(path, options, accountEnabled ? accountSpring : spring) }) {
  if (!isLocalAddress(allowedIP)) throw new Error('Une seule IPv4 privée est requise');
  return createServer({
    key, cert, minVersion: 'TLSv1.2', headersTimeout: 4000, requestTimeout: 6000,
    connectionsCheckingInterval: 1000, keepAliveTimeout: 2000, maxHeaderSize: 8192,
  }, async (req, res) => {
    if (req.socket.remoteAddress !== allowedIP || (req.headers.origin && req.headers.origin !== origin)) {
      return answer(res, 403, { error: 'Accès refusé' });
    }

    const path = req.url ?? '';
    const accountRoute = sessionEnabled && accountEnabled && (accountPosts.has(path) || (path === profileRoute && req.method === 'PUT'));
    const method = accountRoute ? (path === profileRoute ? 'PUT' : 'POST') : methods.get(path);
    if (!method || (!sessionEnabled && path !== statusRoute)) {
      return answer(res, 404, { error: 'Route indisponible' });
    }
    if (req.method !== method) {
      res.setHeader('Allow', method);
      return answer(res, 405, { error: 'Méthode refusée' });
    }

    const length = lengthOf(req);
    const acceptsBody = path === loginRoute || accountRoute;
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
      } else if (path === profileRoute) {
        const authorization = req.headers.authorization;
        if (!authorization || authorization.length > 4096 ||
            !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization)) {
          return answer(res, 401, { error: 'Authentification requise' });
        }
        headers.Authorization = authorization;
      }

      const { status, cookies = [], data } = await requestUpstream(path, { method, headers, body });
      if (safeStatuses.has(status)) {
        const code = status === 403 && typeof data?.message === 'string' &&
          data.message.startsWith("Votre adresse email n'est pas encore vérifiée.")
          ? 'EMAIL_VERIFICATION_REQUIRED' : undefined;
        return answer(res, status, { error: 'Requête refusée par le service', ...(code && { code }) });
      }
      if (status !== (path === logoutRoute ? 204 : path === registerRoute ? 201 : 200)) throw new Error('Unexpected status');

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
      allowedIP, origin, sessionEnabled, accountEnabled, loginEmail,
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
