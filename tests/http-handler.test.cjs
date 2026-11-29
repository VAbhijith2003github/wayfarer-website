const test = require('node:test');
const assert = require('node:assert/strict');
const { createHttpHandler } = require('../src/server/http-handler.cjs');
const { readServerConfig } = require('../src/server/firebase-service.cjs');
const { BridgeError } = require('../src/auth/bridge-core.cjs');
function response() {
  return { statusCode: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; }, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; }, end() { return this; } };
}
const request = overrides => ({ method: 'POST', headers: { origin: 'https://wayfarer-website.vercel.app', 'content-type': 'application/json' }, body: { fixture: true, challenge: 'a'.repeat(43), state: 'b'.repeat(32), requestId: 'c'.repeat(64), code: 'd'.repeat(64), verifier: 'e'.repeat(43) }, ...overrides });
function setup(operation = 'begin') {
  let calls = 0, limited = 0;
  const service = { rateLimit: async () => { limited++; }, bridge: { [operation]: async (body, token) => ({ received: body.fixture, bearer: token || null }) } };
  const handler = createHttpHandler({ operation, getService: () => { calls++; return service; }, logError: () => {} });
  return { handler, service, calls: () => calls, limited: () => limited };
}
test('Vercel-origin POST reaches the correct operation and carries no-store headers', async () => {
  const s = setup(), res = response(); await s.handler(request(), res);
  assert.equal(res.statusCode, 200); assert.equal(res.body.received, true); assert.equal(s.limited(), 1);
  assert.equal(res.headers['Cache-Control'], 'no-store'); assert.equal(res.headers['Access-Control-Allow-Origin'], 'https://wayfarer-website.vercel.app');
});
test('unexpected browser origins are denied before accessing Firebase', async () => {
  const s = setup(), res = response(); await s.handler(request({ headers: { origin: 'https://attacker.example', 'content-type': 'application/json' } }), res);
  assert.equal(res.statusCode, 403); assert.equal(s.calls(), 0);
});
test('preflight and unsupported methods never initialize server credentials', async () => {
  const s = setup();
  for (const [method, status] of [['OPTIONS', 204], ['GET', 405], ['DELETE', 405]]) {
    const res = response(); await s.handler(request({ method }), res); assert.equal(res.statusCode, status);
  }
  assert.equal(s.calls(), 0);
});
test('malformed, array, and oversized JSON bodies are rejected', async () => {
  const s = setup();
  for (const body of ['{broken', [], null, { value: 'x'.repeat(9000) }]) {
    const res = response(); await s.handler(request({ body }), res); assert.equal(res.statusCode, 400);
  }
  assert.equal(s.calls(), 0);
});
test('desktop requests without an Origin are accepted and bearer tokens reach complete', async () => {
  const s = setup('complete'), res = response();
  await s.handler(request({ headers: { 'content-type': 'application/json', authorization: 'Bearer fixture-id-token' } }), res);
  assert.equal(res.statusCode, 200); assert.equal(res.body.bearer, 'fixture-id-token');
});
test('policy and rate-limit failures keep their safe status; internal errors reveal no credentials', async () => {
  const s = setup();
  s.service.rateLimit = async () => { throw new BridgeError(429, 'Too many attempts.'); };
  const limited = response(); await s.handler(request(), limited); assert.equal(limited.statusCode, 429);
  s.service.rateLimit = async () => {};
  s.service.bridge.begin = async () => { throw Error('sensitive-service-account-data'); };
  const failed = response(); await s.handler(request(), failed); assert.equal(failed.statusCode, 503); assert.ok(!JSON.stringify(failed.body).includes('sensitive'));
});
test('missing configuration fails closed, but a valid handler module loads without secrets', async () => {
  const handler = createHttpHandler({ operation: 'begin', getService: () => readServerConfig({}) });
  const res = response(); await handler(request(), res); assert.equal(res.statusCode, 503); assert.match(res.body.error, /not configured/);
  for (const operation of ['begin', 'complete', 'exchange']) assert.equal(typeof require('../api/auth/' + operation + '.js'), 'function');
});
test('server configuration rejects wrong-project credentials and wildcard or empty allowlists', () => {
  const credential = { project_id: 'wayfarer-11-2026', client_email: 'fixture@fixture.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----' };
  const env = { FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(credential), CLOUD_ALLOWED_UIDS: 'test-user' };
  assert.deepEqual(readServerConfig(env).allowedUids, ['test-user']);
  for (const override of [{ CLOUD_ALLOWED_UIDS: '' }, { CLOUD_ALLOWED_UIDS: '*' }, { FIREBASE_PROJECT_ID: 'different-project' }, { FIREBASE_SERVICE_ACCOUNT_JSON: 'broken' }]) {
    assert.throws(() => readServerConfig({ ...env, ...override }), error => error.code === 'AUTH_CONFIG_MISSING');
  }
});
test('runtime diagnostics identify the stage without logging raw error messages or secrets', async () => {
  const logs = [];
  const handler = createHttpHandler({ operation: 'begin', getService: () => { const error = Error('sensitive-private-key-data'); error.code = 'MODULE_NOT_FOUND'; throw error; }, logError: entry => logs.push(entry) });
  const res = response(); await handler(request(), res);
  assert.equal(res.body.code, 'AUTH_RUNTIME_DEPENDENCY_MISSING');
  assert.equal(logs[0].stage, 'initialize');
  assert.ok(!JSON.stringify([logs, res.body]).includes('sensitive-private-key-data'));
});

test('wrapped Firestore import failures expose only a controlled cause identifier', () => {
  const { diagnosticCode } = require('../src/server/http-handler.cjs');
  assert.equal(diagnosticCode({ code: 'firestore/missing-dependencies', cause: { code: 'ENOENT', message: 'private-data' } }, 'initialize'), 'AUTH_FIRESTORE_IMPORT_MISSING_FILE');
  assert.equal(diagnosticCode({ code: 'firestore/missing-dependencies', cause: { code: 'private-data' } }, 'initialize'), 'AUTH_FIRESTORE_IMPORT_FAILED');
});
