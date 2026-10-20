(()=>{
'use strict';
const VERSION='encephalon-auto-cover-036';
const MODULE='/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003';
const WORKER='/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003';
const KEY='arbor-vitae.encephalon-cover-retry.v2';
const RANGE_CHUNK_BYTES=256*1024;
const MAX_RANGE_BYTES=256*1024*1024;
const MAX_SOURCE_BYTES=1024*1024*1024;
const STALL_TIMEOUT_MS=135000;
const HARD_TIMEOUT_MS=10*60*1000;
const EXHAUSTED_RETRY_MS=6*60*60*1000;
let options={},actor='',epoch=0,busy=false,timer=null,modulePromise=null,attempts={},readerActive=false,activityEpoch=0;
let activeTask=null,activeRender=null,activeAbort=null,activeCancel=null;
let interactiveActive=false,previewSequence=0,previewTail=Promise.resolve();
let runtimeGeneration=0;
const renderCompletions=new Set();

function error(code){return Object.assign(new Error(code),{code});}
function persist(){try{sessionStorage.setItem(KEY,JSON.stringify({actor,attempts}));}catch{}}
function restore(){try{const value=JSON.parse(sessionStorage.getItem(KEY)||'null');if(value?.actor===actor&&value?.attempts&&typeof value.attempts==='object')attempts=value.attempts;}catch{}}
function cancelActive(){
  if(activeCancel){try{activeCancel('COVER_PAUSED');}catch{}return;}
  try{activeAbort?.abort?.();}catch{}
  try{activeRender?.cancel?.();}catch{}
  try{const pending=activeTask?.destroy?.();if(pending?.catch)void pending.catch(()=>{});}catch{}
}
function normalizeBytes(value){
  if(value instanceof Uint8Array)return value;
  if(value instanceof ArrayBuffer)return new Uint8Array(value);
  if(ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
  throw error('COVER_RANGE_INVALID');
}
function addedUniqueBytes(intervals,start,end){
  let added=end-start;
  for(const [a,b] of intervals){const overlap=Math.max(0,Math.min(end,b)-Math.max(start,a));added-=overlap;}
  return Math.max(0,added);
}
function insertInterval(intervals,start,end){
  let a=start,b=end,index=0;
  while(index<intervals.length&&intervals[index][1]<a)index++;
  while(index<intervals.length&&intervals[index][0]<=b){a=Math.min(a,intervals[index][0]);b=Math.max(b,intervals[index][1]);intervals.splice(index,1);}
  intervals.splice(index,0,[a,b]);
}
function nextWakeDelay(now=Date.now()){
  let next=Infinity;
  for(const retry of Object.values(attempts))if(retry&&!retry.done&&Number.isFinite(retry.next))next=Math.min(next,retry.next);
  return Number.isFinite(next)?Math.max(1000,next-now):10000;
}

async function renderFirstPage(bookId,contentInfo,requestRange,activityToken=activityEpoch,{pageNumber=1,autoSelect=false,signal=null}={}){
  if(readerActive||activityToken!==activityEpoch)throw error('COVER_PAUSED');
  if(typeof contentInfo!=='function'||typeof requestRange!=='function')throw error('COVER_RANGE_TRANSPORT_REQUIRED');
  const generation=runtimeGeneration,suffix=generation?'&worker_retry='+generation:'';
  let pdfjs;
  try{pdfjs=await (modulePromise ||= import(MODULE+suffix));}catch(cause){modulePromise=null;throw cause;}
  if(readerActive||activityToken!==activityEpoch)throw error('COVER_PAUSED');
  pdfjs.GlobalWorkerOptions.workerSrc=WORKER+suffix;
  if(typeof pdfjs.PDFDataRangeTransport!=='function')throw error('COVER_RANGE_TRANSPORT_UNAVAILABLE');

  const started=performance.now();
  const controller=new AbortController();
  activeAbort=controller;
  let task=null,doc=null,page=null,canvas=null,renderTask=null,transport=null,stallTimer=null,hardTimer=null,terminalError=null,terminalReject=null;
  let uniqueBytes=0,wireBytes=0,rangeCount=0;
  const intervals=[];
  let finishCleanup,destruction=null;
  const completion=new Promise(resolve=>{finishCleanup=resolve;});renderCompletions.add(completion);
  const destroyDocument=()=>{
    if(!destruction&&(doc||task)){
      try{destruction=Promise.resolve(doc?doc.destroy():task.destroy());}catch(cause){destruction=Promise.reject(cause);}
      void destruction.catch(()=>{});
    }
    return destruction||Promise.resolve();
  };
  const terminalPromise=new Promise((_,reject)=>{terminalReject=reject;});
  void terminalPromise.catch(()=>{});
  const paused=()=>readerActive||activityToken!==activityEpoch;
  const stopWith=code=>{
    if(!terminalError){
      terminalError=error(code);
      try{terminalReject?.(terminalError);}catch{}
    }
    try{controller.abort();}catch{}
    try{renderTask?.cancel?.();}catch{}
    void destroyDocument();
  };
  activeCancel=stopWith;
  const relayAbort=()=>stopWith('COVER_PAUSED');
  if(signal?.aborted)relayAbort();else signal?.addEventListener?.('abort',relayAbort,{once:true});
  const awaitActive=promise=>Promise.race([Promise.resolve(promise),terminalPromise]);
  const armStall=()=>{clearTimeout(stallTimer);stallTimer=setTimeout(()=>stopWith('COVER_RANGE_STALLED'),STALL_TIMEOUT_MS);};
  const noteRangeProgress=bytes=>{if(bytes>0)armStall();};
  const verifyActive=()=>{if(paused())throw error('COVER_PAUSED');if(terminalError)throw terminalError;};
  const fetchExact=async(first,last,totalBytes)=>{
    verifyActive();
    if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<0||last<first||last>=totalBytes)throw error('COVER_RANGE_INVALID');
    const end=last+1,expected=end-first,added=addedUniqueBytes(intervals,first,end);
    if(uniqueBytes+added>MAX_RANGE_BYTES||wireBytes+expected>MAX_RANGE_BYTES)throw error('COVER_RANGE_BUDGET_EXCEEDED');
    const value=await awaitActive(requestRange(bookId,{start:first,end:last,signal:controller.signal,timeoutMs:STALL_TIMEOUT_MS+5000}));
    verifyActive();
    const bytes=normalizeBytes(value?.bytes);
    if(value?.totalBytes!==totalBytes||bytes.byteLength!==expected)throw error('COVER_RANGE_INVALID');
    uniqueBytes+=added;wireBytes+=bytes.byteLength;rangeCount++;
    insertInterval(intervals,first,end);noteRangeProgress(bytes.byteLength);
    return bytes;
  };

  try{
    hardTimer=setTimeout(()=>stopWith('COVER_HARD_TIMEOUT'),HARD_TIMEOUT_MS);
    const info=await awaitActive(contentInfo(bookId,{signal:controller.signal}));
    verifyActive();
    const totalBytes=Number(info?.totalBytes);
    if(!Number.isSafeInteger(totalBytes)||totalBytes<=0||totalBytes>MAX_SOURCE_BYTES)throw error('COVER_SOURCE_SIZE_INVALID');

    armStall();
    const initialLast=Math.min(totalBytes,RANGE_CHUNK_BYTES)-1;
    const initialData=await fetchExact(0,initialLast,totalBytes);
    verifyActive();

    transport=new pdfjs.PDFDataRangeTransport(totalBytes,initialData,true);
    let rangeQueue=Promise.resolve();
    const failTransport=reason=>{
      if(!terminalError){
        terminalError=reason?.code?reason:error('COVER_RANGE_UNAVAILABLE');
        try{terminalReject?.(terminalError);}catch{}
      }
      try{controller.abort();}catch{}
      void destroyDocument();
    };
    transport.requestDataRange=(begin,end)=>{
      if(terminalError||controller.signal.aborted)return;
      rangeQueue=rangeQueue.then(async()=>{
        verifyActive();
        const first=Number(begin),exclusiveEnd=Math.min(Number(end),totalBytes);
        if(!Number.isSafeInteger(first)||!Number.isSafeInteger(exclusiveEnd)||exclusiveEnd<=first)throw error('COVER_RANGE_INVALID');
        const bytes=await fetchExact(first,exclusiveEnd-1,totalBytes);
        verifyActive();
        transport.onDataRange(first,bytes);
      }).catch(failTransport);
    };
    transport.abort=()=>{try{controller.abort();}catch{}};

    task=pdfjs.getDocument({isEvalSupported:false,enableScripting:false,
      range:transport,
      length:totalBytes,
      disableRange:false,
      disableStream:true,
      disableAutoFetch:true,
      rangeChunkSize:RANGE_CHUNK_BYTES,
      isEvalSupported:false
    });
    activeTask=task;
    try{doc=await awaitActive(task.promise);}catch(cause){if(terminalError)throw terminalError;throw cause;}
    verifyActive();
    if(!Number.isSafeInteger(pageNumber)||pageNumber<1||pageNumber>doc.numPages)throw error('COVER_PAGE_INVALID');
    const lastPage=autoSelect?Math.min(doc.numPages,7):pageNumber;
    for(;pageNumber<=lastPage;pageNumber++){
    page=await awaitActive(doc.getPage(pageNumber));
    verifyActive();
    const original=page.getViewport({scale:1});
    if(!Number.isFinite(original.width)||original.width<=0)throw error('COVER_ASPECT_LIMIT');
    const viewport=page.getViewport({scale:600/original.width}),height=Math.ceil(viewport.height);
    if(!Number.isFinite(height)||height<1||height>6000)throw error('COVER_ASPECT_LIMIT');
    canvas=document.createElement('canvas');canvas.width=600;canvas.height=height;
    renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport,background:'#ffffff'});activeRender=renderTask;
    try{await awaitActive(renderTask.promise);}catch(cause){if(terminalError)throw terminalError;if(paused())throw error('COVER_PAUSED');throw cause;}
    verifyActive();
    const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let min=Infinity,max=-Infinity;
    for(let at=0;at<pixels.length;at+=4){const value=pixels[at]*3+pixels[at+1]*5+pixels[at+2]*2;min=Math.min(min,value);max=Math.max(max,value);}
    if(max-min<8){page.cleanup();page=null;canvas.width=canvas.height=0;canvas=null;if(!autoSelect)throw error('COVER_IMAGE_BLANK');continue;}
    const blob=await awaitActive(new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.78)));
    verifyActive();
    if(!blob||blob.type!=='image/webp'||!blob.size||blob.size>2*1024*1024)throw error('COVER_ENCODING_FAILED');
    return {blob,width:canvas.width,height:canvas.height,bytes:blob.size,milliseconds:Math.round(performance.now()-started),rangeCount,rangeBytes:wireBytes,uniqueRangeBytes:uniqueBytes,totalBytes,pageNumber,pageCount:doc.numPages};
    }
    throw error('COVER_IMAGE_BLANK');
  }catch(cause){
    if(paused())throw error('COVER_PAUSED');
    if(terminalError)throw terminalError;
    if(String(cause?.message||'').startsWith('Setting up fake worker failed')){
      cause.code='PDFJS_WORKER_FAILED';
      if(runtimeGeneration===generation){runtimeGeneration++;modulePromise=null;}
    }
    throw cause;
  }finally{
    clearTimeout(stallTimer);clearTimeout(hardTimer);
    signal?.removeEventListener?.('abort',relayAbort);
    try{controller.abort();}catch{}
    if(activeAbort===controller)activeAbort=null;
    if(activeRender===renderTask)activeRender=null;
    if(activeTask===task)activeTask=null;
    if(activeCancel===stopWith)activeCancel=null;
    try{page?.cleanup?.();}catch{}
    try{await destroyDocument();}catch{}
    finally{
      if(canvas){canvas.width=0;canvas.height=0;}
      renderCompletions.delete(completion);finishCleanup();
    }
  }
}

function schedule(delay=1000){
  if(timer||busy||!actor)return;
  timer=setTimeout(()=>{timer=null;if(readerActive||document.hidden){schedule(readerActive?1500:10000);return;}if(window.requestIdleCallback)requestIdleCallback(()=>void drain(),{timeout:5000});else void drain();},Math.max(0,delay));
}
async function drain(){
  if(busy||!actor||!options.request||!options.contentInfo||!options.range)return;
  if(readerActive||interactiveActive){schedule(1500);return;}
  const now=Date.now();
  for(const retry of Object.values(attempts))if(retry&&!retry.done&&retry.count>=3&&retry.next<=now)retry.count=0;
  const book=(options.books||[]).find(item=>item.needs_auto_cover===true&&(options.admin||item.can_edit===true)&&!attempts[item.id]?.done&&(attempts[item.id]?.count||0)<3&&(attempts[item.id]?.next||0)<=now);
  if(!book){if((options.books||[]).some(item=>item.needs_auto_cover===true&&(options.admin||item.can_edit===true)&&!attempts[item.id]?.done))schedule(nextWakeDelay(now));return;}
  busy=true;const serial=epoch,current=options,activityToken=activityEpoch;
  try{
    const job=await current.request('/api/learning/library/books/'+book.id+'/cover-job');
    if(serial!==epoch)return;
    if(!job?.actionable){attempts[book.id]={count:0,next:0,done:true,revision:book.updated_at};persist();return;}
    const result=await renderFirstPage(book.id,current.contentInfo,current.range,activityToken,{autoSelect:true});
    if(serial!==epoch||readerActive||activityToken!==activityEpoch)return;
    const body=new FormData();body.append('metadata',JSON.stringify({expected_updated_at:job.expected_updated_at,expected_cover_version:job.cover_version,source_revision:job.source_revision,page:result.pageNumber}));body.append('cover',result.blob,'cover.webp');
    await current.request('/api/learning/library/books/'+book.id+'/cover',{method:'POST',body});
    if(serial!==epoch)return;
    attempts[book.id]={count:0,next:0,done:true,revision:book.updated_at};persist();
    window.dispatchEvent(new CustomEvent('arbor-library-cover-generated',{detail:{bookId:book.id,width:result.width,height:result.height,bytes:result.bytes,milliseconds:result.milliseconds,rangeCount:result.rangeCount,rangeBytes:result.rangeBytes,uniqueRangeBytes:result.uniqueRangeBytes,totalBytes:result.totalBytes}}));
    await current.reload?.();
  }catch(cause){
    if(serial===epoch&&cause?.code!=='COVER_PAUSED'&&!readerActive&&activityToken===activityEpoch){
      const previous=attempts[book.id]||{},count=(previous.count||0)+1,forbidden=cause?.status===403;
      attempts[book.id]={count:forbidden?3:count,next:forbidden?0:Date.now()+(count>=3?EXHAUSTED_RETRY_MS:Math.min(60000,5000*2**(count-1))),done:forbidden,revision:book.updated_at};
      persist();if(cause?.status===409)await current.reload?.().catch(()=>{});
    }
  }finally{busy=false;schedule(1500);}
}
function update(next={}){
  const nextActor=next.userId||'';
  if(actor!==nextActor){epoch++;activityEpoch++;cancelActive();actor=nextActor;attempts={};restore();if(timer)clearTimeout(timer);timer=null;}
  options=next;
  for(const book of next.books||[]){const retry=attempts[book.id];if(retry&&retry.revision!==book.updated_at)delete attempts[book.id];}
  persist();if(actor)schedule();
}
window.addEventListener('arbor-document-reader-activity',event=>{
  readerActive=event?.detail?.active===true;activityEpoch++;
  if(readerActive)cancelActive();else schedule(600);
});
async function previewPage(bookId,contentInfo,range,settings){
  const sequence=++previewSequence,previous=previewTail;
  let release;previewTail=new Promise(resolve=>{release=resolve;});
  interactiveActive=true;activityEpoch++;cancelActive();
  try{
    await previous;
    if(sequence!==previewSequence||settings?.signal?.aborted)throw error('COVER_PAUSED');
    while(busy){if(settings?.signal?.aborted)throw error('COVER_PAUSED');await new Promise(resolve=>setTimeout(resolve,20));}
    const activity=activityEpoch,result=await renderFirstPage(bookId,contentInfo,range,activity,settings);
    if(readerActive||activity!==activityEpoch)throw error('COVER_PAUSED');
    return result;
  }finally{release();if(sequence===previewSequence){interactiveActive=false;schedule(1500);}}
}
window.ArborLibraryAutoCover=Object.freeze({version:VERSION,update,renderFirstPage,previewPage,whenIdle:()=>Promise.all([...renderCompletions])});
})();
