import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const phone=read('public/assets/focus-companion-phone.js');
const app=read('public/assets/app.js');
const trusted=read('public/assets/trusted-device-login.js');

const checks=[];
async function check(name,fn){try{await fn();checks.push([name,true]);console.log('PASS',name)}catch(e){checks.push([name,false,e.message]);console.error('FAIL',name,e.message)}}

await check('Companion boot screen markup removed',()=>assert(!html.includes('id="companionBootScreen"')&&!html.includes('data-companion-screen="boot"')));
await check('Companion boot logo/progress markup removed',()=>assert(!html.includes('companionBootLogo')&&!html.includes('companionBootProgress')));
await check('Companion runtime no longer enters booting state',()=>assert(!phone.includes('setDeviceState("booting")')));
await check('Companion runtime no longer activates boot screen',()=>assert(!phone.includes('setActiveScreen("boot")')));
await check('Companion runtime no longer runs global boot sequence',()=>assert(!phone.includes('ACMSBootExperience?.runBootSequence')));
await check('Companion local boot chime helper removed',()=>assert(!phone.includes('function playBootChime()')&&!phone.includes('COMPANION_BOOT_VOLUME')));
await check('Power-on API preserved for compatibility',()=>assert(phone.includes('powerOn:()=>{if(deviceState==="off")boot()}')));
await check('Power-on now lands on lock state',()=>assert(phone.includes('UX-COMP-001: Companion power-on is intentionally immediate.')&&phone.includes('setDeviceState("locked")')&&phone.includes('setActiveScreen("lock")')));
await check('Companion sound copy no longer promises boot chime',()=>assert(html.includes('Bunyi tombol dan suara interaksi.')&&!html.includes('Boot chime dan bunyi tombol.')));
await check('Companion runtime cache key remains versioned after UX-COMP-001',()=>assert(/focus-companion-phone\.js\?v=[^"']+/.test(html)));
await check('Global trusted-device boot markup preserved',()=>assert(html.includes('id="trustedBootView"')&&html.includes('id="trustedBootSequence"')));
await check('Global boot runtime preserved',()=>assert(html.includes('acms-boot-experience.js')&&trusted.includes('runStartupBoot')&&trusted.includes('ACMSBootExperience?.runBootSequence')));
await check('Login startup still calls trusted-device boot path',()=>assert(app.includes('ACMSTrustedDevice.runStartupBoot')));
await check('Login boot not modified by UX-COMP-001',()=>assert(trusted.includes('Boot ACMS sedang berjalan.')));

const passed=checks.filter(x=>x[1]).length;
console.log(`ARCH-INVENTORY-001 + UX-COMP-001 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
