import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { PDFDocument,rgb } from 'pdf-lib';
import { chromium } from 'playwright';
import decode,{init} from '@jsquash/webp/decode.js';
import { enqueueCoverRun,readCoverRun,publicCoverRun,pumpCoverRun,pauseCoverRun } from '../worker/learning-library-cover-queue.js';
import { auditLibraryCover,repairLibraryCover,reconcileLibraryCoverJob,revertLibraryCover } from '../worker/learning-library-cover-manager.js';
import { librarySourceRevision } from '../worker/learning-library-source.js';
import { serveLibraryCover } from '../worker/learning-library-cover.js';
import { memoryBucket } from './AI_CONNECTOR_014_storage.mjs';
import { ADMIN,USER_A } from './AI_CONNECTOR_001_helpers.mjs';

test('large authorized PDF uses real browser ranges, decoded WebP storage/readback and native management review/revert',async()=>{
 const require=createRequire(import.meta.url);await init(await WebAssembly.compile(await readFile(require.resolve('@jsquash/webp/codec/dec/webp_dec.wasm'))));
 const decodeWebp=bytes=>decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 const env={ACMS_USER_ASSETS:memoryBucket()},pdf=await PDFDocument.create(),page=pdf.addPage([600,850]);
 page.drawRectangle({x:0,y:0,width:600,height:850,color:rgb(.05,.35,.25)});page.drawText('AUTHORIZED LARGE PDF FIXTURE',{x:35,y:700,size:24,color:rgb(1,1,1)});
 await pdf.attach(randomBytes(13*1024*1024),'controlled-fixture.bin',{mimeType:'application/octet-stream'});
 const bytes=await pdf.save({useObjectStreams:false});assert.ok(bytes.length>12*1024*1024);
 let book={id:USER_A,title:'Controlled large PDF',status:'published',cover_version:0,labels:[],updated_at:'2026-10-19T00:00:00Z'},uploads=0,rangeBytes=0,rangeCount=0;
 const source={provider:'r2_object',book_id:USER_A,locator:`__learning/library/books/${USER_A}/v1.pdf`,total_bytes:bytes.length,updated_at:'2026-10-19'};
 await env.ACMS_USER_ASSETS.put(source.locator,bytes,{customMetadata:{record_type:'learning_library_pdf',book_id:USER_A}});
 const context=heartbeat=>({actorUserId:ADMIN,isAdmin:true,source,sourceRevision:null,requestId:'browser_fixture',heartbeat,decodeWebp,readSourceRevision:async()=>null,readBook:async()=>book,mutate:async args=>{assert.equal(args.expectedCoverVersion,book.cover_version);assert.equal(args.expectedUpdatedAt,book.updated_at);book={...book,cover_version:args.coverVersion,updated_at:new Date().toISOString()};},renderPdf:()=>{throw Error('Large PDF must not enter Worker renderer');}});
 const reconcile=async()=>{const job=await reconcileLibraryCoverJob(env,book,{source,decodeWebp});return {...await auditLibraryCover(env,book,{source,decodeWebp}),operation_phase:job?.phase||null};};
 const pump=runId=>pumpCoverRun(env,runId,ADMIN,{process:async(_id,heartbeat)=>repairLibraryCover(env,book,context(heartbeat)),reconcile});
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://fixture');
   if(url.pathname==='/'){
    res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}body{margin:12px}.hidden{display:none!important}</style><link rel="stylesheet" href="/assets/arbor-library-catalog.css"><div id="learningWorkspaceView"><section id="learningEncephalonPanel"><div class="encephalon-compact-actions"><button id="learningEncephalonManageCovers" type="button" aria-label="Kelola sampul" hidden></button></div><div id="learningEncephalonCatalog"></div></section></div><script src="/assets/arbor-library-cover-management.js"></script><script src="/assets/arbor-library-catalog.js"></script><script src="/assets/arbor-library-auto-cover.js"></script>');return;
   }
   if(url.pathname.startsWith('/assets/')){if(!/^\/assets\/(?:arbor-library-[a-z-]+\.(?:js|css)|vendor\/pdfjs\/[a-z0-9_.-]+\.(?:mjs|wasm))$/.test(url.pathname))throw Error('invalid asset');res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.wasm')?'application/wasm':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
   if(req.headers.authorization!=='Bearer controlled-fixture'){res.writeHead(401);res.end();return;}
   const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks);
   const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
   if(url.pathname==='/books')return json({books:[book]});
   if(url.pathname==='/info')return json({totalBytes:bytes.length});
   if(url.pathname==='/range'){
    const match=(req.headers.range||'').match(/^bytes=(\d+)-(\d+)$/);assert.ok(match);const first=Number(match[1]),last=Number(match[2]);assert.ok(last-first<16*1024*1024);rangeCount++;rangeBytes+=last-first+1;res.writeHead(206,{'Content-Type':'application/pdf','Content-Range':`bytes ${first}-${last}/${bytes.length}`});res.end(Buffer.from(bytes.subarray(first,last+1)));return;
   }
   if(url.pathname.endsWith('/cover-job'))return json({actionable:!(await auditLibraryCover(env,book,{source,decodeWebp})).status.includes('READY'),cover_version:book.cover_version,expected_updated_at:book.updated_at,source_revision:await librarySourceRevision(source),page:1});
   if(url.pathname.endsWith('/cover')){
    if(req.method==='POST'){
     const form=await new Response(body,{headers:{'Content-Type':req.headers['content-type']}}).formData(),metadata=JSON.parse(form.get('metadata')),file=form.get('cover');assert.equal(metadata.expected_cover_version,book.cover_version);assert.equal(metadata.source_revision,await librarySourceRevision(source));
     const result=await repairLibraryCover(env,book,{...context(),generatedImage:{bytes:new Uint8Array(await file.arrayBuffer()),contentType:file.type}});assert.equal(result.status,'COVER_READY',JSON.stringify(result));uploads++;return json({ok:true,book,cover:result});
    }
    const version=url.searchParams.get('version'),response=await serveLibraryCover(new Request('http://fixture/cover'),env,version?{...book,cover_version:Number(version)}:book);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
   }
   if(url.pathname.endsWith('/cover-management')){
    const data=body.length?JSON.parse(body):Object.fromEntries(url.searchParams);let result;
    if(data.action==='enqueue')result=await enqueueCoverRun(env,{actorUserId:ADMIN,requestId:data.request_id,books:[book],bookIds:data.book_ids});
    else if(data.action==='pump')result=await pump(data.run_id);
    else if(data.action==='pause')result=await pauseCoverRun(env,data.run_id,ADMIN,data.paused);
    else if(data.action==='report')result=publicCoverRun((await readCoverRun(env,data.run_id,ADMIN)).run,{offset:Number(data.offset||0),limit:Number(data.limit||10)});
    else if(data.action==='status')result={cover:await auditLibraryCover(env,book,{source,decodeWebp})};
    else if(data.action==='accept')result={accepted:true};
    else if(data.action==='revert')result=await revertLibraryCover(env,book,data.target_version,context());
    else throw Error('Unexpected management action '+data.action);
    return json({ok:true,result});
   }
   res.writeHead(404);res.end();
  }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:{message:error.message}}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox'],headless:true});
 try{
  const tab=await browser.newPage(),errors=[];tab.on('pageerror',error=>errors.push(error.message));await tab.goto(base);
  await tab.evaluate(async()=>{
   const headers={Authorization:'Bearer controlled-fixture'},raw=(url,settings={})=>fetch(url,{...settings,headers:{...headers,...settings.headers}});
   const request=async(url,settings={})=>{if(url.endsWith('/favorites'))return {favorites:{ids:[]}};const response=await raw(url.endsWith('/books')?'/books':url,{...settings,...(settings.body&&!(settings.body instanceof FormData)?{body:JSON.stringify(settings.body),headers:{'Content-Type':'application/json'}}:{})});const data=await response.json();if(!response.ok)throw Error(data.error?.message);return data;};
   window.ACMS_APP_BRIDGE={requestAIMaintainer:async(url,{method='GET',body}={})=>raw(url,{method,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}),requestLearningLibraryContentInfo:async()=>request('/info'),requestLearningLibraryOfflineRange:async(_id,{start,end,signal})=>{const response=await raw('/range',{signal,headers:{Range:`bytes=${start}-${end}`}});return {bytes:new Uint8Array(await response.arrayBuffer()),totalBytes:Number(response.headers.get('Content-Range').split('/')[1])};}};
   const coverRequest=async(_id,version)=>{const response=await raw('/api/learning/library/books/fixture/cover'+(version?'?version='+version:''));if(!response.ok)throw Error('cover unavailable');return response.blob();};
   window.renderCatalog=async(admin=true)=>{const data=await request('/books');ArborLibraryCatalog.render({userId:'fixture-actor',canManage:admin,books:data.books,labels:[],request,coverRequest,reload:()=>renderCatalog(),open:()=>{}});};
   await renderCatalog(false);
  });
  assert.equal(await tab.locator('#learningEncephalonManageCovers').isVisible(),false);await tab.evaluate(()=>renderCatalog());await tab.getByRole('button',{name:'Kelola sampul',exact:true}).click();
  await tab.getByRole('button',{name:'Perbaiki semua sampul yang perlu',exact:true}).click();await tab.waitForFunction(()=>document.querySelector('#learningEncephalonCoverManagement').textContent.includes('Antrean: 1;'));
  await tab.waitForFunction(()=>document.querySelector('#learningEncephalonCoverManagement').textContent.includes('selesai 1'),undefined,{timeout:60000});
  assert.equal(uploads,1);assert.ok(rangeCount>0);assert.ok(rangeBytes<bytes.length,'range rendering must not fetch the complete large source');assert.equal((await auditLibraryCover(env,book,{source,decodeWebp})).status,'COVER_READY');
  await tab.getByRole('button',{name:'Periksa hasil',exact:true}).click();await tab.waitForFunction(()=>document.querySelector('.library-cover-comparison img')?.naturalWidth>0);
  for(const width of [320,768,1440]){await tab.setViewportSize({width,height:900});assert.ok(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.ok(await tab.locator('.library-cover-manager').evaluate(element=>element.scrollWidth<=element.clientWidth));}
  await tab.emulateMedia({colorScheme:'dark'});assert.equal(await tab.locator('.library-cover-manager').evaluate(element=>getComputedStyle(element).backgroundColor),'rgb(255, 255, 255)');
  await tab.getByRole('button',{name:'Terima hasil visual',exact:true}).click();await tab.getByRole('button',{name:'Kembalikan sampul sebelumnya',exact:true}).click();await tab.waitForFunction(()=>[...document.querySelectorAll('.library-cover-comparison figure')].length===2&&[...document.querySelectorAll('.library-cover-comparison figure')].every(figure=>figure.textContent.includes('Placeholder judul buku')));
  assert.equal(book.cover_version,0);assert.ok(await env.ACMS_USER_ASSETS.get(`__learning/library/covers/${USER_A}/v1.webp`));assert.deepEqual(new Uint8Array(await(await env.ACMS_USER_ASSETS.get(source.locator)).arrayBuffer()),bytes);
  await tab.keyboard.press('Escape');assert.equal(await tab.locator('.library-cover-manager').evaluate(element=>element.open),false);assert.deepEqual(errors,[]);assert.equal((await fetch(base+'/range')).status,401);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
