const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");

const root=path.resolve(__dirname,"..");
const BOOK_ID="11111111-1111-4111-8111-111111111111";
const out=path.resolve(root,"qa-local");
fs.mkdirSync(out,{recursive:true});

const fakePdfJs=`
export const GlobalWorkerOptions={workerSrc:""};
function cancelled(){
  const error=new Error("cancelled");
  error.name="RenderingCancelledException";
  return error;
}
export function getDocument(){
  let destroyed=false;
  const scenario=String(globalThis.__PDF039Scenario||"success");
  globalThis.__PDF039ModuleScenario=scenario;
  const doc={
    numPages:1,
    async getPage(){
      if(destroyed)throw cancelled();
      return {
        getViewport({scale=1}={}){return {width:600*scale,height:800*scale,scale,transform:[scale,0,0,-scale,0,800*scale]};},
        render({canvasContext,viewport}){
          let timer=null,rejecter=null,settled=false;
          const delay=scenario==="slow"?31500:scenario==="cancel"?10000:20;
          globalThis.__PDF039RenderScenario=scenario;
          globalThis.__PDF039RenderDelay=delay;
          globalThis.__PDF039RenderCount=(globalThis.__PDF039RenderCount||0)+1;
          const promise=new Promise((resolve,reject)=>{
            rejecter=reject;
            const finish=()=>{
              if(settled)return;
              settled=true;
              if(scenario==="render-cancelled"){reject(cancelled());return;}
              if(scenario==="privacy-error"){
                const error=new Error("private PDF content SECRET_TOKEN");
                error.code="TOKEN_PRIVATE_SOURCE_URL_11111111";
                error.name="SECRET_TOKEN_USER_ID_R2_KEY";
                reject(error);return;
              }
              if(scenario==="render-error"){
                const error=new Error("synthetic render failure");
                error.code="SYNTHETIC_RENDER_FAILURE";
                reject(error);
                return;
              }
              try{
                canvasContext.fillStyle="#fff";
                canvasContext.fillRect(0,0,Math.max(1,viewport.width),Math.max(1,viewport.height));
              }catch{}
              resolve();
            };
            if(scenario!=="hung"&&scenario!=="parse-then-hung")timer=setTimeout(finish,delay);
          });
          return {
            promise,
            cancel(){
              if(settled)return;
              globalThis.__PDF039CancelCount=(globalThis.__PDF039CancelCount||0)+1;
              settled=true;
              clearTimeout(timer);
              rejecter(cancelled());
            }
          };
        },
        streamTextContent(){return new ReadableStream({start(controller){controller.close();}});}
      };
    },
    async getOutline(){return [];},
    async destroy(){destroyed=true;}
  };
  let parseTimer=null,parseReject=null;
  const promise=["parse-slow","parse-hung","parse-then-hung"].includes(scenario)?new Promise((resolve,reject)=>{
    parseReject=reject;
    if(scenario==="parse-slow")parseTimer=setTimeout(()=>resolve(doc),31500);
    if(scenario==="parse-then-hung")parseTimer=setTimeout(()=>resolve(doc),60000);
  }):Promise.resolve(doc);
  return {promise,async destroy(){destroyed=true;clearTimeout(parseTimer);parseReject?.(cancelled());}};
}
`;

function typeFor(name){
  if(name.endsWith(".js")||name.endsWith(".cjs")||name.endsWith(".mjs"))return "text/javascript";
  if(name.endsWith(".css"))return "text/css";
  return "application/octet-stream";
}

function readerHtml(){
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0}.hidden{display:none!important}#learningDocumentReader{display:block}
  #learningDocumentStage{width:720px;height:820px;overflow:auto;padding:8px}
  #learningDocumentCanvas{display:block}
  </style></head><body>
  <div id="learningDocumentReader" class="hidden" aria-hidden="true">
    <h1 id="learningDocumentReaderTitle"></h1><div id="learningDocumentReaderSubtitle"></div>
    <button id="learningDocumentLibraryBack"></button><button id="learningDocumentSearchToggle"></button>
    <button id="learningDocumentReaderClose"></button><button id="learningDocumentRetry"></button><button id="learningDocumentFailureBack"></button><button id="learningDocumentCopyDiagnostic" hidden></button>
    <button id="learningDocumentPrevPage"></button><button id="learningDocumentNextPage"></button>
    <button id="learningDocumentZoomIn"></button><button id="learningDocumentZoomOut"></button>
    <button id="learningDocumentFullscreen"></button><button id="learningDocumentSidebarToggle"></button>
    <button id="learningDocumentSidebarClose"></button><button id="learningDocumentOutlineTab"></button>
    <button id="learningDocumentPagesTab"></button><button id="learningDocumentExtractText"></button>
    <button id="learningDocumentOcrPage"></button><button id="learningDocumentDownload"></button>
    <button id="learningDocumentOfflineCancel"></button><button id="learningDocumentCopyText"></button>
    <input id="learningDocumentFileInput" type="file"><input id="learningDocumentUrlInput">
    <button id="learningDocumentOpenUrlButton"></button>
    <input id="learningDocumentPageInput" value="1"><span id="learningDocumentPageCount"></span>
    <span id="learningDocumentZoomValue"></span>
    <select id="learningDocumentFitMode"><option value="auto">auto</option></select>
    <select id="learningDocumentFlowMode"><option value="vertical">vertical</option></select>
    <form id="learningDocumentSearchForm" class="hidden"><input id="learningDocumentSearchInput"></form>
    <div id="learningDocumentSearchResult"></div>
    <aside id="learningDocumentSidebar" class="hidden"><div id="learningDocumentOutlineList"></div><div id="learningDocumentPageList"></div></aside>
    <div id="learningDocumentOutlinePanel"></div><div id="learningDocumentPagesPanel"></div>
    <div id="learningDocumentStage"><canvas id="learningDocumentCanvas" hidden></canvas><iframe id="learningDocumentFrame" hidden></iframe><div id="learningDocumentPlaceholder"></div></div>
    <div id="learningDocumentLoadingState" hidden><div id="learningDocumentCatLoader"></div><p id="learningDocumentLoadingText"></p><div id="learningDocumentLoadingActions" hidden></div><code id="learningDocumentDiagnosticCode" hidden></code><div id="learningDocumentRecoveryConsent" hidden><strong id="learningDocumentRecoveryTitle"></strong><p id="learningDocumentRecoveryMessage"></p><button id="learningDocumentRecoveryFull"></button><button id="learningDocumentRecoveryRetry"></button><button id="learningDocumentRecoveryBack"></button></div></div>
    <div id="learningDocumentStatus"></div><div id="learningDocumentOfflineProgress"></div>
    <div id="learningDocumentTextPanel" class="hidden"><pre id="learningDocumentTextOutput"></pre></div>
  </div>
  <script>
  window.ArborLibraryOffline={
    getStatus:async()=>window.__PDF039Scenario==="offline-status-hung"?new Promise(()=>{}):({supported:true,completed:false,state:"idle",totalBytes:67108864,downloadedBytes:0}),
    pause:async()=>{},
    remove:async()=>{}
  };
  const id="11111111-1111-4111-8111-111111111111";
  window.__PDF039Scenario=new URLSearchParams(location.search).get("scenario")||"success";
  window.ACMS_APP_BRIDGE={
    requestLearningLibraryDocument:async(_id,load)=>load({url:"/api/learning/library/books/"+id+"/content",httpHeaders:{Authorization:"Bearer TEST_TOKEN_MUST_NEVER_ENTER_DIAGNOSTICS"}}),
    requestLearningLibraryContentInfo:async()=>({totalBytes:67108864,fullBufferAllowed:true}),
    requestLearningLibraryPdfBytes:async()=>new ArrayBuffer(0),
    requestLearningLibraryWarm:async()=>({ok:true,warm:{eligible:false}})
  };
  </script>
  <script src="/assets/arbor-document-reader.js"></script>
  </body></html>`;
}

const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname==="/reader-test"){res.setHeader("Content-Type","text/html");return res.end(readerHtml());}
  if(url.pathname==="/assets/vendor/pdfjs/pdf.min.mjs"){res.setHeader("Content-Type","text/javascript");res.setHeader("Cache-Control","no-store");return res.end(fakePdfJs);}
  if(url.pathname==="/assets/vendor/pdfjs/pdf.worker.min.mjs"){res.setHeader("Content-Type","text/javascript");return res.end("export {};");}
  if(url.pathname.startsWith("/api/learning/library/books/")){
    if(req.method==="HEAD"){res.writeHead(200,{"Content-Type":"application/pdf","Content-Length":"67108864","Accept-Ranges":"bytes"});return res.end();}
    res.writeHead(206,{"Content-Type":"application/pdf","Content-Range":"bytes 0-0/67108864","Content-Length":"1","Accept-Ranges":"bytes"});return res.end("%");
  }
  const file=path.join(root,"public",url.pathname);
  if(!file.startsWith(path.join(root,"public")+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader("Content-Type",typeFor(file));
  res.setHeader("Cache-Control","no-store");
  res.end(fs.readFileSync(file));
});

function assertSafeDiagnostic(diag){
  assert.ok(diag&&typeof diag==="object");
  assert.deepEqual(Object.keys(diag).sort(),["elapsedMs","errorCode","errorName","page","result","stage","totalBytes","version","buildId","pdfjsVersion","runtimeRevision","workerInitialization","bytesReceived","httpStatus","sourceProvider","offlineState","errorMessage","errorStack"].sort());
  const serialized=JSON.stringify(diag);
  assert.doesNotMatch(serialized,/TEST_TOKEN|Bearer|drive\.google|usercontent|__learning\/library|sourceUrl|bookId|userId/i);
}

module.exports={readerHtml,fakePdfJs,typeFor,BOOK_ID,assertSafeDiagnostic,server};

if(require.main===module)(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const report={work_package:"PDF-READER-RELIABILITY-039A+039C",cases:{},limitations:[
    "The >30 s case is a deterministic PDF.js document/page contract fixture, not a production textbook.",
    "The pre-039B 30 s timeout is preserved as runtime evidence in docs/PDF_READER_039A_PREFIX_POLICY.json. The final policy must accept a valid 31.5 s render."
  ]};
  try{
    const context=await browser.newContext({serviceWorkers:"block"});
    await context.grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
    let page=null;
    const loadScenario=async scenario=>{
      if(page)await page.close();
      page=await context.newPage();
      page.setDefaultTimeout(45000);
      await page.goto(base+"/reader-test?scenario="+encodeURIComponent(scenario),{waitUntil:"domcontentloaded"});
      await page.waitForFunction(()=>window.ArborDocumentReader?.openLibraryBook);
      const pageScenario=await page.evaluate(()=>window.__PDF039Scenario);
      assert.equal(pageScenario,scenario,"fresh Reader document must receive the requested 039A scenario");
    };
    const open=async()=>page.evaluate(async id=>window.ArborDocumentReader.openLibraryBook(id,{id,title:"039A fixture",author_text:"QA"}),BOOK_ID);

    await loadScenario("success");
    const success=await open();
    assert.equal(success,true);
    const successState=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assertSafeDiagnostic(successState.libraryDiagnostic);
    assert.equal(successState.libraryDiagnostic.result,"success");
    assert.equal(successState.libraryDiagnostic.stage,"ready");
    assert.equal(successState.libraryDiagnostic.totalBytes,67108864);
    report.cases.success=successState.libraryDiagnostic;

    await loadScenario("render-error");
    const renderError=await open();
    assert.equal(renderError,false);
    const renderErrorState=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assertSafeDiagnostic(renderErrorState.libraryDiagnostic);
    assert.equal(renderErrorState.libraryDiagnostic.result,"error");
    assert.equal(renderErrorState.libraryDiagnostic.stage,"page_render");
    assert.equal(renderErrorState.libraryDiagnostic.errorCode,"SYNTHETIC_RENDER_FAILURE");
    const diagnosticUi=await page.evaluate(()=>({
      report:window.ArborDocumentReader.getDiagnosticReport(),
      code:document.getElementById("learningDocumentDiagnosticCode")?.textContent||"",
      codeHidden:document.getElementById("learningDocumentDiagnosticCode")?.hidden,
      copyHidden:document.getElementById("learningDocumentCopyDiagnostic")?.hidden
    }));
    assert.equal(diagnosticUi.codeHidden,false);
    assert.equal(diagnosticUi.copyHidden,false);
    assert.equal(diagnosticUi.report,diagnosticUi.code);
    assert.match(diagnosticUi.code,/^AVPDF039C\|/);
    assert.match(diagnosticUi.code,/stage=PAGE_RENDER/);
    assert.match(diagnosticUi.code,/result=ERROR/);
    assert.match(diagnosticUi.code,/code=SYNTHETIC_RENDER_FAILURE/);
    assert.doesNotMatch(diagnosticUi.code,/TEST_TOKEN|Bearer|drive\.google|usercontent|__learning\/library|sourceUrl|bookId|userId|11111111/i);
    await page.click("#learningDocumentCopyDiagnostic");
    const clipboardText=await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(clipboardText,diagnosticUi.code);
    report.cases.render_error={...renderErrorState.libraryDiagnostic,shareCode:diagnosticUi.code,copy:"PASS"};

    await loadScenario("privacy-error");
    assert.equal(await open(),false);
    const privateError=await page.evaluate(()=>window.ArborDocumentReader.getDiagnosticReport());
    assert.match(privateError,/code=UNCLASSIFIED_ERROR\|name=ERROR/);
    assert.doesNotMatch(privateError,/SECRET_TOKEN|PRIVATE_SOURCE|USER_ID|R2_KEY|11111111/);
    report.cases.untrusted_error_privacy="PASS";

    await loadScenario("cancel");
    await page.evaluate(id=>{
      globalThis.__pdf039CancelPromise=window.ArborDocumentReader.openLibraryBook(id,{id,title:"039A cancel",author_text:"QA"});
    },BOOK_ID);
    await page.waitForFunction(()=>window.ArborDocumentReader.getState().libraryDiagnostic?.stage==="page_render");
    await page.evaluate(()=>window.ArborDocumentReader.close());
    const cancelState=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assertSafeDiagnostic(cancelState.libraryDiagnostic);
    assert.equal(cancelState.libraryDiagnostic.result,"cancelled");
    assert.equal(cancelState.libraryDiagnostic.errorCode,"LIBRARY_LOAD_CANCELLED");
    report.cases.cancelled=cancelState.libraryDiagnostic;

    await loadScenario("slow");
    const slowStarted=Date.now();
    const slow=await open();
    const slowElapsed=Date.now()-slowStarted;
    const slowFixture=await page.evaluate(()=>({
      pageScenario:window.__PDF039Scenario,
      moduleScenario:window.__PDF039ModuleScenario,
      renderScenario:window.__PDF039RenderScenario,
      renderDelay:window.__PDF039RenderDelay,
      renderCount:window.__PDF039RenderCount||0,
      cancelCount:window.__PDF039CancelCount||0
    }));
    console.log("PDF039_SLOW_TRACE "+JSON.stringify({slow,slowElapsed,slowFixture}));
    assert.equal(slowFixture.pageScenario,"slow");
    assert.equal(slowFixture.moduleScenario,"slow");
    assert.equal(slowFixture.renderScenario,"slow");
    assert.equal(slowFixture.renderDelay,31500);
    assert.equal(slow,true);
    const slowState=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assertSafeDiagnostic(slowState.libraryDiagnostic);
    assert.equal(slowState.libraryDiagnostic.result,"success");
    assert.equal(slowState.libraryDiagnostic.stage,"ready");
    assert.equal(slowState.libraryDiagnostic.errorCode,"");
    assert.equal(slowState.firstPageVisible,true);
    assert.ok(slowState.libraryDiagnostic.elapsedMs>=31500,"diagnostic elapsed time must include the complete valid render");
    assert.ok(slowState.libraryFailureMatrix.stageMarksMs.firstPageSoftThreshold>=29500);
    const slowDiagnosticCode=await page.evaluate(()=>window.ArborDocumentReader.getDiagnosticReport());
    assert.match(slowDiagnosticCode,/^AVPDF039C\|/);
    assert.match(slowDiagnosticCode,/result=SUCCESS/);
    assert.doesNotMatch(slowDiagnosticCode,/TEST_TOKEN|Bearer|11111111/i);
    assert.ok(slowElapsed>=31500&&slowElapsed<38000,"valid slow fixture must paint after crossing the soft threshold");
    report.cases.slow_valid_recovery={...slowState.libraryDiagnostic,wallMs:slowElapsed,diagnosticCode:slowDiagnosticCode,firstPageVisible:true};
    report.production_diagnostic_readiness={
      status:"PASS",
      format:"AVPDF039C",
      privacy:"No bookId, source URL, auth token, Drive locator, R2 key, user identity, or PDF content is included."
    };

    report.status="PASS";
    fs.writeFileSync(path.join(out,"PDF_READER_RELIABILITY_039A.json"),JSON.stringify(report,null,2));
    console.log("PDF_READER_RELIABILITY_039A_PASS "+JSON.stringify(report));
    await context.close();
  }finally{
    await browser.close();
    server.close();
  }
})().catch(error=>{
  const failure={status:"FAIL",message:String(error?.message||error),stack:String(error?.stack||"")};
  fs.writeFileSync(path.join(out,"PDF_READER_RELIABILITY_039A_failure.json"),JSON.stringify(failure,null,2));
  console.error("PDF_READER_RELIABILITY_039A_FAIL",failure);
  server.close();
  process.exitCode=1;
});
