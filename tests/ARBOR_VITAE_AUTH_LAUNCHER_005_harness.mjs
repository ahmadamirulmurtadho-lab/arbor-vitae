import assert from "node:assert/strict";
import fs from "node:fs";

const read=(path)=>fs.readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const html=read("public/index.html");
const css=read("public/assets/arbor-vitae-launcher.css");
const app=read("public/assets/app.js");
const display=read("public/assets/app-display-mode.js");
const trusted=read("public/assets/trusted-device-login.js");
const manifest=JSON.parse(read("public/manifest.webmanifest"));
const worker=read("worker/index.js");

let pass=0;
function test(name,fn){try{fn();pass+=1;console.log(`PASS ${pass}: ${name}`);}catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}}

test("login Arbor Vitae logo is intentionally larger than legacy 48px brand slot",()=>{
  assert.match(css,/login-brand-mark\.arbor-auth-brand-mark\{[\s\S]*?width:92px!important;[\s\S]*?height:92px!important;/);
});

test("launcher and Learning surfaces use the direct Senja Anime backgrounds without color tint overlays",()=>{
  assert.match(css,/data-login-background="masculina"[\s\S]*?background-image:url\("\.\/anime\/masculina\/experience-background-approved\.png"\)/);
  assert.match(css,/data-login-background="feminina"[\s\S]*?background-image:url\("\.\/anime\/feminina\/experience-background-approved\.png"\)/);
  assert.match(css,/\.arbor-launcher-screen::before\{\s*content:none;\s*display:none;/);
});

test("login appearance is pinned for the authenticated launcher session",()=>{
  assert.match(app,/function captureLauncherAppearanceFromAuth\(\)/);
  assert.match(app,/captureLauncherAppearanceFromAuth\(\);[\s\S]{0,250}?box\.classList\.add/);
  assert.match(app,/function currentLauncherAppearance\(\)[\s\S]*?state\.launcherAppearance/);
  assert.match(app,/function renderLauncherAnime\(\)[\s\S]*?applyLauncherAppearance\(\)/);
});

test("returning from Learning activation fully hides old Learning surfaces before showing launcher",()=>{
  assert.match(app,/function showLauncher\(access=state\.access\)\{[\s\S]*?hideLauncher\(\);[\s\S]*?launcherView"\)\?\.classList\.remove\("hidden"\)/);
  assert.match(app,/function hideLauncher\(\)[\s\S]*?learningActivationView[\s\S]*?learningWorkspaceView/);
});

test("successful token activation returns into public Learning with Ruang Sinaps unlocked",()=>{
  assert.match(app,/activateLearningAccess\(event\)[\s\S]*?syncLearningSinapsState\(access\);[\s\S]*?returnLearningActivationToWorkspace\(\);[\s\S]*?Akses Ruang Sinaps telah aktif/);
});

test("administrator ACMS bypass no longer discards stored Learning entitlement",()=>{
  assert.match(worker,/if\(administratorActor\?\.authorized\)\{[\s\S]*?readAccessEntitlement\(env,user\.id\)[\s\S]*?adminRecord[\s\S]*?publicAccessState\(adminRecord/);
});

test("legacy ACMS accounts keep their ACMS status when Learning token creates the first access record",()=>{
  assert.match(worker,/legacyUser=Boolean\(user[\s\S]*?createdMs<cutoffMs\)/);
  assert.match(worker,/LEARNING_TOKEN_LEGACY_PRESERVE[\s\S]*?status:"LEGACY_ACTIVE"/);
});

test("installed app identity is Arbor Vitae with Arbor Vitae icons",()=>{
  assert.equal(manifest.name,"Arbor Vitae");
  assert.equal(manifest.short_name,"Arbor Vitae");
  assert.ok(manifest.icons.every(icon=>String(icon.src).includes("arbor-vitae-app-")));
  for(const size of [192,512])assert.equal(fs.existsSync(new URL(`../public/assets/logos/arbor-vitae-app-${size}.png`,import.meta.url)),true);
  assert.match(display,/Pasang Arbor Vitae sebagai aplikasi/);
});

test("trusted-device boot uses Arbor Vitae user-facing identity",()=>{
  const boot=html.slice(html.indexOf('id="trustedBootView"'),html.indexOf('id="configErrorView"'));
  assert.match(boot,/Nyalakan Arbor Vitae/);
  assert.match(boot,/Logo Arbor Vitae/);
  assert.match(boot,/arbor-vitae-founder-20260917-640\.webp/);
  assert.match(trusted,/Arbor Vitae siap\./);
});

test("005 brand resources remain versioned while successor Learning assets advance cache revisions",()=>{
  assert.match(html,/arbor-vitae-learning-scaffold-009/);
  assert.match(html,/arbor=005/);
  assert.match(html,/arbor-vitae-trusted-brand-005/);
  assert.match(html,/arbor-vitae-install-brand-005/);
  assert.match(html,/manifest\.webmanifest\?v=arbor-vitae-brand-005/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-AUTH-LAUNCHER-005: ${pass}/10 PASS`);
