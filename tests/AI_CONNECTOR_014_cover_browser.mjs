import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {PDFDocument,rgb} from 'pdf-lib';
import {PDFiumLibrary} from '@hyzyla/pdfium';
import {chromium} from 'playwright';
import {renderFirstPage} from '../worker/learning-library-cover-render.js';
import {writeLibraryCover,libraryCoverFromThumbnail,serveLibraryCover} from '../worker/learning-library-cover.js';
import {memoryBucket} from './AI_CONNECTOR_014_storage.mjs';
import {USER_A} from './AI_CONNECTOR_001_helpers.mjs';

test('page-one cover crosses canonical R2 serving and actual Encephalon browser, refreshes version cache and stays uncropped',async()=>{
 const env={ACMS_USER_ASSETS:memoryBucket()},lib=await PDFiumLibrary.init(),pdf=await PDFDocument.create(),page=pdf.addPage([1200,400]);page.drawRectangle({x:0,y:0,width:800,height:300,color:rgb(.2,.4,.7)});page.drawText('Authorized PDF fixture',{x:20,y:200});
 let current={id:USER_A,title:'Authorized PDF fixture',status:'published',labels:[],cover_version:0},fetches=0;
 try{const rendered=await renderFirstPage(await pdf.save(),lib),written=await writeLibraryCover(env,USER_A,libraryCoverFromThumbnail(rendered,'fixture-revision'));current.cover_version=written.version;}finally{lib.destroy();}
 const server=http.createServer(async(req,res)=>{
  try{
   if(req.url==='/'){
    res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}body{margin:12px}.hidden{display:none!important}</style><link rel="stylesheet" href="/assets/arbor-library-catalog.css"><div id="learningWorkspaceView"><section id="learningEncephalonPanel"><div id="learningEncephalonCatalog"></div></section></div><script src="/assets/arbor-library-catalog.js"></script>');return;
   }
   if(req.url==='/cover'){
    if(req.headers.authorization!=='Bearer fixture-authorized'){res.writeHead(401);res.end();return;}
    fetches++;const response=await serveLibraryCover(new Request('https://fixture.test/cover'),env,current);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
   }
   if(!['/assets/arbor-library-catalog.css','/assets/arbor-library-catalog.js'].includes(req.url)){res.writeHead(404);res.end();return;}
   res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('../public'+req.url,import.meta.url)));
  }catch(error){res.writeHead(500);res.end(error.code||'fixture_failed');}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox'],headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
  const render=async()=>page.evaluate(book=>{window.opened=0;ArborLibraryCatalog.render({userId:'fixture-actor',books:[book],labels:[],request:async()=>({favorites:{ids:[]}}),open:()=>window.opened++,coverRequest:async()=>{const r=await fetch('/cover',{headers:{Authorization:'Bearer fixture-authorized'}});if(!r.ok)throw Error('cover_auth');return r.blob();}});},current);
  await render();await page.waitForFunction(()=>document.querySelector('.library-book-cover img')?.naturalWidth>0);
  const original=await page.locator('.library-book-cover img').getAttribute('src');
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.locator('.library-book-cover img').evaluate(img=>getComputedStyle(img).objectFit),'contain');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  const firstFetches=fetches;await render();assert.equal(fetches,firstFetches);
  const object=await env.ACMS_USER_ASSETS.get(`__learning/library/covers/${USER_A}/v1.png`),replacement=await writeLibraryCover(env,USER_A,{bytes:new Uint8Array(await object.arrayBuffer()),contentType:'image/png',extension:'png',version:2});current={...current,cover_version:replacement.version};
  await render();await page.waitForFunction(previous=>{const img=document.querySelector('.library-book-cover img');return img?.naturalWidth>0&&img.src!==previous;},original);assert.ok(fetches>firstFetches);
  await page.locator('.library-cover-open').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>window.opened),1);
  assert.ok(await env.ACMS_USER_ASSETS.get(`__learning/library/covers/${USER_A}/v1.png`));assert.deepEqual(errors,[]);
  assert.equal((await fetch(base+'/cover')).status,401);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
