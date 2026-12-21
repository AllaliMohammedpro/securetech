import { AuthFailure, type AuthApi, type Credentials, type Profile, type ProfileInput, type Registration, type Session } from './auth-api';

type State =
  | { kind: 'idle' | 'restoring' | 'guest' | 'unavailable' | 'closing' }
  | { kind: 'signedIn'; user: Profile };

const denied = (error: unknown) => error instanceof AuthFailure && (error.status === 401 || error.status === 403);

export type SessionRestoreGuard = {
  isBlocked(): boolean;
  block(): void;
  unblock(): void;
};

export class LogoutFailure extends AuthFailure {
  constructor(readonly restoreBlocked: boolean) {
    super();
  }
}

export function createSessionManager(api: AuthApi, restoreGuard: SessionRestoreGuard) {
  let state: State = { kind: 'idle' };
  let access: string | null = null;
  let revision = 0;
  let renewing: Promise<Session> | null = null;
  let authenticating: Promise<Session | null> | null = null;
  let closing: Promise<void> | null = null;
  const observers = new Set<() => void>();

  function publish(next: State) {
    state = next;
    observers.forEach(listener => listener());
  }

  function accept(next: Session, expected: number) {
    if (revision !== expected) throw new AuthFailure(401);
    if (state.kind === 'signedIn' && state.user.id !== next.user.id) {
      clear({ kind: 'guest' });
      throw new AuthFailure(401);
    }
    access = next.accessToken;
    publish({ kind: 'signedIn', user: next.user });
    return next;
  }

  function clear(next: State) {
    revision++;
    access = null;
    publish(next);
  }

  function refresh() {
    if (closing || authenticating || state.kind === 'closing') return Promise.reject(new AuthFailure(401));
    if (renewing) return renewing;
    const expected = revision;
    renewing = api.refresh().then(next => accept(next, expected)).catch(error => {
      if (revision === expected) clear({ kind: denied(error) ? 'guest' : 'unavailable' });
      throw error;
    }).finally(() => { renewing = null; });
    return renewing;
  }

  async function authorized<T>(operation: (token: string) => Promise<T>, retry = true) {
    const expected = revision;
    const original = access;
    if (!original || closing || state.kind === 'closing') throw new AuthFailure(401);
    let result: T;
    try {
      result = await operation(original);
    } catch (error) {
      if (!(error instanceof AuthFailure) || error.status !== 401 || revision !== expected) throw error;
      if (access === original) await refresh();
      if (!retry || !access || revision !== expected) throw new AuthFailure(401);
      try {
        result = await operation(access);
      } catch (retryError) {
        if (revision === expected && denied(retryError)) clear({ kind: 'guest' });
        throw retryError;
      }
    }
    if (revision !== expected) throw new AuthFailure(401);
    return result;
  }

  async function restore() {
    if (state.kind !== 'idle' && state.kind !== 'unavailable') return;
    try {
      if (restoreGuard.isBlocked()) {
        clear({ kind: 'guest' });
        return;
      }
    } catch {
      clear({ kind: 'guest' });
      return;
    }
    publish({ kind: 'restoring' });
    try {
      await refresh();
    } catch {
      // Le transport distingue une session absente d’un problème réseau.
    }
  }

  function authenticate(operation: () => Promise<Session | null>) {
    if (authenticating || closing || renewing || state.kind === 'closing') return Promise.reject(new AuthFailure());
    const expected = revision;
    authenticating = operation().then(next => {
      if (revision !== expected) throw new AuthFailure(401);
      if (next) {
        try {
          restoreGuard.unblock();
        } catch {
          // Explicit sign-in can work even if automatic restoration stays blocked.
        }
        revision++;
        access = next.accessToken;
        publish({ kind: 'signedIn', user: next.user });
      }
      return next;
    }).finally(() => { authenticating = null; });
    return authenticating;
  }

  function logout() {
    if (closing) return closing;
    let restoreBlocked = true;
    try {
      restoreGuard.block();
    } catch {
      restoreBlocked = false;
    }
    clear({ kind: 'closing' });
    closing = Promise.allSettled([renewing, authenticating])
      .then(() => api.logout())
      .catch(error => {
        if (!(error instanceof AuthFailure) || error.status !== 401) throw new LogoutFailure(restoreBlocked);
      })
      .finally(() => {
        closing = null;
        publish({ kind: 'guest' });
      });
    return closing;
  }

  async function loadProfile(operation: (token: string) => Promise<Profile>) {
    const expected = revision;
    const user = await authorized(operation);
    if (revision === expected) publish({ kind: 'signedIn', user });
    return user;
  }

  return {
    state: () => state,
    subscribe(listener: () => void) { observers.add(listener); return () => { observers.delete(listener); }; },
    restore,
    sessionRevision: () => revision,
    authorized,
    login: (data: Credentials) => authenticate(() => api.login(data)),
    register: (data: Registration) => authenticate(() => api.register(data)),
    profile: () => loadProfile(api.profile),
    updateProfile: (data: ProfileInput) => loadProfile(token => api.updateProfile(token, data)),
    resend: api.resend,
    forgot: api.forgot,
    logout,
  };
}

export type SessionManager = ReturnType<typeof createSessionManager>;
