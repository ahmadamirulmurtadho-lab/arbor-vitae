const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),vm=require('node:vm');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const MiB=1024*1024,GiB=1024*MiB;

function virtualPdfLayout(totalSize,kind='native'){
  const content=kind==='scan'?'q 400 0 0 600 0 0 cm /Im0 Do Q':'0.7 0.85 0.9 rg 0 0 400 600 re f BT /F1 24 Tf 40 520 Td (Virtual large first page) Tj ET';
  const pageBox=kind==='oversized'?'[0 0 400 999999]':'[0 0 400 600]';
  const objects=kind==='scan'?
    [
      Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
      Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
      Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox ${pageBox} /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`),
      Buffer.from(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`),
      Buffer.concat([Buffer.from('<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n'),Buffer.from([128]),Buffer.from('\nendstream')])
    ]:
    [
      Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
      Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
      Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox ${pageBox} /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`),
      Buffer.from(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`),
      Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    ];
  if(kind==='two-page'){
    objects[1]=Buffer.from('<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>');
    objects.push(Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << >> /Contents 7 0 R >>'));
    const second='0.9 0.3 0.2 rg 0 0 400 600 re f';
    objects.push(Buffer.from(`<< /Length ${second.length} >>\nstream\n${second}\nendstream`));
  }
  const parts=[Buffer.from('%PDF-1.7\n')],offsets=[];
  let cursor=parts[0].length;
  objects.forEach((obj,index)=>{offsets.push(cursor);const head=Buffer.from(`${index+1} 0 obj\n`),foot=Buffer.from('\nendobj\n');parts.push(head,obj,foot);cursor+=head.length+obj.length+foot.length;});
  const paddingOffset=cursor;
  offsets.push(paddingOffset);
  let paddingLength=totalSize-cursor-600,paddingHeader,tail;
  const paddingFooter=Buffer.from('\nendstream\nendobj\n');
  const objectCount=objects.length+1;
  const makeTail=xref=>Buffer.concat([paddingFooter,Buffer.from(`xref\n0 ${objectCount+1}\n0000000000 65535 f \n${offsets.map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objectCount+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)]);
  let xrefOffset;
  for(let i=0;i<8;i++){paddingHeader=Buffer.from(`${objectCount} 0 obj\n<< /Length ${paddingLength} >>\nstream\n`);xrefOffset=cursor+paddingHeader.length+paddingLength+paddingFooter.length;tail=makeTail(xrefOffset);paddingLength=totalSize-cursor-paddingHeader.length-tail.length;}
  paddingHeader=Buffer.from(`${objectCount} 0 obj\n<< /Length ${paddingLength} >>\nstream\n`);
  const prefix=Buffer.concat([...parts,paddingHeader]);
  xrefOffset=prefix.length+paddingLength+paddingFooter.length;
  tail=makeTail(xrefOffset);
  const tailOffset=xrefOffset-paddingFooter.length;
  assert.equal(tailOffset+tail.length,totalSize);
  assert.ok(xrefOffset>prefix.length);
  return {prefix,tail,xrefOffset:tailOffset,totalSize};
}
function virtualSlice(layout,first,last){
  const length=last-first+1,out=Buffer.alloc(length); // NUL is valid PDF white-space and keeps the fixture sparse/virtual.
  const copyRegion=(source,absoluteStart)=>{
    const from=Math.max(first,absoluteStart),to=Math.min(last+1,absoluteStart+source.length);
    if(to>from)source.copy(out,from-first,from-absoluteStart,to-absoluteStart);
  };
  copyRegion(layout.prefix,0);copyRegion(layout.tail,layout.xrefOffset);return out;
}
const layouts=new Map(),stats=new Map();
function layoutFor(url){
  const size=Math.max(2*MiB,Number(url.searchParams.get('size'))||100*MiB),kind=url.searchParams.get('kind')||'native',key=size+':'+kind;
  if(!layouts.has(key))layouts.set(key,virtualPdfLayout(size,kind));return layouts.get(key);
}
function statFor(url){const key=url.pathname+'?'+url.searchParams.toString();if(!stats.has(key))stats.set(key,{head:0,ranges:0,bytes:0,fullGets:0});return stats.get(key);}

function runCanonicalRangeContract(){
  const app=fs.readFileSync(path.join(root,'public/assets/app.js'),'utf8');
  const start=app.indexOf('  async function requestLearningLibraryOfflineRange('),end=app.indexOf('  async function readLearningLibraryPdfBytesBounded(',start);
  assert.ok(start>=0&&end>start,'canonical range callback must exist');
  const source=app.slice(start,end);
  assert.match(source,/response\.body\?\.cancel/,'non-206 Range response must be cancelled without buffering');
  assert.match(source,/timeoutMs=LEARNING_LIBRARY_OFFLINE_RANGE_TIMEOUT_MS/,'canonical Range callback must allow a scoped timeout override');
  const makeContext=fetchImpl=>{
    const context={AbortController,setTimeout,clearTimeout,Number,Object,Error,Uint8Array,fetch:fetchImpl,requestLearningLibraryDocument:async(_id,load)=>load({url:'https://fixture.invalid/content',httpHeaders:{Authorization:'Bearer fixture'}}),LEARNING_LIBRARY_OFFLINE_CHUNK_BYTES:16*MiB,LEARNING_LIBRARY_OFFLINE_RANGE_TIMEOUT_MS:120000};
    vm.createContext(context);vm.runInContext(source,context);return context;
  };
  return Promise.resolve().then(async()=>{
    let context=makeContext(async()=>new Response('ignored',{status:200,headers:{'Content-Type':'application/pdf'}}));
    await assert.rejects(context.requestLearningLibraryOfflineRange('book',{start:0,end:3}),error=>error?.code==='OFFLINE_RANGE_UNAVAILABLE');
    context=makeContext(async()=>new Response(new Uint8Array(4),{status:206,headers:{'Content-Range':'bytes 1-4/10','Content-Length':'4'}}));
    await assert.rejects(context.requestLearningLibraryOfflineRange('book',{start:0,end:3}),error=>error?.code==='OFFLINE_RANGE_INVALID');
    context=makeContext(async()=>new Response(new Uint8Array(4),{status:206,headers:{'Content-Range':'bytes 0-3/10','Content-Length':'4'}}));
    const good=await context.requestLearningLibraryOfflineRange('book',{start:0,end:3});assert.equal(good.totalBytes,10);assert.equal(good.bytes.byteLength,4);
    return 4;
  });
}

const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),name=url.pathname;
  if(name==='/'||name==='/qa-timeout'){
    res.setHeader('Content-Type','text/html');
    const fast='?qa=fast';
    return res.end(`<html><body><script src="/assets/arbor-library-auto-cover.js${fast}"></script></body></html>`);
  }
  if(name==='/virtual.pdf'){
    const layout=layoutFor(url),stat=statFor(url),mode=url.searchParams.get('mode')||'ok';
    res.setHeader('Content-Type','application/pdf');res.setHeader('Accept-Ranges','bytes');
    if(req.method==='HEAD'){
      stat.head++;
      if(mode==='head-stall'){req.on('close',()=>{try{res.destroy();}catch{}});return;}
      res.setHeader('Content-Length',String(layout.totalSize));return res.end();
    }
    const match=req.headers.range?.match(/^bytes=(\d+)-(\d+)$/);
    if(!match){stat.fullGets++;res.writeHead(416);return res.end();}
    const first=Number(match[1]),requestedLast=Number(match[2]),last=Math.min(requestedLast,layout.totalSize-1);
    if(first<0||first>last){res.writeHead(416);return res.end();}
    const body=virtualSlice(layout,first,last);stat.ranges++;stat.bytes+=body.length;
    if(mode==='ignored'){res.writeHead(200,{'Content-Length':String(body.length)});return res.end(body);}
    if(mode==='wrong-range'){res.writeHead(206,{'Content-Range':`bytes ${first+1}-${last+1}/${layout.totalSize}`,'Content-Length':String(body.length)});return res.end(body);}
    res.writeHead(206,{'Content-Range':`bytes ${first}-${last}/${layout.totalSize}`,'Content-Length':String(body.length),'Accept-Ranges':'bytes'});
    if(mode==='stall'){req.on('close',()=>{try{res.destroy();}catch{}});return;}
    return res.end(body);
  }
  const file=path.join(root,'public',name);
  if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',name.endsWith('.mjs')||name.endsWith('.js')?'text/javascript':'application/octet-stream');
  let body=fs.readFileSync(file);
  if(name==='/assets/arbor-library-auto-cover.js'&&url.searchParams.get('qa')==='fast'){
    body=Buffer.from(body.toString().replace('const STALL_TIMEOUT_MS=135000;','const STALL_TIMEOUT_MS=3000;').replace('const HARD_TIMEOUT_MS=10*60*1000;','const HARD_TIMEOUT_MS=15000;'));
  }
  res.end(body);
});
(async()=>{
  const canonicalChecks=await runCanonicalRangeContract();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});let passed=canonicalChecks;
  const check=(a,b)=>{assert.deepEqual(a,b);passed++;};
  const bounded=(promise,label,ms=30000)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error('AUTO_COVER_TEST_TIMEOUT:'+label)),ms))]);
  try{
    const page=await browser.newPage();await page.goto(base);await page.waitForFunction(()=>window.ArborLibraryAutoCover?.version==='encephalon-auto-cover-036');
    await page.evaluate(()=>{window.canonicalCallbacks=url=>({
      info:async(_id,{signal}={})=>{const response=await fetch(url,{method:'HEAD',cache:'no-store',signal});if(!response.ok)throw Object.assign(Error('LIBRARY_CONTENT_UNAVAILABLE'),{code:'LIBRARY_CONTENT_UNAVAILABLE'});const totalBytes=Number(response.headers.get('Content-Length')||0);if(!Number.isSafeInteger(totalBytes)||totalBytes<=0)throw Object.assign(Error('LIBRARY_SOURCE_SIZE_UNKNOWN'),{code:'LIBRARY_SOURCE_SIZE_UNKNOWN'});return {totalBytes};},
      range:async(_id,{start,end,signal}={})=>{const response=await fetch(url,{headers:{Range:`bytes=${start}-${end}`},cache:'no-store',signal});if(response.status!==206)throw Object.assign(Error('OFFLINE_RANGE_UNAVAILABLE'),{status:response.status,code:'OFFLINE_RANGE_UNAVAILABLE'});const match=String(response.headers.get('Content-Range')||'').match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i),first=Number(match?.[1]),last=Number(match?.[2]),totalBytes=Number(match?.[3]);if(first!==start||last!==end||!Number.isSafeInteger(totalBytes)||totalBytes<=end)throw Object.assign(Error('OFFLINE_RANGE_INVALID'),{code:'OFFLINE_RANGE_INVALID'});const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.byteLength!==end-start+1)throw Object.assign(Error('OFFLINE_RANGE_INVALID'),{code:'OFFLINE_RANGE_INVALID'});return {bytes,totalBytes};}
    });});
    const runRender=async(url,id='fixture')=>bounded(page.evaluate(async({url,id})=>{const c=canonicalCallbacks(url);const value=await ArborLibraryAutoCover.renderFirstPage(id,c.info,c.range);return {width:value.width,height:value.height,bytes:value.bytes,milliseconds:value.milliseconds,type:value.blob.type,rangeCount:value.rangeCount,rangeBytes:value.rangeBytes,uniqueRangeBytes:value.uniqueRangeBytes,totalBytes:value.totalBytes,canvases:document.querySelectorAll('canvas').length};},{url,id}),'render:'+id);
    const native=await runRender(base+'/virtual.pdf?size='+(100*MiB)+'&kind=native&provider=drive','native-drive');
    check(native.width,600);check(native.height,900);check(native.type,'image/webp');check(native.bytes<100000,true);check(native.canvases,0);check(native.uniqueRangeBytes<16*MiB,true);
    const scan=await runRender(base+'/virtual.pdf?size='+(100*MiB)+'&kind=scan&provider=r2','scan-r2');
    check(scan.width,600);check(scan.height,900);check(scan.type,'image/webp');check(scan.uniqueRangeBytes<16*MiB,true);
    const selected=await page.evaluate(async url=>{
      const c=canonicalCallbacks(url),result=await ArborLibraryAutoCover.previewPage('page-two',c.info,c.range,{pageNumber:2});
      const bitmap=await createImageBitmap(result.blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);const color=Array.from(ctx.getImageData(20,20,1,1).data);bitmap.close();canvas.width=canvas.height=0;
      return {page:result.pageNumber,pages:result.pageCount,color,bytes:result.bytes};
    },base+`/virtual.pdf?size=${100*MiB}&kind=two-page`);
    check(selected.page,2);check(selected.pages,2);check(selected.color[0]>selected.color[1]*2,true);check(selected.bytes<2*MiB,true);
    const invalidPage=await page.evaluate(async url=>{const c=canonicalCallbacks(url);try{await ArborLibraryAutoCover.previewPage('bad-page',c.info,c.range,{pageNumber:3});return 'unexpected';}catch(e){return e.code;}},base+`/virtual.pdf?size=${100*MiB}&kind=two-page`);check(invalidPage,'COVER_PAGE_INVALID');
    const huge=await page.evaluate(async url=>{const c=canonicalCallbacks(url);try{await ArborLibraryAutoCover.renderFirstPage('huge',c.info,c.range);return 'unexpected';}catch(error){return error.code||error.message;}},base+'/virtual.pdf?size='+(4*MiB)+'&kind=oversized');check(huge,'COVER_ASPECT_LIMIT');
    for(const mode of ['ignored','wrong-range']){
      const code=await bounded(page.evaluate(async({url,mode})=>{const c=canonicalCallbacks(url);try{await ArborLibraryAutoCover.renderFirstPage(mode,c.info,c.range);return 'unexpected';}catch(error){return error.code||error.message;}},{url:base+`/virtual.pdf?size=${100*MiB}&kind=native&mode=${mode}`,mode}),'failure:'+mode);
      check(code,mode==='ignored'?'OFFLINE_RANGE_UNAVAILABLE':'OFFLINE_RANGE_INVALID');
    }
    const asynchronous=await bounded(page.evaluate(async url=>{const c=canonicalCallbacks(url);let count=0;try{await ArborLibraryAutoCover.renderFirstPage('async-failure',c.info,async(...args)=>{if(++count>1)throw Object.assign(Error('fixture Range rejection'),{code:'FIXTURE_RANGE_REJECTED'});return c.range(...args);});return 'unexpected';}catch(error){return error.code||error.message;}},base+`/virtual.pdf?size=${100*MiB}&kind=native&async=1`),'async-range-failure');check(asynchronous,'FIXTURE_RANGE_REJECTED');
    const cancelled=await bounded(page.evaluate(async()=>{let entered;const ready=new Promise(resolve=>entered=resolve);const pending=ArborLibraryAutoCover.renderFirstPage('pending-head',async(_id,{signal})=>{entered();return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Object.assign(Error('aborted'),{name:'AbortError'})),{once:true}));},async()=>{throw Error('unexpected');}).catch(error=>error.code||error.message);await ready;dispatchEvent(new CustomEvent('arbor-document-reader-activity',{detail:{active:true}}));const code=await pending;dispatchEvent(new CustomEvent('arbor-document-reader-activity',{detail:{active:false}}));return code;}),'reader-abort-head');check(cancelled,'COVER_PAUSED');
    const sessionCancelled=await bounded(page.evaluate(async url=>{const c=canonicalCallbacks(url);let entered;const ready=new Promise(resolve=>entered=resolve);ArborLibraryAutoCover.update({userId:'fixture-old',books:[]});const pending=ArborLibraryAutoCover.renderFirstPage('pending-range',c.info,async(_id,{signal})=>{entered();return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Object.assign(Error('aborted'),{name:'AbortError'})),{once:true}));}).catch(error=>error.code||error.message);await ready;ArborLibraryAutoCover.update({userId:'',books:[]});return pending;},base+`/virtual.pdf?size=${100*MiB}&kind=native&session=1`),'session-abort-range');check(sessionCancelled,'COVER_PAUSED');
    const benchmark=[];
    for(const size of [100*MiB,200*MiB,500*MiB,GiB-64*1024]){
      const url=base+`/virtual.pdf?size=${size}&kind=native&benchmark=1`;
      const result=await runRender(url,'benchmark-'+size);check(result.totalBytes,size);check(result.uniqueRangeBytes<16*MiB,true);benchmark.push({sizeBytes:size,rangeCount:result.rangeCount,rangeBytes:result.rangeBytes,uniqueRangeBytes:result.uniqueRangeBytes,milliseconds:result.milliseconds,webpBytes:result.bytes});
    }

    await page.evaluate(()=>{window.jobs=[];window.writes=[];window.coverEvents=[];addEventListener('arbor-library-cover-generated',event=>coverEvents.push(event.detail));const c=canonicalCallbacks(location.origin+'/virtual.pdf?size=104857600&kind=native&queue=1');ArborLibraryAutoCover.update({userId:'fixture-owner',admin:false,books:[{id:'other',needs_auto_cover:true,can_edit:false,updated_at:'1'},{id:'manual',needs_auto_cover:false,can_edit:true,updated_at:'1'},{id:'own',needs_auto_cover:true,can_edit:true,updated_at:'1'}],contentInfo:c.info,range:c.range,request:async(url,options)=>{if(!options){jobs.push(url);return {actionable:true,expected_updated_at:'1',cover_version:0,source_revision:'opaque',page:1};}writes.push({url,metadata:JSON.parse(options.body.get('metadata')),type:options.body.get('cover').type});},reload:async()=>{}});});
    await page.waitForFunction(()=>window.writes.length===1,{timeout:30000});
    const queue=await page.evaluate(()=>({jobs,writes,events:coverEvents,storage:sessionStorage.getItem('arbor-vitae.encephalon-cover-retry.v2')}));check(queue.jobs.length,1);check(queue.jobs[0].includes('/own/'),true);check(queue.writes.length,1);check(queue.writes[0].metadata.expected_cover_version,0);check(queue.writes[0].type,'image/webp');check(queue.events.length,1);check(queue.storage.includes('drive.google'),false);
    await page.evaluate(()=>ArborLibraryAutoCover.update({userId:'',books:[]}));
    await page.close();
    const timeoutPage=await browser.newPage();await timeoutPage.goto(base+'/qa-timeout');await timeoutPage.waitForFunction(()=>window.ArborLibraryAutoCover?.version==='encephalon-auto-cover-036');
    await timeoutPage.evaluate(()=>{window.canonicalCallbacks=url=>({info:async(_Id,{signal}={})=>{const r=await fetch(url,{method:'HEAD',signal});return {totalBytes:Number(r.headers.get('Content-Length'))};},range:async(_Id,{start,end,signal}={})=>{const r=await fetch(url,{headers:{Range:`bytes=${start}-${end}`},signal});const match=String(r.headers.get('Content-Range')||'').match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);const bytes=new Uint8Array(await r.arrayBuffer());return {bytes,totalBytes:Number(match?.[3])};}});});
    const stalled=await bounded(timeoutPage.evaluate(async url=>{const c=canonicalCallbacks(url);try{await ArborLibraryAutoCover.renderFirstPage('stall',c.info,c.range);return 'unexpected';}catch(error){return error.code||error.message;}},base+`/virtual.pdf?size=${100*MiB}&kind=native&mode=stall`),'stall',10000);check(stalled,'COVER_RANGE_STALLED');
    await timeoutPage.close();
    const hardPage=await browser.newPage();await hardPage.goto(base+'/qa-timeout');await hardPage.waitForFunction(()=>window.ArborLibraryAutoCover?.version==='encephalon-auto-cover-036');
    const hard=await bounded(hardPage.evaluate(async url=>{const info=async(_id,{signal}={})=>{const r=await fetch(url,{method:'HEAD',signal});return {totalBytes:Number(r.headers.get('Content-Length'))};};try{await ArborLibraryAutoCover.renderFirstPage('hard',info,async()=>{throw Error('unexpected');});return 'unexpected';}catch(error){return error.code||error.message;}},base+`/virtual.pdf?size=${100*MiB}&kind=native&mode=head-stall`),'hard-timeout',25000);check(hard,'COVER_HARD_TIMEOUT');
    await hardPage.close();
    for(const [key,value] of stats){check(value.fullGets,0);}
    const report={passed,failed:0,syntheticBenchmarks:benchmark,nativeFixture:{sizeBytes:native.totalBytes,rangeCount:native.rangeCount,rangeBytes:native.rangeBytes,uniqueRangeBytes:native.uniqueRangeBytes,milliseconds:native.milliseconds,webpBytes:native.bytes},scanFixture:{sizeBytes:scan.totalBytes,rangeCount:scan.rangeCount,rangeBytes:scan.rangeBytes,uniqueRangeBytes:scan.uniqueRangeBytes,milliseconds:scan.milliseconds,webpBytes:scan.bytes},limitations:'Synthetic virtual/sparse PDFs and canonical Drive/R2 route mocks; no production Google Drive/R2 object, authenticated production account, or real scanned textbook exercised.'};
    fs.mkdirSync(path.join(root,'qa-local'),{recursive:true});fs.writeFileSync(path.join(root,'qa-local/ENCEPHALON_AUTO_COVER_036.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
