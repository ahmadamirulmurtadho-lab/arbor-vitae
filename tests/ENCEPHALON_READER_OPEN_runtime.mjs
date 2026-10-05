import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const source=readFileSync(new URL("../public/assets/arbor-document-reader.js",import.meta.url),"utf8");
const start=source.indexOf("async function openLibraryBook(bookId,metadata={}){");
const end=source.indexOf("async function extract(){",start);
assert.ok(start>=0&&end>start);
const openLibraryBook=source.slice(start,end);
const id="11111111-1111-4111-8111-111111111111";
const FULL_BUFFER_LIMIT=100*1024*1024;
const eligibilityStart=source.indexOf("function libraryFullBufferEligible(");
const eligibilityEnd=source.indexOf("function requestLibraryRecoveryDecision(",eligibilityStart);
assert.ok(eligibilityStart>=0&&eligibilityEnd>eligibilityStart);
const eligibilitySource=source.slice(eligibilityStart,eligibilityEnd);
const budgetStart=source.indexOf("function beginLibraryFirstPageBudget(");
const budgetEnd=source.indexOf("async function renderLibraryFirstPage(",budgetStart);
assert.ok(budgetStart>=0&&budgetEnd>budgetStart);
const budgetSource=source.slice(budgetStart,budgetEnd);

async function run({
  rangeFailures=0,
  rangeError=null,
  bytesFail=false,
  moduleHangsFirst=false,
  moduleHangsAlways=false,
  contentInfoHangs=false,
  contentInfoDelay=0,
  contentBytes=50*1024*1024
}={}){
  const statuses=[],calls=[];
  let moduleLoads=0,rangeAttempts=0;
  const document={numPages:12,destroy:async()=>{}};
  const module={getDocument:options=>{
    if(options.url){
      assert.equal(options.disableAutoFetch,true,'background full-file auto-fetch must stay off before first paint');
      rangeAttempts+=1;
      const attempt=rangeAttempts;
      calls.push(`range-${attempt}`);
      const shouldFail=attempt<=rangeFailures;
      const error=rangeError||Error("RANGE_FAILED");
      return {
        promise:shouldFail?Promise.reject(error):Promise.resolve(document),
        destroy:async()=>{calls.push(`destroy-range-${attempt}`);}
      };
    }
    calls.push("bytes");
    return {promise:Promise.resolve(document),destroy:async()=>{calls.push("destroy-bytes");}};
  }};
  const context=vm.createContext({
    location:{origin:"https://arbor.test"},URL,Uint8Array,ArrayBuffer,Promise,Object,Number,Error,AbortController,performance,MAX_LOCAL_BYTES:FULL_BUFFER_LIMIT,
    LIBRARY_FIRST_PAGE_SOFT_MS:30000,LIBRARY_FIRST_PAGE_HARD_MS:90000,libraryFirstPageBudgetSerial:0,libraryFirstPageDeadlineAt:0,libraryFirstPageSoftTimer:0,libraryRecoveryDecisionResolver:null,
    libraryOpeningController:null,
    setTimeout:(callback,ms)=>setTimeout(callback,Math.min(Number(ms)||0,5)),clearTimeout,
    renderSerial:0,libraryLoadTask:null,pdfDoc:null,sourceMode:"none",libraryCurrentBookId:"",libraryContentBytes:0,
    libraryDiagnostic:null,
    libraryFailureMatrix:null,
    finishLibraryDiagnostic:()=>{},
    startLibraryDiagnostic:()=>{},
    startLibraryFailureMatrix:()=>{},
    updateLibraryDiagnosticTotalBytes:()=>{},
    updateLibraryFailureMatrix:()=>{},
    noteLibraryDiagnostic:()=>{},
    noteLibraryFailureMatrixMark:()=>{},
    libraryDiagnosticResultForError:error=>String(error?.code||"").includes("TIMEOUT")?"timeout":"error",
    requestLibraryRecoveryDecision:async({fullBufferAllowed}={})=>{calls.push(fullBufferAllowed?"consent-full":"consent-no-full");return fullBufferAllowed?"full":"back";},
    LIBRARY_BROWSER_AUTOFETCH_MAX_BYTES:100*1024*1024,LIBRARY_CLOUDFLARE_WARM_MIN_BYTES:100*1024*1024,LIBRARY_RANGE_CHUNK_BYTES:256*1024,LIBRARY_TEMP_BUFFER_MIN_BYTES:50*1024*1024,libraryRetryBook:null,libraryOpening:false,queuedOfflineBookId:"",
    setLoadingState:()=>{},failLibraryOpening:()=>{context.pdfDoc=null;context.libraryOpening=false;},
    open:()=>calls.push("open"),reset:()=>{context.renderSerial++;calls.push("reset");},
    close:()=>{calls.push("close");context.renderSerial++;context.pdfDoc=null;context.libraryOpening=false;},
    libraryFirstPageVisible:false,libraryFirstPageVisibleAt:0,
    publishLibraryReaderActivity:active=>calls.push(active?"activity-on":"activity-off"),
    status:(message,kind)=>statuses.push({message,kind}),
    el:()=>({disabled:true}),
    pdfjs:async({retry=false}={})=>{
      moduleLoads+=1;
      calls.push(retry?"pdfjs-retry":"pdfjs-primary");
      if(moduleHangsAlways||(moduleHangsFirst&&moduleLoads===1))return new Promise(()=>{});
      return module;
    },
    scheduleDocumentNavigation:()=>calls.push("navigation-scheduled"),
    refreshOfflineUi:async()=>calls.push("offline-ui"),
    startLibraryWarmSession:()=>calls.push("warm-start"),
    renderLibraryFirstPage:async()=>{context.renderSerial++;calls.push("render");},
    render:async page=>{assert.equal(page,1);context.renderSerial++;calls.push("render");},
    window:{ACMS_APP_BRIDGE:{
      requestLearningLibraryDocument:async(_id,load)=>load({url:`/api/learning/library/books/${id}/content`,httpHeaders:{Authorization:"Bearer fixture-token"}}),
      requestLearningLibraryContentInfo:async()=>{
        calls.push("size-probe");
        if(contentInfoHangs)return new Promise(()=>{});
        if(contentInfoDelay)await new Promise(resolve=>setTimeout(resolve,contentInfoDelay));
        return {totalBytes:contentBytes,fullBufferAllowed:contentBytes>0&&contentBytes<=FULL_BUFFER_LIMIT};
      },
      requestLearningLibraryPdfBytes:async(_id,{contentInfo}={})=>{
        calls.push("protected-fetch");
        assert.equal(contentInfo?.fullBufferAllowed,true);
        if(bytesFail)throw Object.assign(Error("SOURCE_FAILED"),{code:"LIBRARY_SOURCE_NOT_PUBLIC",status:409});
        return new Uint8Array([37,80,68,70,45]).buffer;
      }
    }}
  });
  vm.runInContext(eligibilitySource+budgetSource+openLibraryBook,context);
  const success=await context.openLibraryBook(id);
  return {success,calls,statuses,context};
}

const ranged=await run();
assert.equal(ranged.success,true);
assert.deepEqual(ranged.calls,["open","reset","offline-ui","activity-on","size-probe","pdfjs-primary","offline-ui","range-1","render","navigation-scheduled","offline-ui"]);
assert.equal(ranged.context.sourceMode,"library-pdfjs");
assert.equal(ranged.context.pdfDoc.numPages,12);

const stalledMetadata=await run({contentInfoHangs:true});
assert.equal(stalledMetadata.success,true);
assert.ok(stalledMetadata.calls.includes('render'),'first page must not wait for metadata timeout');
const lateMetadata=await run({contentInfoDelay:3,contentBytes:101*1024*1024});
assert.equal(lateMetadata.success,true);
await new Promise(resolve=>setTimeout(resolve,10));
assert.equal(lateMetadata.context.libraryContentBytes,101*1024*1024);
assert.equal(lateMetadata.calls.filter(call=>call==='warm-start').length,1);
assert.ok(lateMetadata.calls.indexOf('warm-start')>lateMetadata.calls.indexOf('render'));

const transientRetry=await run({rangeFailures:1});
assert.equal(transientRetry.success,true);
assert.deepEqual(transientRetry.calls,[
  "open","reset","offline-ui","activity-on","size-probe","pdfjs-primary","offline-ui",
  "range-1","destroy-range-1",
  "range-2","render","navigation-scheduled","offline-ui"
]);
assert.ok(transientRetry.statuses.some(item=>/menyambungkan ulang/i.test(item.message)));

const fallback=await run({rangeFailures:2});
assert.equal(fallback.success,true);
assert.deepEqual(fallback.calls,[
  "open","reset","offline-ui","activity-on","size-probe","pdfjs-primary","offline-ui",
  "range-1","destroy-range-1",
  "range-2","destroy-range-2",
  "consent-full","protected-fetch","bytes","render","navigation-scheduled","offline-ui"
]);
assert.equal(fallback.context.sourceMode,"library-pdfjs");

const moduleRetry=await run({moduleHangsFirst:true});
assert.equal(moduleRetry.success,true);
assert.deepEqual(moduleRetry.calls,["open","reset","offline-ui","activity-on","size-probe","pdfjs-primary","offline-ui","pdfjs-retry","range-1","render","navigation-scheduled","offline-ui"]);
assert.equal(moduleRetry.context.sourceMode,"library-pdfjs");

const moduleFailure=await run({moduleHangsAlways:true});
assert.equal(moduleFailure.success,false);
assert.equal(moduleFailure.calls.includes("size-probe"),true);
assert.equal(moduleFailure.calls.includes("protected-fetch"),false);
assert.match(moduleFailure.statuses.at(-1).message,/mesin PDF/i);

const large=await run({rangeFailures:2,contentBytes:101*1024*1024});
assert.equal(large.success,false);
assert.equal(large.context.pdfDoc,null);
assert.equal(large.calls.filter(call=>call.startsWith("range-")).length,2);
assert.ok(large.calls.includes("size-probe"));
assert.ok(large.calls.includes("consent-no-full"));
assert.ok(large.calls.includes("close"));
assert.equal(large.calls.includes("protected-fetch"),false);
assert.equal(large.calls.includes("bytes"),false);

const unknownSize=await run({rangeFailures:2,contentBytes:0});
assert.equal(unknownSize.success,false);
assert.ok(unknownSize.calls.includes("consent-no-full"));
assert.ok(unknownSize.calls.includes("close"));
assert.equal(unknownSize.calls.includes("protected-fetch"),false);

const authError=Object.assign(Error("AUTH_DENIED"),{status:403});
const nonRetryable=await run({rangeFailures:2,rangeError:authError});
assert.equal(nonRetryable.success,false);
assert.equal(nonRetryable.calls.filter(call=>call.startsWith("range-")).length,1);
assert.equal(nonRetryable.calls.includes("size-probe"),true);
assert.match(nonRetryable.statuses.at(-1).message,/izin/i);

const failed=await run({rangeFailures:2,bytesFail:true});
assert.equal(failed.success,false);
assert.equal(failed.context.pdfDoc,null);
assert.match(failed.statuses.at(-1).message,/Google Drive/);
assert.equal(failed.statuses.at(-1).kind,"error");

console.log("PASS Encephalon retries PDF.js/Range once, requires consent for bounded full-buffer fallback, and blocks unsafe large-book recovery");
