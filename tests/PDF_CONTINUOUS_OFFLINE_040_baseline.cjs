const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {server,fakePdfJs,BOOK_ID}=require('./PDF_READER_RELIABILITY_039A_browser.cjs');

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true});
  const baseline=require('node:child_process').execFileSync('git',['show','b5b178f52051874f715e88323253d56f14659253:public/assets/arbor-document-reader.js']);
  const evidence={baseline:'b5b178f52051874f715e88323253d56f14659253',classification:'CONFIRMED',cases:{}};
  try{
    const page=await browser.newPage();
    await page.route('**/assets/arbor-document-reader.js',route=>route.fulfill({contentType:'text/javascript',body:baseline}));
    await page.route('**/assets/vendor/pdfjs/pdf.min.mjs*',route=>route.fulfill({contentType:'text/javascript',body:fakePdfJs.replace('numPages:1','numPages:30')}));
    await page.goto('http://127.0.0.1:'+server.address().port+'/reader-test');
    assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id),BOOK_ID),true);
    const wheel=await page.evaluate(()=>{
      const stage=document.getElementById('learningDocumentStage');
      stage.scrollTop=stage.scrollHeight;
      const before=ArborDocumentReader.getState().pageNumber;
      const event=new WheelEvent('wheel',{deltaY:500,bubbles:true,cancelable:true});
      stage.dispatchEvent(event);
      return {before,prevented:event.defaultPrevented,canvases:stage.querySelectorAll('canvas').length};
    });
    await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===2);
    assert.equal(wheel.prevented,true);assert.equal(wheel.canvases,1);
    evidence.cases.vertical={...wheel,after:2,behavior:'single-page replacement'};
    await page.close();

    const slow=await browser.newPage();
    await slow.route('**/assets/arbor-document-reader.js',route=>route.fulfill({contentType:'text/javascript',body:baseline}));
    await slow.addInitScript(()=>{
      const native=setTimeout.bind(window);
      window.setTimeout=(fn,ms,...args)=>native(fn,ms>80000?1000:ms,...args);
    });
    await slow.goto('http://127.0.0.1:'+server.address().port+'/reader-test?scenario=hung');
    await slow.evaluate(id=>{
      window.__offlineStarts=0;
      ArborLibraryOffline.start=async()=>{window.__offlineStarts++;return {};};
      window.__open=ArborDocumentReader.openLibraryBook(id);
    },BOOK_ID);
    await slow.waitForFunction(()=>__PDF039RenderCount===1);
    await slow.locator('#learningDocumentDownload').click();
    const early=await slow.evaluate(()=>({starts:__offlineStarts,firstPageVisible:ArborDocumentReader.getState().firstPageVisible,message:document.getElementById('learningDocumentOfflineProgress').textContent}));
    assert.equal(early.starts,0);assert.equal(early.firstPageVisible,false);assert.match(early.message,/setelah halaman pertama siap/);
    evidence.cases.offlineBeforePaint=early;
    await slow.waitForFunction(()=>ArborDocumentReader.getState().libraryDiagnostic?.result==='timeout');
    const failure=await slow.evaluate(()=>({diagnostic:ArborDocumentReader.getState().libraryDiagnostic,offlineAction:!!document.getElementById('learningDocumentFailureOffline'),retryLabel:document.getElementById('learningDocumentRetry').textContent}));
    assert.equal(failure.diagnostic.stage,'page_render');assert.equal(failure.offlineAction,false);
    evidence.cases.timeoutRecovery=failure;
    fs.writeFileSync(path.join(__dirname,'../docs/PDF_READER_040_BASELINE_REPRODUCTION.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log('PDF_CONTINUOUS_OFFLINE_040 baseline CONFIRMED: page flip, queued save, missing timeout offline action');
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
