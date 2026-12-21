import { AuthFailure, type AuthApi, type Session } from '../src/features/account/auth-api';
import { createSessionManager, type SessionRestoreGuard } from '../src/features/account/session';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const user = { id: '1', email: 'fixture@example.test', firstName: 'Test', lastName: 'Client',
  emailVerified: true, phoneNumber: null };
const initial = { accessToken: 'old.fixture.jwt', user };
const rotated = { accessToken: 'new.fixture.jwt', user };

function createRestoreGuard(): SessionRestoreGuard {
  let blocked = false;
  return {
    isBlocked: () => blocked,
    block: () => { blocked = true; },
    unblock: () => { blocked = false; },
  };
}

function setup(guard = createRestoreGuard()) {
  const api = {
    login: jest.fn<ReturnType<AuthApi['login']>, Parameters<AuthApi['login']>>().mockResolvedValue(initial),
    register: jest.fn<ReturnType<AuthApi['register']>, Parameters<AuthApi['register']>>().mockResolvedValue(null),
    refresh: jest.fn<ReturnType<AuthApi['refresh']>, Parameters<AuthApi['refresh']>>().mockResolvedValue(initial),
    logout: jest.fn<ReturnType<AuthApi['logout']>, Parameters<AuthApi['logout']>>().mockResolvedValue(undefined),
    resend: jest.fn<ReturnType<AuthApi['resend']>, Parameters<AuthApi['resend']>>(), forgot: jest.fn<ReturnType<AuthApi['forgot']>, Parameters<AuthApi['forgot']>>(),
    profile: jest.fn<ReturnType<AuthApi['profile']>, Parameters<AuthApi['profile']>>().mockResolvedValue(user),
    updateProfile: jest.fn<ReturnType<AuthApi['updateProfile']>, Parameters<AuthApi['updateProfile']>>().mockResolvedValue(user),
  };
  return { api, manager: createSessionManager(api, guard) };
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

it('ne tente pas de renouvellement automatique après une déconnexion non confirmée et un redémarrage', async () => {
  const guard = createRestoreGuard();
  const before = setup(guard);
  await before.manager.restore();
  before.api.logout.mockRejectedValueOnce(new AuthFailure());
  await expect(before.manager.logout()).rejects.toBeInstanceOf(AuthFailure);

  const restarted = setup(guard);
  restarted.api.refresh.mockRejectedValueOnce(new AuthFailure(401));
  await restarted.manager.restore();

  expect(restarted.api.refresh).not.toHaveBeenCalled();
  expect(restarted.manager.state().kind).toBe('guest');
});

it('maintient le blocage après un refus de connexion et le lève après une connexion explicite réussie', async () => {
  const guard = createRestoreGuard();
  guard.block();
  const { api, manager } = setup(guard);
  const credentials = { email: user.email, password: 'Only-Fixture1!' };
  await manager.restore();
  api.login.mockRejectedValueOnce(new AuthFailure(401));
  await expect(manager.login(credentials)).rejects.toBeInstanceOf(AuthFailure);
  await expect(manager.register({ ...user, ...credentials })).resolves.toBeNull();
  expect(guard.isBlocked()).toBe(true);
  await expect(manager.login(credentials)).resolves.toBe(initial);
  expect(guard.isBlocked()).toBe(false);
  const restarted = setup(guard);
  await restarted.manager.restore();
  expect(restarted.api.refresh).toHaveBeenCalledTimes(1);
});

it('enregistre le blocage immédiatement et ignore une connexion arrivée après le logout', async () => {
  const guard = createRestoreGuard();
  const { api, manager } = setup(guard);
  const pending = deferred<Session>();
  api.login.mockReturnValueOnce(pending.promise);
  const login = manager.login({ email: user.email, password: 'Only-Fixture1!' });
  const logout = manager.logout();
  expect(guard.isBlocked()).toBe(true);
  expect(api.logout).not.toHaveBeenCalled();
  pending.resolve(rotated);
  await expect(login).rejects.toMatchObject({ status: 401 });
  await logout;
  expect(guard.isBlocked()).toBe(true);
  expect(manager.state().kind).toBe('guest');
});

it('évite une restauration automatique quand le marqueur local ne peut pas être lu', async () => {
  const guard = createRestoreGuard();
  const { api, manager } = setup({ ...guard, isBlocked: () => { throw new Error('stockage indisponible'); } });
  await manager.restore();
  expect(api.refresh).not.toHaveBeenCalled();
  expect(manager.state().kind).toBe('guest');
});

it('signale un échec de persistance si le serveur ne confirme pas non plus la déconnexion', async () => {
  const guard = createRestoreGuard();
  const { api, manager } = setup({ ...guard, block: () => { throw new Error('stockage indisponible'); } });
  await manager.restore();
  api.logout.mockRejectedValueOnce(new AuthFailure());
  await expect(manager.logout()).rejects.toMatchObject({ restoreBlocked: false });
  expect(manager.state().kind).toBe('guest');
});
