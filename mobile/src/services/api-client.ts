import { parseApiOrigin } from '../config/api-origin';

type FailureKind = 'configuration' | 'network' | 'timeout' | 'http' | 'response';

const messages: Record<FailureKind, string> = {
  configuration: 'L’adresse de l’API manque ou est invalide. Vérifie la configuration locale.',
  network: 'SecureTech est inaccessible. Vérifie le Wi-Fi et le relais de développement.',
  timeout: 'SecureTech met trop de temps à répondre. Réessaie dans un instant.',
  http: 'Le service SecureTech est indisponible. Vérifie le relais de développement.',
  response: 'La réponse reçue ne correspond pas au service SecureTech.',
};

export class ApiError extends Error {
  constructor(readonly kind: FailureKind, readonly status?: number) {
    super(messages[kind]);
    this.name = 'ApiError';
  }
}

export async function readApiJson(
  path: string,
  configuredOrigin: string | undefined,
  development: boolean,
  signal?: AbortSignal,
): Promise<unknown> {
  const origin = parseApiOrigin(configuredOrigin, development);
  if (!origin) {
    throw new ApiError('configuration');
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
    const response = await fetch(origin + path, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      signal: request.signal,
    });

    if (!response.ok) {
      throw new ApiError('http', response.status);
    }
    const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
      throw new ApiError('response');
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new ApiError(timedOut ? 'timeout' : 'response');
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(timedOut ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
