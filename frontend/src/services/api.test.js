import { beforeEach, expect, it, vi } from 'vitest';

let api;
let auth;
let post;
let adapter;

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { resolve, promise };
}

function unauthorized(config) {
  return Promise.reject({ config, response: { status: 401, data: {} } });
}

beforeEach(async () => {
  vi.resetModules();
  post = vi.fn();
  adapter = vi.fn();
  vi.doMock('axios', async (load) => {
    const actual = (await load()).default;
    return { default: { create: actual.create.bind(actual), post } };
  });
  vi.stubGlobal('window', new EventTarget());
  auth = await import('./api');
  api = auth.default;
  api.defaults.adapter = adapter;
});

it('partage le refresh de démarrage et les 401 simultanés puis rejoue chaque requête une fois', async () => {
  const pending = deferred();
  post.mockReturnValue(pending.promise);
  adapter.mockImplementation(config => config._retry
    ? Promise.resolve({ data: config.headers.get('Authorization') })
    : unauthorized(config));
  const startup = auth.refreshSession();
  const results = Promise.all([api.get('/users/profile'), api.get('/orders')]);
  await vi.waitFor(() => expect(adapter).toHaveBeenCalledTimes(2));
  pending.resolve({ data: { accessToken: 'rotated-fixture' } });
  await startup;
  expect((await results).map(result => result.data)).toEqual(['Bearer rotated-fixture', 'Bearer rotated-fixture']);
  expect(post).toHaveBeenCalledTimes(1);
});

it('ne relance pas de refresh si le retry retourne encore 401', async () => {
  post.mockResolvedValue({ data: { accessToken: 'fixture' } });
  adapter.mockImplementation(unauthorized);
  await expect(api.get('/users/profile')).rejects.toMatchObject({ status: 401 });
  expect(post).toHaveBeenCalledTimes(1);
  expect(adapter).toHaveBeenCalledTimes(2);
});

it('conserve le JWT courant quand l’inscription retourne seulement le compte', async () => {
  adapter.mockResolvedValueOnce({ data: { accessToken: 'fixture', user: { id: 'current' } } })
    .mockResolvedValueOnce({ data: { accessToken: null, user: { id: 'new' } } });
  await auth.submitAuthentication('/auth/login', {});
  const data = await auth.submitAuthentication('/auth/register', {});
  expect(data.user.id).toBe('new');
  expect(auth.getAccessToken()).toBe('fixture');
  expect(post).not.toHaveBeenCalled();
});

it('attend le cookie rotatif avant le logout et écarte le JWT tardif', async () => {
  const pending = deferred();
  post.mockReturnValue(pending.promise);
  adapter.mockResolvedValue({ status: 204 });
  const inFlight = auth.refreshSession();
  const rejected = expect(inFlight).rejects.toThrow('Session expirée');
  const logout = auth.logoutSession();
  expect(adapter).not.toHaveBeenCalled();
  pending.resolve({ data: { accessToken: 'late-fixture' } });
  await rejected;
  await logout;
  expect(adapter).toHaveBeenCalledTimes(1);
  expect(adapter.mock.calls[0][0].url).toBe('/auth/logout');
  expect(auth.getAccessToken()).toBeNull();
  await expect(auth.refreshSession()).rejects.toThrow('Session inactive');
});

it('réutilise le JWT déjà renouvelé pour un 401 arrivé en retard', async () => {
  const late = deferred();
  post.mockResolvedValue({ data: { accessToken: 'rotated-fixture' } });
  adapter.mockImplementation(config => {
    if (config._retry) return Promise.resolve({ data: config.headers.get('Authorization') });
    if (config.url === '/orders') return late.promise.then(() => unauthorized(config));
    return unauthorized(config);
  });
  const orders = api.get('/orders');
  await api.get('/users/profile');
  late.resolve();
  await expect(orders).resolves.toMatchObject({ data: 'Bearer rotated-fixture' });
  expect(post).toHaveBeenCalledTimes(1);
});

it('notifie une seule expiration et arrête les refresh après un échec partagé', async () => {
  const event = vi.fn();
  window.addEventListener('auth:expired', event);
  post.mockRejectedValue(new Error('Refresh refusé.'));
  const first = auth.refreshSession();
  const second = auth.refreshSession();
  const results = await Promise.allSettled([first, second]);
  expect(results.map(result => result.status)).toEqual(['rejected', 'rejected']);
  expect(event).toHaveBeenCalledTimes(1);
  await expect(auth.refreshSession()).rejects.toThrow('Session inactive');
  expect(post).toHaveBeenCalledTimes(1);
});
