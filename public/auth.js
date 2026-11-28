import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, sendPasswordResetEmail, setPersistence, inMemoryPersistence, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { firebaseConfig, handoffBase } from './config.js';
const $=selector=>document.querySelector(selector);
const status=$('#status'),form=$('#email-form');
const query=new URL(location.href).searchParams;
const requestId=query.get('request'),state=query.get('state');
let busy=false;
const desktop=Boolean(requestId||state);
const validDesktop=!desktop||(/^[a-f0-9]{64}$/.test(requestId??'')&&/^[A-Za-z0-9_-]{32,128}$/.test(state??''));
const auth=getAuth(initializeApp(firebaseConfig));
await setPersistence(auth,inMemoryPersistence);
function setBusy(value){busy=value;if(value)document.body.dataset.authState='busy';else if(document.body.dataset.authState==='busy')document.body.dataset.authState='ready';$('#google').disabled=value||!validDesktop;$('#email-submit').disabled=value||!validDesktop;$('#forgot').disabled=value;}
async function finish(user){
  if(desktop){
    status.textContent='Sign-in verified. Preparing the return to Wayfarer…';
    const token=await user.getIdToken();
    const response=await fetch(handoffBase+'/complete',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({requestId,state}),cache:'no-store'});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(result.error||'Could not connect to the desktop sign-in service. Start a new sign-in from Wayfarer.');
    if(!['wayfarer','wayfarer-test'].includes(result.scheme)||!/^[a-f0-9]{64}$/.test(result.code))throw Error('The sign-in service returned an invalid handoff.');
    const url=new URL(result.scheme+'://auth/complete');url.searchParams.set('request',requestId);url.searchParams.set('state',state);url.searchParams.set('code',result.code);
    $('#open-app').href=url.href;$('#open-app').hidden=false;
    $('#success-title').textContent='Your workspace awaits.';
    $('#success-copy').textContent='You’re signed in. Open Wayfarer to continue on your desktop.';
    $('#return-help').hidden=false;
    status.textContent='Ready to return to Wayfarer.';
    await signOut(auth); // The desktop app establishes its own persistent session.
    $('#sign-out').hidden=true;
  }else{
    $('#success-copy').textContent='Signed in as '+(user.email||'your account')+'. To connect the desktop app, start sign-in from Wayfarer. Cloud access remains a private preview.';
    status.textContent='Browser sign-in successful. This page does not display your workspace data.';
  }
  $('.auth-card').setAttribute('aria-labelledby','success-title');$('#sign-in-controls').hidden=true;$('#auth-welcome').hidden=true;$('#auth-note').hidden=true;$('#auth-success').classList.add('visible');document.body.dataset.authState='success';
  $('#auth-context').textContent=desktop?'You can close this tab after returning to the app.':'Your account is ready.';
}
function showError(error){
  document.body.dataset.authState='error';
  const messages={'auth/popup-closed-by-user':'Sign-in was cancelled. You can try again.','auth/popup-blocked':'Your browser blocked the sign-in window. Allow popups for this site and try again.','auth/unauthorized-domain':'This website domain still needs to be authorized in Firebase Authentication.','auth/invalid-credential':'Sign-in failed. Check your email and password.','auth/too-many-requests':'Too many attempts. Wait a little before trying again.','auth/network-request-failed':'Could not connect. Check your connection and try again.'};
  status.textContent=messages[error.code]||(!error.code?error.message:'Could not sign in. Please try again.');
}
$('#google').addEventListener('click',async()=>{if(busy||!validDesktop)return;setBusy(true);status.textContent='Choose your Google account to continue.';try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const result=await signInWithPopup(auth,provider);await finish(result.user)}catch(error){showError(error);await signOut(auth).catch(()=>{})}finally{setBusy(false)}});
form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!validDesktop)return;setBusy(true);status.textContent='Signing in…';const password=form.elements.password.value;form.elements.password.value='';try{const result=await signInWithEmailAndPassword(auth,form.elements.email.value.trim(),password);await finish(result.user)}catch(error){showError(error);await signOut(auth).catch(()=>{})}finally{setBusy(false)}});
$('#forgot').addEventListener('click',async()=>{if(busy)return;const email=form.elements.email.value.trim();if(!email||!form.elements.email.checkValidity()){document.body.dataset.authState='notice';status.textContent='Enter your account email above first.';form.elements.email.focus();return}setBusy(true);status.textContent='Sending your reset link…';try{await sendPasswordResetEmail(auth,email);document.body.dataset.authState='notice';status.textContent='If an email/password account exists for this address, a reset link has been sent. Check your inbox and spam folder.'}catch(error){if(error.code==='auth/user-not-found'){document.body.dataset.authState='notice';status.textContent='If an email/password account exists for this address, a reset link has been sent. Check your inbox and spam folder.';}else showError(error)}finally{setBusy(false)}});
$('#sign-out').addEventListener('click',async()=>{await signOut(auth);$('.auth-card').setAttribute('aria-labelledby','auth-heading');$('#auth-success').classList.remove('visible');$('#sign-in-controls').hidden=false;$('#auth-welcome').hidden=false;$('#auth-note').hidden=false;document.body.dataset.authState='ready';status.textContent='Signed out.'});
setBusy(false);status.textContent=validDesktop?(desktop?'You’re signing in to the Wayfarer desktop app.':'Choose a sign-in method to continue.'):'This desktop sign-in link is invalid. Start a new sign-in from Wayfarer.';

document.body.dataset.authState=validDesktop?'ready':'error';
