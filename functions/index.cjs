'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { createHttpHandler } = require('./lib/server/http-handler.cjs');
const { getFirebaseService } = require('./lib/server/firebase-service.cjs');
const handlers = new Map(['begin', 'complete', 'exchange'].map(operation => [operation, createHttpHandler({
  operation, getService: () => getFirebaseService({ useDefaultCredentials: true }),
  allowLocal: process.env.FUNCTIONS_EMULATOR === 'true'
})]));
exports.authBridge = onRequest({ region: 'us-central1', maxInstances: 3, timeoutSeconds: 30, memory: '256MiB' }, (req, res) => {
  const operation = req.path.split('/').filter(Boolean).at(-1);
  const handler = handlers.get(operation);
  return handler ? handler(req, res) : res.status(404).json({ error: 'Not found.' });
});
