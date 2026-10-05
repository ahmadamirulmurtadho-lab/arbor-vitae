const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {server,fakePdfJs,BOOK_ID}=require('./PDF_READER_RELIABILITY_039A_browser.cjs');
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage();
    await page.addInitScript(()=>{const timer=setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>timer(fn,ms>80000?600:ms,...args);});
    await page.route('**/assets/vendor/pdfjs/pdf.min.mjs*',route=>route.fulfill({contentType:'text/javascript',body:fakePdfJs.replace('export function getDocument(){','export function getDocument(){globalThis.__docLoads=(globalThis.__docLoads||0)+1;').replace('render({canvasContext,viewport}){','render({canvasContext,viewport}){const scenario=String(globalThis.__PDF039Scenario||"success");')}));
    await page.goto('http://127.0.0.1:'+server.address().port+'/reader-test?scenario=hung');
    await page.evaluate(id=>{
      window.__offlineStarts=0;window.__fullFetch=0;
      ACMS_APP_BRIDGE.requestLearningLibraryContentInfo=async()=>({totalBytes:123789473,fullBufferAllowed:true});
      ACMS_APP_BRIDGE.requestLearningLibraryPdfBytes=async()=>{__fullFetch++;return new ArrayBuffer(0);};
      ArborLibraryOffline.start=async()=>{__offlineStarts++;return {supported:true,state:'downloading',totalBytes:123789473,downloadedBytes:0};};
      window.__result=ArborDocumentReader.openLibraryBook(id);
    },BOOK_ID);
    await page.waitForFunction(()=>ArborDocumentReader.getState().libraryDiagnostic?.result==='timeout');
    const failure=await page.evaluate(()=>({diagnostic:ArborDocumentReader.getState().libraryDiagnostic,matrix:ArborDocumentReader.getFailureMatrixSnapshot(),docLoads:__docLoads}));
    assert.equal(failure.diagnostic.stage,'page_render');assert.equal(failure.matrix.failureClass,'TIMEOUT_POLICY_FAILURE');assert.equal(failure.matrix.fullBufferAttempted,false);
    assert.match(await page.locator('#learningDocumentLoadingText').textContent(),/Dokumen sudah diterima/);
    assert.equal(await page.locator('#learningDocumentRetry').textContent(),'Coba render lagi');
    assert.equal(await page.locator('#learningDocumentFailureOffline').isVisible(),true);
    assert.equal(await page.locator('#learningDocumentRecoveryFull').isVisible(),false);
    await page.locator('#learningDocumentFailureOffline').click();await page.waitForFunction(()=>__offlineStarts===1);
    await page.evaluate(()=>{__PDF039Scenario='success';});await page.locator('#learningDocumentRetry').click();
    await page.waitForFunction(()=>ArborDocumentReader.getState().firstPageVisible);
    assert.equal(await page.evaluate(()=>__docLoads),failure.docLoads,'render retry must reuse the already parsed document');
    assert.equal(await page.evaluate(()=>__fullFetch),0);
    assert.equal(await page.evaluate(()=>ArborDocumentReader.getFailureMatrixSnapshot().streamAttempts),0);
    const code=await page.evaluate(()=>ArborDocumentReader.getDiagnosticReport());
    assert.doesNotMatch(code,/Bearer|TEST_TOKEN|drive\.google|bookId|userId|sourceUrl|11111111/);
    await page.evaluate(()=>ArborDocumentReader.close());

    await page.evaluate(id=>{ACMS_APP_BRIDGE.requestLearningLibraryDocument=async()=>{throw Object.assign(Error('synthetic range failure'),{code:'SYNTHETIC_RANGE_FAILURE'});};void ArborDocumentReader.openLibraryBook(id);},BOOK_ID);
    await page.locator('#learningDocumentRecoveryConsent').waitFor({state:'visible'});
    assert.equal(await page.locator('#learningDocumentRecoveryOffline').isVisible(),true);
    assert.equal(await page.locator('#learningDocumentRecoveryRetry').isVisible(),true);
    assert.equal(await page.locator('#learningDocumentRecoveryRetry').isEnabled(),true);
    assert.equal(await page.locator('#learningDocumentRecoveryBack').isVisible(),true);
    assert.equal(await page.locator('#learningDocumentRecoveryFull').isVisible(),false);
    await page.locator('#learningDocumentRecoveryOffline').click();await page.waitForFunction(()=>__offlineStarts===2);
    assert.equal(await page.evaluate(()=>__fullFetch),0);
    await page.locator('#learningDocumentRecoveryBack').click();
    assert.equal(await page.evaluate(()=>ArborDocumentReader.getState().pdfLoaded),false);
    console.log('PDF_STAGE_RECOVERY_040 PASS: oversized render timeout offline/re-render, parsed-document reuse, stream offline/retry/back, zero full fetch and safe diagnostics');
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
