import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=(p)=>fs.readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const html=read('public/index.html');
const css=read('public/assets/arbor-vitae-launcher.css');
const app=read('public/assets/app.js');
let pass=0;
function test(name,fn){try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}catch(e){console.error(`FAIL ${pass+1}: ${name}: ${e.message}`);process.exitCode=1;}}

test('Launcher direct Anime backgrounds win legacy center-screen cascade without tint',()=>{
  assert.match(css,/#launcherView\[data-login-background="masculina"\][\s\S]*?background-image:url\("\.\/anime\/masculina\/experience-background-approved\.png"\)!important;/);
  assert.match(css,/#launcherView\[data-login-background="feminina"\][\s\S]*?background-image:url\("\.\/anime\/feminina\/experience-background-approved\.png"\)!important;/);
  assert.match(css,/\.arbor-launcher-screen::before\{[\s\S]*?background:none!important;[\s\S]*?\.arbor-launcher-screen::after\{[\s\S]*?background:none!important;[\s\S]*?opacity:0!important;/);
  assert.match(css,/#launcherView,[\s\S]*?z-index:1;/);
});

test('Explicit auth appearance is tagged as launcher source and retained across async account appearance restoration',()=>{
  assert.match(app,/launcherAppearance: null, launcherAppearanceSource: null/);
  assert.match(app,/state\.launcherAppearanceSource="auth";/);
  assert.match(app,/function syncLauncherAppearanceFromLoginEvent\(event\)/);
  assert.match(app,/if\(state\.launcherAppearanceSource!=="auth"\)/);
  assert.match(app,/applyLauncherAppearance\(\);[\s\S]*?renderLauncherAnime\(\);/);
  assert.match(app,/addEventListener\("acms:login-appearance-change",syncLauncherAppearanceFromLoginEvent\)/);
});

test('Launcher appearance source resets with logout and trusted-device live-session exit',()=>{
  const resets=(app.match(/state\.launcherAppearance=null;state\.launcherAppearanceSource=null;/g)||[]).length;
  assert.ok(resets>=2,`expected >=2 resets, got ${resets}`);
});

test('Visual continuity 006 contract remains inherited by this successor candidate',()=>{
  assert.match(html,/ARBOR-VITAE-BETA-(?:VISUAL-CONTINUITY-006|BRAND-LIFECYCLE-007|HIERARCHICAL-BACK-008|LEARNING-SCAFFOLD-009|ACCOUNT-REGISTRATION-010|LEARNING-EXPERIENCE-011)-20260917/);
  assert.match(html,/arbor-vitae-launcher\.css\?v=arbor-vitae-(?:visual-continuity-006|brand-lifecycle-007|learning-scaffold-009|learning-experience-011)/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nARBOR-VITAE-VISUAL-CONTINUITY-006: ${pass}/4 PASS`);
