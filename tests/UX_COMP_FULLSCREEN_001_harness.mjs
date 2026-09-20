import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const phone=read('public/assets/focus-companion-phone.js');
const phoneCss=read('public/assets/focus-companion-phone.css');
const chatCss=read('public/assets/companion-chat.css');
const board=read('public/assets/focus-board.js');

const checks=[];
async function check(name,fn){try{await fn();checks.push([name,true]);console.log('PASS',name)}catch(e){checks.push([name,false,e.message]);console.error('FAIL',name,e.message)}}

await check('Immersive mode has dedicated body class',()=>assert(phone.includes('companion-immersive-mode')&&phone.includes('function setCompanionImmersive(active)')));
await check('Fullscreen event enters immersive only with active Companion',()=>assert(phone.includes('const enabled=Boolean(active && isFullscreen() && panel() && !panel().hidden)')));
await check('Pre-immersive dock layout is captured',()=>assert(phone.includes('preImmersiveLayout={...currentLayout}')));
await check('Exiting fullscreen restores prior dock layout',()=>assert(phone.includes('const restore=preImmersiveLayout')&&phone.includes('if(restore) applyLayout(restore)')));
await check('Middle/home control exits immersive even before awake-state home handling',()=>{const block=phone.slice(phone.indexOf('function goHome()'),phone.indexOf('function openApp',phone.indexOf('function goHome()')));assert(block.indexOf('requestExitCompanionImmersive()')>=0&&block.indexOf('requestExitCompanionImmersive()')<block.indexOf('deviceState !== \"awake\"')&&phone.includes('source:"companion-home"'));});
await check('Focus Board owns fullscreen exit request',()=>assert(board.includes('acms:focus-background-exit-request')&&board.includes('exitBackgroundMode')));
await check('Immersive entry focuses middle/home exit control',()=>assert(board.includes('document.body.classList.contains("companion-immersive-mode") ? el("companionHomeButton")')));
await check('Desktop and mobile use the same immersive viewport path',()=>assert(!phone.includes('applyMobileFullscreenMaxLayout')&&!phone.includes('preMobileFullscreenLayout')));
await check('Drag is disabled in immersive mode',()=>assert(phone.includes('function beginDrag(event)')&&phone.includes('isCompanionImmersive() || !gestureAllowed(event)')));
await check('Surface drag is disabled in immersive mode',()=>assert(phone.includes('function beginSurfaceDrag(event)')&&phone.includes('if (isCompanionImmersive() || !gestureAllowed(event)')));
await check('Resize is disabled in immersive mode',()=>assert(phone.includes('function beginEdgeResize(event)')&&phone.includes('isCompanionImmersive() || !gestureAllowed(event)')));
await check('Immersive viewport fills the screen',()=>assert(phoneCss.includes('body.companion-immersive-mode .focus-companion-panel')&&phoneCss.includes('width:100vw !important')&&phoneCss.includes('height:100dvh !important')));
await check('Phone chassis visual is flattened in immersive mode',()=>assert(phoneCss.includes('body.companion-immersive-mode .focus-companion-chassis')&&phoneCss.includes('border-radius:0 !important')&&phoneCss.includes('box-shadow:none !important')));
await check('Phone hardware chrome is hidden in immersive mode',()=>assert(phoneCss.includes('.companion-power-button')&&phoneCss.includes('.companion-dynamic-island')&&phoneCss.includes('.companion-edge-hitbox { display:none !important; }')));
await check('Companion screen becomes edge-to-edge',()=>assert(phoneCss.includes('body.companion-immersive-mode .focus-companion-screen')&&phoneCss.includes('border:0 !important')&&phoneCss.includes('border-radius:0 !important')));
await check('Existing global focus exit button is hidden during Companion immersive',()=>assert(phoneCss.includes('body.companion-immersive-mode #exitFocusBackgroundButton { display:none !important; }')));
await check('Middle/home exit handle stays available',()=>assert(phoneCss.includes('body.companion-immersive-mode .companion-home-indicator-button')&&phoneCss.includes('pointer-events:auto !important')));
await check('Screen zoom transform cannot shrink fullscreen canvas',()=>assert(phoneCss.includes('body.companion-immersive-mode .companion-zoomable-surface')&&phoneCss.includes('transform:none !important')));
await check('Fullscreen chat gets desktop readable content width',()=>assert(chatCss.includes('width:min(100%,1100px)')&&chatCss.includes('font-size:clamp(.82rem,1.15vw,.98rem)')));
await check('Fullscreen chat retains explicit mobile responsive rules',()=>assert(chatCss.includes('@media screen and (max-width:650px)')&&chatCss.includes('body.companion-immersive-mode .companion-chat-message { max-width:92%; }')));
await check('No new fullscreen button or duplicate control added',()=>assert.equal((html.match(/id="enterFocusBackgroundButton"/g)||[]).length,1));
await check('Existing Focus Background label preserved',()=>assert(html.includes('id="enterFocusBackgroundButton" type="button">Mode latar penuh</button>')));
await check('Fullscreen assets use cache-bust markers',()=>assert(html.includes('focus-companion-phone.js?v=ux-comp-fullscreen-001')&&html.includes('focus-companion-phone.css?v=ux-comp-fullscreen-001')&&html.includes('companion-chat.css?v=ux-comp-fullscreen-001')));

const passed=checks.filter(x=>x[1]).length;
console.log(`UX-COMP-FULLSCREEN-001 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
