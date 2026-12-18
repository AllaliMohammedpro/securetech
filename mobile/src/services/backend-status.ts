import { parseApiOrigin } from '../config/api-origin';

export type BackendStatus = { application: 'SecureTech'; status: 'UP' };
type FailureKind = 'configuration' | 'network' | 'timeout' | 'http' | 'response';

const messages: Record<FailureKind, string> = {
  configuration: 'L’adresse de l’API manque ou est invalide. Vérifie la configuration locale.',
  network: 'SecureTech est inaccessible. Vérifie le Wi-Fi et le relais de développement.',
  timeout: 'SecureTech met trop de temps à répondre. Réessaie dans un instant.',
  http: 'Le service SecureTech est indisponible. Vérifie le relais de développement.',
  response: 'La réponse reçue ne correspond pas au service SecureTech.',
};

export class StatusError extends Error {
  constructor(readonly kind: FailureKind) {
    super(messages[kind]);
    this.name = 'StatusError';
  }
}

function isBackendStatus(data: unknown): data is BackendStatus {
  return typeof data === 'object' && data !== null &&
    'application' in data && data.application === 'SecureTech' &&
    'status' in data && data.status === 'UP';
}

export async function fetchBackendStatus(
  configuredOrigin: string | undefined,
  development: boolean,
  signal?: AbortSignal,
): Promise<BackendStatus> {
  const origin = parseApiOrigin(configuredOrigin, development);
  if (!origin) {
    throw new StatusError('configuration');
  }

  const request = new AbortController();
  const abort = () => request.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) {
    abort();
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abort();
  }, 6000);

  try {
    const response = await fetch(origin + '/api/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      signal: request.signal,
    });

    if (!response.ok) {
      throw new StatusError('http');
    }
    if (!response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      throw new StatusError('response');
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new StatusError(timedOut ? 'timeout' : 'response');
    }

    if (!isBackendStatus(data)) {
      throw new StatusError('response');
    }
    return { application: data.application, status: data.status };
  } catch (error) {
    if (error instanceof StatusError) {
      throw error;
    }
    throw new StatusError(timedOut ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
