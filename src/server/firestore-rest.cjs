'use strict';

// Auth storage uses explicit, bounded HTTP calls. The server SDK's automatic
// RESOURCE_EXHAUSTED retries previously outlived the hosting request deadline.
function createFirestoreRest({ projectId, credential, request = fetch, now = Date.now }) {
  const context = new (require('node:async_hooks').AsyncLocalStorage)();
  const root = 'projects/' + projectId + '/databases/(default)/documents';
  let blockedDay = null;
  const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now());
  const fields = value => Object.fromEntries(Object.entries(value).map(([key, value]) => [key,
    key === 'deleteAfter' ? { timestampValue: new Date(value).toISOString() } : typeof value === 'number' ? { integerValue: String(value) } : { stringValue: value }]));
  const decode = document => document && Object.fromEntries(Object.entries(document.fields || {}).map(([key, value]) => [key,
    value.timestampValue ? Date.parse(value.timestampValue) : value.integerValue !== undefined ? Number(value.integerValue) : value.stringValue]));
  async function call(suffix, options = {}) {
    const signal = context.getStore() ?? AbortSignal.timeout(7000);
    signal.throwIfAborted();
    if (blockedDay === day()) throw Object.assign(Error('Authentication storage quota is paused.'), { code: 8 });
    const token = await credential.getAccessToken();
    signal.throwIfAborted();
    if (blockedDay === day()) throw Object.assign(Error('Authentication storage quota is paused.'), { code: 8 });
    const response = await request('https://firestore.googleapis.com/v1/' + root + suffix, {
      ...options, headers: { Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json' },
      redirect: 'error', signal
    });
    if (response.status === 429) { blockedDay = day(); throw Object.assign(Error('Authentication storage quota exceeded.'), { code: 8 }); }
    const document = await response.json();
    const status = response.status === 400 && document.error?.status === 'FAILED_PRECONDITION' ? 412 : response.status;
    if (![200, 404, 409, 412].includes(status)) throw Object.assign(Error('Authentication storage unavailable.'), { code: response.status === 403 ? 7 : 'AUTH_STORAGE' });
    return { status, document };
  }
  return {
    run: operation => context.run(AbortSignal.timeout(9000), operation),
    async create(collection, id, record) {
      const result = await call('/' + collection + '?documentId=' + id, { method: 'POST', body: JSON.stringify({ fields: fields(record) }) });
      if (result.status !== 200) throw Error('Authentication request could not be created.');
    },
    async mutate(collection, id, change) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const saved = await call('/' + collection + '/' + id);
        if (![200, 404].includes(saved.status)) throw Error('Authentication record could not be read.');
        const result = change(saved.status === 200 ? decode(saved.document) : null);
        if (!result.next) return result.value;
        const committed = await call(':commit', { method: 'POST', body: JSON.stringify({ writes: [{
          update: { name: root + '/' + collection + '/' + id, fields: fields(result.next) },
          currentDocument: saved.status === 200 ? { updateTime: saved.document.updateTime } : { exists: false }
        }] }) });
        if (committed.status === 200) return result.value;
        if (![409, 412].includes(committed.status)) throw Error('Authentication record could not be saved.');
      }
      throw Error('Authentication request changed. Start a new request.');
    }
  };
}
module.exports = { createFirestoreRest };
