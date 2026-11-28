const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function page({ failure = false, prepare = false, unavailable = false } = {}) {
  const elements = new Map();
  const html = fs.readFileSync(path.join(__dirname, '../public/sign-in.html'), 'utf8');
  for (const [, id] of html.matchAll(/id="([^"]+)"/g)) elements.set('#' + id, {
    hidden: false, disabled: false, textContent: '', handlers: {}, attributes: {},
    classList: { values: new Set(), add(value) { this.values.add(value); }, remove(value) { this.values.delete(value); } },
    setAttribute(name, value) { this.attributes[name] = value; }, addEventListener(name, handler) { this.handlers[name] = handler; }
  });
  elements.set('.auth-card', { attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } });
  elements.get('#email-form').elements = { email: { value: 'test@example.com', checkValidity: () => true, focus() {} }, password: { value: '' } };
  const body = { dataset: { authState: 'ready' } };
  const document = { body, querySelector: selector => { assert.ok(elements.has(selector), selector); return elements.get(selector); } };
  const source = fs.readFileSync(path.join(__dirname, '../public/assets/js/auth.js'), 'utf8').replace(/^import .*;\r?$/gm, '');
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const execute = new AsyncFunction('document', 'location', 'initializeApp', 'getAuth', 'GoogleAuthProvider',
    'signInWithPopup', 'signInWithEmailAndPassword', 'sendPasswordResetEmail', 'setPersistence', 'inMemoryPersistence',
    'signOut', 'firebaseConfig', 'handoffBase', 'fetch', source);
  const user = { email: 'test@example.com', getIdToken: async () => 'fixture-token' };
  let signedOut = 0, beginCalls = 0;
  const query = prepare ? 'challenge=' + 'd'.repeat(43) + '&scheme=wayfarer-test' : 'request=' + 'a'.repeat(64);
  await execute(document, { href: 'https://wayfarer.example/sign-in.html?' + query + '&state=' + 'b'.repeat(43) },
    () => ({}), () => ({}), class { setCustomParameters() {} }, async () => ({ user }), async () => ({ user }), async () => {},
    async () => {}, {}, async () => { signedOut++; }, {}, '/api/auth', async url => {
      if (url.endsWith('/begin')) { beginCalls++; return { ok: !unavailable, json: async () => unavailable
        ? { error: 'Service unavailable.' } : { requestId: 'a'.repeat(64), expiresAt: Date.now() + 300000 } }; }
      return { ok: !failure, json: async () => failure ? { error: 'Cloud quota reached.' } : { scheme: 'wayfarer-test', code: 'c'.repeat(64) } };
    });
  return { elements, body, signedOut: () => signedOut, beginCalls: () => beginCalls };
}

test('desktop confirmation replaces the form and exposes the one-time return action', async () => {
  const p = await page();
  await p.elements.get('#google').handlers.click();
  assert.equal(p.body.dataset.authState, 'success');
  assert.equal(p.elements.get('#sign-in-controls').hidden, true);
  assert.equal(p.elements.get('#auth-welcome').hidden, true);
  assert.equal(p.elements.get('#auth-note').hidden, true);
  assert.equal(p.elements.get('#auth-success').classList.values.has('visible'), true);
  assert.equal(p.elements.get('#open-app').hidden, false);
  assert.match(p.elements.get('#open-app').href, /^wayfarer-test:\/\/auth\/complete\?/);
  assert.equal(p.elements.get('#return-help').hidden, false);
  assert.equal(p.elements.get('#sign-out').hidden, true);
  assert.equal(p.signedOut(), 1);
});

test('failed handoff keeps the form usable and presents a visible error state', async () => {
  const p = await page({ failure: true });
  await p.elements.get('#google').handlers.click();
  assert.equal(p.body.dataset.authState, 'error');
  assert.match(p.elements.get('#status').textContent, /quota/);
  assert.equal(p.elements.get('#google').disabled, false);
  assert.equal(p.elements.get('#auth-success').classList.values.has('visible'), false);
});

test('password recovery instructions and confirmation remain visible after the request finishes', async () => {
  const p = await page();
  p.elements.get('#email-form').elements.email.value = '';
  await p.elements.get('#forgot').handlers.click();
  assert.equal(p.body.dataset.authState, 'notice');
  assert.match(p.elements.get('#status').textContent, /Enter your account email/);
  p.elements.get('#email-form').elements.email.value = 'test@example.com';
  await p.elements.get('#forgot').handlers.click();
  assert.equal(p.body.dataset.authState, 'notice');
  assert.match(p.elements.get('#status').textContent, /reset link has been sent/);
  assert.equal(p.elements.get('#forgot').disabled, false);
});

test('browser prepares a desktop request and keeps sign-in disabled when the service is unavailable', async () => {
  const ready = await page({ prepare: true });
  assert.equal(ready.beginCalls(), 1);
  assert.equal(ready.elements.get('#google').disabled, false);
  await ready.elements.get('#google').handlers.click();
  assert.equal(ready.body.dataset.authState, 'success');
  const unavailable = await page({ prepare: true, unavailable: true });
  assert.equal(unavailable.body.dataset.authState, 'error');
  assert.equal(unavailable.elements.get('#google').disabled, true);
  assert.equal(unavailable.elements.get('#retry-connection').hidden, false);
  assert.match(unavailable.elements.get('#status').textContent, /unavailable/);
});
