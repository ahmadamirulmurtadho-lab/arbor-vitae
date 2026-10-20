import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {PDFDocument,rgb} from 'pdf-lib';
import {chromium} from 'playwright';

const book='10000000-0000-4000-8000-000000000051';
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const start=html.indexOf('<section class="learning-document-reader hidden"');
const end=html.indexOf('</section>',html.indexOf('</section>',html.indexOf('learning-document-text-panel',start))+10)+10;
const shell=html.slice(start,end);
const source=await PDFDocument.create(),sheet=source.addPage([600,800]);
sheet.drawRectangle({x:0,y:0,width:600,height:800,color:rgb(.1,.4,.3)});
sheet.drawText('Controlled worker recovery PDF',{x:40,y:700,size:22,color:rgb(1,1,1)});
const bytes=await source.save({useObjectStreams:false});
const setup=`window.fullFetches=0;window.ArborLibraryOffline={getStatus:async()=>({supported:false})};window.ACMS_APP_BRIDGE={requestLearningLibraryContentInfo:async()=>({totalBytes:${bytes.length},fullBufferAllowed:true,sourceProvider:'google_drive',httpStatus:200}),requestLearningLibraryDocument:async(id,load)=>load({url:'/api/learning/library/books/'+id+'/content',httpHeaders:{}}),requestLearningLibraryPdfBytes:async()=>{fullFetches++;return new ArrayBuffer(0)},requestLearningLibraryWarm:async()=>({warm:{eligible:false}})};`;

async function fixture(run){
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://fixture');
   if(url.pathname==='/'){
    res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data: blob:");
    return res.end('<!doctype html><meta name="viewport" content="width=device-width"><style>.hidden{display:none!important}</style><link rel="stylesheet" href="/assets/arbor-document-reader.css">'+shell+'<script src="/setup.js"></script><script src="/assets/arbor-library-auto-cover.js"></script><script src="/assets/arbor-document-reader.js"></script>');
   }
   if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
   if(url.pathname.endsWith('/content')){
    const match=String(req.headers.range||'').match(/bytes=(\d+)-(\d*)/),first=match?Number(match[1]):0,last=match&&match[2]?Math.min(Number(match[2]),bytes.length-1):bytes.length-1;
    res.writeHead(match?206:200,{'Content-Type':'application/pdf','Accept-Ranges':'bytes','Content-Length':last-first+1,...(match?{'Content-Range':`bytes ${first}-${last}/${bytes.length}`}:{})});return res.end(Buffer.from(bytes.subarray(first,last+1)));
   }
   if(!/^\/assets\/(?:arbor-[a-z-]+\.(?:js|css)|vendor\/pdfjs\/(?:pdf(?:\.worker)?\.min\.mjs|wasm\/openjpeg_nowasm_fallback\.js))$/.test(url.pathname)){res.writeHead(404);return res.end();}
   res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{const tab=await browser.newPage();await run(tab,'http://127.0.0.1:'+server.address().port);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}
async function open(tab){
 await tab.evaluate(book=>{void ArborDocumentReader.openLibraryBook(book,{title:'Controlled worker fixture'});},book);
 await tab.waitForFunction(()=>ArborDocumentReader.getState().firstPageVisible||document.querySelector('#learningDocumentRecoveryConsent')?.hidden===false||document.querySelector('#learningDocumentRetry')?.offsetParent,null,{timeout:15000});
}

test('transient worker import failure recovers with a fresh paired runtime without downloading the full PDF',async()=>fixture(async(tab,base)=>{
 let failed=0;const requests=[];
 await tab.route('**/pdf.worker.min.mjs*',route=>{
  const url=new URL(route.request().url());requests.push(url.search);
  if(!url.searchParams.has('worker_retry')){failed++;return route.fulfill({status:503,contentType:'text/plain',body:'Controlled transient outage'});}
  return route.continue();
 });
 await tab.goto(base);await open(tab);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
 assert.ok(failed>0);assert.ok(requests.some(q=>q.includes('worker_retry=')));
 assert.equal(await tab.evaluate(()=>fullFetches),0);
}));

test('permanent worker failure stops after a bounded retry and a later book can recover in the same tab',async()=>fixture(async(tab,base)=>{
 let unavailable=true,requests=0;
 await tab.route('**/pdf.worker.min.mjs*',route=>{requests++;return unavailable?route.fulfill({status:503,contentType:'text/plain',body:'Controlled outage'}):route.continue();});
 await tab.goto(base);await open(tab);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),false);
 assert.equal(await tab.evaluate(()=>fullFetches),0);
 assert.ok(requests<=4,'Two runtimes, each with at most a real-worker and fake-worker import');
 assert.equal(await tab.locator('#learningDocumentRecoveryConsent').isVisible(),false,'Worker failure must not offer a full-file fallback');
 unavailable=false;await open(tab);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
}));

test('an incompatible worker version is retried with a fresh compatible pair',async()=>fixture(async(tab,base)=>{
 let mismatches=0;
 await tab.route('**/pdf.worker.min.mjs*',async route=>{
  if(new URL(route.request().url()).searchParams.has('worker_retry'))return route.continue();
  mismatches++;const source=await readFile(new URL('../public/assets/vendor/pdfjs/pdf.worker.min.mjs',import.meta.url),'utf8');
  return route.fulfill({contentType:'text/javascript',body:source.replaceAll('5.6.205','5.6.206')});
 });
 await tab.goto(base);await open(tab);assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);assert.ok(mismatches>0);assert.equal(await tab.evaluate(()=>fullFetches),0);
}));

test('ten sequential cover previews await worker destruction before the next cover or native reader',async()=>fixture(async(tab,base)=>{
 await tab.goto(base);
 const result=await tab.evaluate(async({book,bytes})=>{
  const pdfjs=await import('/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003');pdfjs.GlobalWorkerOptions.workerSrc='/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003';
  const probe=await pdfjs.getDocument({data:new Uint8Array(bytes)}).promise,prototype=Object.getPrototypeOf(probe),destroy=prototype.destroy;await probe.destroy();
  let pending=0,peak=0;prototype.destroy=async function(){pending++;peak=Math.max(peak,pending);try{await new Promise(resolve=>setTimeout(resolve,150));return await destroy.call(this);}finally{pending--;}};
  const pendingAfter=[];
  try{for(let i=0;i<10;i++){
   await ArborLibraryAutoCover.previewPage(book,async()=>({totalBytes:bytes.length}),async(_id,{start,end})=>({bytes:new Uint8Array(bytes.slice(start,end+1)),totalBytes:bytes.length}),{pageNumber:1});pendingAfter.push(pending);
  }}finally{prototype.destroy=destroy;}
  return {pendingAfter,peak};
 },{book,bytes:Array.from(bytes)});
 assert.deepEqual(result.pendingAfter,Array(10).fill(0));assert.equal(result.peak,1);
 await open(tab);assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
}));

test('opening the reader during cover cleanup waits for release and cancels the cover handoff',async()=>fixture(async(tab,base)=>{
 await tab.goto(base);
 await tab.evaluate(async({book,bytes})=>{
  const pdfjs=await import('/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003');pdfjs.GlobalWorkerOptions.workerSrc='/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003';
  const probe=await pdfjs.getDocument({data:new Uint8Array(bytes)}).promise,prototype=Object.getPrototypeOf(probe),destroy=prototype.destroy;await probe.destroy();
  window.cleanupPending=false;window.readerStartedBeforeRelease=false;
  prototype.destroy=async function(){cleanupPending=true;try{await new Promise(resolve=>setTimeout(resolve,700));return await destroy.call(this);}finally{cleanupPending=false;}};
  const NativeWorker=window.Worker;
  window.Worker=class extends NativeWorker{constructor(url,options){if(String(url).includes('runtime=library-006')&&cleanupPending)readerStartedBeforeRelease=true;super(url,options);}};
  window.coverOutcome=ArborLibraryAutoCover.previewPage(book,async()=>({totalBytes:bytes.length}),async(_id,{start,end})=>({bytes:new Uint8Array(bytes.slice(start,end+1)),totalBytes:bytes.length}),{pageNumber:1}).then(()=> 'unexpected_success',error=>error.code);
 },{book,bytes:Array.from(bytes)});
 await tab.waitForFunction(()=>cleanupPending);await open(tab);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
 assert.equal(await tab.evaluate(()=>readerStartedBeforeRelease),false);
 assert.equal(await tab.evaluate(()=>coverOutcome),'COVER_PAUSED');
 assert.equal(await tab.evaluate(()=>cleanupPending),false);
}));

test('an abandoned cover cleanup cannot block a normal-profile reader before its worker starts',async()=>fixture(async(tab,base)=>{
 await tab.goto(base);
 await tab.evaluate(async({book,bytes})=>{
  const pdfjs=await import('/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003');pdfjs.GlobalWorkerOptions.workerSrc='/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003';
  const probe=await pdfjs.getDocument({data:new Uint8Array(bytes)}).promise,prototype=Object.getPrototypeOf(probe);await probe.destroy();
  window.cleanupPending=false;
  prototype.destroy=function(){cleanupPending=true;return new Promise(()=>{});};
  void ArborLibraryAutoCover.previewPage(book,async()=>({totalBytes:bytes.length}),async(_id,{start,end})=>({bytes:new Uint8Array(bytes.slice(start,end+1)),totalBytes:bytes.length}),{pageNumber:1}).catch(()=>{});
 },{book,bytes:Array.from(bytes)});
 await tab.waitForFunction(()=>cleanupPending);
 const started=Date.now();await open(tab);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().firstPageVisible),true);
 assert.ok(Date.now()-started<10000);
 assert.equal(await tab.evaluate(()=>fullFetches),0);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().libraryDiagnostic.runtimeRecovery.coverCleanup),'timeout_isolated');
}));
