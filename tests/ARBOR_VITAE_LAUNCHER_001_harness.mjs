import assert from "node:assert/strict";
import fs from "node:fs";

const read=(path)=>fs.readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const html=read("public/index.html");
const app=read("public/assets/app.js");
const worker=read("worker/index.js");
const css=read("public/assets/arbor-vitae-launcher.css");
const appearance=read("public/assets/login-appearance-hotfix7b.js");

let pass=0;
function test(name,fn){
  try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}
  catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}
}

test("Arbor Vitae launcher exposes only the two current primary service entries",()=>{
  assert.match(html,/id="launcherView"/);
  assert.match(html,/id="openAcmsWorkspaceButton"/);
  assert.match(html,/id="openLearningWorkspaceButton"/);
  const launcher=html.slice(html.indexOf('id="launcherView"'),html.indexOf('id="learningActivationView"'));
  assert.doesNotMatch(launcher,/Student Tools/);
});

test("Arbor Vitae Learning entry is public while Ruang Sinaps retains the existing exclusive gate",()=>{
  assert.doesNotMatch(html,/<button(?=[^>]*id="openLearningWorkspaceButton")(?=[^>]*disabled="")[^>]*>/);
  assert.match(app,/async function openLearningWorkspace\(\{historyMode="push",section="home"\}=\{\}\)[\s\S]*?showLearningWorkspace\(state\.access\|\|\{\},\{historyMode,section\}\);[\s\S]*?if\(!state\.user\|\|!state\.session\)return;/);
  assert.match(app,/async function openRuangSinaps\(\)[\s\S]*?fetchAccessStatus\(\)/);
  assert.match(app,/function showLearningActivation[\s\S]*?Masuk ke akun Arbor Vitae untuk melanjutkan ke Ruang Sinaps/);
});

test("Authenticated entry opens the launcher independently from ACMS payment and Privacy Vault",()=>{
  assert.match(app,/function showLauncher\(/);
  assert.match(app,/async function enterAuthenticatedLauncher\(\{silent=false\}=\{\}\)[\s\S]*?showLauncher\(access\)/);
  assert.match(app,/await authenticateExistingAccount\(email,password\)[\s\S]*?await enterAuthenticatedLauncher\(\{silent:false\}\)/);
  assert.doesNotMatch(app,/await authenticateExistingAccount\(email,password\)[\s\S]{0,700}?ACMS_PRIVACY\.unlock/);
});

test("Only the ACMS choice checks ACMS entitlement, unlocks Privacy Vault, and loads Treasury data",()=>{
  assert.match(app,/async function openAcmsWorkspace\(\{historyMode="push"\}=\{\}\)[\s\S]*?fetchAccessStatus\(\)[\s\S]*?services\?\.acms\?\.allowed!==true[\s\S]*?showPaymentGate\(access\)[\s\S]*?ACMS_PRIVACY\.unlock\(state\.api,state\.user\)[\s\S]*?showApp\(\);recordServiceNavigation\("acms",\{mode:historyMode\}\);await loadAllData\(\{keepPeriod:false\}\)/);
  const directLoads=[...app.matchAll(/showApp\(\);recordServiceNavigation\("acms",\{mode:historyMode\}\);await loadAllData\(\{keepPeriod:false\}\)/g)];
  assert.equal(directLoads.length,1);
});

test("ACMS service exit returns to launcher while launcher logout remains a true account logout",()=>{
  assert.match(app,/async function performServiceExit\(options=\{\}\)[\s\S]*?clearAcmsWorkspaceForServiceExit\(\)[\s\S]*?showLauncher\(state\.access\)/);
  assert.match(app,/async function clearAcmsWorkspaceForServiceExit\(\)[\s\S]*?ACMS_PRIVACY\?\.lock\?\.\(\)/);
  assert.match(app,/\["logoutButton","sidebarLogoutButton","settingsLogoutButton"\][\s\S]*?appControlHandlers\.serviceExit/);
  assert.match(app,/launcherLogoutButton"\)\?\.addEventListener\("click",appControlHandlers\.logout\)/);
  assert.match(app,/paymentGateLogoutButton"\)\?\.addEventListener\("click",\(\)=>showLauncher\(state\.access\)\)/);
});

test("Launcher separates public Learning availability from Ruang Sinaps entitlement",()=>{
  assert.match(html,/id="launcherAcmsStatus"/);
  assert.match(html,/id="launcherLearningStatus"/);
  assert.match(app,/learningButton\.dataset\.learningAllowed="true"/);
  assert.match(app,/learningButton\.dataset\.sinapsAllowed=String\(learningAllowed\)/);
  assert.match(app,/Terbuka untuk semua • Ruang Sinaps aktif\./);
  assert.match(app,/Terbuka untuk semua • Ruang Sinaps eksklusif\./);
});

test("Launcher uses the same Senja/Anime appearance contract and draggable character",()=>{
  assert.match(appearance,/el\('launcherView'\)/);
  assert.match(html,/id="launcherAnimeStage"/);
  assert.match(app,/function renderLauncherAnime\(\)/);
  assert.match(app,/pointerdown/);
  assert.match(css,/experience-background-approved\.png/);
  assert.match(css,/arbor-launcher-anime-character/);
});

test("Existing Learning entitlement remains server-issued and is consumed only by Ruang Sinaps UI",()=>{
  assert.match(worker,/function cleanLearningEntitlement\(/);
  assert.match(worker,/LEARNING_ALLOWED_STATUSES/);
  assert.match(worker,/services:\{acms:\{status,allowed\},learning\}/);
  assert.match(app,/const allowed=access\?\.services\?\.learning\?\.allowed===true/);
});

test("Launcher remains two-column compact on mobile instead of a cut-off panel",()=>{
  assert.match(css,/@media \(max-width:640px\)/);
  assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(css,/\.arbor-launcher-card\{[\s\S]*?max-width:860px/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-LAUNCHER-001 UPDATED CONTRACT: ${pass}/9 PASS`);
