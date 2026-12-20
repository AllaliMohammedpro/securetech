import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';

const upstreamOrigin = process.env.SECURETECH_SIMULATION_PROBE === '1' ? 'http://127.0.0.1:18464' : process.env.SECURETECH_PURCHASE_PROBE === '1' ? 'http://127.0.0.1:18460' : 'http://127.0.0.1:8080';
const statusPath = '/api/status';
const collectionPath = '/api/products';
const exactRoutes = new Set([statusPath, collectionPath, '/api/categories', '/api/products/brands']);
const uuidSource = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const uuidPattern = new RegExp('^' + uuidSource + '$');
const resourceRoute = new RegExp('^/api/(?:products|reviews)/' + uuidSource + '$');
const boundedSearch = /^[^\p{Cc}<>]{1,50}$/u;
const filterPattern = /^[\p{L}0-9 &'.-]{1,50}$/u;
const pricePattern = /^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/;
const publicErrors = new Map([
  [400, 'Paramètres invalides'],
  [404, 'Ressource indisponible'],
  [429, 'Trop de requêtes'],
  [503, 'Service temporairement indisponible'],
]);
const maxResponseBytes = 1024 * 1024;

export function isLocalAddress(address) {
  return typeof address === 'string' && isIPv4(address) &&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(address);
}

function sendJson(response, status, payload, extraHeaders) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function validatePrice(value) {
  return pricePattern.test(value) && Number(value) <= 1_000_000;
}

const queryValidators = new Map([
  ['q', (value) => value.length <= 50 && value === value.trim() && boundedSearch.test(value)],
  ['category', (value) => value === value.trim() && filterPattern.test(value)],
  ['brand', (value) => value === value.trim() && filterPattern.test(value)],
  ['minPrice', validatePrice],
  ['maxPrice', validatePrice],
  ['limit', (value) => /^(?:[1-9]|[1-4]\d|50)$/.test(value)],
  ['cursor', (value) => uuidPattern.test(value)],
]);

function validatedQuery(rawQuery) {
  if (rawQuery.length === 0 || rawQuery.length > 1024) {
    return null;
  }
  try {
    decodeURIComponent(rawQuery);
  } catch {
    return null;
  }

  const parameters = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(rawQuery)) {
    const validate = queryValidators.get(key);
    if (!validate?.(value) || parameters.has(key)) {
      return null;
    }
    parameters.set(key, value);
  }
  if (parameters.size === 0 ||
      (parameters.has('minPrice') && parameters.has('maxPrice') &&
      Number(parameters.get('minPrice')) > Number(parameters.get('maxPrice')))) {
    return null;
  }
  return parameters.toString();
}

async function readUpstream(path) {
  const response = await fetch(upstreamOrigin + path, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(3500),
  });

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return { status: response.status };
  }
  const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !response.body ||
      Number(response.headers.get('content-length')) > maxResponseBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('Unexpected response');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      length += value.length;
      if (length > maxResponseBytes) {
        throw new Error('Response too large');
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  return { status: response.status, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
}

export function createPublicRelay(allowedIP, readPublicData = readUpstream) {
  if (!isLocalAddress(allowedIP)) {
    throw new Error('RELAY_ALLOWED_IP doit être une adresse IPv4 privée ou de boucle locale.');
  }

  return createServer(
    { headersTimeout: 5000, requestTimeout: 6000, keepAliveTimeout: 2000 },
    async (request, response) => {
      if (request.socket.remoteAddress !== allowedIP) {
        return sendJson(response, 403, { error: 'Accès refusé' });
      }

      const rawTarget = request.url ?? '';
      const queryIndex = rawTarget.indexOf('?');
      const path = queryIndex === -1 ? rawTarget : rawTarget.slice(0, queryIndex);
      if (rawTarget.includes('#') || (!exactRoutes.has(path) && !resourceRoute.test(path)) ||
          (queryIndex !== -1 && path !== collectionPath)) {
        return sendJson(response, 404, { error: 'Route indisponible' });
      }
      if (request.method !== 'GET') {
        return sendJson(response, 405, { error: 'Méthode refusée' }, { Allow: 'GET' });
      }
      if (request.headers['transfer-encoding'] || Number(request.headers['content-length'] ?? 0) !== 0) {
        return sendJson(response, 400, { error: 'Corps de requête refusé' });
      }

      const query = queryIndex === -1 ? '' : validatedQuery(rawTarget.slice(queryIndex + 1));
      if (query === null) {
        return sendJson(response, 400, { error: 'Paramètres invalides' });
      }

      try {
        const { status, body } = await readPublicData(path + (query ? '?' + query : ''));
        if (publicErrors.has(status)) {
          return sendJson(response, status, { error: publicErrors.get(status) });
        }
        if (status !== 200 || body === null || typeof body !== 'object') {
          throw new Error('Unexpected response');
        }
        if (path === statusPath) {
          if (body.application !== 'SecureTech' || body.status !== 'UP') {
            throw new Error('Unexpected status');
          }
          return sendJson(response, 200, { application: body.application, status: body.status });
        }
        sendJson(response, 200, body);
      } catch {
        sendJson(response, 502, { error: 'Service de test indisponible' });
      }
    },
  );
}

if (import.meta.main) {
  const bindIP = process.env.RELAY_BIND_IP;
  const allowedIP = process.env.RELAY_ALLOWED_IP;
  const port = Number(process.env.RELAY_PORT ?? 18080);

  if (!isLocalAddress(bindIP) || !Number.isInteger(port) || port < 1024 || port > 65535) {
    console.error('Indique une IPv4 privée dans RELAY_BIND_IP et un port valide dans RELAY_PORT.');
    process.exit(1);
  }

  if (!isLocalAddress(allowedIP)) {
    console.error('Indique l’adresse IPv4 exacte de l’iPhone dans RELAY_ALLOWED_IP.');
    process.exit(1);
  }

  const relay = createPublicRelay(allowedIP);
  relay.on('error', (error) => {
    console.error('Relais arrêté : ' + (error.code ?? 'erreur réseau'));
    process.exitCode = 1;
  });
  relay.listen(port, bindIP, () => {
    console.log('Relais SecureTech en écoute sur http://' + bindIP + ':' + port);
    console.log('Adresse cliente autorisée : ' + allowedIP + '. Ctrl+C pour arrêter.');
  });
}
