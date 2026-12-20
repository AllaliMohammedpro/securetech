import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import { join } from 'node:path';
import { test } from 'node:test';
import { createSessionRelay } from './session-https-relay.mjs';

const directory = process.env.SECURETECH_TLS_DIR;
assert.ok(directory, 'Indiquer le dossier des certificats locaux de test');
const ca = readFileSync(join(directory, 'ca.pem'));
const key = readFileSync(join(directory, 'server.key'));
const cert = readFileSync(join(directory, 'server.pem'));
const refresh = `refreshToken=${'a'.repeat(64)}`;
const cookie = `${refresh}; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Strict`;

async function start(context, sessionEnabled, requestUpstream, loginEmail, purchaseEnabled = false, simulationEnabled = false) {
  const server = createSessionRelay({
    key, cert, allowedIP: '127.0.0.1', sessionEnabled, requestUpstream, loginEmail, purchaseEnabled, simulationEnabled,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  const { port } = server.address();
  return (path, method, headers = {}, body) => new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method, headers, ca, agent: false }, res => {
      res.resume();
      res.once('end', () => resolve(res));
    });
    req.once('error', reject);
    req.end(body);
  });
}

test('le mode LAN expose uniquement le statut en GET', async context => {
  const makeRequest = await start(context, false, (path, { headers }) => {
    assert.equal(path, '/api/status');
    assert.deepEqual(headers, { Accept: 'application/json' });
    return { status: 200, cookies: [cookie], data: { application: 'SecureTech', status: 'UP' } };
  });
  const status = await makeRequest('/api/status', 'GET', { Cookie: refresh });
  assert.equal(status.statusCode, 200);
  assert.equal(status.headers['set-cookie'], undefined);
  assert.equal((await makeRequest('/api/status', 'POST')).statusCode, 405);
  assert.equal((await makeRequest('/api/status?extra=1', 'GET')).statusCode, 404);
  assert.equal((await makeRequest('/api/auth/login', 'POST')).statusCode, 404);
  assert.equal((await makeRequest('/api/admin/users', 'GET')).statusCode, 404);
});

test('le mode session transmet uniquement les en-têtes autorisés et préserve le cookie', async context => {
  const seen = [];
  const makeRequest = await start(context, true, (path, { headers }) => {
    seen.push({ path, headers });
    return { status: 200, cookies: [cookie], data: {} };
  });
  const extras = { 'X-Refresh-Token': 'fixture', 'X-Forwarded-For': '192.168.1.8' };
  const response = await makeRequest('/api/auth/refresh', 'POST', {
    ...extras, Cookie: `other=fixture; ${refresh}`, Authorization: 'Bearer a.b.c',
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.headers['set-cookie'], [cookie]);
  assert.equal(response.headers['cache-control'], 'no-store');
  const profile = await makeRequest('/api/users/profile', 'GET', {
    ...extras, Cookie: refresh, Authorization: 'Bearer a.b.c',
  });
  assert.equal(profile.statusCode, 200);
  assert.equal(profile.headers['set-cookie'], undefined);
  assert.equal((await makeRequest('/api/auth/refresh', 'POST', extras)).statusCode, 401);
  assert.deepEqual(seen, [
    { path: '/api/auth/refresh', headers: { Accept: 'application/json', Cookie: refresh } },
    { path: '/api/users/profile', headers: { Accept: 'application/json', Authorization: 'Bearer a.b.c' } },
  ]);
});

test('un cookie émis sans Secure est rejeté', async context => {
  const makeRequest = await start(context, true, () => ({
    status: 200, cookies: [cookie.replace('; Secure', '')], data: {},
  }));
  const response = await makeRequest('/api/auth/refresh', 'POST', { Cookie: refresh });
  assert.equal(response.statusCode, 502);
  assert.equal(response.headers['set-cookie'], undefined);
});

test('le mode iPhone accepte uniquement le compte fictif et limite le corps de connexion', async context => {
  const email = 'mobile-lab-abc123abc123@example.test';
  let forwarded = 0;
  const makeRequest = await start(context, true, () => {
    forwarded++;
    return { status: 200, cookies: [cookie], data: {} };
  }, email);
  function login(address, password) {
    const body = JSON.stringify({ email: address, password });
    return makeRequest('/api/auth/login', 'POST', {
      'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
    }, body);
  }
  assert.equal((await login('someone@example.test', 'fixture')).statusCode, 400);
  assert.equal((await login(email, 'a'.repeat(2048))).statusCode, 413);
  assert.equal((await login(email, 'fixture')).statusCode, 200);
  assert.equal((await makeRequest('/api/auth/register', 'POST')).statusCode, 404);
  assert.equal((await makeRequest('/api/auth/refresh', 'GET')).statusCode, 405);
  assert.equal(forwarded, 1);
});

test('le mode achat limite méthodes, requêtes, corps et en-têtes au contrat', async context => {
  const calls = [];
  const send = await start(context, true, (path, options) => {
    calls.push({ path, ...options });
    return { status: options.method === 'POST' ? 201 : 200, data: {} };
  }, undefined, true);
  const bearer = { Authorization: 'Bearer a.b.c', Cookie: refresh, 'X-Forwarded-For': '192.168.1.10' };
  const product = '0c6d9d7a-1ec3-4a86-b99c-8fe248b81947';
  const checkout = { shippingAddress: {
    recipient: 'Test Client', line1: 'Adresse fictive', city: 'Rabat', postalCode: '10000', countryCode: 'MA',
  } };
  const key = 'fixture-attempt-1';
  function write(path, method, obj, extra = {}) {
    const body = JSON.stringify(obj);
    return send(path, method, {
      ...bearer, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...extra,
    }, body);
  }

  assert.equal((await send('/api/cart', 'GET')).statusCode, 401);
  assert.equal((await send('/api/cart', 'DELETE', bearer)).statusCode, 405);
  assert.equal((await send('/api/orders/admin', 'GET', bearer)).statusCode, 404);
  assert.equal((await send('/api/payments', 'POST', bearer)).statusCode, 404);
  assert.equal((await send('/api/orders/' + 'a'.repeat(64) + '/status', 'PATCH', bearer)).statusCode, 404);
  assert.equal((await send('/api/cart/items?productId=' + product + '&productId=' + product, 'DELETE', bearer)).statusCode, 400);
  assert.equal((await write('/api/cart/items', 'PUT', { productId: product, quantity: 100 })).statusCode, 400);
  assert.equal((await write('/api/cart/items', 'PUT', { productId: product, quantity: 2, price: 1 })).statusCode, 400);
  assert.equal((await write('/api/orders', 'POST', checkout)).statusCode, 400);
  assert.equal((await write('/api/orders', 'POST', { ...checkout, totalMinor: 1 }, { 'Idempotency-Key': key })).statusCode, 400);
  assert.equal((await write('/api/orders', 'POST', checkout, { 'Idempotency-Key': key })).statusCode, 201);
  assert.equal((await send('/api/cart/items?productId=' + product, 'DELETE', bearer)).statusCode, 200);
  assert.deepEqual(calls.map(call => call.headers), [
    { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer a.b.c', 'Idempotency-Key': key },
    { Accept: 'application/json', Authorization: 'Bearer a.b.c' },
  ]);
});

test('le périmètre simulation accepte uniquement les mutations prévues', async context => {
  const forwarded = [];
  const send = await start(context, true, (path, { method, headers, body }) => {
    forwarded.push({ path, method, headers, body });
    if (path.endsWith('/mine') || method === 'DELETE') return { status: 204 };
    return { status: path.endsWith('/complete') ? 200 : 201, data: {} };
  }, undefined, true, true);
  const headers = { Authorization: 'Bearer a.b.c', 'Idempotency-Key': 'fixture-payment-operation' };
  const product = '/api/reviews/0c6d9d7a-1ec3-4a86-b99c-8fe248b81947';
  const complete = '/api/payments/simulation/' + 'a'.repeat(64) + '/complete';
  function write(path, data) {
    const body = JSON.stringify(data);
    return send(path, 'POST', { ...headers, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }, body);
  }
  assert.equal((await send('/api/public/payments/webhook', 'POST', headers)).statusCode, 404);
  assert.equal((await send(product + '/mine', 'GET')).statusCode, 401);
  assert.equal((await send(product + '/mine', 'GET', headers)).statusCode, 204);
  assert.equal((await write('/api/payments', { orderId: 'b'.repeat(64), method: 'SIMULATED', amountMinor: 1 })).statusCode, 400);
  assert.equal((await write('/api/payments', { orderId: 'b'.repeat(64), method: 'CARD' })).statusCode, 400);
  assert.equal((await write('/api/payments', { orderId: 'b'.repeat(64), method: 'SIMULATED' })).statusCode, 201);
  assert.equal((await write(complete, { outcome: 'PAID' })).statusCode, 400);
  assert.equal((await write(complete, { outcome: 'SUCCEEDED' })).statusCode, 200);
  assert.equal((await write(product, { rating: 6 })).statusCode, 400);
  assert.equal((await write(product, { rating: 4, comment: 'a'.repeat(2001) })).statusCode, 400);
  assert.equal((await write(product, { rating: 4 })).statusCode, 201);
  assert.equal((await send(product, 'DELETE', headers)).statusCode, 204);
  assert.equal(forwarded.length, 5);
  assert.equal(forwarded.filter(item => item.headers['Idempotency-Key']).length, 1);
  assert.equal(forwarded.filter(item => item.headers.Cookie).length, 0);
});
