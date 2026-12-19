import { fetch } from 'expo/fetch';
import { createSessionProbe } from '../src/features/status/session-probe';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const transport = jest.mocked(fetch);
const token = 'test.payload.signature';
const origin = 'https://192.168.1.183:18443';

beforeEach(() => transport.mockReset());

function reply(status: number, body: unknown) {
  transport.mockResolvedValueOnce({
    status, ok: status >= 200 && status < 300, headers: new Headers({ 'Content-Type': 'application/json' }),
    json: async () => body,
  } as Awaited<ReturnType<typeof fetch>>);
}

it('refuse les origines HTTP ou publiques pour le diagnostic', () => {
  expect(createSessionProbe('http://192.168.1.183:18080')).toBeNull();
  expect(createSessionProbe('https://example.test')).toBeNull();
  expect(transport).not.toHaveBeenCalled();
});

it('laisse les cookies de session au transport natif et utilise le JWT uniquement pour le profil', async () => {
  const probe = createSessionProbe(origin)!;
  reply(200, { accessToken: token });
  reply(200, { emailVerified: true });
  reply(200, { accessToken: token });
  reply(204, null);
  reply(401, {});
  await expect(probe.login('account@example.test', 'fixture-password')).resolves.toBe(token);
  await expect(probe.profile(token)).resolves.toBe(true);
  await expect(probe.refresh()).resolves.toBe(token);
  await expect(probe.logout()).resolves.toBeUndefined();
  await expect(probe.refresh()).rejects.toMatchObject({ status: 401 });
  expect(transport.mock.calls.map(([url, options]) => [
    url, options?.credentials, options?.redirect, new Headers(options?.headers).get('cookie'),
  ])).toEqual([
    [origin + '/api/auth/login', 'include', 'error', null],
    [origin + '/api/users/profile', 'omit', 'error', null],
    [origin + '/api/auth/refresh', 'include', 'error', null],
    [origin + '/api/auth/logout', 'include', 'error', null],
    [origin + '/api/auth/refresh', 'include', 'error', null],
  ]);
});
