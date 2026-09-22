import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(rel)=>fs.readFileSync(path.join(ROOT,rel),"utf8");
const html=read("public/index.html");
const app=read("public/assets/app.js");
let pass=0;
function test(name,fn){try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}}

test("Successor candidate preserves Hierarchical Back contract and advances app cache",()=>{
  assert.match(html,/(?:ARBOR-VITAE-BETA-(?:HIERARCHICAL-BACK-008|LEARNING-SCAFFOLD-009|ACCOUNT-REGISTRATION-010|LEARNING-EXPERIENCE-011)-20260917|ARBOR-VITAE-FINANCE-PLANNING-001-20260921|AUTH-ACCESS-LAUNCHER-014-20260921)/);
  assert.match(html,/assets\/app\.js[^\n]+(?:arbor=(?:008|009|010|011)|authaccess=014)/);
});

test("History model defines login, launcher, ACMS, authenticated Learning, and nested activation depth",()=>{
  assert.match(app,/const ARBOR_HISTORY_KEY="__arborVitaeNavigation"/);
  assert.match(app,/const ARBOR_HISTORY_DEPTH=Object\.freeze\(\{login:0,launcher:1,acms:2,learning:2,learningActivation:3(?:,learningCompanion:3)?\}\)/);
  assert.match(app,/function initializeArborNavigationBase\(\)/);
  assert.match(app,/writeArborNavigation\("login",\{mode:"replace"\}\)/);
});

test("Authenticated entry gates inactive accounts and pushes launcher only after active access",()=>{
  const start=app.indexOf("async function enterAuthenticatedLauncher");
  const end=app.indexOf("async function openAcmsWorkspace",start);
  const block=app.slice(start,end);
  assert.match(block,/if\(access\?\.allowed!==true\)\{[\s\S]*showPaymentGate\(access\);[\s\S]*return \{access,error:null,gated:true\};/);
  assert.match(block,/showLauncher\(access\);\n      recordLauncherNavigation\(\);/);
  assert.ok(block.indexOf("showPaymentGate(access)")<block.indexOf("showLauncher(access)"));
  assert.match(app,/if\(current\?\.screen==="login"\|\|!current\)return writeArborNavigation\("launcher",\{mode:"push"\}\)/);
});

test("ACMS and Learning create service history while nested Learning surfaces remain one level deeper",()=>{
  assert.match(app,/showApp\(\);recordServiceNavigation\("acms",\{mode:historyMode\}\)/);
  assert.match(app,/recordServiceNavigation\("learning",\{mode:historyMode\}\)/);
  assert.match(app,/recordServiceNavigation\("learningActivation",\{mode:historyMode\}\)/);
  if(app.includes("learningCompanion:3"))assert.match(app,/recordServiceNavigation\("learningCompanion",\{mode:historyMode\}\)/);
});

test("Successful Ruang Sinaps activation unwinds activation and returns to the Learning Sinaps section",()=>{
  assert.match(app,/function returnLearningActivationToWorkspace\(\)[\s\S]*?state\.learningReturnSection="sinaps"[\s\S]*?history\.back\(\)/);
  assert.match(app,/syncLearningSinapsState\(access\);returnLearningActivationToWorkspace\(\)/);
});

test("ACMS service exit and Learning Back re-check activation while preserving hierarchical unwind",()=>{
  assert.match(app,/function backToLauncherHistory\(\)[\s\S]*history\.back\(\)/);
  const start=app.indexOf("async function performServiceExit");
  const end=app.indexOf("const appControlHandlers",start);
  const block=app.slice(start,end);
  assert.match(block,/await clearAcmsWorkspaceForServiceExit\(\)/);
  assert.match(block,/const result=await enterAuthenticatedLauncher\(\{silent:true\}\)/);
  assert.match(block,/if\(!fromHistory&&result\?\.gated!==true\)backToLauncherHistory\(\)/);
  assert.match(app,/learningWorkspaceBackButton"\)\?\.addEventListener\("click",\(\)=>\{try\{history\.back\(\)/);
  assert.match(app,/arbor\.learning\.back"[\s\S]*void enterAuthenticatedLauncher\(\{silent:true\}\)/);
});

test("Launcher Back performs true logout and lands on login history",()=>{
  assert.match(app,/if\(target\.screen==="login"\)\{\n        if\(state\.user\|\|state\.session\)void performTrueLogout\(\{fromHistory:true\}\)/);
  assert.match(app,/finally\{clearSession\(\);showLogin\(\);if\(!fromHistory\)backToLoginHistory\(\);\}/);
});

test("Popstate restores gated Learning and other Arbor Vitae surfaces while unknown history stays browser-controlled",()=>{
  assert.match(app,/window\.addEventListener\("popstate",event=>\{/);
  assert.match(app,/const target=readArborNavigation\(event\.state\);\n      if\(!target\)return;/);
  assert.match(app,/if\(target\.screen==="learning"\)\{[\s\S]{0,500}?openLearningWorkspace\(\{historyMode:"none",section\}\)/);
  assert.match(app,/if\(!state\.user\|\|!state\.session\)\{showLogin\(\);writeArborNavigation\("login",\{mode:"replace"\}\);return;\}/);
  assert.match(app,/if\(target\.screen==="launcher"\)[\s\S]*enterAuthenticatedLauncher\(\{silent:true\}\)/);
  assert.match(app,/if\(target\.screen==="acms"\)\{void openAcmsWorkspace\(\{historyMode:"none"\}\);return;\}/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-HIERARCHICAL-BACK-008 SUCCESSOR CONTRACT: ${pass}/8 PASS`);
