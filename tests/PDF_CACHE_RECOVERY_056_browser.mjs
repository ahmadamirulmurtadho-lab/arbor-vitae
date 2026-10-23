import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {PDFDocument,StandardFonts,pushGraphicsState,popGraphicsState,scale,drawObject} from 'pdf-lib';
import {chromium} from 'playwright';
import {PDFJS_RUNTIME_HASHES} from '../scripts/verify-pdfjs-runtime.mjs';

const root=new URL('../public/',import.meta.url),html=await readFile(new URL('index.html',root),'utf8');
const start=html.indexOf('<section class="learning-document-reader hidden"'),end=html.indexOf('</section>',html.indexOf('</section>',html.indexOf('learning-document-text-panel',start))+10)+10;
const shell=html.slice(start,end),book='10000000-0000-4000-8000-000000000056',user='20000000-0000-4000-8000-000000000056';
const build='ARBOR-FOCUSED-062-RC1',legacyCache='arbor-pdf-runtime-5.6.205-054',currentCache='arbor-pdf-runtime-5.6.205-060';
const document=await PDFDocument.create(),font=await document.embedFont(StandardFonts.Helvetica);
for(let page=1;page<=3;page++){const sheet=document.addPage([600,800]);sheet.drawText('Cache recovery fixture page '+page,{x:45,y:700,size:20,font});sheet.drawText('OFFSCREEN_BOTTOM_'+page,{x:45,y:35,size:20,font});}
const original=await document.save({useObjectStreams:false});
function paddedPdf(length){
 const trailer=new TextEncoder().encode('\n'+new TextDecoder().decode(original).match(/startxref\s+\d+\s+%%EOF/)[0]);
 const bytes=new Uint8Array(length).fill(32);bytes.set(original);bytes.set(trailer,length-trailer.length);return bytes;
}
const small=paddedPdf(1018044),large=paddedPdf(55*1024*1024);
const realPdfPath=process.env.ARBOR_PDF_RECOVERY_REAL_PDF;
const setup=`window.owner='${user}';window.contentRequests=0;window.fullFetches=0;window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:owner}),requestLearningLibraryContentInfo:async()=>({totalBytes:Number(new URL(location).searchParams.get('large')?${large.length}:${small.length}),sourceProvider:'google_drive',httpStatus:200,fullBufferAllowed:false}),requestLearningLibraryDocument:async(id,load)=>load({url:'/api/learning/library/books/'+id+'/content',httpHeaders:{}}),requestLearningLibraryOfflineRange:async(id,{start,end,signal})=>{contentRequests++;const response=await fetch('/api/learning/library/books/'+id+'/content'+location.search,{headers:{Range:'bytes='+start+'-'+end},signal});if(response.status!==206)throw Error('Fixture range');return {bytes:new Uint8Array(await response.arrayBuffer()),totalBytes:Number(response.headers.get('Content-Range').split('/')[1])};},requestLearningLibraryPdfBytes:async()=>{fullFetches++;throw Error('Full fetch prohibited');},requestLearningLibraryWarm:async()=>({warm:{eligible:false}})};`;

async function fixture(run,{persistent=false,floating=false}={}){
 const app=floating?await readFile(new URL('assets/app.js',root),'utf8'):'';
 const nativeFloating=floating?app.slice(app.indexOf('  let learningCompanionOriginalParent'),app.indexOf('  async function openLearningAdministrator')):'';
 const nativeOpen=floating?app.slice(app.indexOf('    openReaderCompanion:async'),app.indexOf('    getSessionGeneration:',app.indexOf('    openReaderCompanion:async'))):'';
 const floatingSetup=setup+`\nconst el=id=>document.getElementById(id);let authSessionEpoch=0;const state={user:{id:owner},session:{user:{id:owner}},access:{allowed:true},learningSection:'encephalon'};window.gateCalls=0;window.notices=[];window.mediaCalls=0;window.ACMSCompanionConsent={getState:()=>({allowed:false})};function enforceAccessGate(){gateCalls++;throw Error('A network gate must not run for an active Learning workspace.');}function recordServiceNavigation(){}function readArborNavigation(){return null;}function reportError(_code,error){console.error(error.message);}function toast(message){notices.push(message);}function safeErrorText(){return 'Unavailable';}function showLogin(){}${nativeFloating}\nObject.assign(ACMS_APP_BRIDGE,{${nativeOpen}getSessionGeneration:()=>authSessionEpoch,requestCompanionMedia:()=>{mediaCalls++;throw Error('No automatic media upload is permitted.');},isDemoMode:()=>false,notify:message=>notices.push(message)});window.logoutFixture=()=>{owner='';state.user=null;state.session=null;authSessionEpoch++;window.dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:false,userId:null}}));};for(const view of document.querySelectorAll('.center-screen,#appView,#launcherView'))view.classList.add('hidden');el('learningWorkspaceView').classList.remove('hidden');`;
 const state={legacy:false,assetFailure:false,contentRequests:0,rangeRequests:0},csp=(await readFile(new URL('_headers',root),'utf8')).split('\n').find(x=>x.includes('Content-Security-Policy:')).split('Content-Security-Policy: ')[1];
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://fixture');res.setHeader('Cache-Control','no-store');
   if(url.pathname==='/service-worker.js'){
    res.setHeader('Content-Type','text/javascript');res.setHeader('Service-Worker-Allowed','/');return res.end(await readFile(state.legacy?new URL('fixtures/service-worker-054.js',import.meta.url):new URL('service-worker.js',root)));
   }
   if(url.pathname==='/'||url.pathname==='/seed'){
    res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy',csp);
    if(floating){const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/\bdata-href=/g,'href=');return res.end(markup.replace('</body>','<script src="/setup.js"></script>'+['arbor-surface.js','arbor-library-offline.js','arbor-pdf-highlights.js','focus-pomodoro.js','focus-companion-phone.js','companion-premium-presence-r8.js','arbor-document-reader.js','companion-ephemeral-media.js'].map(file=>'<script src="/assets/'+file+'"></script>').join('')+'</body>'));}
    return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>.hidden{display:none!important}</style><link rel="stylesheet" href="/assets/arbor-document-reader.css">'+shell+'<script src="/setup.js"></script><script src="/assets/arbor-library-offline.js"></script><script src="/assets/arbor-pdf-highlights.js"></script>'+(url.pathname==='/seed'?'':'<script src="/assets/arbor-document-reader.js?v=056"></script>'));
   }
   if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(floating?floatingSetup:setup);}
   if(url.pathname.endsWith('/content')){
    if(state.contentStatus){res.writeHead(state.contentStatus,{'Content-Type':'application/json'});return res.end('{}');}
    state.contentRequests++;const bytes=state.realBytes||(state.large?large:small);
    const match=String(req.headers.range||'').match(/bytes=(\d+)-(\d*)/),first=match?Number(match[1]):0,last=match?.[2]?Math.min(Number(match[2]),bytes.length-1):bytes.length-1;
    if(match)state.rangeRequests++;
    res.writeHead(match?206:200,{'Content-Type':'application/pdf','Content-Length':String(last-first+1),'Accept-Ranges':'bytes',...(match?{'Content-Range':`bytes ${first}-${last}/${bytes.length}`}:{})});return res.end(Buffer.from(bytes.subarray(first,last+1)));
   }
   if(!url.pathname.startsWith('/assets/')){res.writeHead(404);return res.end();}
   if(state.assetFailure&&url.pathname.endsWith('pdf.worker.min.mjs')){res.writeHead(503);return res.end('Fixture worker outage');}
   if(state.assetCorrupt&&url.pathname.endsWith('/pdf.min.mjs')){res.setHeader('Content-Type','text/javascript');return res.end('export const version="0.0.0";');}
   if(url.pathname.endsWith('pdf.worker.min.mjs'))res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");
   if(url.pathname.endsWith('openjpeg.wasm')){state.wasmRequests=(state.wasmRequests||0)+1;if(state.wasmFailure){res.writeHead(503);return res.end();}}
   if(url.pathname.endsWith('openjpeg_nowasm_fallback.js'))state.fallbackRequests=(state.fallbackRequests||0)+1;
   const ext=path.extname(url.pathname),types={'.css':'text/css','.wasm':'application/wasm','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wav':'audio/wav'};res.setHeader('Content-Type',types[ext]||'text/javascript');res.end(await readFile(new URL('.'+url.pathname,root)));
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const options={executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']};
 const profile=persistent?await mkdtemp(path.join(os.tmpdir(),'arbor-pdf-056-profile-')):null;
 const browser=persistent?await chromium.launchPersistentContext(profile,options):await chromium.launch(options);
 try{await run(await browser.newPage(),base,state,browser);}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));if(profile)await rm(profile,{recursive:true,force:true});}
}
async function open(page){
 await page.evaluate(book=>{void ArborDocumentReader.openLibraryBook(book,{title:'Controlled 056 PDF',source_provider:'google_drive'});},book);
 await page.waitForFunction(()=>ArborDocumentReader.getState().firstPageVisible||document.querySelector('#learningDocumentRetry')?.offsetParent,null,{timeout:20000});
}
async function message(page,type){return page.evaluate(type=>new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=event=>resolve(event.data);navigator.serviceWorker.controller.postMessage({type},[channel.port2]);}),type);}
async function seed(page,base,state,{legacy=true,poison=true}={}){
 state.legacy=legacy;await page.goto(base+'/seed');
 await page.evaluate(async({book,legacy,poison,legacyCache,currentCache})=>{
  sessionStorage.setItem('fixture-session','preserve-session');localStorage.setItem('fixture-preference','preserve-preference');
  const database=await new Promise(resolve=>{const request=indexedDB.open('fixture-annotation-056',1);request.onupgradeneeded=()=>request.result.createObjectStore('notes');request.onsuccess=()=>resolve(request.result);});
  await new Promise(resolve=>{const tx=database.transaction('notes','readwrite');tx.objectStore('notes').put('preserve-highlight','note');tx.oncomplete=resolve;});database.close();
  await (await caches.open('unrelated-finance-fixture')).put('/fixture-user-asset',new Response('preserve-cache'));
  await ArborLibraryOffline.start(book,{totalBytes:1018044});
  const registration=await navigator.serviceWorker.register('/service-worker.js',{scope:'/',updateViaCache:'none'});await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  await new Promise(resolve=>{const channel=new MessageChannel();channel.port1.onmessage=resolve;registration.active.postMessage({type:'ARBOR_CACHE_PDF_RUNTIME_054'},[channel.port2]);});
  const cache=await caches.open(legacy?legacyCache:currentCache);await cache.put('/fixture-offline.pdf',new Response('preserve-document'));
  if(poison)for(const path of ['/assets/vendor/pdfjs/pdf.min.mjs','/assets/vendor/pdfjs/pdf.worker.min.mjs'])await cache.put(path,new Response('export const version="0.0.0";',{headers:{'Content-Type':'text/javascript'}}));
  if(legacy&&poison){const response=await fetch('/assets/vendor/pdfjs/pdf.min.mjs?fixture-probe=056');if(await response.text()!=='export const version="0.0.0";')throw Error('Legacy cache bug was not reproduced');}
 },{book,legacy,poison,legacyCache,currentCache});
 state.legacy=false;
}
async function assertData(page){
 const data=await page.evaluate(async book=>{
  const database=await new Promise(resolve=>{const request=indexedDB.open('fixture-annotation-056');request.onsuccess=()=>resolve(request.result);});
  const note=await new Promise(resolve=>{const request=database.transaction('notes').objectStore('notes').get('note');request.onsuccess=()=>resolve(request.result);});database.close();
  return {session:sessionStorage.getItem('fixture-session'),preference:localStorage.getItem('fixture-preference'),note,offline:await ArborLibraryOffline.getStatus(book),cache:await (await (await caches.open('unrelated-finance-fixture')).match('/fixture-user-asset')).text()};
 },book);
 assert.equal(data.session,'preserve-session');assert.equal(data.preference,'preserve-preference');assert.equal(data.note,'preserve-highlight');assert.equal(data.cache,'preserve-cache');assert.equal(data.offline.completed,true);assert.equal(data.offline.totalBytes,small.length);
 const unrelated=await page.evaluate(async names=>{for(const name of names){const response=await (await caches.open(name)).match('/fixture-offline.pdf');if(response)return response.text();}},[legacyCache,currentCache]);assert.equal(unrelated,'preserve-document');
}

test('054 Service Worker and poisoned runtime cache update without reload, preserve OPFS/session/annotations and reopen offline',async()=>fixture(async(page,base,state)=>{
 await seed(page,base,state);const before=state.contentRequests;await page.goto(base);await open(page);
 assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().sourceMode),'library-offline');
 assert.equal(state.contentRequests,before);assert.equal((await message(page,'ARBOR_PDF_RUNTIME_STATUS_056')).build,build);await assertData(page);
 assert.equal((await message(page,'ARBOR_CACHE_PDF_RUNTIME_056')).ok,true);
 await page.evaluate(()=>ArborDocumentReader.close());await page.context().setOffline(true);await open(page);
 assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);await assertData(page);
}));

test('corrupt cache entries in the current build are hashed again instead of being trusted',async()=>fixture(async(page,base,state)=>{
 await seed(page,base,state,{legacy:false});const before=state.contentRequests;await page.goto(base);await open(page);
 assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);assert.equal(state.contentRequests,before);await assertData(page);
 const cached=await page.evaluate(async current=>{const cache=await caches.open(current);return Promise.all(['/assets/vendor/pdfjs/pdf.min.mjs','/assets/vendor/pdfjs/pdf.worker.min.mjs'].map(async path=>({path,bytes:Array.from(new Uint8Array(await (await cache.match(path)).arrayBuffer()))})));},currentCache);
 for(const value of cached)assert.equal(createHash('sha256').update(Buffer.from(value.bytes)).digest('base64'),PDFJS_RUNTIME_HASHES[value.path.split('/').at(-1)]);
 assert.ok((await message(page,'ARBOR_PDF_RUNTIME_STATUS_056')).repaired>=2);
}));

test('an old valid runtime stays usable without network while its Service Worker update is unavailable',async()=>fixture(async(page,base,state)=>{
 await seed(page,base,state,{poison:false});const before=state.contentRequests;await page.goto(base);await page.context().setOffline(true);await open(page);
 assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);assert.equal(state.contentRequests,before);await assertData(page);
}));

test('saving before the first reader open warms the paired engine and decoder for a cold offline worker',async()=>fixture(async(page,base,state)=>{
 await page.goto(base);await page.evaluate(async book=>{await ArborLibraryOffline.start(book,{totalBytes:1018044});await ArborDocumentReader.prepareOfflineRuntime();},book);
 assert.equal((await message(page,'ARBOR_CACHE_PDF_RUNTIME_056')).ok,true);const before=state.contentRequests;
 await page.context().setOffline(true);await open(page);assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);assert.equal(state.contentRequests,before);
}));

test('060 actual offline highlights survive close/reopen, navigation and zoom without contacting the provider',async()=>fixture(async(page,base,state)=>{
 await page.goto(base);await page.evaluate(async book=>{await ArborLibraryOffline.start(book,{totalBytes:1018044});await ArborDocumentReader.prepareOfflineRuntime();},book);
 const before=state.contentRequests;await page.context().setOffline(true);await open(page);
 await page.waitForSelector('#learningDocumentTextLayer span');
 await page.evaluate(()=>{const range=document.createRange();range.selectNodeContents(document.querySelector('#learningDocumentTextLayer span'));getSelection().removeAllRanges();getSelection().addRange(range);});
 await page.getByRole('button',{name:'Stabilo',exact:true}).click();await page.waitForSelector('.av-pdf-highlight-box');
 await page.evaluate(()=>ArborDocumentReader.close());await open(page);await page.waitForSelector('.av-pdf-highlight-box');
 assert.match(await page.evaluate(()=>ArborPdfHighlights.getPageExcerpt(1)),/Cache recovery fixture page/);
 await page.evaluate(()=>ArborDocumentReader.activateDiscussion());assert.match(await page.evaluate(()=>ArborDocumentReader.getDiscussionContext().highlights),/Cache recovery fixture page/);
 await page.locator('#learningDocumentNextPage').click();await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);
 await page.locator('#learningDocumentPrevPage').click();await page.waitForSelector('.av-pdf-highlight-box');
 const rect=await page.locator('.av-pdf-highlight-box').first().getAttribute('style');await page.locator('#learningDocumentZoomIn').click();await page.waitForSelector('.av-pdf-highlight-box');assert.equal(await page.locator('.av-pdf-highlight-box').first().getAttribute('style'),rect);assert.equal(state.contentRequests,before);
}));

test('permanent worker outage retries offline initialization once, reports its cause and preserves the saved document',async()=>fixture(async(page,base,state)=>{
 await seed(page,base,state);state.assetFailure=true;const before=state.contentRequests;await page.goto(base);await open(page);
 const result=await page.evaluate(()=>ArborDocumentReader.getState());assert.equal(result.firstPageVisible,false);assert.equal(result.libraryDiagnostic.failureCategory,'WORKER_INITIALIZATION_FAILURE');
 assert.equal(result.libraryDiagnostic.runtimeRecovery.attempts,1);assert.equal(state.contentRequests,before);assert.match(await page.locator('#learningDocumentStatus').textContent(),/Worker PDF gagal dimulai/);await assertData(page);
}));

test('062 reader opens Companion directly with visible text and a bounded viewport image, and clears context when the book closes',async()=>fixture(async(page,base)=>{
 await page.goto(base);await page.evaluate(()=>{for(const id of ['learningCompanionPortal','focusCompanionPanel']){const node=document.createElement('div');node.id=id;document.body.append(node);}});await open(page);
 assert.equal(await page.locator('#learningCompanionPortal').evaluate(node=>node.inert),true);
 await page.evaluate(()=>{window.discussed=[];ACMS_APP_BRIDGE.openReaderCompanion=async persona=>{ArborDocumentReader.setCompanionOverlay(true);discussed.push({persona,context:ArborDocumentReader.getDiscussionContext()});};});
 const before=await page.evaluate(()=>ArborDocumentReader.getState());
 await page.locator('#learningDocumentCompanion').focus();await page.keyboard.press('Enter');
 assert.equal(await page.locator('.reader-discussion-dialog').count(),0);
 await page.waitForFunction(()=>discussed.length===1);const context=await page.evaluate(()=>discussed[0]);assert.equal(context.persona,'home');assert.equal(context.context.page,before.pageNumber);assert.match(context.context.excerpt,/Cache recovery fixture page/);assert.equal(context.context.highlights,'');assert.equal(context.context.scope,'visible_viewport');
 const after=await page.evaluate(()=>ArborDocumentReader.getState());assert.equal(after.pageNumber,before.pageNumber);assert.equal(after.zoom,before.zoom);
 assert.equal(await page.locator('#learningCompanionPortal').evaluate(node=>node.inert),false);assert.equal(await page.locator('#focusCompanionPanel').evaluate(node=>node.inert),false);
 await page.evaluate(()=>ArborDocumentReader.setCompanionOverlay(false));assert.equal(await page.locator('#learningCompanionPortal').evaluate(node=>node.inert),true);
 const image=await page.evaluate(async()=>{const file=await ArborDocumentReader.captureVisibleImage(),bitmap=await createImageBitmap(file);const value={type:file.type,bytes:file.size,width:bitmap.width,height:bitmap.height};bitmap.close();return value;});assert.equal(image.type,'image/jpeg');assert.ok(image.bytes>0&&image.bytes<=2*1024*1024);assert.ok(Math.max(image.width,image.height)<=1400);
 await page.evaluate(()=>document.addEventListener('keydown',event=>event.preventDefault(),{capture:true,once:true}));await page.keyboard.press('Escape');assert.equal(await page.locator('#learningDocumentReader').isVisible(),true);
 await page.evaluate(()=>ArborDocumentReader.close());assert.equal(await page.evaluate(()=>ArborDocumentReader.getDiscussionContext()),null);
}));

test('062 floating native phone stays operable over a PDF, preserves Pomodoro offline and sends only the current viewport',async()=>fixture(async(page,base)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://**/*',route=>route.abort());await page.setViewportSize({width:1366,height:900});await page.goto(base);await open(page);
 await page.locator('#learningDocumentFullscreen').click();await page.waitForFunction(()=>Boolean(document.fullscreenElement));
 await page.locator('#learningDocumentCompanion').click();await page.waitForFunction(()=>ACMSFocusCompanion.getState().deviceState==='awake');assert.equal(await page.evaluate(()=>Boolean(document.fullscreenElement)),true);
 assert.equal(await page.locator('.reader-discussion-dialog').count(),0);assert.equal(await page.evaluate(()=>gateCalls),0);assert.equal(await page.evaluate(()=>document.body.classList.contains('companion-immersive-mode')),false);
 assert.equal(await page.locator('#focusCompanionPanel').isVisible(),true);assert.equal(await page.locator('#learningCompanionPortal').evaluate(node=>getComputedStyle(node).pointerEvents),'none');
 const initial=await page.evaluate(()=>ACMSFocusCompanion.getDockLayout());assert.equal(await page.locator('.companion-window-controls').count(),0);const edge=await page.locator('[data-companion-edge=left]').boundingBox();await page.mouse.move(edge.x+edge.width/2,edge.y+edge.height/2);await page.mouse.down();await page.mouse.move(edge.x+edge.width/2-40,edge.y+edge.height/2,{steps:8});await page.mouse.up();assert.notEqual((await page.evaluate(()=>ACMSFocusCompanion.getDockLayout())).scale,initial.scale);
 const handle=await page.locator('#companionDragHandle').boundingBox();await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(handle.x+handle.width/2-100,handle.y+handle.height/2+45,{steps:8});await page.mouse.up();assert.ok((await page.evaluate(()=>ACMSFocusCompanion.getDockLayout())).left<initial.left);
 await page.locator('#openCompanionFifiApp').click();await page.locator('[data-media-plus-button=fifi]').click();await page.locator('[data-media-plus-menu=fifi]').getByRole('button',{name:'Sertakan tampilan buku',exact:true}).click();assert.match(await page.locator('#companionFifiStatus').textContent(),/Setujui layanan AI/);assert.equal(await page.evaluate(()=>mediaCalls),0);await page.locator('#companionHomeButton').click();
 await page.locator('#openCompanionPomodoroApp').click();await page.locator('.focus-pomodoro-settings>summary').click();await page.locator('#pomodoroFocusMinutes').fill('5');await page.locator('#pomodoroApplySettingsButton').click();await page.locator('#pomodoroStartPauseButton').click();
 const timer=await page.evaluate(()=>ACMSFocusPomodoro.getState());assert.equal(timer.running,true);await page.locator('#companionDragHandle').dblclick();await page.waitForSelector('#acmsCompanionOrb',{state:'visible'});await page.waitForTimeout(1100);await page.locator('#acmsCompanionOrb').click();await page.waitForSelector('#focusCompanionPanel',{state:'visible'});
 assert.equal(await page.evaluate(()=>ACMSFocusCompanion.getState().currentView),'podomoro');assert.ok((await page.evaluate(()=>ACMSFocusPomodoro.getState())).remainingMs<timer.remainingMs);
 await page.context().setOffline(true);await page.locator('#companionDragHandle').dblclick();await page.locator('#acmsCompanionOrb').click();await page.locator('#pomodoroStartPauseButton').click();assert.equal((await page.evaluate(()=>ACMSFocusPomodoro.getState())).running,false);assert.equal(await page.evaluate(()=>gateCalls),0);
 await page.evaluate(async()=>{await document.exitFullscreen();ACMSCompanionPresence.collapse();document.getElementById('learningDocumentStage').scrollTop=0;});
 for(let i=0;i<4;i++)await page.locator('#learningDocumentZoomIn').click();await page.waitForTimeout(350);await page.evaluate(()=>document.getElementById('learningDocumentStage').scrollTop=0);await page.waitForTimeout(180);
 const top=await page.evaluate(()=>ArborDocumentReader.getDiscussionContext());assert.match(JSON.stringify(top),/Cache recovery fixture/);assert.equal(JSON.stringify(top).includes('OFFSCREEN_BOTTOM_1'),false);
 await page.evaluate(()=>{const stage=document.getElementById('learningDocumentStage'),shell=stage.querySelector('[data-reader-page="1"]');stage.scrollTop=shell.offsetTop+shell.offsetHeight-stage.clientHeight-5;});await page.waitForTimeout(180);
 const bottom=await page.evaluate(()=>ArborDocumentReader.getDiscussionContext());assert.match(JSON.stringify(bottom),/OFFSCREEN_BOTTOM_1/);assert.equal(JSON.stringify(bottom).includes('Cache recovery fixture page 1'),false);
 await page.context().setOffline(false);await page.locator('#acmsCompanionOrb').click();await page.screenshot({path:path.join(os.tmpdir(),'arbor-062-phone-desktop.png')});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(150);const mobile=await page.locator('#focusCompanionPanel').boundingBox();assert.ok(mobile.x>=0&&mobile.y>=0&&mobile.x+mobile.width<=391&&mobile.y+mobile.height<=845);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:path.join(os.tmpdir(),'arbor-062-phone-mobile.png')});
 const touch=await page.context().newCDPSession(page),cx=mobile.x+mobile.width/2,cy=mobile.y+15,prior=await page.evaluate(()=>({scale:ACMSFocusCompanion.getDockLayout().scale,zoom:ArborDocumentReader.getState().zoom}));
 await page.evaluate(()=>{window.touchTrace=[];document.addEventListener('pointerdown',e=>touchTrace.push({type:e.pointerType,target:e.target.id||e.target.className,x:e.clientX,y:e.clientY}),true);});
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-15,y:cy,id:1},{x:cx+15,y:cy,id:2}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-10,y:cy,id:1},{x:cx+10,y:cy,id:2}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.ok((await page.evaluate(()=>ACMSFocusCompanion.getDockLayout())).scale<prior.scale,JSON.stringify(await page.evaluate(()=>({trace:touchTrace,state:ACMSFocusCompanion.getState(),layout:ACMSFocusCompanion.getDockLayout(),board:document.getElementById('focusBoard').dataset.focusCompanion}))));assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().zoom),prior.zoom);await touch.detach();await page.screenshot({path:path.join(os.tmpdir(),'arbor-062-phone-mobile.png')});

 await page.evaluate(()=>logoutFixture());await page.waitForFunction(()=>!ArborSurface.getCompanionContext().allowed);assert.equal(await page.locator('#focusCompanionPanel').isVisible(),false);assert.equal(await page.locator('#acmsCompanionOrb').isVisible(),false);assert.equal(await page.evaluate(()=>ArborDocumentReader.getDiscussionContext()),null);assert.deepEqual(errors,[]);
},{floating:true}));

test('062 lesson reader exposes one functional file menu on mobile and desktop, without duplicate menus after reopening',async()=>fixture(async(page,base)=>{
 await page.goto(base);await page.evaluate(()=>{window.saved=0;window.edited=0;});
 for(const width of [390,1366]){
  await page.setViewportSize({width,height:844});
  await page.evaluate(async book=>ArborDocumentReader.openLessonPdf({id:book,title:'Lesson fixture'},async()=>(await fetch('/api/learning/library/books/'+book+'/content')).arrayBuffer(),{documentScope:{block_id:'block-a',subject_id:'subject-a'},fileActions:{save:()=>saved++,edit:()=>edited++}}),book);
  await page.waitForFunction(()=>ArborDocumentReader.getState().sourceMode==='lesson-pdfjs'&&document.getElementById('learningDocumentCanvas').width>0);
  assert.equal(await page.locator('[data-lesson-file-menu]').count(),1);assert.equal(await page.locator('.av-reader-mobile-menu').isVisible(),false);
  await page.locator('[data-lesson-file-menu] summary').click();await page.locator('[data-lesson-file-menu]').getByRole('button',{name:'Simpan offline',exact:true}).click();
  await page.locator('[data-lesson-file-menu] summary').click();await page.locator('[data-lesson-file-menu]').getByRole('button',{name:'Edit',exact:true}).click();
  await page.evaluate(()=>ArborDocumentReader.close());
 }
 assert.deepEqual(await page.evaluate(()=>({saved,edited})),{saved:2,edited:2});
}));

test('authentication denial and invalid PDF bytes have distinct safe diagnostics without full-file fallback',async()=>fixture(async(page,base,state,browser)=>{
 for(const kind of ['auth','invalid']){
  state.contentStatus=kind==='auth'?401:0;state.realBytes=kind==='invalid'?new TextEncoder().encode('%PDF-1.7\ninvalid fixture\n%%EOF'):null;
  const context=await browser.newContext(),tab=await context.newPage();await tab.goto(base);await open(tab);
  const result=await tab.evaluate(()=>ArborDocumentReader.getState());assert.equal(result.firstPageVisible,false);assert.equal(result.libraryDiagnostic.failureCategory,kind==='auth'?'AUTHENTICATION_FAILURE':'INVALID_PDF_RESPONSE');
  assert.match(await tab.locator('#learningDocumentStatus').textContent(),kind==='auth'?/Sesi atau izin/:/bukan PDF yang valid|struktur PDF rusak/);assert.equal(await tab.evaluate(()=>fullFetches),0);await context.close();
 }
}));

test('a server asset with a wrong digest is classified as cache mismatch after bounded repair and preserves offline data',async()=>fixture(async(page,base,state)=>{
 await seed(page,base,state);state.assetCorrupt=true;const before=state.contentRequests;await page.goto(base);await open(page);
 const result=await page.evaluate(()=>ArborDocumentReader.getState());assert.equal(result.firstPageVisible,false);assert.equal(result.libraryDiagnostic.failureCategory,'CACHE_MISMATCH');assert.equal(result.libraryDiagnostic.runtimeRecovery.attempts,1);
 assert.match(await page.locator('#learningDocumentStatus').textContent(),/tidak cocok/);assert.equal(state.contentRequests,before);await assertData(page);
}));

test('offline corruption stops with a network diagnostic when repair is impossible and never deletes the PDF',async()=>fixture(async(page,base,state)=>{
 await seed(page,base,state,{legacy:false});const before=state.contentRequests;await page.goto(base);await page.context().setOffline(true);await open(page);
 const result=await page.evaluate(()=>ArborDocumentReader.getState());assert.equal(result.firstPageVisible,false);assert.equal(result.libraryDiagnostic.failureCategory,'NETWORK_FAILURE');assert.equal(result.libraryDiagnostic.runtimeRecovery.attempts,1);
 assert.equal(state.contentRequests,before);await assertData(page);
}));

test('fresh profiles stream exact 1 MB and large multipage PDFs, navigate and zoom with the pinned version',async()=>fixture(async(page,base,state,browser)=>{
 for(const size of ['small','large']){
  const fresh=await browser.newContext(),tab=await fresh.newPage();await tab.goto(base+(size==='large'?'/?large=1':'/'));
  state.large=size==='large';
  await open(tab);assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
  assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().pageCount),3);
  await tab.locator('#learningDocumentNextPage').click();await tab.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);
  const before=await tab.evaluate(()=>ArborDocumentReader.getState().zoom);await tab.locator('#learningDocumentZoomIn').click();await tab.waitForFunction(before=>ArborDocumentReader.getState().zoom>before,before);
  await tab.locator('#learningDocumentZoomOut').click();await tab.waitForFunction(before=>Math.abs(ArborDocumentReader.getState().zoom-before)<.01,before);
  if(size==='small'){
   await tab.locator('#learningDocumentSearchToggle').click();await tab.locator('#learningDocumentSearchInput').fill('fixture page 2');await tab.locator('#learningDocumentSearchInput').press('Enter');
   await tab.waitForFunction(()=>ArborDocumentReader.getState().searchHighlightPage===2);
   await tab.locator('#learningDocumentFullscreen').click();await tab.waitForFunction(()=>Boolean(document.fullscreenElement));await tab.locator('#learningDocumentFullscreen').click();await tab.waitForFunction(()=>!document.fullscreenElement);
  }
  assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().libraryDiagnostic.pdfjsVersion),'5.6.205');assert.equal(await tab.evaluate(()=>fullFetches),0);await fresh.close();
 }
 assert.ok(state.rangeRequests>0);
}));

test('the authorized original Logika PDF renders in a normal persistent profile with old caches and remains navigable offline',{skip:!realPdfPath},async()=>fixture(async(page,base,state)=>{
 state.realBytes=new Uint8Array(await readFile(realPdfPath));assert.equal(state.realBytes.length,1018044);assert.equal(new TextDecoder().decode(state.realBytes.slice(0,5)),'%PDF-');
 await seed(page,base,state);const before=state.contentRequests;await page.goto(base);await open(page);
 assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);assert.ok(await page.evaluate(()=>ArborDocumentReader.getState().pageCount)>1);await assertData(page);
 await page.locator('#learningDocumentNextPage').click();await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);
 assert.equal(state.contentRequests,before);
 const freshBrowser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{const isolated=await freshBrowser.newPage();await isolated.goto(base);await open(isolated);assert.equal(await isolated.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);}finally{await freshBrowser.close();}
 const beforeOffline=state.contentRequests;
 await page.evaluate(()=>ArborDocumentReader.close());await page.context().setOffline(true);await open(page);
 await page.locator('#learningDocumentNextPage').click();await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);assert.equal(state.contentRequests,beforeOffline);await assertData(page);
},{persistent:true}));

const largePdfPath=process.env.ARBOR_LARGE_PDF_PATH;
test('060 RC2 fullscreen continuous scrolling preserves page anchors through resize and exit',async()=>fixture(async(page,base,state,browser)=>{
 if(largePdfPath)state.realBytes=new Uint8Array(await readFile(largePdfPath));
 else{
  const long=await PDFDocument.create(),font=await long.embedFont(StandardFonts.Helvetica);
  for(let n=1;n<=180;n++)long.addPage([600,800]).drawText('Fullscreen page '+n,{x:50,y:700,size:20,font});
  state.realBytes=await long.save({useObjectStreams:false});
 }
 for(const width of [1366,768,390]){
  const context=await browser.newContext({viewport:{width,height:900}}),tab=await context.newPage();
  await tab.goto(base);await tab.addStyleTag({content:'*{box-sizing:border-box}'});
  if(width===390){
   await tab.evaluate(async({book,totalBytes})=>{await ArborLibraryOffline.start(book,{totalBytes});await ArborDocumentReader.prepareOfflineRuntime();},{book,totalBytes:state.realBytes.length});
   await context.setOffline(true);
  }
  await open(tab);
  const target=await tab.evaluate(()=>Math.floor(ArborDocumentReader.getState().pageCount*.75));
  await tab.locator('#learningDocumentPageInput').fill(String(target));await tab.locator('#learningDocumentPageInput').dispatchEvent('change');
  await tab.waitForFunction(target=>ArborDocumentReader.getState().pageNumber===target&&document.querySelector('[data-reader-page="'+target+'"]').dataset.painted,target);
  await tab.waitForTimeout(250);
  const measure=()=>tab.evaluate(()=>{const stage=document.getElementById('learningDocumentStage'),s=ArborDocumentReader.getState(),shell=document.querySelector('[data-reader-page="'+s.pageNumber+'"]');return {page:s.pageNumber,pages:s.pageCount,top:stage.scrollTop,anchor:(stage.scrollTop+stage.clientHeight/2-shell.offsetTop)/shell.offsetHeight};});
  const original=await measure();
  await tab.locator('#learningDocumentFullscreen').click();await tab.waitForFunction(()=>Boolean(document.fullscreenElement));await tab.waitForTimeout(650);
  assert.equal((await measure()).page,target,'fullscreen entry preserves the visible page at width '+width);
  const stage=tab.locator('#learningDocumentStage');await stage.hover();
  for(let i=0;i<6;i++){
   const before=await measure();await tab.mouse.wheel(0,120);await tab.waitForTimeout(180);
   const after=await measure();assert.ok(after.page>=before.page&&after.page<=before.page+1,'native scroll stays on adjacent pages: '+JSON.stringify({width,before,after}));
  }
  for(const size of [{width:width===390?844:width,height:400},{width,height:900}]){
   const before=await measure();await tab.setViewportSize(size);await tab.waitForTimeout(650);
   const after=await measure();assert.equal(after.page,before.page,'resize must not clamp the book to its final page: '+JSON.stringify({width,before,after}));
   assert.ok(Math.abs(after.anchor-before.anchor)<.04,'resize preserves the page-relative reading anchor: '+JSON.stringify({width,before,after}));
  }
  await tab.evaluate(()=>document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){window.fullscreenRestoreObserved=ArborDocumentReader.getState().fullscreenRestoring;document.getElementById('learningDocumentStage').dispatchEvent(new Event('scroll'));}},{once:true}));
  await tab.locator('#learningDocumentFullscreen').click();await tab.waitForFunction(()=>!document.fullscreenElement&&!ArborDocumentReader.getState().fullscreenRestoring);await tab.waitForTimeout(650);
  assert.equal(await tab.evaluate(()=>fullscreenRestoreObserved),true,'exit fences queued viewport tracking until restoration completes');
  const restored=await measure();assert.equal(restored.page,target,'exit restores the original normal-view page');assert.ok(Math.abs(restored.anchor-original.anchor)<.02,'exit restores the saved point on the original page: '+JSON.stringify({original,restored}));
  if(width===1366){
   await tab.locator('#learningDocumentFullscreen').click();await tab.waitForFunction(()=>Boolean(document.fullscreenElement));
   await tab.locator('#learningDocumentFullscreen').click();await tab.waitForFunction(()=>!document.fullscreenElement&&!ArborDocumentReader.getState().fullscreenRestoring);await tab.waitForTimeout(200);
   assert.equal((await measure()).page,target,'rapid fullscreen toggles cannot run an obsolete entry render after exit');
  }
  console.log('060 RC2 fullscreen',JSON.stringify({width,offline:width===390,source:largePdfPath?'authorized scanned PDF':'synthetic 180-page PDF',restored:restored.page}));
  await context.close();
 }
}));
test('060 authorized large scanned PDF uses bounded local ranges and opens another page with the network disabled',{skip:!largePdfPath},async()=>fixture(async(page,base,state,browser)=>{
 state.realBytes=new Uint8Array(await readFile(largePdfPath));assert.ok(state.realBytes.length>50*1024*1024);
 await page.goto(base);await page.evaluate(async({book,totalBytes})=>{await ArborLibraryOffline.start(book,{totalBytes});await ArborDocumentReader.prepareOfflineRuntime();},{book,totalBytes:state.realBytes.length});
 assert.equal((await message(page,'ARBOR_CACHE_PDF_RUNTIME_056')).ok,true);
 await page.evaluate(()=>{
  window.localPdfIO={bytes:0,reads:0};const original=File.prototype.slice;
  File.prototype.slice=function(start,end,...args){const blob=original.call(this,start,end,...args);if(this.name==='document.pdf'||this.type==='application/pdf'||this.size>50*1024*1024){localPdfIO.reads++;localPdfIO.bytes+=blob.size;}return blob;};
 });
 const before=state.contentRequests;await page.context().setOffline(true);
 const measurements=[];
 for(let iteration=0;iteration<5;iteration++){
  const began=performance.now();await open(page);assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
  const first=performance.now()-began,next=performance.now();await page.locator('#learningDocumentNextPage').click();await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);
  await page.waitForFunction(()=>ArborDocumentReader.getState().renderCachePages.includes(2));
  measurements.push({first_ms:Math.round(first),next_ms:Math.round(performance.now()-next)});await page.evaluate(()=>ArborDocumentReader.close());
 }
 assert.equal(state.contentRequests,before);const io=await page.evaluate(()=>localPdfIO);assert.ok(io.bytes<state.realBytes.length,'five first-page opens must not read the whole book');
 const cold=[];
 for(let iteration=0;iteration<5;iteration++){
  const context=await browser.newContext(),tab=await context.newPage();await tab.goto(base);await tab.evaluate(async({book,totalBytes})=>{await ArborLibraryOffline.start(book,{totalBytes});await ArborDocumentReader.prepareOfflineRuntime();},{book,totalBytes:state.realBytes.length});await context.setOffline(true);
  const before=state.contentRequests,start=performance.now();await open(tab);assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);const first=performance.now()-start,next=performance.now();
  await tab.locator('#learningDocumentNextPage').click();await tab.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2&&ArborDocumentReader.getState().renderCachePages.includes(2));
  cold.push({first_ms:Math.round(first),next_ms:Math.round(performance.now()-next)});assert.equal(state.contentRequests,before);await context.close();
 }
 console.log('060 authorized PDF offline measurements',JSON.stringify({bytes:state.realBytes.length,warm:measurements,cold,io}));
}));

test('060 synthetic scanned JPX page decodes with WASM and falls back to the pinned JS decoder on a WASM outage',async()=>fixture(async(page,base,state,browser)=>{
 const jsOnly=process.env.ARBOR_EXPECT_JS_DECODER_ONLY==='1';assert.equal((await readFile(new URL('assets/arbor-document-reader.js',root),'utf8')).includes('useWasm:false'),jsOnly);
 const scan=await PDFDocument.create(),image=scan.context.stream(await readFile(new URL('fixtures/jpx-scan-060.jp2',import.meta.url)),{Type:'XObject',Subtype:'Image',Width:480,Height:720,ColorSpace:'DeviceRGB',BitsPerComponent:8,Filter:'JPXDecode'}),ref=scan.context.register(image),sheet=scan.addPage([480,720]),name=sheet.node.newXObject('Scan',ref);
 sheet.pushOperators(pushGraphicsState(),scale(480,720),drawObject(name),popGraphicsState());state.realBytes=await scan.save({useObjectStreams:false});
 for(const fallback of [false,true]){
  state.wasmFailure=fallback;const start=state.wasmRequests||0,oldFallback=state.fallbackRequests||0,context=await browser.newContext(),tab=await context.newPage();await tab.goto(base);await open(tab);
  assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
  if(jsOnly)assert.equal(state.wasmRequests||0,0);else assert.ok((state.wasmRequests||0)>start,'matching WASM decoder was requested');if(fallback||jsOnly)assert.ok((state.fallbackRequests||0)>oldFallback,'pinned JS decoder was requested');
  const painted=await tab.locator('#learningDocumentCanvas').evaluate(canvas=>{const context=canvas.getContext('2d'),data=context.getImageData(0,0,canvas.width,canvas.height).data;let varied=false;for(let i=0;i<data.length;i+=400)if(data[i]!==data[0]||data[i+1]!==data[1]){varied=true;break;}return varied;});assert.equal(painted,true,'a rendered scan must contain image pixels');await context.close();
 }
}));
