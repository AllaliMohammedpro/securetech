import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { test } from 'node:test';
import { createStatusRelay } from './status-relay.mjs';

const expectedStatus = { application: 'SecureTech', status: 'UP' };

async function listen(t, allowedIP = '127.0.0.1', backend = async () => expectedStatus) {
  const relay = createStatusRelay(allowedIP, backend);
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
  for (const path of ['/', '/api/products', '/api/admin/users', '/actuator/health', '/api/status?x=1', '/api/status/']) {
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
    assert.throws(() => createStatusRelay(address));
  }
});
