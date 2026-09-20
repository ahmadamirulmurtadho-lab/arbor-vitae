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

await check('Version marker advanced to UX-COMP-002',()=>assert(phone.includes('1.6.0-alpha5-ux-comp-002')));
await check('Persistent mobile center launcher exists exactly once',()=>assert.equal((html.match(/id="companionCenterControlButton"/g)||[]).length,1));
await check('Launcher is outside hidden Companion panel',()=>{
  const panelEnd=html.indexOf('</section>\n<button aria-label="Hidupkan Companion" class="companion-center-launcher"');
  assert(panelEnd>0);
});
await check('Launcher is visible only in mobile Focus Background when Companion is not immersive',()=>{
  assert(css.includes('body.focus-background-mode:not(.companion-immersive-mode) .companion-center-launcher'));
  assert(css.includes('@media screen and (max-width:980px)'));
  assert(css.includes('.companion-center-launcher { display:none; }'));
});
await check('Mobile center launcher summons Companion',()=>assert(phone.includes('companionCenterControlButton')&&phone.includes('summonFromCenterControl')));
await check('Summon path powers on and unlocks Companion to Home',()=>{
  const b=block('async function summonFromCenterControl()','function animationDuration');
  assert(b.includes('await summon()'));
  assert(b.includes('if(deviceState==="off") await boot()'));
  assert(b.includes('if(deviceState==="sleep") wake()'));
  assert(b.includes('if(deviceState==="locked") unlock()'));
});
await check('Mobile center control is hierarchical: app -> Home before dismiss',()=>{
  const b=block('function goHome()','function openApp');
  const home=b.indexOf('if(currentView!=="home") { showView("home"); return; }');
  const dismiss=b.indexOf('dismissCompanionToFocusBackground()');
  assert(home>=0&&dismiss>home);
});
await check('Mobile Home -> center control dismisses Companion without leaving Focus Background',()=>{
  const b=block('function dismissCompanionToFocusBackground()','async function summonFromCenterControl');
  assert(b.includes('node.hidden=true'));
  assert(b.includes('setCompanionImmersive(false)'));
  assert(!b.includes('acms:focus-background-exit-request'));
});
await check('Mobile off/sleep/locked center control wakes/unlocks rather than exiting',()=>{
  const b=block('function goHome()','function openApp');
  assert(b.includes('if(deviceState==="off") { boot(); unlock(); return; }'));
  assert(b.includes('if(deviceState==="sleep") { wake(); unlock(); return; }'));
  assert(b.includes('if(deviceState==="locked") { unlock(); return; }'));
});
await check('Desktop retains existing immersive-exit behavior',()=>{
  const b=block('function goHome()','function openApp');
  assert(b.indexOf('if(MOBILE_QUERY?.matches && isCompanionImmersive())')>=0);
  assert(b.includes('if(requestExitCompanionImmersive()) return;'));
});
await check('Desktop Home uses bounded content width',()=>{
  assert(css.includes('width:min(calc(100% - 96px),900px)'));
  assert(css.includes('width:min(calc(100% - 96px),780px)'));
});
await check('Desktop Home preserves two-column app hierarchy',()=>assert(css.includes('grid-template-columns:repeat(2,minmax(220px,1fr))')));
await check('Desktop app icons scale up proportionally',()=>assert(css.includes('width:clamp(72px,6vw,88px)')&&css.includes('height:clamp(72px,6vw,88px)')));
await check('Desktop Dokter Ami gets bounded readable width',()=>assert(css.includes('.ami-shell')&&css.includes('width:min(calc(100% - 72px),1120px)')));
await check('Desktop Pomodoro gets bounded readable width',()=>assert(css.includes('width:min(calc(100% - 72px),900px)')));
await check('Desktop Calendar and Settings get bounded readable width',()=>{
  assert(css.includes('.companion-calendar-shell'));
  assert(css.includes('.companion-settings-shell'));
  assert(css.includes('width:min(calc(100% - 72px),1000px)'));
});
await check('Existing immersive viewport contract remains edge-to-edge',()=>{
  assert(css.includes('body.companion-immersive-mode .focus-companion-panel'));
  assert(css.includes('width:100vw !important'));
  assert(css.includes('height:100dvh !important'));
  assert(css.includes('border-radius:0 !important'));
});
await check('Global Focus fullscreen exit remains hidden while Companion immersive',()=>assert(css.includes('body.companion-immersive-mode #exitFocusBackgroundButton { display:none !important; }')));
await check('Print does not expose new center launcher',()=>assert(css.includes('@media print')&&css.includes('.companion-center-launcher { display:none !important; }')));
await check('Cache-bust markers advanced only for changed Companion phone assets',()=>{
  assert(html.includes('focus-companion-phone.css?v=ux-comp-002'));
  assert(html.includes('focus-companion-phone.js?v=ux-comp-002'));
  assert(html.includes('companion-chat.css?v=ux-comp-fullscreen-001'));
});

const passed=checks.filter((x)=>x[1]).length;
console.log(`UX-COMP-002 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
