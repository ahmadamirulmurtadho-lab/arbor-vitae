import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdtemp,writeFile,rm,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PDFDocument,rgb} from 'pdf-lib';
import decode,{init} from '@jsquash/webp/decode.js';
import {lessonFixture,lessonBase} from './helpers/lesson-fixture.mjs';

const publicRoot=fileURLToPath(new URL('../public/',import.meta.url));
const index=await readFile(path.join(publicRoot,'index.html'),'utf8');
const lesson=index.slice(index.indexOf('<section class="arbor-learning-panel hidden" data-learning-panel="lesson"'),index.indexOf('<section class="arbor-learning-panel hidden" data-learning-panel="area17"')).replace('arbor-learning-panel hidden','arbor-learning-panel');
const readerStart=index.indexOf('<section',index.lastIndexOf('\n',index.indexOf('id="learningDocumentReader"'))),readerEnd=index.indexOf('</section>',readerStart)+10;
const reader=index.slice(readerStart,readerEnd);
const csp=(await readFile(path.join(publicRoot,'_headers'),'utf8')).split('\n').find(line=>line.includes('Content-Security-Policy:')).split('Content-Security-Policy: ')[1];
await init(await WebAssembly.compile(await readFile(new URL('../node_modules/@jsquash/webp/codec/dec/webp_dec.wasm',import.meta.url))));
const fixturePdf=await PDFDocument.create(),page=fixturePdf.addPage([600,800]);page.drawRectangle({x:0,y:0,width:600,height:800,color:rgb(.1,.4,.3)});page.drawText('Materi pelajaran fixture',{x:40,y:700,size:24,color:rgb(1,1,1)});const pdf=await fixturePdf.save({useObjectStreams:false});
const setup=`window.fixtureRole=new URLSearchParams(location.search).get('role')||'admin';window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:fixtureRole==='admin'?'10000000-0000-4000-8000-000000000001':'10000000-0000-4000-8000-000000000002'}),requestLesson:async(path,options={})=>{const r=await fetch(path,{method:options.method||'GET',headers:{Authorization:'Bearer '+fixtureRole,'Content-Type':'application/json'},body:options.body?JSON.stringify(options.body):undefined});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error.message),{code:data.error.code});return data;},requestLessonResource:async(path,options={})=>{const r=await fetch(path,{method:options.method||'GET',headers:{Authorization:'Bearer '+fixtureRole,...(options.range?{Range:options.range}:{})},signal:options.signal});if(!r.ok)throw Error('HTTP '+r.status);const total=Number(r.headers.get('Content-Range')?.split('/').at(-1)||r.headers.get('Content-Length'));if(options.method==='HEAD')return {totalBytes:total};if(options.as==='blob')return r.blob();if(options.range)return {bytes:new Uint8Array(await r.arrayBuffer()),totalBytes:total};return r.arrayBuffer();}};`;

async function runFixture(run){
 const f=lessonFixture({decodeWebp:bytes=>decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))});
 const nativeFetch=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  if(new URL(url).hostname!=='drive.usercontent.google.com')return nativeFetch(url,options);
  const match=String(options.headers?.Range||options.headers?.range||'').match(/bytes=(\d+)-(\d*)/),start=match?Number(match[1]):0,end=match&&match[2]?Math.min(Number(match[2]),pdf.length-1):pdf.length-1;
  return new Response(pdf.slice(start,end+1),{status:match?206:200,headers:{'Content-Type':'application/pdf','Content-Length':String(end-start+1),'Accept-Ranges':'bytes',...(match?{'Content-Range':`bytes ${start}-${end}/${pdf.length}`}:{})}});
 };
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://'+req.headers.host);
   if(url.pathname.startsWith('/api/')){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const response=await f.dispatch(new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})}));
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
   }
   if(url.pathname==='/'){
    res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy',csp);
    return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>.hidden,[hidden]{display:none!important}.button{background:white;color:#23343b;border:1px solid #65747a;padding:10px}body{font-family:Arial;margin:16px;background:#edf4f6}</style><link rel="stylesheet" href="/assets/arbor-lessons.css"><link rel="stylesheet" href="/assets/arbor-document-reader.css">'+lesson+reader+'<script src="/setup.js"></script><script src="/assets/arbor-library-auto-cover.js"></script><script src="/assets/arbor-document-reader.js"></script><script src="/assets/arbor-lessons.js"></script>');
   }
   if(url.pathname==='/setup.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
   const file=path.resolve(publicRoot,'.'+url.pathname);
   if(!file.startsWith(publicRoot)||!url.pathname.startsWith('/assets/')){res.writeHead(404);return res.end();}
   res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(file));
  }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:error.message}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 f.deps.sameOrigin=r=>['https://fixture.test',base].includes(r.headers.get('Origin'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{await run(await browser.newPage(),base,f,browser);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));globalThis.fetch=nativeFetch;}
}
async function open(tab,base,role='admin'){
 await tab.goto(base+'/?role='+role);await tab.evaluate(()=>ArborLessons.open({blockId:'foundation-medicine-1',subjectId:'bismillah',name:'Bismillah'}));
}
async function agree(tab){await tab.getByRole('checkbox').check();await tab.getByRole('button',{name:'Setuju dan lanjutkan',exact:true}).click();await tab.locator('.lesson-dialog').waitFor({state:'detached'});}
async function upload(tab,file,title){
 await tab.getByRole('button',{name:'Tambah materi pelajaran'}).click();const form=tab.locator('.lesson-dialog form');
 await form.locator('input[name=title]').fill(title);await form.locator('select').selectOption('html');await form.locator('input[type=file]').setInputFiles(file);
 await form.getByRole('button',{name:'Simpan materi'}).click();await tab.locator('.lesson-dialog').waitFor({state:'detached'});
 await tab.getByRole('button',{name:new RegExp(title)}).waitFor();
}

test('the supplied HTML files retain disclosure, random-question and checklist interactions under the actual application CSP',async()=>runFixture(async(tab,base)=>{
 const temporary=await mkdtemp(path.join(os.tmpdir(),'lesson-html-052-'));
 let fixtures=process.env.ARBOR_LESSON_HTML_FIXTURES?.split(path.delimiter).filter(Boolean)||[];
 if(!fixtures.length){const sample=path.join(temporary,'interactive.html');await writeFile(sample,'<!doctype html><title>Fixture</title><h1 id="isi">Fixture</h1><a href="#isi">Isi</a><details><summary>Jawaban</summary>Jawaban</details><button id="closeAll">Tutup jawaban</button><button id="randomQ">Acak</button><p id="chosen"></p><input type="checkbox"><script>closeAll.onclick=()=>document.querySelector("details").open=false;randomQ.onclick=()=>chosen.textContent="Terpilih: fixture"</script>');fixtures=[sample];}
 try{
  await open(tab,base);await agree(tab);
  for(const [i,file] of fixtures.entries()){
   const title='Materi HTML '+(i+1);await upload(tab,file,title);await tab.getByRole('button',{name:new RegExp(title)}).click();
   const frame=tab.frameLocator('.lesson-html-frame');await frame.locator('h1').waitFor();
   const images=await frame.locator('img').evaluateAll(items=>Promise.all(items.map(async image=>{try{await image.decode();return image.naturalWidth>0;}catch{return false;}})));assert.ok(images.every(Boolean),'Embedded source images remain decodable');
   if(await frame.locator('details').count()){await frame.locator('details').first().locator('summary').click();assert.equal(await frame.locator('details').first().getAttribute('open'),'');}
   assert.ok(await frame.locator('a[href^="#"]').count()>0,'Internal section navigation remains present');
   const link=frame.locator('a[href^="#"]').first(),target=await link.getAttribute('href');await link.focus();await link.press('Enter');assert.equal(await frame.locator('body').evaluate(()=>location.hash),target);
   if(await frame.locator('#randomQ').count()){
    await frame.locator('#randomQ').click();await frame.locator('#chosen').filter({hasText:'Terpilih:'}).waitFor();await frame.locator('#closeAll').click();
    assert.equal(await frame.locator('details[open]').count(),0);await frame.locator('input[type=checkbox]').first().check();assert.equal(await frame.locator('input[type=checkbox]').first().isChecked(),true);
   }
   assert.equal(await frame.locator('body').evaluate(()=>{try{return Boolean(parent.document.body);}catch{return false;}}),false);
   await tab.getByRole('button',{name:'Tutup',exact:true}).click();
  }
  const actions=await tab.locator('.lesson-actions button').evaluateAll(items=>items.map(item=>{const r=item.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));
  assert.equal(actions[0].y,actions[1].y);assert.equal(actions[1].y,actions[2].y);assert.ok(Math.abs(actions[1].x-actions[0].x-actions[0].width-8)<1);
  await tab.setViewportSize({width:390,height:844});assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  for(const item of await tab.locator('.lesson-actions button').evaluateAll(items=>items.map(x=>({w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height}))))assert.ok(item.w>=44&&item.h>=44);
  await tab.locator('body').evaluate(body=>body.style.fontSize='200%');assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'200% text retains reachable controls without page overflow');await tab.locator('body').evaluate(body=>body.style.fontSize='');
  const output=process.env.ARBOR_LESSON_SCREENSHOT;if(output){await mkdir(path.dirname(output),{recursive:true});await tab.screenshot({path:output,fullPage:true});}
  console.log('Interactive HTML files tested:',fixtures.map(file=>path.basename(file)).join(', '));
 }finally{await rm(temporary,{recursive:true,force:true});}
}));

test('sandboxed HTML cannot read the parent session or use network fetch; ordinary users cannot see management controls',async()=>runFixture(async(tab,base,f)=>{
 await f.agree();const body=f.html('Isolation probe');body.html='<html><body><p id="parent">pending</p><p id="network">pending</p><script>try{parent.localStorage.getItem("session");document.getElementById("parent").textContent="leaked"}catch{document.getElementById("parent").textContent="blocked"}fetch("/api/learning/catalog").then(()=>document.getElementById("network").textContent="leaked",()=>document.getElementById("network").textContent="blocked")</script></body></html>';await f.call('/materials',body);
 await open(tab,base,'user');await agree(tab);assert.equal(await tab.locator('#learningLessonAdd').isVisible(),false);assert.equal(await tab.locator('#learningLessonCovers').isVisible(),false);
 await tab.getByRole('button',{name:/Isolation probe/}).click();const frame=tab.frameLocator('.lesson-html-frame');await frame.locator('#parent').filter({hasText:'blocked'}).waitFor();await frame.locator('#network').filter({hasText:'blocked'}).waitFor();
 await tab.getByRole('button',{name:'Tutup',exact:true}).click();
 const doc=await f.call('/consent');await f.call('/consent',{action:'edit',expected_revision:doc.data.revision,text:doc.data.document.text+'!'});
 await tab.getByRole('button',{name:/Isolation probe/}).click();await tab.getByRole('button',{name:'Setuju dan lanjutkan',exact:true}).waitFor();assert.equal(await tab.locator('.lesson-html-frame').count(),0);
}));

test('Drive PDF opens in the canonical PDF.js reader and its first page renders into a verified stored cover',async()=>runFixture(async(tab,base,f)=>{
 await open(tab,base);await agree(tab);await tab.getByRole('button',{name:'Tambah materi pelajaran'}).click();const form=tab.locator('.lesson-dialog form');
 await form.locator('input[name=title]').fill('PDF pelajaran');await form.locator('input[type=url]').fill('https://drive.google.com/file/d/abcdefghij1234567890/view');await form.getByRole('button',{name:'Simpan materi'}).click();await tab.locator('.lesson-dialog').waitFor({state:'detached'});
 await tab.getByRole('button',{name:/PDF pelajaran/}).click();await tab.waitForFunction(()=>ArborDocumentReader.getState().pageCount===1&&document.getElementById('learningDocumentCanvas').width>0);
 assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().sourceMode),'lesson-pdfjs');assert.equal(await tab.locator('#learningDocumentReaderTitle').textContent(),'PDF pelajaran');
 await tab.locator('#learningDocumentLibraryBack').click();await tab.getByRole('button',{name:'Kelola sampul pelajaran'}).click();await tab.getByRole('button',{name:'Render halaman pertama',exact:true}).click();
 await tab.getByRole('status').filter({hasText:'Sampul tersimpan, terbaca kembali, dan dapat didekode.'}).waitFor({timeout:30000});
 const stored=await f.call('/catalog');assert.equal(stored.data.materials[0].cover_status,'COVER_READY');
 await tab.getByRole('button',{name:'Tutup',exact:true}).click();await tab.locator('.lesson-cover img').waitFor();assert.equal(await tab.locator('.lesson-cover img').evaluate(img=>img.complete&&img.naturalWidth===600),true);
}));

test('a cancelled lesson cannot replace the next PDF; a failed lesson worker recovers with the existing bounded runtime retry',async()=>runFixture(async(tab,base)=>{
 await open(tab,base);await agree(tab);
 await tab.evaluate(()=>{window.delayedLesson=null;void ArborDocumentReader.openLessonPdf({id:'00000000-0000-4000-8000-000000000009',title:'Cancelled'},()=>new Promise(resolve=>{window.delayedLesson=resolve;}));ArborDocumentReader.close();});
 await tab.route('**/pdf.worker.min.mjs*',route=>new URL(route.request().url()).searchParams.has('worker_retry')?route.continue():route.fulfill({status:503,contentType:'text/plain',body:'Controlled fixture outage'}));
 await tab.evaluate(async bytes=>{
  const value=new Uint8Array(bytes).buffer;
  await ArborDocumentReader.openLessonPdf({id:'00000000-0000-4000-8000-000000000008',title:'Current'},async()=>value);
  window.delayedLesson(new Uint8Array(bytes).buffer);
 },Array.from(pdf));
 await tab.waitForFunction(()=>ArborDocumentReader.getState().pageCount===1);
 assert.equal(await tab.locator('#learningDocumentReaderTitle').textContent(),'Current');assert.equal(await tab.evaluate(()=>ArborDocumentReader.getState().sourceMode),'lesson-pdfjs');
}));

test('additional subjects from the canonical Maintainer catalog and same-named subjects in another block keep browser materials separate',async()=>runFixture(async(tab,base,f)=>{
 let blocks=[{id:'foundation-medicine-1',subjects:[{id:'bismillah'}]}];f.deps.readCatalog=async()=>({blocks});
 await open(tab,base);await agree(tab);
 const file={name:'class-a.html',mimeType:'text/html',buffer:Buffer.from('<html><body><h1>Materi kelas A</h1></body></html>')};
 await upload(tab,file,'Kelas A');
 blocks[0].subjects.push({id:'kelas-b'});blocks.push({id:'foundation-medicine-2',subjects:[{id:'bismillah'}]});
 await tab.evaluate(()=>ArborLessons.open({blockId:'foundation-medicine-1',subjectId:'kelas-b',name:'Kelas B'}));await agree(tab);assert.equal(await tab.locator('.lesson-material-card').count(),0);
 await upload(tab,{...file,name:'class-b.html',buffer:Buffer.from('<html><body><h1>Materi kelas B</h1></body></html>')},'Kelas B');
 await tab.evaluate(()=>ArborLessons.open({blockId:'foundation-medicine-1',subjectId:'bismillah',name:'Bismillah'}));assert.equal(await tab.locator('.lesson-material-card').count(),1);assert.equal(await tab.locator('.lesson-material-title').textContent(),'Kelas A');
 await tab.evaluate(()=>ArborLessons.open({blockId:'foundation-medicine-2',subjectId:'bismillah',name:'Bismillah blok kedua'}));await agree(tab);assert.equal(await tab.locator('.lesson-material-card').count(),0);
 await tab.evaluate(()=>ArborLessons.open({blockId:'foundation-medicine-1',subjectId:'kelas-b',name:'Kelas B'}));assert.equal(await tab.locator('.lesson-material-card').count(),1);assert.equal(await tab.locator('.lesson-material-title').textContent(),'Kelas B');
}));
