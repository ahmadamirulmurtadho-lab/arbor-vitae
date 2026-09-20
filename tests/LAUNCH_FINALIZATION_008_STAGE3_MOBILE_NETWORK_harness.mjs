import assert from 'node:assert/strict';
import fs from 'node:fs';

const app=fs.readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const index=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const early=fs.readFileSync(new URL('../public/assets/auth-early-startup.js',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const results=[];
const pass=(name)=>{results.push(name);console.log(`PASS ${name}`);};

assert.match(app,/const AUTH_VERIFY_RETRY_DELAYS_MS = Object\.freeze\(\[1200,3000,7000\]\)/);
assert.match(app,/pendingAuthVerificationRetryIndex>=AUTH_VERIFY_RETRY_DELAYS_MS\.length/);
assert.match(app,/schedulePendingAuthVerificationRetry\(\{immediate=false,reset=false\}=\{\}\)/);
pass('secondary identity verification uses bounded staged backoff');

assert.match(app,/stagePendingAuthVerification[\s\S]*?schedulePendingAuthVerificationRetry\(\);/);
assert.match(app,/finally\(\(\)=>\{pendingAuthVerificationPromise=null;if\(pendingAuthVerification\)schedulePendingAuthVerificationRetry\(\);\}\)/);
pass('pending verified-session recovery auto-continues without password-grant replay');

assert.match(app,/clearPendingAuthVerificationRetry\(\{resetIndex:true\}\);\s*loginAttemptPromise=retryPendingAuthVerification/);
assert.match(app,/clearPendingAuthVerificationRetry\(\{resetIndex:true\}\);\s*setButtonBusy\(button,true,"Memverifikasi…"\)/);
pass('explicit retry resets only the safe verification backoff');

assert.match(app,/window\.addEventListener\("offline",announceAuthOffline\)/);
assert.match(app,/window\.addEventListener\("online",announceAuthOnline\)/);
assert.match(app,/resumePendingAuthVerification\(\{reset:true\}\)/);
assert.match(app,/without|tanpa mengirim ulang kata sandi/i);
pass('offline/online lifecycle preserves session and resumes verification');

assert.match(app,/if\(!authRuntimeOnline\(\)\)\{if\(notice\)\{notice\.textContent=pendingAuthVerification/);
assert.match(app,/Perangkat sedang offline\. Login belum dikirim/);
assert.match(app,/Perangkat sedang offline\. Pendaftaran belum dikirim/);
pass('mobile forms fail early while offline instead of issuing ambiguous Auth requests');

assert.match(app,/async function secureSelfRegistrationRequest\(body\)[\s\S]*?REGISTRATION_OFFLINE/);
assert.match(app,/REGISTRATION_TIMEOUT[\s\S]*?REGISTRATION_UNREACHABLE/);
assert.doesNotMatch(app,/secureSelfRegistrationRequest[\s\S]{0,1400}?for\(let attempt/);
pass('non-idempotent registration creation is not blindly auto-retried');

assert.match(app,/function accessRequestIsTransient\(error\)/);
assert.match(app,/const retryable=upperMethod==="GET"\|\|\(upperMethod==="POST"&&path==="\/api\/access\/register"\)/);
assert.match(app,/for\(let attempt=0;attempt<\(retryable\?2:1\);attempt\+=1\)/);
assert.match(app,/const controller=new AbortController\(\),timer=setTimeout\(\(\)=>controller\.abort\(\),REQUEST_TIMEOUT_MS\)/);
pass('access/payment handoff has timeout plus one safe idempotent network retry');

assert.match(worker,/async function handleAccessRegister[\s\S]*?const existing=await readAccessEntitlement\(env,user\.id\);[\s\S]*?if\(existing\)return/);
assert.match(worker,/writeAccessEntitlement\(env,newPaymentRequiredEntitlement\(user/);
pass('server access-register retry target remains per-user idempotent');

assert.match(app,/else if\(state\.session\?\.access_token&&state\.session\?\.user\?\.id\)[\s\S]*?stagePendingAuthVerification\(\{expectedUserId,onVerified:finishRestoredVerification,source:"login"\}\)/);
assert.match(app,/Sesi tersimpan ditemukan, tetapi verifikasi jaringan belum selesai/);
pass('reload during transient verification recovers saved session without new password grant');

assert.match(app,/let loginAttemptPromise=null;/);
assert.match(app,/let registrationAttemptPromise=null;/);
assert.match(app,/if\(loginAttemptPromise\)return;/);
assert.match(app,/if\(registrationAttemptPromise\)return;/);
pass('login and registration remain single-flight against double taps');

assert.match(early,/GATED_CONTROL_IDS/);
assert.match(early,/blockPrematureAuthSubmit/);
assert.match(early,/window\.addEventListener\("acms:auth-ready", releaseAuthControls/);
assert.match(app,/acms:auth-ready[\s\S]*?LAUNCH-FINALIZATION-008-STAGE3/);
pass('early visible auth UI remains non-interactive until canonical runtime is ready');

assert.match(app,/passwordGrantAccepted&&kind==="transient"/);
assert.match(app,/stagePendingAuthVerification\(\{expectedUserId:state\.session\?\.user\?\.id,onVerified:finishAcceptedLogin,source:"login"\}\)/);
assert.match(app,/kata sandi tidak dikirim ulang/);
pass('correct-password login preserves accepted grant across transient /user verification failure');

assert.match(index,/data-acms-build="ACMS-LAUNCH-FINALIZATION-008-STAGE3-20260830"/);
assert.match(index,/app\.js\?v=ACMS-LAUNCH-FINALIZATION-008-STAGE3-20260830[^"']*mobileauth=003/);
pass('Stage-3 build identity and app cache token are explicit');

console.log(`RESULT ${results.length}/${results.length} PASS`);
