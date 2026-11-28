'use strict';

const { createHash } = require('node:crypto');
const { createBridge, BridgeError } = require('../functions/bridge-core.cjs');
let service;

function readServerConfig(env = process.env) {
  const projectId = env.FIREBASE_PROJECT_ID || 'wayfarer-2223';
  let credential;
  try {
    if (env.FIREBASE_SERVICE_ACCOUNT_JSON) credential = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    else credential = { project_id: projectId, client_email: env.FIREBASE_CLIENT_EMAIL, private_key: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n') };
    if (credential.project_id !== projectId || typeof credential.client_email !== 'string' || !credential.client_email.endsWith('.gserviceaccount.com') ||
        typeof credential.private_key !== 'string' || !credential.private_key.startsWith('-----BEGIN PRIVATE KEY-----')) throw Error();
  } catch {
    const error = Error('Server authentication configuration is unavailable.'); error.code = 'AUTH_CONFIG_MISSING'; throw error;
  }
  const allowedUids = (env.CLOUD_ALLOWED_UIDS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (!allowedUids.length || allowedUids.includes('*')) {
    const error = Error('Preview accounts are not configured.'); error.code = 'AUTH_CONFIG_MISSING'; throw error;
  }
  return { projectId, credential, allowedUids };
}

function getFirebaseService() {
  if (service) return service;
  const config = readServerConfig();
  const { initializeApp, getApps, cert } = require('firebase-admin/app');
  const { initializeFirestore, Timestamp } = require('firebase-admin/firestore');
  const { getAuth } = require('firebase-admin/auth');
  const app = getApps().find(app => app.name === 'wayfarer-vercel') || initializeApp({ projectId: config.projectId, credential: cert(config.credential) }, 'wayfarer-vercel');
  // Short-lived serverless requests use HTTPS rather than opening a gRPC channel.
  const db = initializeFirestore(app, { preferRest: true }), auth = getAuth(app);
  const store = {
    async create(id, record) { await db.collection('desktopAuthRequests').doc(id).create({ ...record, deleteAfter: Timestamp.fromMillis(record.expiresAt) }); },
    async mutate(id, change) {
      const reference = db.collection('desktopAuthRequests').doc(id);
      return db.runTransaction(async transaction => {
        const saved = await transaction.get(reference);
        const result = change(saved.exists ? saved.data() : null);
        if (result.next) transaction.set(reference, result.next);
        return result.value;
      });
    }
  };
  const bridge = createBridge({ store, verifyToken: token => auth.verifyIdToken(token, true), mintToken: uid => auth.createCustomToken(uid), allowedUids: config.allowedUids });
  async function rateLimit(req, operation) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
    const bucket = Math.floor(Date.now() / 600000);
    const key = createHash('sha256').update(ip + ':' + bucket + ':' + operation).digest('hex');
    const reference = db.collection('desktopAuthRateLimits').doc(key);
    await db.runTransaction(async transaction => {
      const saved = await transaction.get(reference), count = saved.exists ? saved.data().count : 0;
      if (count >= 30) throw new BridgeError(429, 'Too many sign-in attempts. Try again shortly.');
      transaction.set(reference, { count: count + 1, deleteAfter: Timestamp.fromMillis((bucket + 2) * 600000) });
    });
  }
  service = { bridge, rateLimit }; return service;
}
module.exports = { readServerConfig, getFirebaseService };
