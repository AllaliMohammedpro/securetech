import { fetch } from 'expo/fetch';
import { isPrivateIPv4, parseApiOrigin } from '../../config/api-origin';

export class SessionProbeError extends Error {
  constructor(readonly status?: number) {
    super(status ? `Requête refusée · HTTP ${status}` : 'Vérifie le Wi-Fi, le certificat et le relais HTTPS.');
  }
}

export function createSessionProbe(configuredOrigin: string | undefined) {
  const origin = parseApiOrigin(configuredOrigin, false);
  if (!origin || !isPrivateIPv4(new URL(origin).hostname)) {
    return null;
  }

  async function request(path: string, init: RequestInit) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(origin + path, {
        ...init,
        redirect: 'error',
        signal: controller.signal,
        headers: { Accept: 'application/json', ...init.headers },
      });
      if (!response.ok) throw new SessionProbeError(response.status);
      if (response.status === 204) return null;
      if (response.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
        throw new SessionProbeError();
      }
      return await response.json() as unknown;
    } catch (error) {
      throw error instanceof SessionProbeError ? error : new SessionProbeError();
    } finally {
      clearTimeout(timeout);
    }
  }

  async function accessToken(path: string, init: RequestInit) {
    const data = await request(path, { ...init, credentials: 'include' });
    if (!data || typeof data !== 'object' || !('accessToken' in data) ||
        typeof data.accessToken !== 'string' || data.accessToken.length > 4096 ||
        !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(data.accessToken)) {
      throw new SessionProbeError();
    }
    return data.accessToken;
  }

  return {
    login: (email: string, password: string) => accessToken('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
    refresh: () => accessToken('/api/auth/refresh', { method: 'POST' }),
    logout: async () => {
      await request('/api/auth/logout', { method: 'POST', credentials: 'include' });
    },
    profile: async (token: string) => {
      const data = await request('/api/users/profile', {
        method: 'GET', credentials: 'omit', headers: { Authorization: `Bearer ${token}` },
      });
      if (!data || typeof data !== 'object' || !('emailVerified' in data) ||
          typeof data.emailVerified !== 'boolean') throw new SessionProbeError();
      return data.emailVerified;
    },
  };
}
