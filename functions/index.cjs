'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,Timestamp}=require('firebase-admin/firestore');
const {createHash}=require('node:crypto');
const {createBridge,BridgeError}=require('./lib/bridge-core.cjs');
initializeApp();
const db=getFirestore(),auth=getAuth();
const store={
 async create(id,record){await db.collection('desktopAuthRequests').doc(id).create({...record,deleteAfter:Timestamp.fromMillis(record.expiresAt)});},
 async mutate(id,change){const ref=db.collection('desktopAuthRequests').doc(id);return db.runTransaction(async tx=>{
  const snapshot=await tx.get(ref);const result=change(snapshot.exists?snapshot.data():null);if(result.next)tx.set(ref,result.next);return result.value;});}
};
const allowedUids=(process.env.CLOUD_ALLOWED_UIDS||'').split(',').map(v=>v.trim()).filter(Boolean);
const bridge=createBridge({store,verifyToken:token=>auth.verifyIdToken(token,true),mintToken:uid=>auth.createCustomToken(uid),allowedUids});
const allowedOrigins=(process.env.AUTH_ALLOWED_ORIGINS||'https://wayfarer-2223.web.app,https://wayfarer-2223.firebaseapp.com').split(',');
async function rateLimit(req,operation){
 const bucket=Math.floor(Date.now()/600000),key=createHash('sha256').update(String(req.ip)+':'+bucket+':'+operation).digest('hex');
 const ref=db.collection('desktopAuthRateLimits').doc(key);
 await db.runTransaction(async tx=>{const snapshot=await tx.get(ref);const count=snapshot.exists?snapshot.data().count:0;if(count>=30)throw new BridgeError(429,'Too many sign-in attempts. Try again shortly.');
  tx.set(ref,{count:count+1,deleteAfter:Timestamp.fromMillis((bucket+2)*600000)});});
}
exports.authBridge=onRequest({region:'us-central1',maxInstances:3,timeoutSeconds:30,memory:'256MiB'},async(req,res)=>{
 res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');
 const origin=req.get('Origin');const local=process.env.FUNCTIONS_EMULATOR==='true'&&/^http:\/\/localhost:\d+$/.test(origin||'');
 if(origin&&!allowedOrigins.includes(origin)&&!local){res.status(403).json({error:'This website origin is not allowed.'});return;}
 if(origin){res.set('Access-Control-Allow-Origin',origin);res.set('Vary','Origin');res.set('Access-Control-Allow-Headers','Content-Type, Authorization');res.set('Access-Control-Allow-Methods','POST, OPTIONS');}
 if(req.method==='OPTIONS'){res.status(204).end();return;}
 if(req.method!=='POST'){res.status(405).json({error:'Use POST.'});return;}
 if(!req.is('application/json')||Number(req.get('content-length')||0)>8192||JSON.stringify(req.body??{}).length>8192){res.status(400).json({error:'Invalid request body.'});return;}
 const operation=req.path.split('/').filter(Boolean).at(-1);
 try{
  if(!['begin','complete','exchange'].includes(operation))throw new BridgeError(404,'Not found.');
  await rateLimit(req,operation);
  const bearer=req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  const result=await bridge[operation](req.body,bearer);res.status(200).json(result);
 }catch(error){res.status(error.status||500).json({error:error.status?error.message:'Could not finish sign-in. Start a new request from Wayfarer.'});}
});
