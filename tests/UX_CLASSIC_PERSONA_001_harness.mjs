import fs from 'node:fs';
import assert from 'node:assert/strict';

const read=(p)=>fs.readFileSync(p,'utf8');
const root=new URL('../',import.meta.url).pathname;
const html=read(root+'public/index.html');
const font=read(root+'public/assets/acms-classic-typeface.css');
const ami=read(root+'public/assets/companion-ami-chat.js');
const chatCss=read(root+'public/assets/companion-chat.css');
const fifi=read(root+'public/assets/companion-fifi-generic-engine.js');
const worker=read(root+'worker/index.js');
const chat=read(root+'public/assets/companion-chat.js');
let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log('PASS',name);}catch(e){fail++;console.error('FAIL',name,e.message)}}

await check('01 Times New Roman stylesheet is loaded',()=>assert(html.includes('acms-classic-typeface.css?v=typeface-times-001')));
await check('02 Times New Roman is screen-only',()=>assert(font.includes('@media screen')&&font.includes('"Times New Roman"')));
await check('03 recovery technical textarea stays monospace',()=>assert(font.includes('.forgot-password-recovery textarea')&&font.includes('ui-monospace')));
await check('04 Ami mobile back resets scroll',()=>assert(ami.includes('function resetSurfaceScroll')&&ami.includes('resetSurfaceScroll();')));
await check('05 Ami avoids autofocus on coarse/mobile pointer',()=>assert(ami.includes('isCoarsePointer()||window.innerWidth<=760')));
await check('06 Ami back owns touch/click events',()=>assert(ami.includes('touchend')&&ami.includes('pointerdown')&&ami.includes('stopPropagation')));
await check('07 Ami back is marked no-drag',()=>assert(ami.includes('backButton.dataset.companionNoDrag="true"')));
await check('08 Ami back touch target is hardened',()=>assert(chatCss.includes('#amiChatBackButton')&&chatCss.includes('touch-action:manipulation')));
await check('09 Fifi provider persona is expressive/playful',()=>assert(worker.includes('sedikit centil/playful')&&worker.includes('umumnya 1–2 emoji')));
await check('10 Fafa provider persona is expressive/playful',()=>assert(worker.includes('sedikit jahil/centil')&&worker.includes('Fafa boleh lebih jahil/centil')));
await check('11 light controls are explicitly concise',()=>assert(worker.includes('GAYA RESPONS RINGAN')&&worker.includes('maksimal 1–2 kalimat pendek')));
await check('12 safety/risk clarity overrides playful style',()=>assert(worker.includes('kejelasan dan ketepatan mengalahkan gaya centil')));
await check('13 Fifi memory style carries expressive rule',()=>assert(chat.includes('ekspresif, sedikit centil/playful')&&chat.includes('Untuk kontrol ringan, jawab satu kalimat pendek')));
await check('14 local Fifi music reply is short and expressive',()=>assert(fifi.includes('Musiknya udah dimatikan yaa')&&fifi.includes('Browser menunggu satu sentuhan/interaksi')));
await check('15 local Fifi navigation reply is short and expressive',()=>assert(fifi.includes('Udah kubukain Dashboard Arus Kas yaa')));
await check('16 local Fifi Pomodoro reply is short and expressive',()=>assert(fifi.includes('Pomodoro jalan yaa')&&fifi.includes('Aku jedain dulu Pomodoronya')));
await check('17 protected identity contract remains',()=>assert(worker.includes('PROTECTED IDENTITY')));
await check('18 strong confirmation contract remains',()=>assert(worker.includes('strong confirmation')&&worker.includes('STRONG_CONFIRMATION_REQUIRED')));

console.log(`UX_CLASSIC_PERSONA_001 ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
