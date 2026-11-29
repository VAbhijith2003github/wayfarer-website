'use strict';

const { BridgeError } = require('../auth/bridge-core.cjs');
const { randomUUID } = require('node:crypto');
const { validateRequest, createTrafficGate } = require('./traffic-gate.cjs');
const trafficGate = createTrafficGate();
function diagnosticCode(error, stage) {
  const message = String(error.message || '');
  if (error.code === 'firestore/missing-dependencies') {
    const causeCodes = { MODULE_NOT_FOUND: 'MISSING_MODULE', ERR_MODULE_NOT_FOUND: 'MISSING_MODULE', ERR_REQUIRE_ESM: 'ESM', ERR_REQUIRE_ASYNC_MODULE: 'ASYNC_MODULE', ERR_PACKAGE_PATH_NOT_EXPORTED: 'PACKAGE_EXPORT', ENOENT: 'MISSING_FILE' };
    return 'AUTH_FIRESTORE_IMPORT_' + (causeCodes[error.cause?.code] || 'FAILED');
  }
  if (error.code === 'firestore/invalid-credential') return 'AUTH_FIRESTORE_CREDENTIAL_INVALID';
  const runtimeCodes = { ENOENT: 'AUTH_RUNTIME_FILE_MISSING', ERR_PACKAGE_PATH_NOT_EXPORTED: 'AUTH_RUNTIME_PACKAGE_EXPORT', ERR_REQUIRE_ESM: 'AUTH_RUNTIME_ESM', ERR_REQUIRE_ASYNC_MODULE: 'AUTH_RUNTIME_ASYNC_MODULE' };
  if (runtimeCodes[error.code]) return runtimeCodes[error.code];
  if (error.code === 'MODULE_NOT_FOUND' || error.code === 'ERR_MODULE_NOT_FOUND') return 'AUTH_RUNTIME_DEPENDENCY_MISSING';
  if (error.code === 'app/invalid-credential' || /private key|PEM|decoder routines/i.test(message)) return 'AUTH_PRIVATE_KEY_INVALID';
  if (/invalid_grant|invalid jwt|invalid signature/i.test(message)) return 'AUTH_SERVER_CREDENTIAL_REJECTED';
  if (error.code === 7 || /permission.denied/i.test(message)) return 'AUTH_DATABASE_PERMISSION_DENIED';
  if (error.code === 8 || /resource.exhausted|quota/i.test(message)) return 'AUTH_QUOTA_EXCEEDED';
  return stage === 'initialize' ? 'AUTH_INITIALIZATION_FAILED' : stage === 'rate-limit' ? 'AUTH_STORAGE_FAILED' : 'AUTH_OPERATION_FAILED';
}
const productionOrigins = ['https://wayfarer-website.vercel.app', 'https://wayfarer-11-2026.web.app', 'https://wayfarer-11-2026.firebaseapp.com'];
const header = (request, name) => {
  const value = request.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

function createHttpHandler({ operation, getService, allowedOrigins = productionOrigins, allowLocal = false, logError = value => console.error(JSON.stringify(value)) }) {
  if (!['begin', 'complete', 'exchange'].includes(operation)) throw Error('Unknown authentication operation.');
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const origin = header(req, 'origin');
    const local = allowLocal && /^http:\/\/localhost:\d+$/.test(origin || '');
    if (origin && !allowedOrigins.includes(origin) && !local) return res.status(403).json({ error: 'This website origin is not allowed.' });
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    res.setHeader('Allow', 'POST, OPTIONS');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
    if (!/^application\/json(?:\s*;|$)/i.test(header(req, 'content-type') || '') || Number(header(req, 'content-length') || 0) > 8192) {
      return res.status(400).json({ error: 'Invalid request body.' });
    }
    let body = req.body;
    try {
      if (typeof body === 'string') {
        if (Buffer.byteLength(body) > 8192) throw Error();
        body = JSON.parse(body);
      }
      if (!body || typeof body !== 'object' || Array.isArray(body) || Buffer.byteLength(JSON.stringify(body)) > 8192) throw Error();
    } catch { return res.status(400).json({ error: 'Invalid request body.' }); }
    let stage = 'initialize';
    try {
      const bearer = header(req, 'authorization')?.match(/^Bearer (.+)$/)?.[1];
      validateRequest(operation, body, bearer);
      trafficGate(req, operation);
      const service = getService();
      const execute = async () => {
        stage = 'rate-limit';
        await service.rateLimit(req, operation);
        stage = operation;
        return service.bridge[operation](body, bearer);
      };
      return res.status(200).json(await (service.run ? service.run(execute) : execute()));
    } catch (error) {
      if (error instanceof BridgeError) return res.status(error.status).json({ error: error.message });
      if (error.code === 'AUTH_CONFIG_MISSING') return res.status(503).json({ error: 'Desktop sign-in is not configured yet. Please try again later.' });
      const code = diagnosticCode(error, stage), reference = randomUUID();
      // Only controlled identifiers are logged: never error objects, messages,
      // request bodies, tokens, environment values, or service-account details.
      logError({ event: 'wayfarer_auth_error', operation, stage, code, reference });
      return res.status(503).json({ error: 'Could not finish sign-in. Please try again shortly or start a new request from Wayfarer.', code, reference });
    }
  };
}
module.exports = { createHttpHandler, productionOrigins, header, diagnosticCode };
