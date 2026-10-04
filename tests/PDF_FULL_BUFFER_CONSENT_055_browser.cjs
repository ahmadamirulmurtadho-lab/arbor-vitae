const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");

const root=path.resolve(__dirname,"..");
const BOOK_ID="22222222-2222-4222-8222-222222222222";
const out=path.resolve(root,"qa-local");
fs.mkdirSync(out,{recursive:true});

const fakePdfJs=String.raw`
export const GlobalWorkerOptions={workerSrc:""};
function page(){
  return {
    getViewport({scale=1}={}){return {width:600*scale,height:800*scale,scale,transform:[scale,0,0,-scale,0,800*scale]};},
    render({canvasContext,viewport}){
      return {promise:new Promise(resolve=>setTimeout(()=>{try{canvasContext.fillRect(0,0,viewport.width,viewport.height);}catch{}resolve();},10)),cancel(){}};
    },
    streamTextContent(){return new ReadableStream({start(controller){controller.close();}});}
  };
}
function doc(){return {numPages:1,async getPage(){return page();},async getOutline(){return [];},async destroy(){}};}
export function getDocument(options={}){
  const stream=Boolean(options.url);
  const scenario=String(globalThis.__CONSENT_SCENARIO||"normal");
  globalThis.__CONSENT_GETDOC_CALLS=(globalThis.__CONSENT_GETDOC_CALLS||0)+1;
  if(stream&&scenario!=="normal"){
    const error=new Error("synthetic range failure");
    error.code="SYNTHETIC_RANGE_FAILURE";
    return {promise:Promise.reject(error),async destroy(){}};
  }
  return {promise:Promise.resolve(doc()),async destroy(){}};
}
`;

function html(){
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <div id="learningDocumentReader" class="hidden" aria-hidden="true">
    <h1 id="learningDocumentReaderTitle"></h1><div id="learningDocumentReaderSubtitle"></div>
    <button id="learningDocumentLibraryBack"></button><button id="learningDocumentSearchToggle"></button>
    <button id="learningDocumentReaderClose"></button><button id="learningDocumentRetry"></button><button id="learningDocumentFailureBack"></button><button id="learningDocumentCopyDiagnostic" hidden></button>
    <button id="learningDocumentRecoveryFull" hidden></button><button id="learningDocumentRecoveryRetry"></button><button id="learningDocumentRecoveryBack"></button>
    <button id="learningDocumentPrevPage"></button><button id="learningDocumentNextPage"></button><button id="learningDocumentZoomIn"></button><button id="learningDocumentZoomOut"></button>
    <button id="learningDocumentFullscreen"></button><button id="learningDocumentSidebarToggle"></button><button id="learningDocumentSidebarClose"></button>
    <button id="learningDocumentOutlineTab"></button><button id="learningDocumentPagesTab"></button><button id="learningDocumentExtractText"></button><button id="learningDocumentOcrPage"></button>
    <button id="learningDocumentDownload"></button><button id="learningDocumentOfflineCancel"></button><button id="learningDocumentCopyText"></button>
    <input id="learningDocumentFileInput" type="file"><input id="learningDocumentUrlInput"><button id="learningDocumentOpenUrlButton"></button>
    <input id="learningDocumentPageInput" value="1"><span id="learningDocumentPageCount"></span><span id="learningDocumentZoomValue"></span>
    <select id="learningDocumentFitMode"><option value="auto">auto</option></select><select id="learningDocumentFlowMode"><option value="vertical">vertical</option></select>
    <form id="learningDocumentSearchForm" class="hidden"><input id="learningDocumentSearchInput"></form><div id="learningDocumentSearchResult"></div>
    <aside id="learningDocumentSidebar" class="hidden"><div id="learningDocumentOutlineList"></div><div id="learningDocumentPageList"></div></aside>
    <div id="learningDocumentOutlinePanel"></div><div id="learningDocumentPagesPanel"></div>
    <div id="learningDocumentStage" style="width:720px;height:820px;overflow:auto"><canvas id="learningDocumentCanvas" hidden></canvas><iframe id="learningDocumentFrame" hidden></iframe><div id="learningDocumentPlaceholder"></div></div>
    <div id="learningDocumentLoadingState" hidden>
      <div id="learningDocumentCatLoader"></div><p id="learningDocumentLoadingText"></p>
      <div id="learningDocumentLoadingActions" hidden></div>
      <div id="learningDocumentRecoveryConsent" hidden><strong id="learningDocumentRecoveryTitle"></strong><p id="learningDocumentRecoveryMessage"></p></div>
      <code id="learningDocumentDiagnosticCode" hidden></code>
    </div>
    <div id="learningDocumentStatus"></div><div id="learningDocumentOfflineProgress"></div>
    <div id="learningDocumentTextPanel" class="hidden"><pre id="learningDocumentTextOutput"></pre></div>
  </div>
  <script>
    globalThis.__CONSENT_SCENARIO="normal";
    globalThis.__CONSENT_FULL_FETCHES=0;
    globalThis.__CONSENT_INFO={totalBytes:64*1024*1024,fullBufferAllowed:true};
    window.ArborLibraryOffline={getStatus:async()=>({supported:true,completed:false,state:"idle",totalBytes:0,downloadedBytes:0}),pause:async()=>{},remove:async()=>{}};
    window.ACMS_APP_BRIDGE={
      requestLearningLibraryDocument:async(_id,load)=>load({url:"/api/learning/library/books/22222222-2222-4222-8222-222222222222/content",httpHeaders:{Authorization:"Bearer SECRET_NEVER_SHOW"}}),
      requestLearningLibraryContentInfo:async()=>({...globalThis.__CONSENT_INFO}),
      requestLearningLibraryPdfBytes:async(_id,{signal}={})=>{globalThis.__CONSENT_FULL_FETCHES++;if(globalThis.__CONSENT_SCENARIO==="full-hung")return new Promise((_,reject)=>signal.addEventListener("abort",()=>{globalThis.__CONSENT_ABORTED=true;reject(Object.assign(Error("cancelled"),{name:"AbortError"}));},{once:true}));return new ArrayBuffer(32);},
      requestLearningLibraryWarm:async()=>({ok:true,warm:{eligible:false}})
    };
  </script>
  <script src="/assets/arbor-document-reader.js"></script>
  </body></html>`;
}

function layoutHtml(){
  const raw=fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const start=raw.indexOf('<section class="learning-document-reader hidden"');
  const end=raw.indexOf('</section>',start)+10;
  assert.ok(start>=0&&end>start);
  const bridge=html().slice(html().indexOf("  <script>"));
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}.hidden{display:none!important}*{box-sizing:border-box}.button{padding:10px 14px;background:#fff;color:#24343c;border:1px solid #72877c;border-radius:8px;font:inherit}.button:focus-visible{outline:2px solid #2a755d;outline-offset:2px}</style><link rel="stylesheet" href="/assets/arbor-document-reader.css"></head><body>'+raw.slice(start,end)+bridge;
}

const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname==="/test"){res.setHeader("Content-Type","text/html; charset=utf-8");return res.end(layoutHtml());}
  if(url.pathname==="/assets/vendor/pdfjs/pdf.min.mjs"){res.setHeader("Content-Type","text/javascript");res.setHeader("Cache-Control","no-store");return res.end(fakePdfJs);}
  if(url.pathname==="/assets/vendor/pdfjs/pdf.worker.min.mjs"){res.setHeader("Content-Type","text/javascript");return res.end("export {};");}
  const file=path.join(root,"public",url.pathname);
  if(!file.startsWith(path.join(root,"public")+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader("Content-Type",file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/plain");
  res.setHeader("Cache-Control","no-store");
  res.end(fs.readFileSync(file));
});

(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const report={work_package:"039D+UX-PDF-055",cases:{},status:"FAIL"};
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base+"/test",{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>window.ArborDocumentReader?.openLibraryBook);

    await page.evaluate(()=>{globalThis.__CONSENT_SCENARIO="normal";globalThis.__CONSENT_FULL_FETCHES=0;});
    assert.equal(await page.evaluate(id=>window.ArborDocumentReader.openLibraryBook(id,{title:"normal"}),BOOK_ID),true);
    let state=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assert.equal(state.libraryFailureMatrix.result,"success");
    assert.equal(state.libraryFailureMatrix.fullBufferConsentShown,false);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    report.cases.normal_stream="PASS";

    await page.evaluate(()=>{window.ArborDocumentReader.close();globalThis.__CONSENT_SCENARIO="range-fail";globalThis.__CONSENT_FULL_FETCHES=0;globalThis.__CONSENT_INFO={totalBytes:64*1024*1024,fullBufferAllowed:true};globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"eligible"});});
    await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    const recoveryText=await page.evaluate(()=>document.getElementById("learningDocumentRecoveryMessage").textContent);
    assert.doesNotMatch(recoveryText,/SECRET_NEVER_SHOW|Bearer|22222222|\/api\/learning\/library/i);
    assert.equal(await page.evaluate(()=>document.getElementById("learningDocumentRecoveryFull").hidden),false);
    await page.click("#learningDocumentRecoveryFull");
    assert.equal(await page.evaluate(()=>globalThis.__openPromise),true);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),1);
    state=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assert.equal(state.libraryFailureMatrix.fullBufferConsentShown,true);
    assert.equal(state.libraryFailureMatrix.fullBufferAttempted,true);
    assert.equal(state.libraryFailureMatrix.fullBufferDecision,"FULL");
    assert.equal(state.libraryFailureMatrix.streamAttempts,2);
    report.cases.eligible_consent="PASS";

    await page.evaluate(()=>{window.ArborDocumentReader.close();globalThis.__CONSENT_FULL_FETCHES=0;globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"eligible back"});});
    await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
    await page.click("#learningDocumentRecoveryBack");
    assert.equal(await page.evaluate(()=>globalThis.__openPromise),false);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    report.cases.eligible_back_without_full_fetch="PASS";

    await page.evaluate(()=>{globalThis.__CONSENT_SCENARIO="full-hung";globalThis.__CONSENT_ABORTED=false;globalThis.__CONSENT_FULL_FETCHES=0;globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"cancel full recovery"});});
    await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    await page.click("#learningDocumentRecoveryFull");
    await page.waitForFunction(()=>globalThis.__CONSENT_FULL_FETCHES===1);
    await page.click("#learningDocumentLibraryBack");
    assert.equal(await page.evaluate(()=>globalThis.__openPromise),false);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_ABORTED),true);
    assert.equal(await page.evaluate(()=>window.ArborDocumentReader.getState().libraryDiagnostic.result),"cancelled");
    report.cases.cancel_full_fetch="PASS";

    await page.evaluate(()=>{window.ArborDocumentReader.close();globalThis.__CONSENT_SCENARIO="range-fail";globalThis.__CONSENT_FULL_FETCHES=0;globalThis.__CONSENT_INFO={totalBytes:150*1024*1024,fullBufferAllowed:true};globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"oversized inconsistent eligibility"});});
    await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
    assert.equal(await page.evaluate(()=>document.getElementById("learningDocumentRecoveryFull").hidden),true);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    await page.click("#learningDocumentRecoveryBack");
    assert.equal(await page.evaluate(()=>globalThis.__openPromise),false);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    report.cases.oversized_no_force="PASS";

    await page.evaluate(()=>{globalThis.__CONSENT_INFO={totalBytes:0,fullBufferAllowed:true};globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"unknown size"});});
    await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
    assert.equal(await page.evaluate(()=>document.getElementById("learningDocumentRecoveryFull").hidden),true);
    assert.match(await page.locator("#learningDocumentRecoveryMessage").textContent(),/belum dapat dipastikan/);
    assert.doesNotMatch(await page.locator("#learningDocumentRecoveryMessage").textContent(),/melewati batas/);
    await page.click("#learningDocumentRecoveryBack");
    assert.equal(await page.evaluate(()=>globalThis.__openPromise),false);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    report.cases.unknown_size_no_force="PASS";

    const failures=await page.evaluate(()=>window.ArborDocumentReader.getFailureMatrixSnapshot().streamFailures);
    assert.equal(failures.length,2);
    assert.ok(failures.every(failure=>failure.code==="SYNTHETIC_RANGE_FAILURE"&&failure.stage==="DOCUMENT_PARSE"));
    report.cases.stream_failures_preserved="PASS";

    await page.evaluate(()=>{globalThis.__CONSENT_SCENARIO="range-fail";globalThis.__CONSENT_FULL_FETCHES=0;globalThis.__CONSENT_INFO={totalBytes:64*1024*1024,fullBufferAllowed:true};globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"retry"});});
    await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
    await page.evaluate(()=>{globalThis.__CONSENT_SCENARIO="normal";});
    await page.click("#learningDocumentRecoveryRetry");
    assert.equal(await page.evaluate(()=>globalThis.__openPromise),null);
    await page.waitForFunction(()=>window.ArborDocumentReader.getState().firstPageVisible===true);
    assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
    report.cases.retry_without_full_fetch="PASS";

    const matrix=await page.evaluate(()=>window.ArborDocumentReader.getFailureMatrixSnapshot());
    const serialized=JSON.stringify(matrix);
    assert.doesNotMatch(serialized,/SECRET_NEVER_SHOW|Bearer|bookId|sourceUrl|22222222/i);
    report.matrix=matrix;
    report.layouts=[];
    for(const width of [360,390,1440]){
      await page.setViewportSize({width,height:900});
      await page.evaluate(()=>{window.ArborDocumentReader.close();globalThis.__CONSENT_SCENARIO="range-fail";globalThis.__CONSENT_INFO={totalBytes:64*1024*1024,fullBufferAllowed:true};globalThis.__CONSENT_FULL_FETCHES=0;globalThis.__openPromise=window.ArborDocumentReader.openLibraryBook("22222222-2222-4222-8222-222222222222",{title:"consent layout"});});
      await page.waitForFunction(()=>!document.getElementById("learningDocumentRecoveryConsent").hidden);
      const layout=await page.evaluate(()=>{
        const panel=document.getElementById("learningDocumentRecoveryConsent");
        const rect=panel.getBoundingClientRect();
        return {width:innerWidth,panel:{left:rect.left,right:rect.right,bottom:rect.bottom},buttons:[...panel.querySelectorAll("button")].map(button=>({id:button.id,height:button.getBoundingClientRect().height,width:button.getBoundingClientRect().width})),text:panel.textContent};
      });
      assert.equal(await page.locator("#learningDocumentLibraryBack").textContent(),"←","fixture must preserve the production HTML UTF-8 controls");
      assert.ok(layout.panel.left>=0&&layout.panel.right<=width&&layout.panel.bottom<=900);
      assert.ok(layout.buttons.every(button=>button.height>=44&&button.width>=44));
      assert.doesNotMatch(layout.text,/SECRET_NEVER_SHOW|Bearer|22222222|sourceUrl|userId|drive\.google|r2_key/i);
      assert.match(layout.text,/RAM.*lebih besar/);
      const contrast=await page.evaluate(()=>{
        const luminance=color=>{const rgb=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
        const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
        return [...document.querySelectorAll("#learningDocumentRecoveryConsent button")].map(button=>{const s=getComputedStyle(button);return {text:ratio(s.color,s.backgroundColor),boundary:ratio(s.borderColor,"rgb(255,255,255)")};});
      });
      assert.ok(contrast.every(pair=>pair.text>=4.5&&pair.boundary>=3));
      if(width===360){
        await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
        const enlarged=await page.locator("#learningDocumentRecoveryConsent").evaluate(panel=>{const r=panel.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height};});
        fs.writeFileSync(path.join(out,"PDF_CONSENT_055_TEXT_200.json"),JSON.stringify(enlarged,null,2));
        assert.ok(enlarged.left>=0&&enlarged.right<=width&&enlarged.top>=0&&enlarged.bottom<=900,"consent must fit with 200% text size");
        await page.locator("#learningDocumentRecoveryBack").focus();
        const lastAction=await page.locator("#learningDocumentRecoveryBack").boundingBox();
        assert.ok(lastAction.y>=enlarged.top&&lastAction.y+lastAction.height<=enlarged.bottom,"last consent action must remain reachable at 200% text size");
        await page.evaluate(()=>{document.documentElement.style.fontSize="";});
        report.cases.text_resize_200="PASS";
      }
      await page.screenshot({path:path.join(out,"PDF_CONSENT_055_"+width+".png")});
      await page.locator("#learningDocumentRecoveryBack").focus();
      assert.ok(await page.locator("#learningDocumentRecoveryBack").evaluate(button=>parseFloat(getComputedStyle(button).outlineWidth)>=2));
      await page.keyboard.press(width===390?"Escape":"Enter");
      assert.equal(await page.evaluate(()=>globalThis.__openPromise),false);
      assert.equal(await page.evaluate(()=>globalThis.__CONSENT_FULL_FETCHES),0);
      report.layouts.push({width,status:"PASS",buttons:layout.buttons,contrast});
    }
    report.status="PASS";
    fs.writeFileSync(path.join(out,"PDF_FULL_BUFFER_CONSENT_055.json"),JSON.stringify(report,null,2));
    console.log("PDF_FULL_BUFFER_CONSENT_055_PASS "+JSON.stringify(report));
  }finally{
    await browser.close();
    server.close();
  }
})().catch(error=>{
  fs.writeFileSync(path.join(out,"PDF_FULL_BUFFER_CONSENT_055_failure.json"),JSON.stringify({status:"FAIL",message:String(error?.message||error),stack:String(error?.stack||"")},null,2));
  console.error("PDF_FULL_BUFFER_CONSENT_055_FAIL",error);
  server.close();
  process.exitCode=1;
});
