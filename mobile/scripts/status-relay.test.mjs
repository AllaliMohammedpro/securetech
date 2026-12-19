import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { test } from 'node:test';
import { createPublicRelay } from './status-relay.mjs';

const expectedStatus = { application: 'SecureTech', status: 'UP' };

async function listen(t, allowedIP = '127.0.0.1', backend = async () => expectedStatus) {
  const relay = createPublicRelay(allowedIP, async (path) => ({ status: 200, body: await backend(path) }));
  relay.listen(0, '127.0.0.1');
  await once(relay, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    relay.close((error) => error ? reject(error) : resolve());
  }));
  return 'http://127.0.0.1:' + relay.address().port;
}

test('sert un statut JSON au client autorisé et supprime les champs étrangers', async (t) => {
  const relay = await listen(t, '127.0.0.1', async () => ({ ...expectedStatus, extra: 'interne' }));
  const response = await fetch(relay + '/api/status');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), expectedStatus);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('set-cookie'), null);
});

test('refuse les autres routes et les paramètres de requête sans appeler le backend', async (t) => {
  let calls = 0;
  const relay = await listen(t, '127.0.0.1', async () => {
    calls++;
    return expectedStatus;
  });
  for (const path of ['/', '/api/orders', '/api/admin/users', '/actuator/health', '/api/status?x=1', '/api/status/']) {
    const response = await fetch(relay + path);
    assert.equal(response.status, 404, path);
    await response.text();
  }
  assert.equal(calls, 0);
});

test('refuse POST, PUT, PATCH, DELETE, OPTIONS et HEAD sur la route autorisée', async (t) => {
  let calls = 0;
  const relay = await listen(t, '127.0.0.1', async () => {
    calls++;
    return expectedStatus;
  });
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']) {
    const response = await fetch(relay + '/api/status', { method });
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get('allow'), 'GET');
    await response.text();
  }
  assert.equal(calls, 0);
});

test('refuse un corps sur GET /api/status', async (t) => {
  const relay = await listen(t);
  const status = await new Promise((resolve, reject) => {
    const outgoing = request(relay + '/api/status', {
      method: 'GET',
      headers: { 'Content-Length': '1' },
    }, (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    outgoing.on('error', reject);
    outgoing.end('x');
  });
  assert.equal(status, 400);
});

test('refuse une adresse cliente différente même avec un en-tête X-Forwarded-For', async (t) => {
  const relay = await listen(t, '127.0.0.2');
  const response = await fetch(relay + '/api/status', { headers: { 'X-Forwarded-For': '127.0.0.2' } });
  assert.equal(response.status, 403);
  await response.text();
});

test('masque le détail de l’erreur amont', async (t) => {
  const relay = await listen(t, '127.0.0.1', async () => {
    throw new Error('erreur interne');
  });
  const response = await fetch(relay + '/api/status');
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'Service de test indisponible' });
});

test('rejette les adresses autorisées publiques ou les jokers', () => {
  for (const address of ['0.0.0.0', '8.8.8.8', '10.0.0.0/24', '::', undefined]) {
    assert.throws(() => createPublicRelay(address));
  }
});

const productId = '0c6d9d7a-1ec3-4a86-b99c-8fe248b81947';

test('autorise uniquement les lectures de catalogue et transmet les paramètres validés', async (t) => {
  const paths = [];
  const relay = await listen(t, '127.0.0.1', async (path) => {
    paths.push(path);
    return { data: [] };
  });
  const verified = [
    '/api/products',
    '/api/categories',
    '/api/products/brands',
    '/api/products/' + productId,
    '/api/reviews/' + productId,
    '/api/products?q=%C3%89cran&brand=LG&category=Moniteurs&minPrice=10.25&maxPrice=25&limit=12&cursor=' + productId,
  ];
  for (const path of verified) {
    const response = await fetch(relay + path, { headers: { Authorization: 'Bearer exemple-de-test' } });
    assert.equal(response.status, 200, path);
    assert.deepEqual(await response.json(), { data: [] });
  }
  assert.deepEqual(paths, verified);
});

test('rejette les filtres incorrects, inconnus ou répétés avant Spring', async (t) => {
  let calls = 0;
  const relay = await listen(t, '127.0.0.1', async () => {
    calls++;
    return {};
  });
  const queryStrings = [
    'q=',
    'q=' + 'a'.repeat(51),
    'q=%C3',
    'q=%0A',
    'q=%3Cbonjour%3E',
    'q=Moniteur&q=Clavier',
    'sort=price',
    'brand=%2F',
    'minPrice=-2',
    'minPrice=3&maxPrice=2',
    'minPrice=2.123',
    'maxPrice=1000001',
    'limit=0',
    'limit=51',
    'cursor=invalide',
  ];
  for (const query of queryStrings) {
    const response = await fetch(relay + '/api/products?' + query);
    assert.equal(response.status, 400, query);
    await response.text();
  }
  assert.equal(calls, 0);
});

test('protège les routes privées, les identifiants et les méthodes du catalogue', async (t) => {
  let calls = 0;
  const relay = await listen(t, '127.0.0.1', async () => {
    calls++;
    return {};
  });
  for (const path of [
    '/api/auth/login',
    '/api/users/profile',
    '/api/admin/products',
    '/api/cart',
    '/api/products/invalide',
    '/api/reviews/' + productId + '/mine',
    '/api/products/' + productId + '?limit=3',
    '/api/categories?limit=3',
  ]) {
    const response = await fetch(relay + path);
    assert.equal(response.status, 404, path);
    await response.text();
  }
  for (const method of ['POST', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
    const response = await fetch(relay + '/api/reviews/' + productId, { method });
    assert.equal(response.status, 405, method);
    await response.text();
  }
  assert.equal(calls, 0);
});
