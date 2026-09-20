import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const phone=read('public/assets/focus-companion-phone.js');
const css=read('public/assets/focus-companion-phone.css');

const checks=[];
async function check(name,fn){
  try{await fn();checks.push([name,true]);console.log('PASS',name)}
  catch(error){checks.push([name,false,error.message]);console.error('FAIL',name,error.message)}
}
const block=(start,end)=>{
  const a=phone.indexOf(start); assert(a>=0,`missing ${start}`);
  const b=phone.indexOf(end,a+start.length); assert(b>a,`missing ${end}`);
  return phone.slice(a,b);
};

await check('Version marker advanced to UX-COMP-003',()=>assert(phone.includes('1.6.0-alpha5-ux-comp-003')));
await check('Only Companion phone assets advance cache-bust to UX-COMP-003',()=>{
  assert(html.includes('focus-companion-phone.css?v=ux-comp-003'));
  assert(html.includes('focus-companion-phone.js?v=ux-comp-003'));
  assert(html.includes('companion-chat.css?v=ux-comp-fullscreen-001'));
});
await check('Mockup center control remains wired to goHome',()=>assert(phone.includes('el("companionHomeButton")?.addEventListener("click",goHome)')));
await check('Mockup center control is clickable when device is off',()=>{
  assert(css.includes('.focus-companion-panel:not([hidden])[data-device-state="off"] .companion-home-indicator-button'));
  assert(css.includes('pointer-events:auto !important'));
  assert(css.includes('opacity:.94 !important'));
});
await check('Mockup center control is clickable when device is asleep',()=>{
  assert(css.includes('.focus-companion-panel:not([hidden])[data-device-state="sleep"] .companion-home-indicator-button'));
});
await check('Center press powers on off Companion before any exit path',()=>{
  const b=block('function goHome()','function openApp');
  const recovery=b.indexOf('if(deviceState==="off") { boot(); unlock(); return; }');
  const exit=b.indexOf('if(requestExitCompanionImmersive()) return;');
  assert(recovery>=0 && exit>recovery);
});
await check('Center press wakes sleeping Companion before any exit path',()=>{
  const b=block('function goHome()','function openApp');
  const recovery=b.indexOf('if(deviceState==="sleep") { wake(); unlock(); return; }');
  const exit=b.indexOf('if(requestExitCompanionImmersive()) return;');
  assert(recovery>=0 && exit>recovery);
});
await check('Center press unlocks locked Companion before any exit path',()=>{
  const b=block('function goHome()','function openApp');
  const recovery=b.indexOf('if(deviceState==="locked") { unlock(); return; }');
  const exit=b.indexOf('if(requestExitCompanionImmersive()) return;');
  assert(recovery>=0 && exit>recovery);
});
await check('App -> Home hierarchy is checked before viewport/fullscreen exit logic',()=>{
  const b=block('function goHome()','function openApp');
  const home=b.indexOf('if(currentView!=="home") { showView("home"); return; }');
  const mobile=b.indexOf('if(MOBILE_QUERY?.matches && isFullscreen() && isCompanionImmersive())');
  const exit=b.indexOf('if(requestExitCompanionImmersive()) return;');
  assert(home>=0 && mobile>home && exit>mobile);
});
await check('Mobile Companion Home dismisses Companion only, preserving Focus fullscreen',()=>{
  const b=block('function goHome()','function openApp');
  assert(b.includes('dismissCompanionToFocusBackground();'));
  const d=block('function dismissCompanionToFocusBackground()','async function summonFromCenterControl');
  assert(d.includes('node.hidden=true'));
  assert(d.includes('setCompanionImmersive(false)'));
  assert(!d.includes('acms:focus-background-exit-request'));
});
await check('Fullscreen exit request remains available only after Home hierarchy path',()=>{
  const b=block('function goHome()','function openApp');
  assert(b.indexOf('if(requestExitCompanionImmersive()) return;') > b.indexOf('if(currentView!=="home") { showView("home"); return; }'));
});
await check('Persistent mobile center launcher remains available after Companion dismissal',()=>{
  assert.equal((html.match(/id="companionCenterControlButton"/g)||[]).length,1);
  assert(css.includes('body.focus-background-mode:not(.companion-immersive-mode) .companion-center-launcher'));
  assert(phone.includes('el("companionCenterControlButton")?.addEventListener("click",summonFromCenterControl)'));
});
await check('Persistent launcher still summons, boots and unlocks hidden Companion',()=>{
  const b=block('async function summonFromCenterControl()','function animationDuration');
  assert(b.includes('await summon()'));
  assert(b.includes('if(deviceState==="off") await boot()'));
  assert(b.includes('if(deviceState==="sleep") wake()'));
  assert(b.includes('if(deviceState==="locked") unlock()'));
});
await check('Desktop proportional immersive rules from UX-COMP-002 are preserved',()=>{
  assert(css.includes('width:min(calc(100% - 96px),900px)'));
  assert(css.includes('grid-template-columns:repeat(2,minmax(220px,1fr))'));
  assert(css.includes('width:min(calc(100% - 72px),1120px)'));
});
await check('True fullscreen Companion contract remains edge-to-edge',()=>{
  assert(css.includes('width:100vw !important'));
  assert(css.includes('height:100dvh !important'));
  assert(css.includes('border-radius:0 !important'));
});
await check('Global fullscreen exit control remains hidden while Companion is immersive',()=>assert(css.includes('body.companion-immersive-mode #exitFocusBackgroundButton { display:none !important; }')));
await check('No database/auth/provider files are referenced by new UX-COMP-003 marker',()=>{
  const files=['worker/index.js','worker/ai/provider-router.js','public/assets/app.js'];
  for(const f of files) assert(!read(f).includes('UX-COMP-003'));
});

const passed=checks.filter((x)=>x[1]).length;
console.log(`UX-COMP-003 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
