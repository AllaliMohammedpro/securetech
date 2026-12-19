import { AuthFailure, type AuthApi, type Session } from '../src/features/account/auth-api';
import { createSessionManager } from '../src/features/account/session';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const user = { id: '1', email: 'fixture@example.test', firstName: 'Test', lastName: 'Client',
  emailVerified: true, phoneNumber: null };
const initial = { accessToken: 'old.fixture.jwt', user };
const rotated = { accessToken: 'new.fixture.jwt', user };

function setup() {
  const api = {
    login: jest.fn<ReturnType<AuthApi['login']>, Parameters<AuthApi['login']>>().mockResolvedValue(initial),
    register: jest.fn<ReturnType<AuthApi['register']>, Parameters<AuthApi['register']>>().mockResolvedValue(null),
    refresh: jest.fn<ReturnType<AuthApi['refresh']>, Parameters<AuthApi['refresh']>>().mockResolvedValue(initial),
    logout: jest.fn<ReturnType<AuthApi['logout']>, Parameters<AuthApi['logout']>>().mockResolvedValue(undefined),
    resend: jest.fn<ReturnType<AuthApi['resend']>, Parameters<AuthApi['resend']>>(), forgot: jest.fn<ReturnType<AuthApi['forgot']>, Parameters<AuthApi['forgot']>>(),
    profile: jest.fn<ReturnType<AuthApi['profile']>, Parameters<AuthApi['profile']>>().mockResolvedValue(user),
    updateProfile: jest.fn<ReturnType<AuthApi['updateProfile']>, Parameters<AuthApi['updateProfile']>>().mockResolvedValue(user),
  };
  return { api, manager: createSessionManager(api) };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

it('restaure une session avec le cookie, sans renvoyer les identifiants', async () => {
  const { api, manager } = setup();
  await manager.restore();
  expect(api.refresh).toHaveBeenCalledTimes(1);
  expect(api.login).not.toHaveBeenCalled();
  await manager.profile();
  expect(api.profile).toHaveBeenCalledWith(initial.accessToken);
  expect(manager.state()).toEqual({ kind: 'signedIn', user });
});

it('traite une inscription sans JWT sans modifier la session courante', async () => {
  const { manager } = setup();
  const registration = { ...user, password: 'Only-Fixture1!' };
  await expect(manager.register(registration)).resolves.toBeNull();
  expect(manager.state().kind).toBe('idle');
  await manager.restore();
  await expect(manager.register(registration)).resolves.toBeNull();
  expect(manager.state()).toEqual({ kind: 'signedIn', user });
});

it('partage un seul renouvellement pour deux appels protégés', async () => {
  const { api, manager } = setup();
  await manager.restore();
  api.refresh.mockResolvedValueOnce(rotated);
  api.profile.mockImplementation(token => token === initial.accessToken
    ? Promise.reject(new AuthFailure(401)) : Promise.resolve(user));
  await Promise.all([manager.profile(), manager.profile()]);
  expect(api.refresh).toHaveBeenCalledTimes(2);
  expect(api.profile.mock.calls.map(([token]) => token)).toEqual([
    initial.accessToken, initial.accessToken, rotated.accessToken, rotated.accessToken,
  ]);
});

it('arrête les reprises si un deuxième 401 est reçu', async () => {
  const { api, manager } = setup();
  await manager.restore();
  api.profile.mockRejectedValue(new AuthFailure(401));
  await expect(manager.profile()).rejects.toMatchObject({ status: 401 });
  expect(api.refresh).toHaveBeenCalledTimes(2);
  expect(api.profile).toHaveBeenCalledTimes(2);
  expect(manager.state().kind).toBe('guest');
});

it('attend le renouvellement avant le logout et ignore les réponses tardives', async () => {
  const { api, manager } = setup();
  const pending = deferred<Session>();
  api.refresh.mockReturnValueOnce(pending.promise);
  const restore = manager.restore();
  const logout = manager.logout();
  expect(manager.state().kind).toBe('closing');
  expect(api.logout).not.toHaveBeenCalled();
  pending.resolve(rotated);
  await Promise.all([restore, logout]);
  expect(api.logout).toHaveBeenCalledTimes(1);
  expect(manager.state().kind).toBe('guest');
});

it('écarte une réponse de profil arrivée après la fin de session', async () => {
  const { api, manager } = setup();
  await manager.restore();
  const pending = deferred<typeof user>();
  api.profile.mockReturnValueOnce(pending.promise);
  const profile = manager.profile();
  await manager.logout();
  pending.resolve(user);
  await expect(profile).rejects.toMatchObject({ status: 401 });
  expect(manager.state().kind).toBe('guest');
});

it('efface la session locale quand le serveur ne peut pas confirmer le logout', async () => {
  const { api, manager } = setup();
  await manager.restore();
  api.logout.mockRejectedValueOnce(new AuthFailure());
  await expect(manager.logout()).rejects.toBeInstanceOf(AuthFailure);
  expect(manager.state().kind).toBe('guest');
});
