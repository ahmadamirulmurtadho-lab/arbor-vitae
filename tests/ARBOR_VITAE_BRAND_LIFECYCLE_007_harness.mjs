import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(rel)=>fs.readFileSync(path.join(ROOT,rel),"utf8");
const html=read("public/index.html");
const app=read("public/assets/app.js");
const css=read("public/assets/arbor-vitae-launcher.css");
const personalization=read("public/assets/personalization-hotfix7g.js");
const branding=read("public/assets/branding-identity-r7i-hotfix1.js");
const loginBranding=read("public/assets/login-branding-hotfix7c.js");
const logoCache=read("public/assets/login-logo-cache.js");

let pass=0;
function test(name,fn){try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}}

test("Founder-approved ACMS logo assets are packaged and legacy shield asset is removed",()=>{
  assert.equal(fs.existsSync(path.join(ROOT,"public/assets/logos/acms-founder-finance-tree-20260917.png")),true);
  assert.equal(fs.existsSync(path.join(ROOT,"public/assets/logos/acms-founder-finance-tree-20260917-640.webp")),true);
  assert.equal(fs.existsSync(path.join(ROOT,"public/assets/logos/acms-shield-ekg.svg")),false);
  assert.ok(fs.statSync(path.join(ROOT,"public/assets/logos/acms-founder-finance-tree-20260917-640.webp")).size<150*1024);
});

test("Active default ACMS branding points to the new mark",()=>{
  const expected=/acms-founder-finance-tree-20260917-640\.webp/;
  assert.match(branding,expected);
  assert.match(loginBranding,expected);
  assert.match(logoCache,expected);
  assert.match(personalization,expected);
  assert.doesNotMatch([html,app,css,personalization,branding,loginBranding,logoCache].join("\n"),/acms-shield-ekg\.svg/);
});

test("Launcher exposes stable service-mark hooks and current logo sources",()=>{
  assert.match(html,/data-arbor-service-mark="learning"[^>]+arbor-vitae-founder-20260917-640\.webp\?v=av-brand-lifecycle-007/);
  assert.match(html,/data-arbor-service-mark="acms"[^>]+acms-founder-finance-tree-20260917-640\.webp\?v=av-brand-lifecycle-007/);
});

test("Launcher restores service logos every time it is shown",()=>{
  assert.match(app,/const ARBOR_SERVICE_MARKS=Object\.freeze/);
  assert.match(app,/function restoreLauncherServiceMarks\(\)/);
  assert.match(app,/syncLauncherAccess\(\);restoreLauncherServiceMarks\(\);el\("launcherView"\)\?\.classList\.remove\("hidden"\);requestAnimationFrame\(\(\)=>restoreLauncherServiceMarks\(\)\)/);
  assert.match(app,/image\.hidden=false;image\.removeAttribute\("hidden"\);image\.removeAttribute\("aria-hidden"\)/);
});

test("Launcher image CSS cannot leave service marks invisible after service return",()=>{
  assert.match(css,/\.arbor-service-logo-frame img\{[\s\S]*display:block!important;[\s\S]*visibility:visible!important;[\s\S]*opacity:1!important;/);
});

test("Account logout is an accessible circular power icon control",()=>{
  assert.match(html,/aria-label="Keluar Akun" class="button arbor-logout-button" id="launcherLogoutButton" title="Keluar Akun"/);
  assert.match(html,/class="arbor-power-icon"/);
  assert.match(css,/\.arbor-logout-button\{[\s\S]*width:50px;[\s\S]*height:50px;[\s\S]*border-radius:999px!important;/);
});

test("Candidate identity and cache revision advance to 007",()=>{
  assert.match(html,/ARBOR-VITAE-BETA-(?:BRAND-LIFECYCLE-007|HIERARCHICAL-BACK-008|LEARNING-SCAFFOLD-009|ACCOUNT-REGISTRATION-010|LEARNING-EXPERIENCE-011)-20260917/);
  assert.match(html,/arbor-vitae-launcher\.css\?v=(?:arbor-vitae-brand-lifecycle-007|arbor-vitae-learning-scaffold-009|arbor-vitae-learning-experience-011)/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-BRAND-LIFECYCLE-007: ${pass}/7 PASS`);
