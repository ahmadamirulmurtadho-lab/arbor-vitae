const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const {server,readerHtml,BOOK_ID}=require("./PDF_READER_RELIABILITY_039A_browser.cjs");
const out=path.resolve(__dirname,"../qa-local");
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch({headless:true});
  const base="http://127.0.0.1:"+server.address().port;
  const report={status:"FAIL",cases:{}};
  const start=async scenario=>{
    const page=await browser.newPage();
    await page.route('**/reader-test*',route=>route.fulfill({contentType:'text/html',body:readerHtml().replace('</head>','<link rel="stylesheet" href="/assets/arbor-document-reader.css"></head>').replace('id="learningDocumentStage"','id="learningDocumentStage" class="learning-document-stage"')}));
    if(scenario==="paint-error")await page.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(...args){
        if(this.id==="learningDocumentCanvas")return {drawImage(){throw Object.assign(Error("synthetic canvas failure"),{code:"CANVAS_PAINT_UNAVAILABLE"});}};
        return original.apply(this,args);
      };
    });
    await page.goto(base+"/reader-test?scenario="+scenario);
    await page.evaluate(id=>{
      const started=performance.now();
      window.__openingResult={settled:false};
      window.__openingPromise=window.ArborDocumentReader.openLibraryBook(id,{title:"bounded render fixture"}).then(result=>{
        window.__openingResult={settled:true,result,wallMs:performance.now()-started};return result;
      });
    },BOOK_ID);
    await page.waitForFunction(()=>window.ArborDocumentReader.getState().libraryDiagnostic.stage==="page_render"||window.__openingResult.settled);
    return page;
  };
  try{
    const activeCancel=await start("render-cancelled");
    assert.equal(await activeCancel.evaluate(()=>window.__openingPromise),false);
    const activeCancelResult=await activeCancel.evaluate(()=>({result:window.__openingResult,diagnostic:window.ArborDocumentReader.getState().libraryDiagnostic}));
    assert.equal(activeCancelResult.diagnostic.result,"cancelled");
    assert.ok(activeCancelResult.result.wallMs<2000);
    report.cases.active_render_cancelled=activeCancelResult;
    await activeCancel.close();
    const paintFailure=await start("paint-error");
    assert.equal(await paintFailure.evaluate(()=>window.__openingPromise),false);
    assert.equal(await paintFailure.evaluate(()=>window.ArborDocumentReader.getState().libraryDiagnostic.stage),"canvas_paint");
    report.cases.canvas_paint_error="PASS";
    await paintFailure.close();
    const hung=await start("hung");
    const cancel=await start("hung");
    const superseded=await start("hung");
    await superseded.evaluate(id=>{
      window.__PDF039Scenario="success";
      window.__replacementPromise=window.ArborDocumentReader.openLibraryBook(id,{title:"replacement fixture"});
    },BOOK_ID);
    assert.equal(await superseded.evaluate(()=>window.__replacementPromise),true);
    assert.equal(await superseded.evaluate(()=>window.__openingPromise),false);
    assert.equal(await superseded.evaluate(()=>window.ArborDocumentReader.getState().libraryDiagnostic.result),"success");
    report.cases.superseded_open="PASS";
    await superseded.close();
    await cancel.waitForFunction(()=>document.getElementById("learningDocumentLoadingText").textContent.includes("masih diproses"),{},{timeout:35000});
    assert.equal(await cancel.evaluate(()=>window.__openingResult.settled),false);
    await cancel.click("#learningDocumentFailureBack");
    assert.equal(await cancel.evaluate(()=>window.__openingPromise),false);
    const cancelled=await cancel.evaluate(()=>({diagnostic:window.ArborDocumentReader.getState().libraryDiagnostic,result:window.__openingResult}));
    assert.equal(cancelled.diagnostic.result,"cancelled");
    assert.ok(cancelled.result.wallMs>=29500&&cancelled.result.wallMs<38000);
    report.cases.cancel_during_grace=cancelled;
    await cancel.close();
    assert.equal(await hung.evaluate(()=>window.__openingResult.settled),false);
    const soft=await hung.evaluate(()=>({text:document.getElementById("learningDocumentLoadingText").textContent,state:window.ArborDocumentReader.getState()}));
    assert.match(soft.text,/masih diproses/);
    assert.equal(soft.state.libraryDiagnostic.result,"pending");
    await hung.waitForFunction(()=>window.__openingResult.settled,{},{timeout:65000});
    const result=await hung.evaluate(()=>({result:window.__openingResult,state:window.ArborDocumentReader.getState(),code:window.ArborDocumentReader.getDiagnosticReport()}));
    assert.equal(result.result.result,false);
    assert.ok(result.result.wallMs>=89500&&result.result.wallMs<98000);
    assert.equal(result.state.libraryDiagnostic.result,"timeout");
    assert.equal(result.state.libraryDiagnostic.errorCode,"LIBRARY_FIRST_PAGE_TIMEOUT");
    assert.equal(result.state.libraryFailureMatrix.failureClass,"TIMEOUT_POLICY_FAILURE");
    assert.equal(result.state.firstPageVisible,false);
    // 040 retains the parsed document for an explicit render-only retry.
    // The opening still fails, and no active canvas or spinner may survive.
    assert.equal(result.state.pdfLoaded,true);
    assert.equal(result.state.libraryOpening,false);
    assert.equal(result.state.continuousPageShells,0);
    assert.equal(result.state.activeCanvasCount,0);
    assert.equal(await hung.locator('#learningDocumentCanvas').isVisible(),false);
    assert.equal(await hung.locator('#learningDocumentCatLoader').isVisible(),false);
    assert.equal(await hung.locator('#learningDocumentFailureOffline').isVisible(),true);
    assert.equal(await hung.locator('#learningDocumentRetry').textContent(),'Coba render lagi');
    assert.match(result.code,/result=TIMEOUT/);
    assert.doesNotMatch(result.code,/TEST_TOKEN|Bearer|11111111/);
    report.cases.bounded_hung=result;
    await hung.close();
    report.status="PASS";
    fs.writeFileSync(path.join(out,"PDF_SLOW_RECOVERY_039B.json"),JSON.stringify(report,null,2));
    console.log("PDF_SLOW_RECOVERY_039B PASS");
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
