import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=(p)=>fs.readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const html=read('public/index.html');
const css=read('public/assets/arbor-vitae-launcher.css');
const app=read('public/assets/app.js');
const display=read('public/assets/app-display-mode.js');
const trusted=read('public/assets/trusted-device-login.js');
const manifest=JSON.parse(read('public/manifest.webmanifest'));
const worker=read('worker/index.js');
let pass=0;
function test(name,fn){try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}catch(e){console.error(`FAIL ${pass+1}: ${name}: ${e.message}`);process.exitCode=1;}}

test('Launcher and Learning surfaces use direct built-in Anime background without tint overlay',()=>{
  assert.match(css,/background-image:url\("\.\/anime\/masculina\/experience-background-approved\.png"\)/);
  assert.match(css,/background-image:url\("\.\/anime\/feminina\/experience-background-approved\.png"\)/);
  assert.match(css,/\.arbor-launcher-screen::before\{\s*content:none;\s*display:none;/s);
});

test('Login-selected Anime appearance is pinned through launcher and Learning navigation',()=>{
  assert.match(app,/launcherAppearance: null/);
  assert.match(app,/function captureLauncherAppearanceFromAuth\(\)/);
  assert.match(app,/captureLauncherAppearanceFromAuth\(\);[\s\S]*?box\.classList\.add\("hidden"\)/);
  assert.match(app,/function applyLauncherAppearance\(\)/);
});

test('Returning from Ruang Sinaps activation restores the Learning workspace cleanly',()=>{
  assert.match(app,/function returnLearningActivationToWorkspace\(\)[\s\S]*?state\.learningReturnSection="sinaps"[\s\S]*?history\.back\(\)/);
  assert.match(app,/learningActivationBackButton[^\n]*returnLearningActivationToWorkspace/);
  assert.match(app,/function showLearningWorkspace[\s\S]*?hideLauncher\(\);[\s\S]*?window\.scrollTo/);
});

test('Successful token activation unlocks Ruang Sinaps inside the already-public Learning workspace',()=>{
  assert.match(app,/activateLearningAccess[\s\S]*?syncLearningSinapsState\(access\);returnLearningActivationToWorkspace\(\);[\s\S]*?Akses Ruang Sinaps telah aktif/);
});

test('Administrator access resolution preserves stored Learning entitlement',()=>{
  assert.match(worker,/administratorActor\?\.authorized[\s\S]*?readAccessEntitlement\(env,user\.id\)[\s\S]*?adminRecord[\s\S]*?publicAccessState\(adminRecord/);
});

test('Legacy ACMS accounts do not lose their legacy ACMS status when Learning grant creates first access record',()=>{
  assert.match(worker,/legacyUser=Boolean\([\s\S]*?status:"LEGACY_ACTIVE"/);
});

test('Installable app identity and icons are Arbor Vitae',()=>{
  assert.equal(manifest.name,'Arbor Vitae');
  assert.equal(manifest.short_name,'Arbor Vitae');
  assert.ok(manifest.icons.every(x=>String(x.src).includes('arbor-vitae-app-')));
  assert.match(display,/Pasang Arbor Vitae sebagai aplikasi/);
  assert.match(html,/arbor-vitae-app-192\.png" rel="apple-touch-icon/);
});

test('Trusted-device boot is branded Arbor Vitae without changing trusted-session mechanism',()=>{
  assert.match(html,/id="trustedBootLogo" src="\.\/assets\/logos\/arbor-vitae-founder-20260917-640\.webp"/);
  assert.match(html,/Nyalakan Arbor Vitae/);
  assert.match(trusted,/Arbor Vitae siap\./);
  assert.match(trusted,/ACMS_PRIVACY\?\.verifyTrustedDevicePersistence/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-RUNTIME-CORRECTIVE-005: ${pass}/8 PASS`);
