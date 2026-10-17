const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {server,readerHtml,fakePdfJs,BOOK_ID}=require('./PDF_READER_RELIABILITY_039A_browser.cjs');

const script=`
window.__ranges=[];window.__maxBuffers=0;window.__fullFetch=0;window.__size=20*1024*1024;window.__hold=true;
const blobRead=Blob.prototype.arrayBuffer;
Blob.prototype.arrayBuffer=function(){window.__maxBuffers=Math.max(window.__maxBuffers,this.size);if(this.size>16*1024*1024)throw Error('whole file buffer forbidden');return blobRead.call(this);};
ACMS_APP_BRIDGE.getCurrentUser=()=>({id:'00000000-0000-4000-8000-000000000101'});
ACMS_APP_BRIDGE.requestLearningLibraryContentInfo=async()=>({totalBytes:__size,fullBufferAllowed:__size<=100*1024*1024});
ACMS_APP_BRIDGE.requestLearningLibraryPdfBytes=async()=>{__fullFetch++;throw Error('unexpected full fetch');};
ACMS_APP_BRIDGE.requestLearningLibraryOfflineRange=async(_id,{start,end,signal})=>{
  __ranges.push({start,end,firstPageVisible:ArborDocumentReader.getState().firstPageVisible});
  if(start>0&&__hold)await new Promise((resolve,reject)=>{window.__releaseChunk=resolve;signal.addEventListener('abort',()=>reject(Object.assign(Error('abort'),{name:'AbortError'})),{once:true});});
  if(window.__rangeError&&start>0)throw Object.assign(Error('synthetic range unavailable'),{code:'OFFLINE_RANGE_UNAVAILABLE'});
  const bytes=new Uint8Array(end-start+1);if(start===0)bytes.set([37,80,68,70,45]);if(end===__size-1)bytes.set(new TextEncoder().encode("%%EOF"),bytes.length-5);return {bytes,totalBytes:__size};
};
`;
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const report={fixture:'synthetic bytes in real browser OPFS; no private PDF',cases:{}};
  try{
    const page=await browser.newPage();
    const waitOffline=async predicate=>{
      const deadline=Date.now()+10000;
      while(Date.now()<deadline){
        const state=await page.evaluate(id=>ArborLibraryOffline.getStatus(id),BOOK_ID);
        if(predicate(state))return state;
        await page.waitForTimeout(25);
      }
      assert.fail('offline state did not settle within bounded test deadline');
    };
    if(process.env.PDF040_TRACE)await page.route('**/assets/arbor-library-offline.js',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(__dirname,'../public/assets/arbor-library-offline.js'),'utf8').replace('function writeManifest(bookId,patch={}){','function writeManifest(bookId,patch={}){ (window.__storeTrace??=[]).push({event:"write",state:patch.state,bytes:patch.downloaded_bytes,total:patch.total_bytes});').replace('function removeManifest(bookId){','function removeManifest(bookId){(window.__storeTrace??=[]).push({event:"remove"});')}));
    await page.route('**/reader-test*',route=>route.fulfill({contentType:'text/html',body:readerHtml().replace('<script src="/assets/arbor-document-reader.js">','<script>'+script+'</script><script src="/assets/arbor-library-offline.js"></script><script src="/assets/arbor-document-reader.js">')}));
    await page.route('**/assets/vendor/pdfjs/pdf.min.mjs*',route=>route.fulfill({contentType:'text/javascript',body:fakePdfJs.replace('export function getDocument(){','export class PDFDataRangeTransport { constructor(size,initial){globalThis.__initialBytes=initial.byteLength;} transportReady(){} onDataRange(){} }\nexport function getDocument(args={}){globalThis.__usesRange=Boolean(args.range);')}));
    await page.goto('http://127.0.0.1:'+server.address().port+'/reader-test?scenario=hung');
    await page.evaluate(id=>{window.__opening=ArborDocumentReader.openLibraryBook(id);},BOOK_ID);
    await page.waitForFunction(()=>window.__PDF039RenderCount===1);
    await page.locator('#learningDocumentDownload').click();
    await page.waitForFunction(()=>__ranges.length===2);
    const before=await page.evaluate(async id=>({firstPageVisible:ArborDocumentReader.getState().firstPageVisible,offline:await ArborLibraryOffline.getStatus(id),requests:__ranges.length,fullFetch:__fullFetch}),BOOK_ID);
    assert.equal(before.firstPageVisible,false);assert.equal(before.offline.downloadedBytes,16*1024*1024);assert.equal(before.fullFetch,0);
    await page.locator('#learningDocumentDownload').click();
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).state,BOOK_ID),'paused');
    await page.waitForFunction(()=>document.getElementById('learningDocumentOfflineProgress').textContent.includes('Dijeda'));
    assert.match(await page.locator('#learningDocumentOfflineProgress').textContent(),/Dijeda/);
    await page.evaluate(()=>{__hold=false;});await page.locator('#learningDocumentDownload').click();
    await waitOffline(state=>state.completed);
    assert.equal(await page.evaluate(()=>__ranges.at(-1).start),16*1024*1024);
    await page.evaluate(()=>{__PDF039Scenario='success';});await page.locator('#learningDocumentOfflineOpen').click();
    await page.waitForFunction(()=>ArborDocumentReader.getState().sourceMode==='library-offline'&&ArborDocumentReader.getState().firstPageVisible);
    assert.equal(await page.evaluate(()=>__usesRange),true);assert.equal(await page.evaluate(()=>__initialBytes),65536);
    report.cases.control={...before,completedOfflineOpen:true,initialBytes:65536};
    await page.evaluate(()=>ArborDocumentReader.close());
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).completed,BOOK_ID),true);
    await page.evaluate(id=>ArborLibraryOffline.remove(id),BOOK_ID);

    await page.evaluate(id=>{__size=120*1024*1024;__hold=true;__ranges=[];__PDF039Scenario='hung';void ArborDocumentReader.openLibraryBook(id);},BOOK_ID);
    await page.waitForFunction(()=>ArborDocumentReader.getState().libraryDiagnostic?.stage==='page_render');
    await page.locator('#learningDocumentDownload').click();await page.waitForFunction(()=>__ranges.length===2);
    await page.evaluate(()=>ArborDocumentReader.close());
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).state,BOOK_ID),'downloading','closing Reader must not stop the independent download');
    await page.evaluate(id=>ArborLibraryOffline.pause(id),BOOK_ID);
    const large=await page.evaluate(async id=>({offline:await ArborLibraryOffline.getStatus(id),firstRangeBeforePaint:__ranges[0].firstPageVisible===false,fullFetch:__fullFetch}),BOOK_ID);
    if(process.env.PDF040_TRACE)console.log({large,ranges:await page.evaluate(()=>__ranges)});
    assert.equal(large.offline.downloadedBytes,16*1024*1024);assert.equal(large.fullFetch,0);
    await page.evaluate(id=>ArborLibraryOffline.remove(id),BOOK_ID);
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).downloadedBytes,BOOK_ID),0);
    report.cases.oversized={...large,cancelCleanup:true,closeIndependent:true};

    await page.evaluate(id=>{__size=20*1024*1024;__hold=false;__rangeError=true;void ArborDocumentReader.openLibraryBook(id);},BOOK_ID);
    await page.waitForFunction(()=>ArborDocumentReader.getState().libraryOpening&&ArborDocumentReader.getState().libraryDiagnostic?.stage==='page_render');await page.locator('#learningDocumentDownload').click();
    await waitOffline(state=>state.state==='error');
    if(process.env.PDF040_TRACE)console.log(await page.evaluate(async id=>({interrupted:await ArborLibraryOffline.getStatus(id),trace:__storeTrace,ranges:__ranges,progress:document.getElementById('learningDocumentOfflineProgress').textContent,status:document.getElementById('learningDocumentStatus').textContent}),BOOK_ID));
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).downloadedBytes,BOOK_ID),16*1024*1024);
    await page.evaluate(()=>{__rangeError=false;});await page.locator('#learningDocumentDownload').click();
    await waitOffline(state=>state.completed);
    report.cases.interrupted={retainedBytes:16*1024*1024,resumed:true};
    await page.evaluate(id=>ArborLibraryOffline.remove(id),BOOK_ID);
    const guard=await page.evaluate(()=>({fullFetch:__fullFetch,maxBufferBytes:__maxBuffers}));
    await page.evaluate(()=>{window.__estimate=navigator.storage.estimate.bind(navigator.storage);navigator.storage.estimate=async()=>({quota:1024,usage:0});});
    await page.locator('#learningDocumentDownload').click();
    await page.waitForFunction(()=>document.getElementById('learningDocumentOfflineProgress').textContent.includes('tidak cukup'));
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).downloadedBytes,BOOK_ID),0);
    await page.evaluate(()=>{navigator.storage.estimate=__estimate;});
    report.cases.insufficientQuota={downloadedBytes:0,truthfulMessage:true};
    await page.evaluate(id=>{__size=48*1024*1024;__hold=true;__ranges=[];void ArborDocumentReader.openLibraryBook(id);},BOOK_ID);
    await page.waitForFunction(()=>ArborDocumentReader.getState().libraryOpening&&ArborDocumentReader.getState().libraryDiagnostic?.stage==='page_render');
    await page.locator('#learningDocumentDownload').click();await page.waitForFunction(()=>__ranges.length===2);
    await page.evaluate(()=>{window.__secondSave=ArborLibraryOffline.start('22222222-2222-4222-8222-222222222222',{totalBytes:20*1024*1024});});
    await page.waitForFunction(()=>ArborLibraryOffline.getRuntimeStats().queuedRangeRequests===1);
    const queued=await page.evaluate(()=>ArborLibraryOffline.getRuntimeStats());assert.equal(queued.activeRangeRequests,1);
    await page.evaluate(()=>ArborLibraryOffline.remove('22222222-2222-4222-8222-222222222222'));
    assert.equal(await page.evaluate(()=>ArborLibraryOffline.getRuntimeStats().queuedRangeRequests),0);
    assert.equal(await page.evaluate(()=>__ranges.length),2,'queued book must not issue a second concurrent range request');
    await page.evaluate(()=>{navigator.storage.estimate=async()=>({quota:1024,usage:0});__hold=false;__releaseChunk();});
    const quotaFailure=await waitOffline(state=>state.state==='error');assert.equal(quotaFailure.downloadedBytes,32*1024*1024);
    await page.waitForFunction(()=>document.getElementById('learningDocumentOfflineProgress').textContent.includes('tidak cukup'));
    await page.evaluate(()=>{navigator.storage.estimate=__estimate;});await page.locator('#learningDocumentDownload').click();await waitOffline(state=>state.completed);
    assert.equal(await page.evaluate(()=>__ranges.at(-1).start),32*1024*1024);
    report.cases.networkContention={maxOfflineRangeRequests:1,queuedCancellation:true};report.cases.midDownloadQuota={retainedBytes:32*1024*1024,resumed:true};
    await page.evaluate(id=>ArborLibraryOffline.remove(id),BOOK_ID);
    assert.equal(await page.evaluate(()=>ArborLibraryOffline.getRuntimeStats().activeDownloads),0);
    await page.evaluate(id=>{
      window.__originalUser=ACMS_APP_BRIDGE.getCurrentUser;
      window.__foreignManifestWrites=0;window.__storageWrite=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value){
        if(String(key).startsWith('arbor-vitae.learning.offline-book.v1.')){
          const owner=JSON.parse(value).user_id;
          if(owner!==__originalUser().id)__foreignManifestWrites++;
        }
        return __storageWrite.call(this,key,value);
      };
      __size=48*1024*1024;__hold=true;__ranges=[];
      window.__ownerSave=ArborLibraryOffline.start(id,{totalBytes:__size});
    },BOOK_ID);
    await page.waitForFunction(()=>__ranges.length===2);
    await page.evaluate(()=>{ACMS_APP_BRIDGE.getCurrentUser=()=>({id:'00000000-0000-4000-8000-000000000102'});__hold=false;__releaseChunk();});
    await page.waitForFunction(()=>ArborLibraryOffline.getRuntimeStats().activeDownloads===0);
    assert.equal(await page.evaluate(()=>__foreignManifestWrites),0,'a background download must never write a manifest under a replacement session owner');
    assert.equal(await page.evaluate(()=>__ranges.length),2,'session replacement must prevent a new offline Range request');
    assert.equal(await page.evaluate(async id=>(await ArborLibraryOffline.getStatus(id)).state,BOOK_ID),'none','replacement owner must not see the previous owner partial state');
    await page.evaluate(()=>{ACMS_APP_BRIDGE.getCurrentUser=__originalUser;Storage.prototype.setItem=__storageWrite;});
    const ownPartial=await page.evaluate(id=>ArborLibraryOffline.getStatus(id),BOOK_ID);
    assert.equal(ownPartial.downloadedBytes,16*1024*1024);assert.equal(ownPartial.state,'paused');
    await page.evaluate(id=>ArborLibraryOffline.remove(id),BOOK_ID);
    report.cases.ownerIsolation={foreignManifestWrites:0,newRangeAfterReplacement:false,ownerPartialRetainedBytes:16*1024*1024};
    assert.equal(guard.fullFetch,0);assert.ok(guard.maxBufferBytes<=16*1024*1024);report.cases.bufferGuard=guard;
    assert.doesNotMatch(JSON.stringify(report),/Bearer|token|drive\.google|bookId|userId|sourceUrl|11111111/);
    fs.mkdirSync(path.join(__dirname,'../qa-local'),{recursive:true});fs.writeFileSync(path.join(__dirname,'../qa-local/PDF_OFFLINE_BEFORE_PAINT_040.json'),JSON.stringify(report,null,2));
    console.log('PDF_OFFLINE_BEFORE_PAINT_040 PASS: real OPFS, pre-paint, pause/resume, >100 MiB, close independence, error resume, cleanup, no full buffer');
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
