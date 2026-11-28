'use strict';
const { createHttpHandler, productionOrigins } = require('./http-handler.cjs');
const { getFirebaseService } = require('./firebase-service.cjs');
function handlerFor(operation) {
  const origins = (process.env.AUTH_ALLOWED_ORIGINS || productionOrigins.join(',')).split(',').map(value => value.trim()).filter(Boolean);
  return createHttpHandler({ operation, getService: getFirebaseService, allowedOrigins: origins, allowLocal: process.env.VERCEL_DEV === '1' });
}
module.exports = { handlerFor };
