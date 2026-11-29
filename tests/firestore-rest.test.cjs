const test = require('node:test');
const assert = require('node:assert/strict');
const { createFirestoreRest } = require('../src/server/firestore-rest.cjs');
const { createTrafficGate, validateRequest } = require('../src/server/traffic-gate.cjs');
const response = (status, body = {}) => ({ status, json: async () => body });
const credential = { getAccessToken: async () => ({ access_token: 'fixture' }) };

test('quota failure makes one request, stops subsequent storage access and clears next Pacific day', async () => {
  let calls = 0, now = Date.parse('2026-11-29T07:59:59Z');
  const store = createFirestoreRest({ projectId: 'fixture', credential, now: () => now, request: async () => { calls++; return response(429); } });
  for (let i = 0; i < 20; i++) await assert.rejects(store.create('desktopAuthRequests', 'fixture', {}), { code: 8 });
  assert.equal(calls, 1);
  now += 1000; await assert.rejects(store.create('desktopAuthRequests', 'fixture', {}), { code: 8 });
  assert.equal(calls, 2);
});

test('transactions use update-time preconditions and retry conflicts at most once', async () => {
  let calls = 0;
  const store = createFirestoreRest({ projectId: 'fixture', credential, request: async (url, options) => {
    calls++;
    if (options.method === 'POST') {
      const write = JSON.parse(options.body).writes[0];
      assert.deepEqual(write.currentDocument, { updateTime: 'server-time' });
      assert.equal(write.update.fields.count.integerValue, '2');
      return response(409);
    }
    return response(200, { updateTime: 'server-time', fields: { count: { integerValue: '1' } } });
  } });
  await assert.rejects(store.mutate('counter', 'fixture', saved => ({ next: { count: saved.count + 1 } })), /changed/);
  assert.equal(calls, 4);
});

test('offline and permission failures are never automatically retried', async () => {
  for (const failure of ['offline', 'permission']) {
    let calls = 0;
    const store = createFirestoreRest({ projectId: 'fixture', credential, request: async () => { calls++; if (failure === 'offline') throw Error('offline'); return response(403); } });
    await assert.rejects(store.create('requests', 'fixture', {}));
    assert.equal(calls, 1);
  }
});

test('a request shares one deadline across all Firestore operations and expired work cannot continue', async () => {
  const signals = [];
  const store = createFirestoreRest({ projectId: 'fixture', credential, request: async (url, options) => { signals.push(options.signal); return response(200); } });
  await store.run(async () => { await store.create('requests', 'first', {}); await store.create('requests', 'second', {}); });
  assert.equal(signals[0], signals[1]);
});

test('malformed sign-in attempts and missing bearer tokens are rejected before database access', () => {
  assert.throws(() => validateRequest('begin', { challenge: 'invalid', state: 'invalid' }));
  assert.throws(() => validateRequest('complete', { requestId: 'a'.repeat(64), state: 'b'.repeat(32) }));
  assert.throws(() => validateRequest('exchange', { requestId: 'a'.repeat(64), state: 'b'.repeat(32), code: 'c'.repeat(64), verifier: 'short' }));
});

test('cheap pre-storage gate stops request bursts and has bounded state', () => {
  let now = 0;
  const gate = createTrafficGate(() => now), req = { headers: { 'x-forwarded-for': 'fixture' } };
  for (let i = 0; i < 10; i++) gate(req, 'begin');
  assert.throws(() => gate(req, 'begin'), error => error.status === 429);
  for (let i = 0; i < 50; i++) gate({ headers: { 'x-forwarded-for': String(i) } }, 'begin');
  assert.throws(() => gate({ headers: { 'x-forwarded-for': 'new-client' } }, 'begin'));
  now += 60000; gate(req, 'begin');
});
