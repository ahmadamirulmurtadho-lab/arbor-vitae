const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {server,BOOK_ID}=require('./PDF_READER_RELIABILITY_039A_browser.cjs');
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage();
    if(process.env.PDF039_DEADLINE_BEFORE==='1'){
      const before=require('node:child_process').execFileSync('git',['show','573e3026851799aec8ff5bcbeac01baddbfa3ff8:public/assets/arbor-document-reader.js']);
      await page.route('**/assets/arbor-document-reader.js',route=>route.fulfill({contentType:'text/javascript',body:before}));
    }
    // Fire the real budget timeout callback while performance.now still has
    // positive time remaining. This deterministically exposes early timers.
    await page.addInitScript(()=>{const native=window.setTimeout.bind(window);window.setTimeout=(callback,ms,...args)=>native(callback,ms>80000?10:ms,...args);});
    await page.goto('http://127.0.0.1:'+server.address().port+'/reader-test?scenario=parse-hung');
    await page.evaluate(id=>{window.__deadlineResult={settled:false};window.ArborDocumentReader.openLibraryBook(id).then(value=>{window.__deadlineResult={settled:true,value};});},BOOK_ID);
    await page.locator('#learningDocumentRecoveryConsent').waitFor({state:'visible',timeout:5000});
    const matrix=await page.evaluate(()=>window.ArborDocumentReader.getFailureMatrixSnapshot());
    if(process.env.PDF039_DEADLINE_BEFORE==='1'){
      assert.equal(matrix.streamAttempts,2);
      console.log('PDF_LOAD_DEADLINE_039B BEFORE CONFIRMED');
      return;
    }
    assert.equal(matrix.streamAttempts,1,'a budget timeout must not start another load while the clock reports a remainder');
    assert.equal(matrix.streamRetries,0);
    assert.equal(matrix.streamFailures[0].code,'LIBRARY_LOAD_TIMEOUT');
    assert.equal(matrix.fullBufferAttempted,false);
    assert.equal(await page.evaluate(()=>window.__deadlineResult.settled),false);
    await page.locator('#learningDocumentRecoveryBack').click();
    await page.waitForFunction(()=>window.__deadlineResult.settled,{},{timeout:1000});
    assert.equal(await page.evaluate(()=>window.__deadlineResult.value),false);
    console.log('PDF_LOAD_DEADLINE_039B PASS');
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
