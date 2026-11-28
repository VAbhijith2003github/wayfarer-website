'use strict';
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto');
class BridgeError extends Error{constructor(status,message){super(message);this.status=status}}
const hash=value=>createHash('sha256').update(value).digest('base64url');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const text=(value,pattern)=>typeof value==='string'&&pattern.test(value);
const requestId=value=>text(value,/^[a-f0-9]{64}$/);
function createBridge({store,verifyToken,mintToken,allowedUids=[],now=Date.now,random=()=>randomBytes(32).toString('hex')}){
 const live=record=>{if(!record||record.expiresAt<=now())throw new BridgeError(410,'This sign-in request expired. Start again from Wayfarer.');};
 return{
  async begin({challenge,state,scheme='wayfarer'}={}){
   if(!['wayfarer','wayfarer-test'].includes(scheme)||!text(challenge,/^[A-Za-z0-9_-]{43}$/)||!text(state,/^[A-Za-z0-9_-]{32,128}$/))throw new BridgeError(400,'Invalid sign-in request.');
   const id=random(),expiresAt=now()+5*60*1000;
   await store.create(id,{challenge,state,scheme,expiresAt,status:'pending',createdAt:now()});return{requestId:id,expiresAt};
  },
  async complete({requestId:id,state}={},token){
   if(!requestId(id)||typeof state!=='string'||typeof token!=='string'||!token)throw new BridgeError(400,'Invalid sign-in request.');
   let user;try{user=await verifyToken(token)}catch{throw new BridgeError(401,'Please sign in again.');}
   if(!allowedUids.includes(user.uid))throw new BridgeError(403,'Desktop cloud access is limited to the configured preview accounts.');
   const code=random();
   const scheme=await store.mutate(id,record=>{live(record);if(!same(state,record.state))throw new BridgeError(400,'This sign-in request does not match.');
    if(record.status!=='pending')throw new BridgeError(409,'This sign-in request has already been used. Start again from Wayfarer.');
    return{next:{...record,status:'ready',uid:user.uid,codeHash:hash(code)},value:record.scheme};});return{code,scheme};
  },
  async exchange({requestId:id,state,code,verifier}={}){
   if(!requestId(id)||!text(verifier,/^[A-Za-z0-9._~-]{43,128}$/)||!text(code,/^[a-f0-9]{64}$/)||typeof state!=='string')throw new BridgeError(400,'Invalid sign-in handoff.');
   const uid=await store.mutate(id,record=>{live(record);
    if(record.status!=='ready'||!same(state,record.state)||!same(hash(code),record.codeHash)||!same(hash(verifier),record.challenge))throw new BridgeError(401,'This sign-in handoff is invalid or already used.');
    return{next:{...record,status:'consumed',consumedAt:now()},value:record.uid};});
   return{customToken:await mintToken(uid)};
  }
 };
}
module.exports={createBridge,BridgeError,hash};
