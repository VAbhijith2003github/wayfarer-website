'use strict';

const { createHash } = require('node:crypto');
const { createBridge, BridgeError } = require('../auth/bridge-core.cjs');
let service;

function readServerConfig(env = process.env, useDefaultCredentials = false) {
  const projectId = env.FIREBASE_PROJECT_ID || 'wayfarer-11-2026';
  if (projectId !== 'wayfarer-11-2026') throw Object.assign(Error('Firebase project setup must be updated.'), { code: 'AUTH_CONFIG_MISSING' });
  let credential;
  try {
    if (useDefaultCredentials) credential = null;
    else if (env.FIREBASE_SERVICE_ACCOUNT_JSON) credential = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    else credential = { project_id: projectId, client_email: env.FIREBASE_CLIENT_EMAIL, private_key: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') };
    if (!useDefaultCredentials && (credential.project_id !== projectId || typeof credential.client_email !== 'string' || !credential.client_email.endsWith('.gserviceaccount.com') ||
        typeof credential.private_key !== 'string' || !credential.private_key.startsWith('-----BEGIN PRIVATE KEY-----'))) throw Error();
  } catch {
    const error = Error('Server authentication configuration is unavailable.'); error.code = 'AUTH_CONFIG_MISSING'; throw error;
  }
  const allowedUids = (env.CLOUD_ALLOWED_UIDS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (!allowedUids.length || allowedUids.includes('*')) {
    const error = Error('Preview accounts are not configured.'); error.code = 'AUTH_CONFIG_MISSING'; throw error;
  }
  return { projectId, credential, allowedUids };
}

function getFirebaseService({ useDefaultCredentials = false } = {}) {
  if (service) return service;
  const config = readServerConfig(process.env, useDefaultCredentials);
  const { initializeApp, getApps, cert, applicationDefault } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const app = getApps().find(app => app.name === 'wayfarer-vercel') || initializeApp({ projectId: config.projectId, credential: useDefaultCredentials ? applicationDefault() : cert(config.credential) }, 'wayfarer-vercel');
  const auth = getAuth(app);
  const db = require('./firestore-rest.cjs').createFirestoreRest({ projectId: config.projectId, credential: app.options.credential });
  const store = {
    create: (id, record) => db.create('desktopAuthRequests', id, { ...record, deleteAfter: record.expiresAt }),
    mutate: (id, change) => db.mutate('desktopAuthRequests', id, change)
  };
  const bridge = createBridge({ store, verifyToken: token => auth.verifyIdToken(token, true), mintToken: uid => auth.createCustomToken(uid), allowedUids: config.allowedUids });
  async function rateLimit(req, operation) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
    const bucket = Math.floor(Date.now() / 600000);
    const key = createHash('sha256').update(ip + ':' + bucket + ':' + operation).digest('hex');
    // A shared daily cap bounds successful auth flows across server instances.
    // Rejected requests may still read this counter; hosting-level abuse limits
    // remain necessary for a public deployment.
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(Date.now());
    await db.mutate('desktopAuthDailyLimits', createHash('sha256').update(day).digest('hex'), saved => {
      const count = saved?.count || 0;
      if (count >= 1000) throw new BridgeError(429, 'Daily sign-in allowance reached. Try again tomorrow.');
      return { next: { count: count + 1, deleteAfter: Date.now() + 172800000 }, value: null };
    });
    await db.mutate('desktopAuthRateLimits', key, saved => {
      const count = saved?.count || 0;
      if (count >= 30) throw new BridgeError(429, 'Too many sign-in attempts. Try again shortly.');
      return { next: { count: count + 1, deleteAfter: (bucket + 2) * 600000 }, value: null };
    });
  }
  service = { bridge, rateLimit, run: db.run }; return service;
}
module.exports = { readServerConfig, getFirebaseService };
