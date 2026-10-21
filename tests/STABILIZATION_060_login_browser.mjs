import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';

test('060 anonymous login defers the approved cover icon and restores it on Learning without changing the image',async()=>{
 const root=path.resolve('public'),original=new Map();
 for(const name of ['index.html','assets/app.js','assets/arbor-surface.js','assets/arbor-portal.js'])original.set('/'+name,execFileSync('git',['show','6e96fa36e0ab4723223ab308660f642b48500851:public/'+name]));
 let baseline=false;
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://'+req.headers.host),route=url.pathname==='/'?'/index.html':url.pathname,file=path.resolve(root,'.'+route);if(!file.startsWith(root+path.sep))throw Error('outside public');
   const bytes=baseline&&original.has(route)?original.get(route):await readFile(file),type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm'}[path.extname(file)]||'application/octet-stream';
   res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');
   if(/text|javascript/.test(type)){res.setHeader('Content-Encoding','gzip');return res.end(gzipSync(bytes));}res.end(bytes);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const measurements=[];
  for(const width of [390,1366])for(const before of [true,false]){
   baseline=before;const context=await browser.newContext({viewport:{width,height:844}}),page=await context.newPage(),requests=[],errors=[];
   await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());page.on('request',r=>requests.push(new URL(r.url()).pathname));page.on('pageerror',error=>errors.push(error.message));
   await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForTimeout(6000);
   const result=await page.evaluate(()=>({count:performance.getEntriesByType('resource').length,bytes:performance.getEntriesByType('resource').reduce((sum,item)=>sum+item.encodedBodySize,0),overflow:document.documentElement.scrollWidth>innerWidth}));
   measurements.push({width,baseline:before,...result});assert.equal(result.overflow,false);assert.deepEqual(errors,[]);
   assert.equal(requests.includes('/assets/library-cover-butterfly-053.png'),before);
   if(!before){
    await page.evaluate(()=>{for(const id of ['loginView','launcherView','registrationView','appView'])document.getElementById(id)?.classList.add('hidden');const learning=document.getElementById('learningWorkspaceView');learning.hidden=false;learning.classList.remove('hidden');ArborSurface.sync();});
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('img[data-learning-src]')).length===0&&document.querySelector('#learningEncephalonManageCovers img').naturalWidth>0);
    assert.ok(requests.includes('/assets/library-cover-butterfly-053.png'));
   }
   await context.close();
  }
  console.log('060 controlled login resource comparison',JSON.stringify(measurements));
  for(const width of [390,1366]){const a=measurements.find(m=>m.width===width&&m.baseline),b=measurements.find(m=>m.width===width&&!m.baseline);assert.ok(a.bytes-b.bytes>1500000);assert.ok(b.count<a.count);}
 }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
