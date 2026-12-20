import { fetch } from 'expo/fetch';
import { parseApiOrigin } from '../../config/api-origin';

export type Profile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  emailVerified: boolean;
};
export type ProfileInput = Pick<Profile, 'firstName' | 'lastName'> & { phoneNumber: string };
export type Credentials = { email: string; password: string };
export type Registration = Credentials & Pick<ProfileInput, 'firstName' | 'lastName'>;
export type Session = { accessToken: string; user: Profile };

export class AuthFailure extends Error {
  constructor(readonly status?: number, readonly verificationRequired = false, readonly retryAfter?: number) {
    super('La demande de session a échoué.');
  }
}

function profile(data: unknown): Profile {
  if (!data || typeof data !== 'object' || !('id' in data) || typeof data.id !== 'string' ||
      !('email' in data) || typeof data.email !== 'string' ||
      !('firstName' in data) || typeof data.firstName !== 'string' ||
      !('lastName' in data) || typeof data.lastName !== 'string' ||
      !('emailVerified' in data) || typeof data.emailVerified !== 'boolean') throw new AuthFailure();
  return {
    id: data.id, email: data.email, firstName: data.firstName, lastName: data.lastName,
    emailVerified: data.emailVerified,
    phoneNumber: 'phoneNumber' in data && typeof data.phoneNumber === 'string' ? data.phoneNumber : null,
  };
}

function session(data: unknown, registration: true): Session | null;
function session(data: unknown, registration?: false): Session;
function session(data: unknown, registration = false): Session | null {
  if (!data || typeof data !== 'object' || !('user' in data)) throw new AuthFailure();
  const user = profile(data.user);
  const token = 'accessToken' in data ? data.accessToken : undefined;
  if (registration && (token === null || token === undefined)) return null;
  if (typeof token !== 'string' || token.length > 4096 ||
      !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw new AuthFailure();
  return { accessToken: token, user };
}

export function createSessionTransport(configuredOrigin: string | undefined) {
  const origin = parseApiOrigin(configuredOrigin, false);

  return async function request(path: string, options: {
    method?: 'POST' | 'PUT' | 'DELETE'; cookie?: true; token?: string; body?: object; idempotencyKey?: string; emptySuccess?: true;
  } = {}) {
    if (!origin) throw new AuthFailure();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(origin + path, {
        method: options.method ?? 'GET',
        credentials: options.cookie ? 'include' : 'omit',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(options.body && { 'Content-Type': 'application/json' }),
          ...(options.token && { Authorization: `Bearer ${options.token}` }),
          ...(options.idempotencyKey && { 'Idempotency-Key': options.idempotencyKey }),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
      if (response.ok && (response.status === 204 || (options.emptySuccess && response.status === 200))) return null;
      const json = response.headers.get('content-type')?.split(';')[0].trim() === 'application/json';
      if (!response.ok) {
        const detail = json && response.status === 403 ? await response.json().catch(() => null) : null;
        const rawDelay = response.headers.get('retry-after');
        const retryAfter = response.status === 429 && rawDelay && /^\d{1,5}$/.test(rawDelay) ? Number(rawDelay) : undefined;
        throw new AuthFailure(response.status, detail?.code === 'EMAIL_VERIFICATION_REQUIRED' ||
          (typeof detail?.message === 'string' && detail.message.startsWith("Votre adresse email n'est pas encore vérifiée.")), retryAfter);
      }
      if (!json) throw new AuthFailure();
      return await response.json() as unknown;
    } catch (error) {
      throw error instanceof AuthFailure ? error : new AuthFailure();
    } finally {
      clearTimeout(timeout);
    }
  };
}

export function createAuthApi(configuredOrigin: string | undefined) {
  const request = createSessionTransport(configuredOrigin);
  return {
    login: async (body: Credentials) => session(await request('/api/auth/login', { method: 'POST', cookie: true, body })),
    register: async (body: Registration) => session(await request('/api/auth/register', { method: 'POST', cookie: true, body }), true),
    refresh: async () => session(await request('/api/auth/refresh', { method: 'POST', cookie: true })),
    logout: async () => { await request('/api/auth/logout', { method: 'POST', cookie: true }); },
    resend: async (email: string) => { await request('/api/auth/resend-verification', { method: 'POST', body: { email } }); },
    forgot: async (email: string) => { await request('/api/auth/forgot-password', { method: 'POST', body: { email } }); },
    profile: async (token: string) => profile(await request('/api/users/profile', { token })),
    updateProfile: async (token: string, body: ProfileInput) =>
      profile(await request('/api/users/profile', { method: 'PUT', token, body })),
  };
}

export type AuthApi = ReturnType<typeof createAuthApi>;

export function configuredSessionOrigin() {
  return __DEV__ ? process.env.EXPO_PUBLIC_AUTH_API_ORIGIN || process.env.EXPO_PUBLIC_HTTPS_PROBE_URL
    : process.env.EXPO_PUBLIC_AUTH_API_ORIGIN;
}

export function authWebUrl(configuredOrigin: string | undefined, path: '/login' | '/forgot-password') {
  const origin = parseApiOrigin(configuredOrigin, false);
  return origin ? origin + path : null;
}
