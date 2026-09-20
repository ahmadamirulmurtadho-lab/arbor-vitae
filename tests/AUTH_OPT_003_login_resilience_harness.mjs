import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const root=new URL('../',import.meta.url);
const read=(p)=>fs.readFileSync(new URL(p,root),'utf8');
const app=read('public/assets/app.js');
const index=read('public/index.html');
const invitePath=new URL('public/assets/invite-password.js',root);
const sha=(text)=>crypto.createHash('sha256').update(text).digest('hex');

// Static contract.
assert.match(app,/let loginAttemptPromise=null;/,'login must have a single-flight slot');
assert.match(app,/if\(loginAttemptPromise\)return;/,'parallel form submits must be ignored while login is in flight');
assert.match(app,/withOneTransientLoginRetry/,'bounded transient retry helper required');
assert.match(app,/for\(let attempt=0;attempt<2;attempt\+=1\)/,'retry must be bounded to two total attempts');
assert.match(app,/attempt>0\|\|classifyLoginAttemptError\(error\)!=="transient"/,'only transient errors may retry');
assert.match(app,/saveSession\(state\.session\);[\s\S]{0,500}state\.api\.getUser/,'password grant must be provisionally persisted before user verification');
assert.match(app,/error\.acmsPasswordGrantAccepted=true/,'verification errors must remember that password grant already succeeded');
assert.match(app,/passwordGrantAccepted&&kind==="transient"/,'transient post-grant verification failure must use preservation path');
assert.match(app,/Login diterima, tetapi verifikasi sesi sedang terganggu/,'post-grant transient message must not claim bad credentials');
assert.match(app,/Terlalu banyak percobaan login/,'rate-limit message required');
assert.match(app,/const email=el\("loginEmail"\)\.value\.trim\(\),password=el\("loginPassword"\)\.value;/,'email may be trimmed but password must remain byte-exact user input');
assert.doesNotMatch(app,/password=el\("loginPassword"\)\.value\.trim\(\)/,'password must never be trimmed or normalized');
assert.match(index,/app\.js\?[^"']*authcleanup=002/,'current app cache token includes AUTH-CLEANUP-002');
assert.equal(fs.existsSync(invitePath),false,'AUTH-CLEANUP-002 intentionally removes invite-password.js');
assert.doesNotMatch(index,/invite-password\.js|passwordSetupView|inviteExperience/,'invitation runtime must not remain in HTML');

// Evaluate the new pure/login helper block with controlled state/api stubs.
const start=app.indexOf('  let loginAttemptPromise=null;');
const end=app.indexOf('\n  function bindEvents(){',start);
assert.ok(start>0&&end>start,'login resilience helper block must be extractable');
const helperSource=app.slice(start,end);

function makeHelpers(api,initialState={session:null,user:null}){
  const saved=[];
  const state={api,session:initialState.session||null,user:initialState.user||null};
  const context=vm.createContext({
    state,
    saveSession:(session)=>saved.push(structuredClone(session)),
    isExplicitSessionRejection:(error)=>Number(error?.status||0)===401,
    safeErrorText:()=> 'Autentikasi gagal.',
    setTimeout,
    Promise,
    Number,String,Boolean,Object,Error,Array
  });
  vm.runInContext(`${helperSource}\nglobalThis.__authopt={classifyLoginAttemptError,withOneTransientLoginRetry,assertCompleteLoginSession,authenticateExistingAccount,loginFailureText};`,context);
  return {...context.__authopt,state,saved};
}

{
  const h=makeHelpers({});
  assert.equal(h.classifyLoginAttemptError({details:{error_code:'invalid_credentials'}}),'invalid_credentials');
  assert.equal(h.classifyLoginAttemptError({details:{error_code:'email_not_confirmed'}}),'email_not_confirmed');
  assert.equal(h.classifyLoginAttemptError({status:429}),'rate_limited');
  assert.equal(h.classifyLoginAttemptError({status:408}),'transient');
  assert.equal(h.classifyLoginAttemptError({status:503}),'transient');
  assert.equal(h.classifyLoginAttemptError({code:'ACMS_AUTH_NETWORK_TIMEOUT'}),'transient');
  assert.equal(h.classifyLoginAttemptError({code:'ACMS_AUTH_IDENTITY_MISMATCH'}),'identity_mismatch');
  assert.equal(h.classifyLoginAttemptError({status:401}),'session_rejected');
}

{
  let calls=0;
  const h=makeHelpers({});
  const value=await h.withOneTransientLoginRetry(async()=>{
    calls++;
    if(calls===1)throw Object.assign(new Error('temporary'),{status:503});
    return 'ok';
  });
  assert.equal(value,'ok');
  assert.equal(calls,2,'one transient failure must receive exactly one retry');
}


{
  let calls=0;
  const h=makeHelpers({});
  await assert.rejects(()=>h.withOneTransientLoginRetry(async()=>{
    calls++;
    throw Object.assign(new Error('still temporary'),{status:503});
  }));
  assert.equal(calls,2,'persistent transient failure must stop after exactly one retry');
}

{
  let calls=0;
  const h=makeHelpers({});
  await assert.rejects(()=>h.withOneTransientLoginRetry(async()=>{
    calls++;
    throw Object.assign(new Error('bad'),{details:{error_code:'invalid_credentials'}});
  }));
  assert.equal(calls,1,'invalid credentials must not retry');
}

{
  let calls=0;
  const h=makeHelpers({});
  await assert.rejects(()=>h.withOneTransientLoginRetry(async()=>{
    calls++;
    throw Object.assign(new Error('rate'),{status:429});
  }));
  assert.equal(calls,1,'rate limit must not retry automatically');
}

{
  let signInCalls=0,userCalls=0;
  const api={
    signIn:async()=>{signInCalls++;return {access_token:'a1',refresh_token:'r1',expires_at:9999999999,user:{id:'u1',email:'u@example.com'}};},
    getUser:async()=>{userCalls++;return {id:'u1',email:'u@example.com'};}
  };
  const h=makeHelpers(api);
  const session=await h.authenticateExistingAccount('u@example.com','secret');
  assert.equal(signInCalls,1);
  assert.equal(userCalls,1);
  assert.equal(session.user.id,'u1');
  assert.equal(h.saved.length,2,'provisional and verified sessions must both be persisted');
}

{
  let signInCalls=0;
  const api={
    signIn:async()=>{signInCalls++;if(signInCalls===1)throw Object.assign(new Error('temporary'),{status:503});return {access_token:'a1',refresh_token:'r1',expires_at:9999999999,user:{id:'u1'}};},
    getUser:async()=>({id:'u1'})
  };
  const h=makeHelpers(api);
  await h.authenticateExistingAccount('u@example.com','secret');
  assert.equal(signInCalls,2,'transient password-grant failure must retry once');
}

{
  let userCalls=0;
  const api={
    signIn:async()=>({access_token:'a1',refresh_token:'r1',expires_at:9999999999,user:{id:'u1'}}),
    getUser:async()=>{userCalls++;if(userCalls===1)throw Object.assign(new Error('temporary'),{code:'ACMS_AUTH_NETWORK_TIMEOUT'});return {id:'u1'};}
  };
  const h=makeHelpers(api);
  await h.authenticateExistingAccount('u@example.com','secret');
  assert.equal(userCalls,2,'transient /user verification failure must retry once without repeating password grant');
}

{
  let signInCalls=0,userCalls=0;
  const api={
    signIn:async()=>{signInCalls++;return {access_token:'a1',refresh_token:'r1',expires_at:9999999999,user:{id:'u1'}};},
    getUser:async()=>{userCalls++;throw Object.assign(new Error('temporary'),{status:503});}
  };
  const h=makeHelpers(api);
  let caught=null;
  try{await h.authenticateExistingAccount('u@example.com','secret');}catch(error){caught=error;}
  assert.ok(caught,'persistent verification outage must fail closed');
  assert.equal(caught.acmsPasswordGrantAccepted,true,'failure must retain password-grant success context');
  assert.equal(signInCalls,1,'verification retry must not repeat password grant');
  assert.equal(userCalls,2,'verification transient failure may retry exactly once');
  assert.equal(h.state.session.access_token,'a1','provisional valid session must remain in memory for safe preservation');
  assert.equal(h.state.user,null,'application identity must remain locked until /auth/v1/user verification succeeds');
  assert.equal(h.saved.length,1,'provisional session must have been persisted before verification');
}

{
  const api={
    signIn:async()=>({access_token:'a1',refresh_token:'r1',expires_at:9999999999,user:{id:'u1'}}),
    getUser:async()=>({id:'u2'})
  };
  const h=makeHelpers(api);
  let caught=null;
  try{await h.authenticateExistingAccount('u@example.com','secret');}catch(error){caught=error;}
  assert.equal(caught?.code,'ACMS_AUTH_IDENTITY_MISMATCH');
  assert.equal(caught?.acmsPasswordGrantAccepted,true);
}

{
  const api={
    signIn:async()=>({access_token:'a1',refresh_token:'r1',expires_at:9999999999,user:{id:'u1'}}),
    getUser:async function(){h.state.session={access_token:'a2',refresh_token:'r2',expires_at:9999999999,user:{id:'u1'}};return {id:'u1'};}
  };
  const h=makeHelpers(api);
  const session=await h.authenticateExistingAccount('u@example.com','secret');
  assert.equal(session.access_token,'a2','a refresh performed during verification must not be overwritten by the original token');
  assert.equal(session.refresh_token,'r2','rotated refresh token must be preserved');
}

console.log(JSON.stringify({
  ok:true,
  bounded_retry:true,
  invalid_credentials_no_retry:true,
  rate_limit_no_retry:true,
  provisional_session_preserved:true,
  verification_retry_without_second_password_grant:true,
  identity_mismatch_rejected:true,
  rotated_token_preserved:true,
  invitation_flow_removed:true
},null,2));
