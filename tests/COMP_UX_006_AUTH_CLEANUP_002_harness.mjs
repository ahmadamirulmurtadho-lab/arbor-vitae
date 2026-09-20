import fs from 'node:fs';
import assert from 'node:assert/strict';

const root=new URL('../',import.meta.url);
const read=(p)=>fs.readFileSync(new URL(p,root),'utf8');
const html=read('public/index.html');
const app=read('public/assets/app.js');
const appearance=read('public/assets/companion-appearance-mode.js');
const uxCss=read('public/assets/comp-ux-006-auth-cleanup.css');
const recovery=read('worker/recovery-auth.js');
const worker=read('worker/index.js');
const startup=read('public/assets/auth-early-startup.js');
const loginAppearance=read('public/assets/login-appearance-hotfix7b.js');
const animeController=read('public/assets/anime-controller-hotfix7f.js');
let passed=0;
function test(name,fn){fn();passed++;console.log(`PASS ${String(passed).padStart(2,'0')} ${name}`);}

test('Paper is the first-paint Companion appearance',()=>assert.match(html,/<body[^>]*data-companion-appearance="paper"/));
test('Paper is the first-run fallback',()=>assert.match(appearance,/return clean==="classic" \? "classic" : "paper"/));
test('Paper is the storage-read failure fallback',()=>assert.match(appearance,/catch \(_\) \{ return "paper"; \}/));
test('Companion reset returns to Paper',()=>assert.match(appearance,/acms:companion-reset"[^\n]*applyMode\("paper"/));
test('Saved Classic remains a valid explicit mode',()=>assert.match(appearance,/clean==="classic" \? "classic" : "paper"/));
test('Settings initial ARIA selects Paper',()=>{assert.match(html,/aria-pressed="false" class="companion-appearance-choice" data-companion-appearance-mode="classic"/);assert.match(html,/aria-pressed="true" class="companion-appearance-choice" data-companion-appearance-mode="paper"/);});
test('Settings initial status says Paper',()=>assert.match(html,/id="companionAppearanceModeStatus">Aktif: Paper Mode/));

test('Chat message scrollbar chrome is hidden',()=>assert.match(uxCss,/\.companion-chat-messages[\s\S]*scrollbar-width:\s*none/));
test('Guide scrollbar chrome is hidden',()=>assert.match(uxCss,/\.companion-chat-guide-groups[\s\S]*scrollbar-width:\s*none/));
test('WebKit scrollbar chrome is zero/hidden',()=>assert.match(uxCss,/::-webkit-scrollbar[\s\S]*display:\s*none/));
test('Scroll capability is not disabled',()=>{assert.doesNotMatch(uxCss,/\.companion-chat-messages[^}]*overflow\s*:\s*hidden/s);assert.doesNotMatch(uxCss,/\.companion-chat-guide-groups[^}]*overflow\s*:\s*hidden/s);});

test('Registration has exactly Email Password Confirm as credential fields',()=>{for(const id of ['registrationEmail','registrationPassword','registrationPasswordConfirm'])assert.match(html,new RegExp(`id="${id}"`));assert.doesNotMatch(html,/id="registrationName"/);});
test('Registration field order is Email then Password then Confirm',()=>{const a=html.indexOf('id="registrationEmail"'),b=html.indexOf('id="registrationPassword"'),c=html.indexOf('id="registrationPasswordConfirm"');assert.ok(a>0&&b>a&&c>b);});
test('Registration uses same login-width geometry',()=>assert.match(uxCss,/width:\s*clamp\(336px,\s*30vw,\s*392px\)/));
test('Registration card max width mirrors Login',()=>assert.match(uxCss,/max-width:\s*392px/));
test('Registration blur is explicitly disabled',()=>{assert.match(uxCss,/backdrop-filter:\s*none\s*!important/);assert.match(uxCss,/-webkit-backdrop-filter:\s*none\s*!important/);});
test('Registration receives login appearance datasets',()=>assert.match(loginAppearance,/\[el\('loginView'\), el\('registrationView'\)\]/));
test('Registration supports Masculina background parity',()=>assert.match(uxCss,/registrationView\[data-login-background="masculina"\][\s\S]*experience-background-approved\.png/));
test('Registration supports Feminina background parity',()=>assert.match(uxCss,/registrationView\[data-login-background="feminina"\][\s\S]*experience-background-approved\.png/));
test('Registration request no longer sends full_name',()=>{const start=app.indexOf('el("registrationForm")?.addEventListener');const end=app.indexOf('el("loginForm").addEventListener',start);const block=app.slice(start,end);assert.doesNotMatch(block,/full_name|registrationName/);assert.match(block,/secureSelfRegistrationRequest\(\{email,password,confirmation:confirm\}\)/);});
test('Server registration no longer requires full name',()=>{const start=recovery.indexOf('async function handleSelfRegistration');const end=recovery.indexOf('async function handleSelfRegistrationRequest',start);assert.doesNotMatch(recovery.slice(start,end),/fullName|full_name/);});
test('Server keeps a generic profile name for downstream compatibility',()=>assert.match(recovery,/full_name:\s*"Pengguna"/));

test('Invitation setup section is absent from HTML',()=>assert.doesNotMatch(html,/passwordSetupView|inviteExperience|invitePassword/));
test('Invitation client asset is physically removed',()=>assert.equal(fs.existsSync(new URL('public/assets/invite-password.js',root)),false));
test('Invitation-only success accent asset is physically removed',()=>assert.equal(fs.existsSync(new URL('public/assets/anime/common/success-accent.svg',root)),false));
test('Shared ACMS shield asset is preserved for Focus/App anime surfaces',()=>assert.equal(fs.existsSync(new URL('public/assets/anime/common/acms-shield.svg',root)),true));
test('Worker invite-finalize endpoint is removed',()=>{assert.doesNotMatch(recovery,/INVITE_FINALIZE_PATH|handleInviteFinalize|finalizeInvitedUser|finalize-invite/);assert.doesNotMatch(worker,/handleInviteFinalizeRequest|finalize-invite/);});
test('Early startup has no invitation callback state',()=>assert.doesNotMatch(startup,/PENDING_INVITE|AUTH_PARAM_NAMES|hasAuthParams|hasPendingInvite|return "invite"/));
test('Anime runtime has no invitation surface/state',()=>assert.doesNotMatch(animeController,/inviteAnimeStage|INVITE_STATES|renderInvitation|inviteState|passwordSetupView|invitation/));
test('Main app has no invitation-flow bridge',()=>assert.doesNotMatch(app,/ACMS_INVITE_FLOW|acms_pending_invite_session/));
test('Main Supabase login remains present',()=>assert.match(html,/id="loginForm"/));
test('Self-registration route remains present',()=>{assert.match(recovery,/SELF_REGISTER_PATH\s*=\s*"\/api\/auth\/register-self"/);assert.match(worker,/handleSelfRegistrationRequest/);});
test('Password recovery route remains present',()=>assert.match(recovery,/RECOVERY_PATH\s*=\s*"\/api\/auth\/recover-password"/));
test('Access/payment gate remains present',()=>{assert.match(html,/id="paymentGateView"/);assert.match(worker,/\/api\/access\/status/);});
test('No browser service-role credential is introduced',()=>{assert.doesNotMatch(html,/service_role|ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY/i);assert.doesNotMatch(app,/service_role|ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY/i);});

console.log(`COMP-UX-006 + AUTH-CLEANUP-002 RESULT: ${passed}/${passed} PASS`);
