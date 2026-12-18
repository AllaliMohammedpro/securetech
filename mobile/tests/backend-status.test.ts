import { fetchBackendStatus } from '../src/services/backend-status';

const relay = 'http://172.20.10.4:18080';
const status = { application: 'SecureTech', status: 'UP' };

function response(data: unknown, httpStatus = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(data), {
    status: httpStatus,
    headers: { 'Content-Type': contentType },
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

it('fait un GET sans identifiants et valide le statut SecureTech', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(response(status));
  await expect(fetchBackendStatus(relay, true)).resolves.toEqual(status);
  expect(fetch).toHaveBeenCalledWith(relay + '/api/status', expect.objectContaining({
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'omit',
    redirect: 'error',
  }));
});

it('refuse une configuration HTTP de release avant d’envoyer une requête', async () => {
  const fetch = jest.spyOn(global, 'fetch');
  await expect(fetchBackendStatus(relay, false)).rejects.toMatchObject({ kind: 'configuration' });
  expect(fetch).not.toHaveBeenCalled();
});

it.each([401, 403, 429, 502])('traduit HTTP %d sans afficher le corps de réponse', async (httpStatus) => {
  jest.spyOn(global, 'fetch').mockResolvedValue(response({ details: 'interne' }, httpStatus));
  await expect(fetchBackendStatus(relay, true)).rejects.toMatchObject({ kind: 'http' });
});

it('rejette un JSON qui ne correspond pas au contrat', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValue(response({ application: 'Autre', status: 'UP' }));
  await expect(fetchBackendStatus(relay, true)).rejects.toMatchObject({ kind: 'response' });
});

it('rejette une réponse HTML', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValue(response(status, 200, 'text/html'));
  await expect(fetchBackendStatus(relay, true)).rejects.toMatchObject({ kind: 'response' });
});

it('traite une erreur réseau', async () => {
  jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('erreur réseau'));
  await expect(fetchBackendStatus(relay, true)).rejects.toMatchObject({ kind: 'network' });
});

it('annule une requête bloquée à son délai maximal', async () => {
  jest.useFakeTimers();
  try {
    jest.spyOn(global, 'fetch').mockImplementation((_url, options) => new Promise((_, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new Error('annulée')), { once: true });
    }));
    const check = expect(fetchBackendStatus(relay, true)).rejects.toMatchObject({ kind: 'timeout' });
    await jest.advanceTimersByTimeAsync(6000);
    await check;
  } finally {
    jest.useRealTimers();
  }
});
