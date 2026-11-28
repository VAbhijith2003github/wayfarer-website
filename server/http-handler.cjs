'use strict';

const { BridgeError } = require('../functions/bridge-core.cjs');
const productionOrigins = ['https://wayfarer-website.vercel.app', 'https://wayfarer-2223.web.app', 'https://wayfarer-2223.firebaseapp.com'];
const header = (request, name) => {
  const value = request.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

function createHttpHandler({ operation, getService, allowedOrigins = productionOrigins, allowLocal = false }) {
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
    try {
      const service = getService();
      await service.rateLimit(req, operation);
      const bearer = header(req, 'authorization')?.match(/^Bearer (.+)$/)?.[1];
      return res.status(200).json(await service.bridge[operation](body, bearer));
    } catch (error) {
      if (error instanceof BridgeError) return res.status(error.status).json({ error: error.message });
      if (error.code === 'AUTH_CONFIG_MISSING') return res.status(503).json({ error: 'Desktop sign-in is not configured yet. Please try again later.' });
      return res.status(503).json({ error: 'Could not finish sign-in. Please try again shortly or start a new request from Wayfarer.' });
    }
  };
}
module.exports = { createHttpHandler, productionOrigins, header };
