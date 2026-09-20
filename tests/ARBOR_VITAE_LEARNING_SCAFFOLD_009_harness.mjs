import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(rel)=>fs.readFileSync(path.join(ROOT,rel),"utf8");
const html=read("public/index.html");
const app=read("public/assets/app.js");
const css=read("public/assets/arbor-vitae-launcher.css");
const maintainer=read("public/assets/system-maintainer-learning.js");
const worker=read("worker/index.js");
let pass=0;
function test(name,fn){try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}}

test("Successor candidate preserves Learning Scaffold 009 with fresh app cache revision",()=>{
  assert.match(html,/ARBOR-VITAE-BETA-(?:LEARNING-SCAFFOLD-009|ACCOUNT-REGISTRATION-010|LEARNING-EXPERIENCE-011)-20260917/);
  assert.match(html,/arbor=(?:009|010|011)/);
  assert.match(html,/arbor-vitae-launcher\.css\?v=arbor-vitae-learning-(?:scaffold-009|experience-011)/);
});

test("Arbor Vitae Learning has a public entry from the login surface",()=>{
  assert.match(html,/id="openPublicLearningButton"[^>]*>Buka Arbor Vitae Learning</);
  assert.match(html,/Encephalon dan Area 17 dapat dibuka tanpa login/);
  assert.match(app,/el\("openPublicLearningButton"\)\?\.addEventListener\("click",\(\)=>\{void openLearningWorkspace\(\);\}\)/);
  assert.match(app,/async function openLearningWorkspace[\s\S]*?showLearningWorkspace\([\s\S]*?if\(!state\.user\|\|!state\.session\)return;/);
});

test("Canonical primary navigation is Encephalon, Area 17, and Ruang Sinaps",()=>{
  assert.match(html,/id="learningMenuEncephalon"[\s\S]*?<strong>Encephalon<\/strong>[\s\S]*?<small>General Library<\/small>/);
  assert.match(html,/id="learningMenuArea17"[\s\S]*?<strong>Area 17<\/strong>[\s\S]*?<small>Visual Learning<\/small>/);
  assert.match(html,/id="learningMenuSinaps"[\s\S]*?<strong>Ruang Sinaps<\/strong>[\s\S]*?<small>Bimbingan Belajar Eksklusif<\/small>/);
  assert.doesNotMatch(html,/Visual Cortex|Synapse Room|Neurometrics|Encephalon Library/);
});

test("Encephalon and Area 17 contain only approved placeholder content",()=>{
  const start=html.indexOf('id="learningWorkspaceView"');
  const end=html.indexOf('id="forgotPasswordView"');
  const learningShell=html.slice(start,end>start?end:undefined);
  assert.match(learningShell,/id="learningEncephalonPanel"[\s\S]*?Perpustakaan pembelajaran Arbor Vitae sedang disiapkan\./);
  assert.match(learningShell,/id="learningArea17Panel"[\s\S]*?Ruang pembelajaran visual sedang disiapkan\./);
  assert.doesNotMatch(learningShell,/youtube\.com|youtu\.be|drive\.google\.com|<video|<iframe/);
});

test("Ruang Sinaps reuses existing token entitlement instead of creating a new auth/backend path",()=>{
  assert.match(html,/Token Ruang Sinaps/);
  assert.match(html,/id="learningActivationForm"/);
  assert.match(app,/accessControlRequest\("\/api\/learning\/activate"/);
  assert.match(worker,/function normalizeLearningToken\(/);
  assert.match(worker,/LEARNING_TOKEN_STATUS/);
  assert.match(app,/showLearningActivation[\s\S]*?if\(!state\.user\|\|!state\.session\)/);
});

test("NeuroMetric is nested under unlocked Ruang Sinaps and uses the exact placeholder",()=>{
  assert.match(html,/id="learningSinapsUnlockedState"[\s\S]*?id="learningMenuNeurometric"[\s\S]*?<strong>NeuroMetric<\/strong>/);
  assert.match(html,/id="learningNeurometricPanel"[\s\S]*?Ringkasan perkembangan belajar akan tersedia di sini\./);
  assert.match(app,/if\(\["bimbel","neurometric"\]\.includes\(next\)&&!sinapsAllowed\)next="sinaps"/);
});

test("System Maintainer language now scopes existing token controls to Ruang Sinaps",()=>{
  assert.match(html,/Ruang Sinaps — Arbor Vitae Learning/);
  assert.match(html,/Buat token Ruang Sinaps/);
  assert.match(maintainer,/learning-sinaps-009/);
  assert.match(maintainer,/Ruang Sinaps/);
});

test("Responsive Learning shell has three-column desktop and single-column mobile navigation",()=>{
  assert.match(css,/\.arbor-learning-primary-nav\{[\s\S]*?grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css,/@media \(max-width:720px\)[\s\S]*?\.arbor-learning-primary-nav\{grid-template-columns:1fr/);
  assert.match(css,/\.arbor-learning-public-shell\{[\s\S]*?width:min\(100%,(?:980|1160)px\)/);
});

test("No database, RLS, auth provider, or new external library is introduced by the scaffold files",()=>{
  for(const text of [html,app,css,maintainer]){
    assert.doesNotMatch(text,/CREATE TABLE|ALTER TABLE|CREATE POLICY|service_role|new Supabase|pgvector/i);
  }
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-LEARNING-SCAFFOLD-009: ${pass}/9 PASS`);
