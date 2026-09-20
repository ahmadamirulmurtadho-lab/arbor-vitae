import fs from 'node:fs';
import assert from 'node:assert/strict';

const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const recovery=fs.readFileSync(new URL('../worker/recovery-auth.js',import.meta.url),'utf8');
const wrangler=fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/assets/access-subscription.css',import.meta.url),'utf8');
let passed=0;
function test(name,fn){fn();passed++;console.log(`PASS ${name}`);}
function ordered(source,parts){let at=-1;for(const part of parts){const next=source.indexOf(part,at+1);assert.ok(next>at,`Expected ordered token: ${part}`);at=next;}}

test('Login exposes Daftar entry point',()=>assert.match(html,/id="openRegistrationButton"[^>]*>Daftar<\/button>/));
test('Registration view collects only email and password confirmation fields',()=>{for(const id of ['registrationEmail','registrationPassword','registrationPasswordConfirm','registrationButton'])assert.match(html,new RegExp(`id=\"${id}\"`));assert.doesNotMatch(html,/id=\"registrationName\"/);});
test('Registration passwords require at least 8 characters in DOM',()=>{assert.match(html,/id="registrationPassword"[^>]*minlength="8"/);assert.match(html,/id="registrationPasswordConfirm"[^>]*minlength="8"/);});
test('Payment gate is a separate authenticated surface',()=>{assert.match(html,/id="paymentGateView"/);assert.match(html,/id="paymentGateRefreshButton"/);assert.match(html,/id="paymentGateLogoutButton"/);});
test('New access CSS is scoped to registration/payment surfaces',()=>{assert.match(css,/access-registration/);assert.match(css,/access-payment/);assert.doesNotMatch(css,/\.app-view\s*\{/);});
test('Browser registration uses same-origin Auth bridge instead of public direct signup',()=>{assert.match(app,/secureSelfRegistrationRequest/);assert.match(app,/\"\/api\/auth\/register-self\"/);assert.doesNotMatch(app,/\/auth\/v1\/signup/);});
test('Server registration uses canonical self-service source metadata',()=>assert.match(recovery,/registration_source:\s*\"hcms-self-service-access-sub-001a\"/));
test('Server creates the new Supabase account already email-confirmed',()=>{assert.match(recovery,/createConfirmedSelfRegisteredUser/);assert.match(recovery,/email_confirm:\s*true/);assert.match(recovery,/auto_confirmed:true/);});
test('Registration flow auto-confirms, writes/repairs access intent, then enforces gate',()=>{const start=app.indexOf('el("registrationForm")?.addEventListener');const end=app.indexOf('el("loginForm").addEventListener',start);const block=app.slice(start,end);ordered(block,['secureSelfRegistrationRequest','auto_confirmed','registerCurrentAccessIntent','enforceAccessGate']);});
test('Existing login checks access before Privacy Vault and app data load',()=>{const start=app.indexOf('el("loginForm").addEventListener');const end=app.indexOf('async function performTrueLogout',start);const block=app.slice(start,end);ordered(block,['authenticateExistingAccount','enforceAccessGate','ACMS_PRIVACY.unlock','showApp()','loadAllData']);});
test('Restored session checks access before Privacy Vault and app data load',()=>{const line=app.match(/showLoading\("Memeriksa sesi login…"\).*?finally\{hideLoading\(\);\}/s)?.[0]||'';ordered(line,['restoreSession()','enforceAccessGate','ACMS_PRIVACY.unlock','showApp()','loadAllData']);});
test('Trusted startup checks access before trusted Privacy Vault unlock',()=>{const start=app.indexOf('async function restoreTrustedAccess');const end=app.indexOf('async function runTrustedPowerStartup',start);ordered(app.slice(start,end),['restoreSession({trustedStartup:true})','enforceAccessGate','ACMS_PRIVACY.unlock']);});
test('Denied access fails closed without loading Treasury data',()=>{const start=app.indexOf('function showPaymentGate');const end=app.indexOf('function showApp',start);const block=app.slice(start,end);assert.doesNotMatch(block,/loadAllData|selectAll|transactions/);});
test('Access status service failure also fails closed to gate',()=>{const start=app.indexOf('async function enforceAccessGate');const end=app.indexOf('async function cachePrivateAsset',start);const block=app.slice(start,end);assert.match(block,/ACCESS_UNAVAILABLE/);assert.match(block,/showPaymentGate/);});
test('Worker exposes authenticated status and registration routes',()=>{assert.match(worker,/\/api\/access\/status/);assert.match(worker,/\/api\/access\/register/);assert.match(worker,/handleAccessStatus\(request,env\)/);assert.match(worker,/handleAccessRegister\(request,env\)/);});
test('Access status authenticates with existing Supabase user verifier',()=>{const start=worker.indexOf('async function handleAccessStatus');const end=worker.indexOf('async function handleAccessRegister',start);assert.match(worker.slice(start,end),/authenticatedRequestUser\(request,env\)/);});
test('Registration access endpoint is same-origin and self-scoped',()=>{const start=worker.indexOf('async function handleAccessRegister');const end=worker.indexOf('function bearerToken',start);const block=worker.slice(start,end);assert.match(block,/sameOriginAllowed\(request\)/);assert.match(block,/authenticatedRequestUser\(request,env\)/);assert.doesNotMatch(block,/body\?\.user_id|body\.user_id/);});
test('Administrator bypass is based on Founder user ID server-side',()=>{const start=worker.indexOf('async function resolveAuthenticatedAccess');const end=worker.indexOf('async function handleAccessStatus',start);const block=worker.slice(start,end);assert.match(block,/maintainerFounderId\(env\)/);assert.match(block,/ADMINISTRATOR/);assert.match(block,/founder:true/);});
test('Administrator bypass does not expose Founder UUID to client UI',()=>{assert.doesNotMatch(html,/ACMS_FOUNDER_USER_ID|founderId|Founder UUID/i);});
test('New accounts after cutoff default to PAYMENT_REQUIRED',()=>{const start=worker.indexOf('async function resolveAuthenticatedAccess');const end=worker.indexOf('async function handleAccessStatus',start);const block=worker.slice(start,end);assert.match(block,/createdAtMs>=cutoffMs/);assert.match(block,/newPaymentRequiredEntitlement/);});
test('Pre-cutoff accounts are grandfathered to preserve existing users',()=>{assert.match(worker,/status:"LEGACY_ACTIVE"/);assert.match(worker,/grandfathered:true/);});
test('Registration endpoint never downgrades an existing entitlement',()=>{const start=worker.indexOf('async function handleAccessRegister');const end=worker.indexOf('function bearerToken',start);const block=worker.slice(start,end);ordered(block,['readAccessEntitlement','if(existing)return json']);});
test('Legacy account cannot be self-downgraded through registration endpoint',()=>assert.match(worker,/LEGACY_ACCOUNT_PROTECTED/));
test('Entitlement is stored only in dedicated private R2 namespace',()=>{assert.match(worker,/__access\/subscription\//);assert.match(worker,/cacheControl:"private, no-store, max-age=0"/);});
test('Access gate cutoff is explicit in deploy config',()=>assert.match(wrangler,/"ACMS_ACCESS_GATE_CUTOFF_ISO": "2026-08-24T14:55:00\.000Z"/));
test('No privileged Supabase credential is exposed in frontend or deploy vars',()=>{assert.doesNotMatch(app,/ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY|service_role/i);assert.doesNotMatch(html,/ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY|service_role/i);assert.doesNotMatch(wrangler,/ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY|service_role/i);});
test('Self registration reuses existing server-only Supabase admin configuration',()=>{assert.match(recovery,/getSupabaseConfig\(env\)/);assert.match(recovery,/ACMS_SUPABASE_SECRET_KEY/);assert.match(recovery,/handleSelfRegistrationRequest/);});
test('Self registration is rate-limited and same-origin',()=>{assert.match(recovery,/REGISTER_LIMIT/);assert.match(recovery,/REGISTER_IP_LIMIT/);const start=recovery.indexOf('async function handleSelfRegistration');const end=recovery.indexOf('async function handleSelfRegistrationRequest',start);const block=recovery.slice(start,end);assert.match(block,/sameOriginRequest\(request\)/);assert.match(block,/consumeRateLimit/);});
test('001A payment page clearly defers QR/proof to 001B',()=>assert.match(html,/QR pembayaran, nominal, instruksi Administrator, dan unggah bukti akan ditambahkan pada tahap PAY-PROOF-001B/));

console.log(`ACCESS-SUB-001A ${passed}/${passed} PASS`);
