const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const {chromium,devices}=require("playwright");
const {readerHtml,BOOK_ID,assertSafeDiagnostic}=require("./PDF_READER_RELIABILITY_039A_browser.cjs");
const root=path.resolve(__dirname,".."),out=path.join(root,"qa-local");
fs.mkdirSync(out,{recursive:true});
if(!fs.existsSync(path.join(out,"baseline-reader.js")))fs.writeFileSync(path.join(out,"baseline-reader.js"),require("node:child_process").execFileSync("git",["show","9a4529bcf665a6ecb70697665543cfa79621d6db:public/assets/arbor-document-reader.js"],{cwd:root}));
const csp=fs.readFileSync(path.join(root,"public/_headers"),"utf8").match(/Content-Security-Policy: (.*)/)[1].trim();
function pdfFixture(padding=0){
  const text=n=>Buffer.from("BT /F1 18 Tf 40 140 Td (Arbor PDF regression page "+n+") Tj ET");
  const stream=bytes=>Buffer.concat([Buffer.from("<< /Length "+bytes.length+" >>\nstream\n"),bytes,Buffer.from("\nendstream")]);
  const objects=[
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>"),
    stream(text(1)),Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>"),
    stream(text(2))
  ];
  if(padding)objects.push(stream(Buffer.alloc(padding)));
  const parts=[Buffer.from("%PDF-1.7\n")],offsets=[0];let size=parts[0].length;
  objects.forEach((object,index)=>{offsets.push(size);const bytes=Buffer.concat([Buffer.from((index+1)+" 0 obj\n"),object,Buffer.from("\nendobj\n")]);parts.push(bytes);size+=bytes.length;});
  parts.push(Buffer.from("xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+size+"\n%%EOF\n"));
  return Buffer.concat(parts);
}
const small=pdfFixture(),large=pdfFixture(133*1024*1024);
let mode="normal",moduleFailures=0,requests=[];
const baseHtml=readerHtml();
const inline=baseHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
const html=baseHtml.replace(/<script>[\s\S]*?<\/script>/,'<script src="/fixture-bridge.js"></script><script src="/assets/arbor-library-offline.js"></script>');
function fixtureBridge(){
 const largeMode=new URLSearchParams(location.search).get("large")==="1";
 window.__size=largeMode?window.__largeSize:window.__smallSize;
 window.ACMS_APP_BRIDGE.getCurrentUser=()=>({id:"00000000-0000-4000-8000-000000000018"});
 window.ACMS_APP_BRIDGE.requestLearningLibraryContentInfo=async()=>({totalBytes:window.__size,fullBufferAllowed:window.__size<=100*1024*1024,sourceProvider:"google_drive",httpStatus:200});
 window.ACMS_APP_BRIDGE.requestLearningLibraryDocument=async(_id,load)=>load({url:"/api/learning/library/books/11111111-1111-4111-8111-111111111111/content",httpHeaders:{"X-Fixture-Large":largeMode?"yes":"no"}});
 window.ACMS_APP_BRIDGE.requestLearningLibraryOfflineRange=async(_id,{start,end,signal})=>{
  if(window.__networkChange)await window.__networkChange;
  if(window.__failNextOffline){window.__failNextOffline=false;throw new TypeError("Synthetic network interruption");}
  const response=await fetch("/api/learning/library/books/11111111-1111-4111-8111-111111111111/content",{headers:{Range:"bytes="+start+"-"+end,"X-Fixture-Large":largeMode?"yes":"no"},signal});
  const match=(response.headers.get("Content-Range")||"").match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if(response.status!==206||!match||Number(match[1])!==start||Number(match[2])!==end||Number(match[3])!==window.__size)throw Error("OFFLINE_RANGE_INVALID");
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(bytes.length!==end-start+1)throw Error("OFFLINE_RANGE_INVALID");
  return {bytes,totalBytes:window.__size};
 };
}
const bridge=inline+";window.__largeSize="+large.length+";window.__smallSize="+small.length+";("+fixtureBridge.toString()+")();";
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  requests.push({path:url.pathname,method:req.method,range:req.headers.range||"",runtime:url.searchParams.get("runtime")||"",status:0});
  const entry=requests[requests.length-1];
  res.setHeader("Content-Security-Policy",csp);
  const finish=(status,headers,bytes)=>{entry.status=status;res.writeHead(status,headers);res.end(req.method==="HEAD"?undefined:bytes);};
  if(url.pathname==="/reader-test")return finish(200,{"Content-Type":"text/html"},mode==="baseline"?html.replace("/assets/arbor-document-reader.js","/baseline-reader.js"):html);
  if(url.pathname==="/fixture-bridge.js")return finish(200,{"Content-Type":"text/javascript"},bridge);
  if(url.pathname==="/baseline-reader.js")return finish(200,{"Content-Type":"text/javascript"},fs.readFileSync(path.join(out,"baseline-reader.js")));
  if(url.pathname==="/assets/vendor/pdfjs/pdf.min.mjs"&&(mode==="missing"||mode==="baseline"||(req.method==="GET"&&moduleFailures-->0)))return finish(404,{},undefined);
  if(url.pathname==="/assets/vendor/pdfjs/pdf.worker.min.mjs"&&mode==="worker-missing")return finish(404,{},undefined);
  if(url.pathname.endsWith("/content")){
    const bytes=req.headers["x-fixture-large"]==="yes"?large:small;
    const range=(req.headers.range||"").match(/^bytes=(\d+)-(\d*)$/);
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;
    if(start>=bytes.length)return finish(416,{"Content-Range":"bytes */"+bytes.length},undefined);
    return finish(range?206:200,{"Content-Type":"application/pdf","Accept-Ranges":"bytes","Content-Length":end-start+1,...(range?{"Content-Range":"bytes "+start+"-"+end+"/"+bytes.length}:{})},bytes.subarray(start,end+1));
  }
  const file=path.resolve(root,"public","."+url.pathname);
  if(!file.startsWith(path.join(root,"public")+path.sep)||!fs.existsSync(file))return finish(404,{},undefined);
  return finish(200,{"Content-Type":/\.(?:m?js)$/.test(file)?"text/javascript":file.endsWith(".css")?"text/css":"application/octet-stream","Cache-Control":"public,max-age=3600"},fs.readFileSync(file));
});
async function painted(page){
 return page.evaluate(()=>[...document.querySelectorAll("canvas")].some(c=>{if(!c.width||!c.height)return false;const p=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<p.length;i+=4)if(p[i+3]&&p[i]<200&&p[i+1]<200&&p[i+2]<200)n++;return n>100;}));
}
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const report={status:"PENDING",pdfjsVersion:"5.6.205",fixture:"synthetic, real PDF.js; Drive-shaped same-origin endpoint, not an actual Drive book",largeBytes:large.length,cases:{}};
 try{
  const base="http://127.0.0.1:"+server.address().port;
  let context=await browser.newContext(),page=await context.newPage();
  mode="baseline";
  await page.goto(base+"/reader-test");
  const originalImport=await page.evaluate(async()=>{try{await import("/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003");return null;}catch(e){return {name:e.name,message:String(e.message).replace(/https?:\/\/[^\s]+/g,"[asset URL]"),stack:String(e.stack).replace(/https?:\/\/[^\s)]+/g,"[asset URL]")};}});
  assert.equal(originalImport.name,"TypeError");
  assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),false);
  const before=await page.evaluate(()=>ArborDocumentReader.getState().libraryDiagnostic);
  assert.equal(before.stage,"pdfjs_module");assert.equal(before.errorName,"TYPEERROR");
  report.cases.baseline_missing_assets={nativeError:originalImport,diagnostic:before};
  await context.close();
  mode="missing";requests=[];
  context=await browser.newContext();page=await context.newPage();
  await page.goto(base+"/reader-test");
  assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),false);
  let diag=await page.evaluate(()=>ArborDocumentReader.getState().libraryDiagnostic);
  assertSafeDiagnostic(diag);assert.equal(diag.errorCode,"PDFJS_ASSET_MISSING");assert.equal(diag.httpStatus,404);
  assert.equal(requests.filter(r=>r.path.endsWith("/content")).length,0);
  assert.equal(requests.filter(r=>r.path.endsWith("pdf.min.mjs")).length,4,"two imports plus two diagnostic HEADs, no loop");
  report.cases.actionable_module_404=diag;
  await context.close();
  for(const [label,options] of [["desktop",{viewport:{width:1280,height:900}}],["android_emulation",devices["Pixel 7"]]]){
   context=await browser.newContext(options);page=await context.newPage();mode="normal";requests=[];
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base+"/reader-test");
   assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),true);
   assert.ok(await painted(page));
   assert.equal((await page.evaluate(()=>ArborDocumentReader.getState())).pageCount,2);
   await page.click("#learningDocumentZoomIn");
   assert.ok((await page.evaluate(()=>ArborDocumentReader.getState())).zoom>1);
   await page.locator("#learningDocumentStage").evaluate(stage=>stage.style.height="250px");
   await page.fill("#learningDocumentPageInput","2");await page.press("#learningDocumentPageInput","Enter");
   await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);
   await page.click("#learningDocumentSearchToggle");
   await page.fill("#learningDocumentSearchInput","regression");await page.locator("#learningDocumentSearchForm").evaluate(form=>form.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true})));
   await page.waitForFunction(()=>ArborDocumentReader.getState().searchScanCount>0);
   diag=await page.evaluate(()=>ArborDocumentReader.getState().libraryDiagnostic);assertSafeDiagnostic(diag);
   assert.equal(diag.workerInitialization,"ready");assert.equal(errors.length,0);
   report.cases[label+"_small_navigation_search_zoom"]={status:"PASS",diagnostic:diag};
   await page.goto(base+"/reader-test?large=1");requests=[];
   assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),true);
   assert.ok(await painted(page));
   const ranges=requests.filter(r=>r.path.endsWith("/content")&&r.range);
   assert.ok(ranges.length>0);assert.ok(ranges.every(r=>r.status===206));
   const transferred=ranges.reduce((sum,r)=>{const m=r.range.match(/bytes=(\d+)-(\d+)/);return sum+(m?Number(m[2])-Number(m[1])+1:0);},0);
   assert.ok(transferred<large.length/2,"first-page reading must not require the full 133 MiB PDF");
   report.cases[label+"_large_streaming"]={status:"PASS",rangeRequests:ranges.length,rangeBytesRequested:transferred,diagnostic:await page.evaluate(()=>ArborDocumentReader.getState().libraryDiagnostic)};
   await page.exposeFunction("__disconnectNetwork",()=>context.setOffline(true));
   const interrupted=await page.evaluate(async id=>{
    try{await ArborLibraryOffline.start(id,{totalBytes:__size,onProgress:s=>{if(s.downloadedBytes===16*1024*1024&&!window.__didInterrupt){window.__didInterrupt=true;window.__networkChange=window.__disconnectNetwork();}}});}catch{}
    return ArborLibraryOffline.getStatus(id);
   },BOOK_ID);
   await context.setOffline(false);
   assert.equal(interrupted.completed,false);assert.equal(interrupted.downloadedBytes,16*1024*1024);
   const completed=await page.evaluate(id=>ArborLibraryOffline.start(id,{totalBytes:__size}),BOOK_ID);
   assert.equal(completed.completed,true);assert.equal(completed.downloadedBytes,large.length);
   await page.evaluate(()=>ArborDocumentReader.close());
   await page.reload();
   await context.setOffline(true);
   assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),true);
   const reopened=await page.evaluate(()=>ArborDocumentReader.getState());
   assert.equal(reopened.sourceMode,"library-offline");assert.ok(await painted(page));
   await context.setOffline(false);
   await assert.rejects(page.evaluate(id=>ArborLibraryOffline.start(id,{totalBytes:__size+1}),BOOK_ID),/OFFLINE_SOURCE_CHANGED/);
   assert.equal((await page.evaluate(id=>ArborLibraryOffline.getStatus(id),BOOK_ID)).completed,true);
   report.cases[label+"_offline_interrupt_resume_reload"]={status:"PASS",interrupted,completed,reopenedSource:reopened.sourceMode};
   await context.close();
  }
  mode="normal";moduleFailures=1;
  context=await browser.newContext();page=await context.newPage();
  await page.goto(base+"/reader-test");
  assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),true);
  report.cases.module_network_retry="PASS";
  await context.close();
  mode="missing";
  context=await browser.newContext();page=await context.newPage();
  await page.goto(base+"/reader-test");
  assert.equal(await page.evaluate(async()=>{try{await import("/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003");return true;}catch{return false;}}),false);
  mode="normal";
  assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{}),BOOK_ID),true);
  report.cases.failed_previous_build_import_cache="PASS";
  await context.close();
  mode="worker-missing";
  context=await browser.newContext();page=await context.newPage();
  await page.goto(base+"/reader-test");
  const workerFailure=await page.evaluate(async()=>{
   const m=await import("/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-004");
   m.GlobalWorkerOptions.workerSrc="/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-004";
   const worker=new m.PDFWorker();try{await worker.promise;return "";}catch(e){return e.message.startsWith("Setting up fake worker failed")?"PDF worker initialization failed":"Unexpected worker error";}finally{worker.destroy();}
  });
  assert.equal(workerFailure,"PDF worker initialization failed");report.cases.worker_404=workerFailure;
  await context.close();
  report.status="PASS";
  fs.writeFileSync(path.join(out,"PDF_RUNTIME_018_browser.json"),JSON.stringify(report,null,2));
  console.log("PDF_RUNTIME_018_BROWSER_PASS "+JSON.stringify(report));
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
