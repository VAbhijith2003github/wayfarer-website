'use strict';
const { BridgeError } = require('../auth/bridge-core.cjs');
function validateRequest(operation, body, bearer) {
  const matches = (key, pattern) => typeof body[key] === 'string' && pattern.test(body[key]);
  const state = matches('state', /^[A-Za-z0-9_-]{32,128}$/);
  const id = matches('requestId', /^[a-f0-9]{64}$/);
  const valid = operation === 'begin' ? state && matches('challenge', /^[A-Za-z0-9_-]{43}$/) && ['wayfarer', 'wayfarer-test'].includes(body.scheme ?? 'wayfarer')
    : operation === 'complete' ? state && id && typeof bearer === 'string' && bearer.length > 0 && bearer.length <= 8192
    : state && id && matches('code', /^[a-f0-9]{64}$/) && matches('verifier', /^[A-Za-z0-9._~-]{43,128}$/);
  if (!valid) throw new BridgeError(400, 'Invalid sign-in request. Start again from Wayfarer.');
}
function createTrafficGate(now = Date.now) {
  const clients = new Map(); let window = 0, count = 0;
  return (req, operation) => {
    const minute = Math.floor(now() / 60000);
    if (minute !== window) { clients.clear(); count = 0; window = minute; }
    const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
    const key = ip + ':' + operation;
    if (count >= 60 || (clients.get(key) || 0) >= 10) throw new BridgeError(429, 'Too many sign-in attempts. Wait a minute before retrying.');
    count++; clients.set(key, (clients.get(key) || 0) + 1);
  };
}
module.exports = { validateRequest, createTrafficGate };
