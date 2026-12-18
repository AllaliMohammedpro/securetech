import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';

const statusPath = '/api/status';
const upstreamUrl = 'http://127.0.0.1:8080' + statusPath;

function isLocalAddress(address) {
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

async function readBackendStatus() {
  const response = await fetch(upstreamUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(3500),
  });

  if (!response.ok) {
    throw new Error('Backend unavailable');
  }

  const data = await response.json();
  if (data?.application !== 'SecureTech' || data.status !== 'UP') {
    throw new Error('Unexpected status');
  }

  return { application: 'SecureTech', status: 'UP' };
}

export function createStatusRelay(allowedIP, readStatus = readBackendStatus) {
  if (!isLocalAddress(allowedIP)) {
    throw new Error('RELAY_ALLOWED_IP doit être une adresse IPv4 privée ou de boucle locale.');
  }

  const relay = createServer(
    { headersTimeout: 5000, requestTimeout: 6000, keepAliveTimeout: 2000 },
    async (request, response) => {
      if (request.socket.remoteAddress !== allowedIP) {
        return sendJson(response, 403, { error: 'Accès refusé' });
      }
      if (request.url !== statusPath) {
        return sendJson(response, 404, { error: 'Route indisponible' });
      }
      if (request.method !== 'GET') {
        return sendJson(response, 405, { error: 'Méthode refusée' }, { Allow: 'GET' });
      }
      if (request.headers['transfer-encoding'] || Number(request.headers['content-length'] ?? 0) !== 0) {
        return sendJson(response, 400, { error: 'Corps de requête refusé' });
      }

      try {
        const { application, status } = await readStatus();
        sendJson(response, 200, { application, status });
      } catch {
        sendJson(response, 502, { error: 'Service de test indisponible' });
      }
    },
  );
  return relay;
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

  const relay = createStatusRelay(allowedIP);
  relay.on('error', (error) => {
    console.error('Relais arrêté : ' + (error.code ?? 'erreur réseau'));
    process.exitCode = 1;
  });
  relay.listen(port, bindIP, () => {
    console.log('Relais SecureTech : http://' + bindIP + ':' + port + statusPath);
    console.log('Adresse cliente autorisée : ' + allowedIP + '. Ctrl+C pour arrêter.');
  });
}
