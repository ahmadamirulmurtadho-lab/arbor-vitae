import fs from 'node:fs';
import { resolveEffectiveAccountFeaturePolicy } from '../worker/account-feature-policy.js';

const read=(p)=>fs.readFileSync(p,'utf8');
const login=read('public/assets/login-appearance-hotfix7b.js');
const app=read('public/assets/app.js');
const worker=read('worker/index.js');
const html=read('public/index.html');
const animeSettings=read('public/assets/anime-settings-hotfix7b.js');
const personalization=read('public/assets/personalization-hotfix7g.js');
const recoveryCss=read('public/assets/comp-ux-008-pay-ux-003.css');
const checks=[];
const ok=(name,condition,detail='')=>{if(!condition){console.error('FAIL',name,detail);process.exitCode=1}else console.log('PASS',name);checks.push(Boolean(condition));};

ok('unresolved auth boot default is Masculina',/const BOOT_APPEARANCE = Object\.freeze\(\{ \.\.\.DEFAULT_APPEARANCE \}\)/.test(login)&&login.includes("anime: 'masculina'"));
ok('login and registration share login appearance state',login.includes("[el('loginView'), el('registrationView')]")&&login.includes('view.dataset.loginAnime = safe.anime'));
ok('recovery backdrop can use Masculina while recovery card remains fixed',recoveryCss.includes('html[data-login-background="masculina"] #forgotPasswordView')&&recoveryCss.includes('#forgotPasswordView .forgot-password-card'));
ok('remote appearance preference has authenticated app bridge',app.includes('requestLoginAppearancePreference')&&app.includes('/api/account-login-appearance'));
ok('worker exposes account-scoped login appearance endpoint',worker.includes('handleAccountLoginAppearance')&&worker.includes('/api/account-login-appearance'));
ok('remote appearance storage key is user-id scoped',worker.includes('__preferences/login-appearance/${String(userId||"").trim()}.json'));
const appearanceCleaner=(worker.match(/function cleanLoginAppearancePreference[\s\S]*?\n}\nasync function readLoginAppearancePreference/)||[''])[0];
ok('appearance JSON does not expose account email or user id fields',Boolean(appearanceCleaner)&&!appearanceCleaner.includes('email:')&&!appearanceCleaner.includes('user_id:'));
ok('remote appearance POST is same-origin protected and authenticated',worker.includes('request.method==="POST"&&!sameOriginAllowed(request)')&&/handleAccountLoginAppearance[\s\S]*authenticatedRequestUser\(request,env\)/.test(worker));
ok('remote appearance validates Anime/theme/background enums',worker.includes('LOGIN_APPEARANCE_VALID_ANIME')&&worker.includes('LOGIN_APPEARANCE_VALID_THEME')&&worker.includes('LOGIN_APPEARANCE_VALID_BACKGROUND'));
ok('remote preference is resolved before new-account default is created',login.includes('remote.resolved && remote.exists')&&login.includes('remote.resolved && !remote.exists'));
ok('remote failure does not overwrite possible remote preference',login.includes('temporary control-plane/R2 failure must never overwrite')&&login.includes('remote-unavailable'));
ok('legacy same-device preference can migrate to remote account preference',login.includes('legacy-local-migrated'));
ok('Anime settings confirm cross-device restore',animeSettings.includes('akan dipulihkan setelah login di perangkat lain'));
ok('identity/theme save requests account appearance sync',personalization.includes('login_appearance_synced')&&personalization.includes('saveForCurrentUser'));
ok('successor build marker preserves AUTH-PREF-001 + ACCESS-AUTO-001',html.includes('data-acms-build="A10S1"'));
ok('AUTH-PREF-001 cache bust is present on modified scripts',html.includes('app.js?v=1.6.0-alpha5-auth-pref-001')&&html.includes('login-appearance-hotfix7b.js?v=1.6.0-alpha5-auth-pref-001-account-sync'));

ok('AUTO_ACTIVE_UNVERIFIED is explicitly server-allowed',worker.includes('ACCESS_ALLOWED_STATUSES=Object.freeze(new Set(["ACTIVE","AUTO_ACTIVE_UNVERIFIED","LIFETIME","LEGACY_ACTIVE","ADMINISTRATOR"]))'));
ok('frontend access gate trusts server allowed=true rather than Administrator verification label',app.includes('if(access.allowed===true){clearPaymentAccessRefreshTimer();return {allowed:true,access};}'));
ok('auto-active path opens app and loads data',app.includes('showApp();await loadAllData({keepPeriod:false});if(gate.access?.status==="AUTO_ACTIVE_UNVERIFIED")'));
ok('auto-activation remains explicitly unverified, not Administrator-approved',worker.includes('status:method==="AUTO_POLICY"?"AUTO_ACTIVE_UNVERIFIED":"APPROVED"'));

const defaultPolicy={version:'acms.account-feature-policy.v1',features:{fifi:'active',fafa:'active',dokter_ami:'active',clinic:'active',music:'active'},clinic_citation_mode:'generic',updated_at:null};
const resolved=resolveEffectiveAccountFeaturePolicy(defaultPolicy,null,Object.keys(defaultPolicy.features));
ok('default feature policy keeps all free/default features active without user override',Object.values(resolved.policy.features).every((value)=>value==='active'));
const globallyPaused={...defaultPolicy,features:{...defaultPolicy.features,music:'paused'}};
const resolvedPause=resolveEffectiveAccountFeaturePolicy(globallyPaused,null,Object.keys(defaultPolicy.features));
ok('System Maintainer global hard-pause remains authoritative',resolvedPause.policy.features.music==='paused'&&resolvedPause.global_enforced_features.includes('music'));

const passed=checks.filter(Boolean).length;
console.log(`AUTH-PREF-001 + ACCESS-AUTO-001 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exit(1);
