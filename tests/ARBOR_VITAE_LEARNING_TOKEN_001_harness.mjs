import assert from "node:assert/strict";
import fs from "node:fs";

const read=(path)=>fs.readFileSync(new URL(`../${path}`,import.meta.url),"utf8");
const html=read("public/index.html");
const app=read("public/assets/app.js");
const worker=read("worker/index.js");
const maintainer=read("public/assets/system-maintainer-learning.js");
const administrators=read("worker/administrator.js");

let pass=0;
function test(name,fn){try{fn();pass+=1;console.log(`PASS ${pass}: ${name}`);}catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}}

test("Founder logo is packaged and used on Arbor Vitae Learning surfaces",()=>{
  assert.equal(fs.existsSync(new URL("../public/assets/logos/arbor-vitae-founder-20260917.png",import.meta.url)),true);
  assert.match(html,/arbor-vitae-founder-20260917(?:-640)?\.(?:png|webp)/);
  assert.match(html,/id="launcherView"[\s\S]*?arbor-service-logo-frame-learning[\s\S]*?arbor-vitae-founder-20260917-640\.webp/);
});

test("Existing activation contract requires participant name and single-use token for Ruang Sinaps",()=>{
  assert.match(html,/id="learningActivationForm"/);
  assert.match(html,/id="learningActivationName"/);
  assert.match(html,/id="learningActivationToken"/);
  assert.match(html,/Token Ruang Sinaps/);
  assert.match(app,/\/api\/learning\/activate/);
  assert.match(worker,/function normalizeLearningToken\(/);
  assert.match(worker,/LEARNING_TOKEN_STATUS/);
  assert.match(worker,/status:"CLAIMED"/);
  assert.match(worker,/status:"USED"/);
});

test("Ruang Sinaps is independently gated with the existing bounded Learning entitlement",()=>{
  assert.match(worker,/LEARNING_ALLOWED_STATUSES/);
  assert.match(worker,/student_name:typeof source\.student_name/);
  assert.match(worker,/valid_until:addUtcMonthsIso/);
  assert.match(worker,/services:\{acms:\{status,allowed\},learning\}/);
  assert.match(app,/if\(\["bimbel","neurometric"\]\.includes\(next\)&&!sinapsAllowed\)next="sinaps"/);
});

test("Maintainer controls reuse existing unlock and delegated permission while labeling access Ruang Sinaps",()=>{
  assert.match(worker,/handleMaintainerLearning[\s\S]*?authorizedMaintainerUser\(request,env,\{permission:"learning\.manage/);
  assert.match(worker,/handleMaintainerLearning[\s\S]*?validateMaintainerUnlock\(request,env,auth\)/);
  assert.match(administrators,/"learning\.manage"/);
  assert.match(html,/id="systemMaintainerCardLearning"/);
  assert.match(html,/Buat token Ruang Sinaps/);
  assert.match(maintainer,/\/api\/maintainer-learning/);
});

test("Arbor Vitae Learning opens publicly; authenticated users only recheck status to reveal Ruang Sinaps",()=>{
  assert.match(app,/async function openLearningWorkspace\(\{historyMode="push",section="home"\}=\{\}\)[\s\S]*?showLearningWorkspace\(state\.access\|\|\{\},\{historyMode,section\}\);[\s\S]*?if\(!state\.user\|\|!state\.session\)return;[\s\S]*?fetchAccessStatus\(\)/);
  assert.match(html,/id="learningWorkspaceView"/);
  assert.match(html,/id="learningMenuEncephalon"/);
  assert.match(html,/id="learningMenuArea17"/);
  assert.match(html,/id="learningMenuSinaps"/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-LEARNING-TOKEN-001 UPDATED FOR RUANG SINAPS: ${pass}/5 PASS`);
