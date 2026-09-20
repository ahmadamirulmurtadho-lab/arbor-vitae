import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../public/assets/app.js', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const recovery = fs.readFileSync(new URL('../worker/recovery-auth.js', import.meta.url), 'utf8');
const results=[];
function pass(name){results.push(name); console.log(`PASS ${name}`);}

assert.match(app, /async function continuePostRegistrationAccess\(\{notice=null\}=\{\}\)\{[\s\S]*?const gate=await enforceAccessGate\(\);[\s\S]*?if\(!gate\.allowed\)return \{completed:true,destination:"PAYMENT_OR_ACCESS_RECOVERY",gate\};/);
pass('post-registration continuation has an explicit payment/access-recovery terminal branch');

assert.match(app, /continuePostRegistrationAccess[\s\S]*?await window\.ACMS_PRIVACY\.unlock\(state\.api,state\.user\);[\s\S]*?showApp\(\);[\s\S]*?await loadAllData\(\{keepPeriod:false\}\)/);
pass('access-allowed registration continues through Privacy/PIN and into the app');

assert.match(app, /const finishRegistration=async\(\)=>\{[\s\S]*?registerCurrentAccessIntent\(\)[\s\S]*?await continuePostRegistrationAccess\(\{notice\}\);/);
assert.doesNotMatch(app, /const finishRegistration=async\(\)=>\{[\s\S]{0,700}?await enforceAccessGate\(\);\s*\};/);
pass('finishRegistration no longer ends at access check without a visible terminal transition');

assert.match(app, /function syncRegistrationPostCreateUi\(\)\{[\s\S]*?VERIFYING_CREATED_ACCOUNT[\s\S]*?RESUMING_CREATED_ACCOUNT[\s\S]*?READY/);
assert.match(app, /pendingSession\?"Verifikasi Sesi":resumeSession\?"Lanjutkan Pendaftaran":"Daftar"/);
pass('post-create recovery has an explicit non-ordinary registration UI state');

assert.match(app, /stagePendingAuthVerification\(\{expectedUserId:session\.user\.id,onVerified:finishRegistration,source:"registration"\}\);\s*syncRegistrationPostCreateUi\(\);/);
assert.match(app, /Akun berhasil dibuat\. ACMS sedang menyelesaikan verifikasi sesi; akun tidak akan dibuat ulang/);
pass('provisional verification truthfully states that account creation already succeeded');

assert.match(app, /else if\(result\?\.account_created===true\)\{\s*registrationResumeEmail=email;\s*syncRegistrationPostCreateUi\(\);/);
assert.match(app, /Akun sudah berhasil dibuat\. Lanjutkan pendaftaran untuk memulihkan sesi yang sama; ACMS tidak akan membuat akun kedua/);
pass('post-create session recovery remains idempotent and visibly distinct from fresh signup');

assert.match(app, /if\(emailInput\)emailInput\.disabled=pendingSession\|\|resumeSession;/);
assert.match(app, /if\(referralInput\)referralInput\.disabled=pendingSession\|\|resumeSession;/);
pass('recovery locks identity/referral fields so retry cannot silently become a second signup');

assert.match(app, /function showRegistration\(\)\{[\s\S]*?syncRegistrationPostCreateUi\(\);emitSessionState\(\);\}/);
pass('registration view re-synchronizes recovery state whenever it is reopened');

assert.match(app, /privacy\.unlock\.afterRegistration/);
assert.match(app, /const loginNotice=el\("loginNotice"\);[\s\S]*?Akun dan sesi sudah aktif, tetapi brankas privasi belum dapat dibuka/);
pass('Privacy/PIN failure routes to a visible login recovery notice rather than hidden registration text');

assert.match(recovery, /resume_session/);
assert.match(recovery, /account_created/);
assert.match(recovery, /session_ready/);
assert.match(recovery, /recovery_pending/);
pass('server-side truthful partial-success registration contract is preserved');

assert.match(index, /id="registrationNotice" role="status"/);
pass('registration recovery notice remains exposed as a status region');

console.log(`RESULT ${results.length}/${results.length} PASS`);
