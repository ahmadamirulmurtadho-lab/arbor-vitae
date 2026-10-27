(()=>{
"use strict";

const VERSION="arbor-document-reader-073";
const RUNTIME_BUILD="ARBOR-FOCUSED-062-RC1";
const PDFJS_VERSION="5.6.205";
const PDFJS_RUNTIME_REVISION="library-007";
const PDFJS_MODULE_URL="/assets/vendor/pdfjs/pdf.min.mjs?v="+PDFJS_VERSION+"&runtime="+PDFJS_RUNTIME_REVISION+"&build="+RUNTIME_BUILD;
const PDFJS_WORKER_URL="/assets/vendor/pdfjs/pdf.worker.min.mjs?v="+PDFJS_VERSION+"&runtime="+PDFJS_RUNTIME_REVISION+"&build="+RUNTIME_BUILD;
const PDFJS_RUNTIME_PINS=Object.freeze({
  '/assets/vendor/pdfjs/pdf.min.mjs':'IiECDqUIR53MEiHzbycxZWM5IwCXxpuh94gCgywK1oU=',
  '/assets/vendor/pdfjs/pdf.worker.min.mjs':'UaL9HqR/GpsIFOZeDDNsc5xUlXeV7ndOj5PLgegCjdE=',
  '/assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js':'B8PDNhgnMIdBvDHFYbWecF67TR6O+4Tk0kiE4jDbuJQ=',
  '/assets/vendor/pdfjs/wasm/openjpeg.wasm':'Z7jisWLaRy6Yy0jT0y4+OP/0gbmzL/SBjni7JIr4irI='
});
const PDFJS_DECODER_URL="/assets/vendor/pdfjs/wasm/";
const TESSERACT_SCRIPT_URL="https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js";
const MAX_LOCAL_BYTES=100*1024*1024;
const LIBRARY_RANGE_CHUNK_BYTES=256*1024;
const LIBRARY_TEMP_BUFFER_MIN_BYTES=50*1024*1024;
const LIBRARY_CLOUDFLARE_WARM_MIN_BYTES=100*1024*1024;
const LIBRARY_WARM_HEARTBEAT_MS=120000;
const LIBRARY_FIRST_PAGE_SOFT_MS=30000;
const LIBRARY_FIRST_PAGE_HARD_MS=90000;
const MAX_CANVAS_PIXELS=18_000_000;
const PAGE_RENDER_CACHE_TARGET_ENTRIES=10;
const PAGE_RENDER_CACHE_MAX_BYTES_DESKTOP=96*1024*1024;
const PAGE_RENDER_CACHE_MAX_BYTES_MOBILE=48*1024*1024;
const PAGE_PRE_RENDER_TARGET=10;
const PAGE_PRE_RENDER_DELAY_OFFLINE_MS=400;
const PAGE_PRE_RENDER_DELAY_ONLINE_MS=500;
const SEARCH_TEXT_BATCH_SIZE=4;
const PREF_KEY="arbor-vitae.document-reader.027";
const FIT_MODES=new Set(["auto","width","page","actual"]);
const FLOW_MODES=new Set(["vertical","horizontal"]);
const el=id=>document.getElementById(id);

let textLayerTask=null;
let textLayerSerial=0;
let loadingHintTimer=0;
let libraryRetryBook=null;
let libraryOpening=false;
let libraryFirstPageWaiter=null;
let libraryFirstPageDeadlineAt=0;
let libraryFirstPageSoftTimer=0;
let libraryFirstPageBudgetSerial=0;
let libraryOpeningController=null;
let offlineDownloadActive=false;
let offlineStartPending="";

let pdfjsPromise=null;
let pdfjsRetryPromise=null;
let pdfjsWorkerState="not_started";
let pdfjsRuntimeGeneration=0;
let pdfRuntimeReady=null;
let coverCleanupState='idle';
const runtimeRecovery={build:RUNTIME_BUILD,serviceWorker:'not_checked',cache:'not_checked',attempts:0,assetFailure:''};
let tesseractPromise=null;
let pdfDoc=null;
let libraryLoadTask=null;
let pageNumber=1;
let zoom=1;
let renderTask=null;
let renderSerial=0;
let localUrl="";
let localFileName="";
let downloadUrl="";
let sourceMode="none";
let fitMode="auto";
let flowMode="vertical";
let nonLibraryFlowMode=null;
let thumbnailObserver=null;
let pageListDoc=null,outlineDoc=null;
let resizeObserver=null;
let wheelAccumulator=0;
let wheelResetTimer=0;
let wheelLockedUntil=0;
let zoomRenderTimer=0;
let zoomResizeGuardUntil=0;
let fullscreenFallback=false;
let fullscreenSnapshot=null;
let fullscreenRestoreToken=0;
let fullscreenRestoring=false;
let fullscreenResizeGuardUntil=0;
let resizeRenderTimer=0;
let pointerGesture=null;
let autoScrollRunning=false,autoScrollSpeed=30,autoScrollFrame=0,autoScrollLast=0,autoScrollPosition=0;
let libraryActiveBookId="";
let libraryCurrentBookId="";
let lessonReader=null;
let discussionContext=null,discussionOwner='',discussionDocument=null,readerOwner='',companionPortalHome=null;
function offerDiscussion(){
  if(!pdfDoc||el('learningDocumentReader')?.classList.contains('hidden'))return false;
  discussionDocument=pdfDoc;discussionOwner=readerOwner;
  void window.ACMS_APP_BRIDGE?.openReaderCompanion?.('home').catch(error=>status(error.message,'warning'));return true;
}
function activateDiscussion(){if(!pdfDoc||el('learningDocumentReader')?.classList.contains('hidden'))return false;discussionDocument=pdfDoc;discussionOwner=readerOwner;return true;}
function setCompanionOverlay(active){
  if(active)stopAutoScroll();
  const portal=el('learningCompanionPortal'),reader=el('learningDocumentReader');
  if(active&&pdfDoc&&portal&&portal.parentElement!==reader){companionPortalHome=portal.parentElement;reader.append(portal);}
  if(!active&&portal&&companionPortalHome){companionPortalHome.append(portal);companionPortalHome=null;}
  const orb=el('acmsCompanionOrb');if(orb){if(active&&pdfDoc)reader.append(orb);else if(reader?.contains(orb))document.body.append(orb);}
  for(const id of ['learningCompanionPortal','focusCompanionPanel']){const node=el(id);if(node&&shellBackground.includes(node))node.inert=!active;}
  reader?.setAttribute('aria-modal',String(!active||portal?.parentElement===reader));
}
function intersection(a,b){const left=Math.max(a.left,b.left),top=Math.max(a.top,b.top),right=Math.min(a.right,b.right),bottom=Math.min(a.bottom,b.bottom);return right>left&&bottom>top?{left,top,right,bottom,width:right-left,height:bottom-top}:null;}
function readerViewport(){return intersection(el('learningDocumentStage').getBoundingClientRect(),{left:0,top:0,right:innerWidth,bottom:innerHeight});}
function visibleText(layer,clip){
  if(!layer||!clip)return {excerpt:'',highlights:''};
  const phone=el('focusCompanionPanel'),covered=phone&&!phone.hidden?phone.getBoundingClientRect():null;
  const visible=rect=>{const part=intersection(rect,clip);return part&&(!covered||!intersection(part,covered)||intersection(part,covered).width*intersection(part,covered).height<part.width*part.height*.95);};
  const marks=[...layer.querySelectorAll('.av-pdf-highlight-box')].map(node=>node.getBoundingClientRect()),text=[],highlight=[];let count=0;
  for(const span of layer.querySelectorAll('span:not(.av-pdf-highlight-box)')){
    if(count>=8000)break;const rect=span.getBoundingClientRect();if(!visible(rect)||!span.firstChild||span.firstChild.nodeType!==Node.TEXT_NODE)continue;
    const words=span.firstChild.textContent.matchAll(/\S+/g);
    for(const word of words){
      if(count>=8000)break;
      const range=document.createRange();range.setStart(span.firstChild,word.index);range.setEnd(span.firstChild,word.index+word[0].length);const box=range.getBoundingClientRect();
      if(!visible(box))continue;text.push(word[0]);count+=word[0].length+1;
      if(marks.some(mark=>intersection(mark,box)))highlight.push(word[0]);
    }
  }
  return {excerpt:text.join(' ').slice(0,8000),highlights:highlight.join(' ').slice(0,3000)};
}
async function discussionImage(){
  const doc=pdfDoc,page=pageNumber,owner=readerOwner;
  const source=continuousPages[page-1]?.querySelector('canvas')||el('learningDocumentCanvas');
  if(!source?.width||!source?.height)throw Error('Tunggu halaman selesai dirender sebelum menyertakan gambar.');
  const viewport=readerViewport(),rect=source.getBoundingClientRect(),clip=viewport&&intersection(rect,viewport);if(!clip)throw Error('Tampilkan bagian buku terlebih dahulu.');
  const sx=(clip.left-rect.left)*source.width/rect.width,sy=(clip.top-rect.top)*source.height/rect.height,sw=clip.width*source.width/rect.width,sh=clip.height*source.height/rect.height;
  const canvas=document.createElement('canvas'),factor=Math.min(1,1400/Math.max(sw,sh));canvas.width=Math.max(1,Math.round(sw*factor));canvas.height=Math.max(1,Math.round(sh*factor));canvas.getContext('2d').drawImage(source,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
  const phone=el('focusCompanionPanel'),covered=phone&&!phone.hidden?intersection(clip,phone.getBoundingClientRect()):null;
  if(covered){const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect((covered.left-clip.left)*canvas.width/clip.width,(covered.top-clip.top)*canvas.height/clip.height,covered.width*canvas.width/clip.width,covered.height*canvas.height/clip.height);}
  try{
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));
    if(!blob||blob.size>2*1024*1024||doc!==pdfDoc||page!==pageNumber||owner!==window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id)throw Error('Halaman berubah atau gambar terlalu besar. Coba lagi.');
    return new File([blob],'arbor-reader-page-'+page+'.jpg',{type:'image/jpeg'});
  }finally{canvas.width=canvas.height=1;}
}
function getDiscussionContext(){
  if(discussionDocument!==pdfDoc||!pdfDoc||el('learningDocumentReader')?.classList.contains('hidden')||discussionOwner!==window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id)return null;
  const scope=lessonReader?.options?.documentScope,id=lessonReader?.material?.id||libraryRetryBook?.bookId;
  if(!id||lessonReader&&!scope)return null;
  const clip=readerViewport(),pages=[];
  const layers=continuousMode()?continuousWindow().map(n=>continuousPages[n-1]).filter(Boolean).sort((a,b)=>Number(a.dataset.readerPage)-Number(b.dataset.readerPage)).map(shell=>({page:Number(shell.dataset.readerPage),layer:shell.querySelector('.av-pdf-text-layer'),rect:shell.getBoundingClientRect()})):[{page:pageNumber,layer:el('learningDocumentTextLayer'),rect:el('learningDocumentCanvas').getBoundingClientRect()}];
  for(const entry of layers){if(pages.length>=3)break;if(clip&&intersection(entry.rect,clip))pages.push({page:entry.page,...visibleText(entry.layer,clip)});}
  const primary=pages.find(item=>item.page===pageNumber)||pages[0]||{page:pageNumber,excerpt:'',highlights:''};
  discussionContext=Object.freeze({kind:lessonReader?'lesson':'library',id,title:el('learningDocumentReaderTitle')?.textContent||'',...primary,visible_pages:pages,scope:'visible_viewport',viewport_key:[el('learningDocumentStage').scrollTop,el('learningDocumentStage').scrollLeft,clip?.width||0,clip?.height||0].map(Math.round).join(':'),...(scope||{})});return discussionContext;
}
function bindDiscussion(){
  const header=el('learningDocumentReader')?.querySelector('.learning-document-reader-header-actions');if(!header)return;
  const button=document.createElement('button');button.type='button';button.className='button';button.textContent='Companion';button.id='learningDocumentCompanion';header.append(button);
  button.onclick=()=>{if(!offerDiscussion())status('Tunggu PDF selesai dibuka.','warning');};
  window.addEventListener('acms:session-change',()=>{if(readerOwner!==window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id){discussionContext=null;discussionOwner='';discussionDocument=null;if(pdfDoc)close();}});
  window.addEventListener('arbor:companion-context-change',event=>{if(pdfDoc&&(!event.detail?.allowed||event.detail.owner!==readerOwner))close();});
}
let libraryContentBytes=0;
let offlineUiSerial=0;
let libraryWarmSerial=0;
let libraryWarmHeartbeatTimer=0;
let libraryReadAheadTimer=0;
let pageRenderCache=new Map();
let pageRenderCachePixels=0;
let pageRenderCacheBytes=0;
let pagePreRenderTimer=0;
let pagePreRenderSerial=0;
let pagePreRenderTask=null;
let libraryShell=false;
let shellBackground=[];
let shellBodyOverflow='';
let searchSerial=0;
let searchHighlight=null;
let searchTextCache=new Map();
let searchScanCount=0;
let libraryFirstPageVisible=false;
let libraryFirstPageVisibleAt=0;
let continuousDoc=null;
let continuousPages=[];
let continuousFrame=0;
let continuousWanted=new Set();
let continuousScaleKey="";
let continuousViewportSize=null;
let continuousCancelled=0;

function continuousMode(){return flowMode==="vertical"&&Boolean(pdfDoc);}

function releaseContinuousPage(shell){
  shell._textTask?.cancel?.();shell._textTask=null;
  for(const node of [...shell.children]){
    if(node.id==="learningDocumentCanvas"||node.id==="learningDocumentTextLayer")continue;
    if(node.tagName==="CANVAS"){node.width=1;node.height=1;}
    node.remove();
  }
  delete shell.dataset.painted;
}

function clearContinuousPages(){
  cancelAnimationFrame(continuousFrame);continuousFrame=0;
  const stage=el("learningDocumentStage");
  for(const id of ["learningDocumentCanvas","learningDocumentTextLayer"]){
    const node=el(id);if(node&&stage)stage.appendChild(node);
  }
  for(const shell of continuousPages){releaseContinuousPage(shell);shell.remove();}
  continuousPages=[];continuousWanted.clear();continuousDoc=null;continuousScaleKey="";continuousViewportSize=null;
  if(stage)delete stage.dataset.continuous;
}

function resizeContinuousShell(shell){
  const base=shell._base||{width:600,height:800};
  const scale=computeCssScale({getViewport:()=>base});
  shell.style.width=Math.ceil(base.width*scale)+"px";
  shell.style.height=Math.ceil(base.height*scale)+"px";
}

function ensureContinuousPages(){
  const stage=el("learningDocumentStage");
  if(!continuousMode()||!stage){if(continuousPages.length)clearContinuousPages();return;}
  if(continuousDoc!==pdfDoc){
    clearContinuousPages();continuousDoc=pdfDoc;
    const fragment=document.createDocumentFragment();
    for(let i=1;i<=pdfDoc.numPages;i++){
      const shell=document.createElement("section");
      shell.className="learning-document-page-shell";shell.dataset.readerPage=String(i);
      shell.setAttribute("aria-label","Halaman "+i);shell.setAttribute("aria-busy","true");
      resizeContinuousShell(shell);continuousPages.push(shell);fragment.appendChild(shell);
    }
    stage.appendChild(fragment);stage.dataset.continuous="true";
  }
  const size=stageInnerSize(),key=[size.width,size.height,fitMode,zoom].join(":");
  if(key!==continuousScaleKey){
    // Keep the reading point in page coordinates while every placeholder changes size.
    const anchor=continuousScaleKey?snapshotStageAnchor(continuousViewportSize):null;
    continuousScaleKey=key;
    continuousViewportSize={width:stage.clientWidth,height:stage.clientHeight,paddingTop:parseFloat(getComputedStyle(stage).paddingTop)||0};
    clearPageRenderCache();
    for(const shell of continuousPages){releaseContinuousPage(shell);resizeContinuousShell(shell);}
    restoreStageAnchor(anchor);
  }
}

function activateContinuousPage(target){
  ensureContinuousPages();
  const shell=continuousPages[target-1];if(!shell)return;
  const oldCanvas=el("learningDocumentCanvas"),oldLayer=el("learningDocumentTextLayer");
  if(oldCanvas?.parentElement!==shell){
    const oldShell=oldCanvas?.parentElement;
    oldCanvas?.removeAttribute("id");oldLayer?.removeAttribute("id");
    let canvas=shell.querySelector("canvas");
    if(!canvas){canvas=document.createElement("canvas");canvas.hidden=true;shell.appendChild(canvas);}
    canvas.id="learningDocumentCanvas";
    let layer=shell.querySelector(".av-pdf-text-layer");
    if(!layer){layer=document.createElement("div");layer.className="av-pdf-text-layer";layer.hidden=true;shell.appendChild(layer);}
    shell._textTask?.cancel?.();shell._textTask=null;
    layer.id="learningDocumentTextLayer";
    if(oldCanvas?.parentElement===el("learningDocumentStage")){oldCanvas.remove();oldLayer?.remove();}
    else if(oldShell?.dataset.readerPage&&!continuousWanted.has(Number(oldShell.dataset.readerPage)))releaseContinuousPage(oldShell);
  }
}

function continuousCanvasBytes(){
  return continuousPages.reduce((sum,shell)=>sum+[...shell.querySelectorAll("canvas")].reduce((n,canvas)=>n+canvas.width*canvas.height*4,0),0);
}

function continuousWindow(){
  const stage=el("learningDocumentStage");if(!stage||!continuousPages.length)return [];
  const top=stage.scrollTop,bottom=top+stage.clientHeight;
  let low=0,high=continuousPages.length-1;
  while(low<high){const mid=Math.floor((low+high)/2),s=continuousPages[mid];if(s.offsetTop+s.offsetHeight<top)low=mid+1;else high=mid;}
  let dominant=low,best=-1,distance=Infinity;
  const visible=[];
  for(let i=low;i<Math.min(continuousPages.length,low+7);i++){
    const s=continuousPages[i],area=Math.max(0,Math.min(bottom,s.offsetTop+s.offsetHeight)-Math.max(top,s.offsetTop));
    const centerDistance=Math.abs(s.offsetTop+s.offsetHeight/2-(top+bottom)/2);
    if(area>0)visible.push(i+1);
    if(area>best||area===best&&centerDistance<distance){dominant=i;best=area;distance=centerDistance;}
    if(s.offsetTop>bottom)break;
  }
  return [...new Set([dominant+1,...visible,...[low,low+visible.length+1].filter(n=>n>=1&&n<=continuousPages.length)])].slice(0,7);
}

function requestContinuousViewport(){
  if(continuousFrame||!continuousMode())return;
  continuousFrame=requestAnimationFrame(()=>{
    continuousFrame=0;
    if(!continuousMode()||libraryOpening||fullscreenRestoring)return;
    ensureContinuousPages();
    const targets=continuousWindow(),active=targets[0];if(!active)return;
    continuousWanted=new Set(targets);
    for(const shell of continuousPages){
      if(!continuousWanted.has(Number(shell.dataset.readerPage)))releaseContinuousPage(shell);
    }
    if(active!==pageNumber){
      continuousCancelled+=renderTask?1:0;
      void render(active,{preserveScroll:true}).catch(()=>status("Halaman belum selesai diproses. Coba render lagi.","error"));
    }else scheduleInitialPagePreRender(active);
  });
}

async function paintContinuousNeighbor(entry,doc,token){
  const shell=continuousPages[entry.pageNumber-1];
  if(!shell||doc!==pdfDoc||token!==pagePreRenderSerial||!continuousWanted.has(entry.pageNumber)||entry.pageNumber===pageNumber)return;
  if(shell.dataset.painted===entry.key)return;
  releaseContinuousPage(shell);
  const canvas=document.createElement("canvas");
  canvas.width=entry.pixelWidth;canvas.height=entry.pixelHeight;
  canvas.style.width=entry.cssWidth+"px";canvas.style.height=entry.cssHeight+"px";
  canvas.getContext("2d",{alpha:false}).drawImage(entry.bitmap||entry.canvas,0,0);
  shell.style.width=entry.cssWidth+"px";shell.style.height=entry.cssHeight+"px";
  shell.appendChild(canvas);shell.dataset.painted=entry.key;shell.setAttribute("aria-busy","false");
  const module=await pdfjs();
  if(!module.TextLayer||doc!==pdfDoc||token!==pagePreRenderSerial||!continuousWanted.has(entry.pageNumber))return;
  const page=await doc.getPage(entry.pageNumber);
  if(doc!==pdfDoc||token!==pagePreRenderSerial||!continuousWanted.has(entry.pageNumber))return;
  const layer=document.createElement("div");layer.className="av-pdf-text-layer";shell.appendChild(layer);
  const viewport=page.getViewport({scale:computeCssScale(page)});
  layer.style.setProperty("--total-scale-factor",String(viewport.scale));layer.style.setProperty("--scale-factor",String(viewport.scale));
  shell._textTask=new module.TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport});
  try{await shell._textTask.render();}catch{}finally{shell._textTask=null;}
  if(doc===pdfDoc)void window.ArborPdfHighlights?.renderLayer(layer,{bookId:libraryCurrentBookId,page:entry.pageNumber,fingerprint:doc.fingerprints?.[0]});
}

const LIBRARY_DIAGNOSTIC_VERSION="pdf-reader-reliability-039a";
const LIBRARY_DIAGNOSTIC_STAGES=new Set(["pdfjs_module","content_info","document_parse","page_get","page_render","canvas_paint","ready"]);
const LIBRARY_FAILURE_MATRIX_VERSION="pdf-reader-failure-matrix-039d";
const LIBRARY_DIAGNOSTIC_ERROR_CODES=new Set([
  "LIBRARY_BOOK_NOT_FOUND","LIBRARY_BRIDGE_UNAVAILABLE","LIBRARY_CONTENT_INVALID","LIBRARY_CONTENT_TIMEOUT","LIBRARY_CONTENT_UNAVAILABLE",
  "LIBRARY_DATA_API_UNAVAILABLE","LIBRARY_DOCUMENT_PARSE_TIMEOUT","LIBRARY_FIRST_PAGE_TIMEOUT","LIBRARY_FORBIDDEN",
  "LIBRARY_FULL_BUFFER_FORBIDDEN","LIBRARY_FULL_BUFFER_UNAVAILABLE","LIBRARY_INFO_TIMEOUT","LIBRARY_LOAD_CANCELLED","LIBRARY_LOAD_TIMEOUT",
  "LIBRARY_OFFLINE_PARSE_TIMEOUT","LIBRARY_OFFLINE_STATUS_TIMEOUT","LIBRARY_OFFLINE_OPEN_TIMEOUT","LIBRARY_FULL_BUFFER_TIMEOUT","LIBRARY_RANGE_INVALID","LIBRARY_RANGE_UNAVAILABLE","LIBRARY_RECOVERY_CANCELLED","LIBRARY_RECOVERY_RETRY",
  "LIBRARY_SOURCE_INVALID","LIBRARY_SOURCE_NOT_PUBLIC","LIBRARY_SOURCE_SIZE_UNKNOWN","LIBRARY_SOURCE_TOO_LARGE","LIBRARY_SOURCE_TYPE_INVALID",
  "LIBRARY_SOURCE_UNAVAILABLE","LIBRARY_SOURCE_UPSTREAM_FAILED","LIBRARY_STORE_UNAVAILABLE","LIBRARY_STREAM_RETRY_EXHAUSTED",
  "OFFLINE_BOOK_INVALID","OFFLINE_BRIDGE_UNAVAILABLE","OFFLINE_DOWNLOAD_FAILED","OFFLINE_FILE_INVALID","OFFLINE_RANGE_INVALID",
  "OFFLINE_RANGE_TIMEOUT","OFFLINE_RANGE_UNAVAILABLE","OFFLINE_SIZE_INVALID","OFFLINE_STORAGE_INSUFFICIENT","OFFLINE_STORAGE_UNSUPPORTED",
  "OFFLINE_USER_UNAVAILABLE","PDFJS_INVALID_MODULE","PDFJS_LOAD_TIMEOUT","PDFJS_RETRY_TIMEOUT","PDF_BYTES_EMPTY",
  "PDFJS_ASSET_MISSING","PDFJS_ASSET_MIME","PDFJS_MODULE_FETCH_FAILED","PDFJS_VERSION_MISMATCH","PDFJS_WORKER_FAILED",
  "PDFJS_RUNTIME_TIMEOUT","PDFJS_CACHE_MISMATCH","PDFJS_WORKER_TIMEOUT",
  "CANVAS_PAINT_UNAVAILABLE","LIBRARY_IMAGE_DECODE_FAILED","SYNTHETIC_RENDER_FAILURE","SYNTHETIC_RANGE_FAILURE"
]);
const LIBRARY_DIAGNOSTIC_ERROR_NAMES=new Set(["ERROR","TYPEERROR","RANGEERROR","ABORTERROR","RENDERINGCANCELLEDEXCEPTION","INVALIDPDFEXCEPTION","MISSINGPDFEXCEPTION","UNEXPECTEDRESPONSEEXCEPTION","UNKNOWNERROREXCEPTION","PASSWORDEXCEPTION"]);
let libraryDiagnostic=null;
let libraryFailureMatrix=null;
let libraryRecoveryDecisionResolver=null;

function cleanLibraryDiagnosticToken(value,fallback=""){
  const token=String(value||"").toUpperCase().replace(/[^A-Z0-9_.-]+/g,"_").slice(0,80);
  return token||fallback;
}

function libraryDiagnosticElapsed(){
  if(!libraryDiagnostic)return 0;
  if(libraryDiagnostic.result!=="pending")return Number(libraryDiagnostic.elapsedMs)||0;
  return Math.max(0,Math.round(performance.now()-libraryDiagnostic.startedAt));
}

function startLibraryDiagnostic(){
  coverCleanupState='idle';
  libraryDiagnostic={
    version:LIBRARY_DIAGNOSTIC_VERSION,
    stage:"pdfjs_module",
    result:"pending",
    startedAt:performance.now(),
    elapsedMs:0,
    totalBytes:0,
    page:1,
    errorCode:"",
    errorName:"",
    bytesReceived:0,
    httpStatus:0,
    sourceProvider:"unknown",
    offlineState:"unknown",
    errorMessage:"",
    errorStack:""
  };
}

function noteLibraryDiagnostic(stage,{totalBytes=null,page=null}={}){
  if(!libraryDiagnostic||libraryDiagnostic.result!=="pending"||!LIBRARY_DIAGNOSTIC_STAGES.has(stage))return;
  libraryDiagnostic.stage=stage;
  libraryDiagnostic.elapsedMs=libraryDiagnosticElapsed();
  const bytes=Number(totalBytes);
  if(Number.isSafeInteger(bytes)&&bytes>0)libraryDiagnostic.totalBytes=bytes;
  const pageNo=Number(page);
  if(Number.isSafeInteger(pageNo)&&pageNo>0)libraryDiagnostic.page=pageNo;
}

function updateLibraryDiagnosticTotalBytes(value){
  if(!libraryDiagnostic||libraryDiagnostic.result!=="pending")return;
  const bytes=Number(value);
  if(Number.isSafeInteger(bytes)&&bytes>0)libraryDiagnostic.totalBytes=bytes;
  libraryDiagnostic.elapsedMs=libraryDiagnosticElapsed();
}

function libraryDiagnosticResultForError(error){
  const code=cleanLibraryDiagnosticToken(error?.code);
  const name=cleanLibraryDiagnosticToken(error?.name);
  if(code==="LIBRARY_LOAD_CANCELLED"||name==="ABORTERROR"||name==="RENDERINGCANCELLEDEXCEPTION")return "cancelled";
  if(code.includes("TIMEOUT"))return "timeout";
  return "error";
}

function finishLibraryDiagnostic(result,error=null,stage=null){
  if(!libraryDiagnostic||libraryDiagnostic.result!=="pending")return;
  if(stage&&LIBRARY_DIAGNOSTIC_STAGES.has(stage))noteLibraryDiagnostic(stage);
  libraryDiagnostic.elapsedMs=libraryDiagnosticElapsed();
  libraryDiagnostic.result=["success","timeout","cancelled","error"].includes(result)?result:"error";
  const code=cleanLibraryDiagnosticToken(error?.code),name=cleanLibraryDiagnosticToken(error?.name);
  libraryDiagnostic.errorCode=error?(LIBRARY_DIAGNOSTIC_ERROR_CODES.has(code)?code:"UNCLASSIFIED_ERROR"):"";
  libraryDiagnostic.errorName=error?(LIBRARY_DIAGNOSTIC_ERROR_NAMES.has(name)?name:"ERROR"):"";
  const statusCode=Number(error?.status);
  if(Number.isInteger(statusCode)&&statusCode>=100&&statusCode<=599)libraryDiagnostic.httpStatus=statusCode;
  libraryDiagnostic.errorMessage=safeLibraryErrorMessage(error);
  libraryDiagnostic.errorStack=safeLibraryErrorStack(error);
  finishLibraryFailureMatrix(libraryDiagnostic.result,error,libraryDiagnostic.stage);
}

function safeLibraryErrorMessage(error){
  if(!error)return "";
  const message=String(error.message||"");
  const known=[
    ["Failed to fetch dynamically imported module","Dynamic module fetch failed"],
    ["Importing a module script failed","Dynamic module fetch failed"],
    ["Failed to fetch","Network fetch failed"],
    ["Setting up fake worker failed","PDF worker initialization failed"],
    ["The API version","PDF API and worker versions differ"],
    ["Invalid PDF structure","Invalid PDF structure"],
    ["Missing PDF","PDF response unavailable"]
  ];
  for(const [prefix,safe] of known)if(message.startsWith(prefix))return safe;
  const code=cleanLibraryDiagnosticToken(error.code);
  return LIBRARY_DIAGNOSTIC_ERROR_CODES.has(code)?code:"Error details withheld";
}

function safeLibraryErrorStack(error){
  // Retain only application asset frame locations; arbitrary exception text can contain PDF content.
  return String(error?.stack||"").split("\n").slice(1,12).map(line=>{
    const match=line.match(/\/assets\/(arbor-document-reader\.js|arbor-library-offline\.js|vendor\/pdfjs\/pdf(?:\.worker)?\.min\.mjs)(?:\?[^\s)]*)?:(\d+):(\d+)/);
    return match?match[1]+":"+match[2]+":"+match[3]:"";
  }).filter(Boolean).slice(0,6).join("\n");
}

function libraryDiagnosticSnapshot(){
  if(!libraryDiagnostic)return null;
  return Object.freeze({
    version:libraryDiagnostic.version,
    stage:libraryDiagnostic.stage,
    result:libraryDiagnostic.result,
    elapsedMs:libraryDiagnosticElapsed(),
    totalBytes:Number(libraryDiagnostic.totalBytes)||0,
    page:Number(libraryDiagnostic.page)||1,
    errorCode:libraryDiagnostic.errorCode,
    errorName:libraryDiagnostic.errorName,
    buildId:VERSION,
    pdfjsVersion:PDFJS_VERSION,
    runtimeRevision:PDFJS_RUNTIME_REVISION,
    workerInitialization:pdfjsWorkerState,
    runtimeBuild:RUNTIME_BUILD,
    runtimeRecovery:Object.freeze({...runtimeRecovery,coverCleanup:coverCleanupState}),
    failureCategory:libraryDiagnostic.result==='success'?'':libraryFailureCategory(libraryDiagnostic.errorCode,libraryDiagnostic.errorName,libraryDiagnostic.httpStatus,libraryDiagnostic.stage),
    bytesReceived:libraryDiagnostic.bytesReceived,
    httpStatus:libraryDiagnostic.httpStatus,
    sourceProvider:libraryDiagnostic.sourceProvider,
    offlineState:libraryDiagnostic.offlineState,
    errorMessage:libraryDiagnostic.errorMessage,
    errorStack:libraryDiagnostic.errorStack
  });
}

function libraryFailureCategory(code,name,status,stage){
  if(/CANCELLED/.test(code)||name==='ABORTERROR')return 'USER_CANCELLED';
  if([401,403].includes(status)||/FORBIDDEN|USER_UNAVAILABLE/.test(code))return 'AUTHENTICATION_FAILURE';
  if(/CACHE_MISMATCH/.test(code))return 'CACHE_MISMATCH';
  if(/VERSION_MISMATCH/.test(code))return 'WORKER_VERSION_MISMATCH';
  if(/WORKER/.test(code))return 'WORKER_INITIALIZATION_FAILURE';
  if(/OFFLINE/.test(code))return 'OFFLINE_STORAGE_FAILURE';
  if(/INVALIDPDF|MISSINGPDF/.test(name)||/SOURCE_TYPE_INVALID|CONTENT_INVALID|FILE_INVALID|PDF_BYTES/.test(code))return 'INVALID_PDF_RESPONSE';
  if(['page_get','page_render','canvas_paint'].includes(stage))return 'RENDERING_FAILURE';
  if(status>=500||/FETCH|NETWORK|TIMEOUT|UNAVAILABLE|UPSTREAM/.test(code))return 'NETWORK_FAILURE';
  return code?'DOCUMENT_FAILURE':'';
}

function startLibraryFailureMatrix(){
  libraryFailureMatrix={
    version:LIBRARY_FAILURE_MATRIX_VERSION,
    startedAt:performance.now(),
    result:"pending",
    failureClass:"",
    totalBytes:0,
    streamAttempts:0,
    streamRetries:0,
    streamFailures:[],
    fullBufferEligible:null,
    fullBufferConsentShown:false,
    fullBufferAttempted:false,
    fullBufferDecision:"",
    stageMarksMs:{}
  };
}

function noteLibraryFailureMatrixMark(name){
  if(!libraryFailureMatrix||libraryFailureMatrix.result!=="pending")return;
  const key=String(name||"");
  if(!/^[a-z][a-zA-Z0-9]{1,40}$/.test(key)||libraryFailureMatrix.stageMarksMs[key]!==undefined)return;
  libraryFailureMatrix.stageMarksMs[key]=Math.max(0,Math.round(performance.now()-libraryFailureMatrix.startedAt));
}

function updateLibraryFailureMatrix(patch={}){
  if(!libraryFailureMatrix||libraryFailureMatrix.result!=="pending"||!patch||typeof patch!=="object")return;
  if(Number.isSafeInteger(Number(patch.totalBytes))&&Number(patch.totalBytes)>0)libraryFailureMatrix.totalBytes=Number(patch.totalBytes);
  for(const key of ["streamAttempts","streamRetries"]){
    if(Number.isSafeInteger(Number(patch[key]))&&Number(patch[key])>=0)libraryFailureMatrix[key]=Number(patch[key]);
  }
  for(const key of ["fullBufferEligible","fullBufferConsentShown","fullBufferAttempted"]){
    if(typeof patch[key]==="boolean"||patch[key]===null)libraryFailureMatrix[key]=patch[key];
  }
  if(patch.fullBufferDecision!==undefined)libraryFailureMatrix.fullBufferDecision=cleanLibraryDiagnosticToken(patch.fullBufferDecision);
}

function libraryFailureClassFor(error,stage=""){
  const code=cleanLibraryDiagnosticToken(error?.code);
  const at=cleanLibraryDiagnosticToken(stage);
  if(code==="LIBRARY_LOAD_CANCELLED"||code.startsWith("LIBRARY_RECOVERY_")||cleanLibraryDiagnosticToken(error?.name)==="ABORTERROR")return "USER_CANCELLED";
  if(["LIBRARY_SOURCE_UNAVAILABLE","LIBRARY_SOURCE_NOT_PUBLIC","LIBRARY_SOURCE_TYPE_INVALID","LIBRARY_SOURCE_TOO_LARGE","LIBRARY_BOOK_NOT_FOUND"].includes(code))return "SOURCE_FAILURE";
  if(["LIBRARY_RANGE_INVALID","LIBRARY_RANGE_UNAVAILABLE","OFFLINE_RANGE_INVALID","OFFLINE_RANGE_UNAVAILABLE"].includes(code))return "RANGE_FAILURE";
  if(["LIBRARY_DOCUMENT_PARSE_TIMEOUT","LIBRARY_OFFLINE_PARSE_TIMEOUT"].includes(code))return "DOCUMENT_PARSE_FAILURE";
  if(code==="LIBRARY_FIRST_PAGE_TIMEOUT"||code==="LIBRARY_LOAD_TIMEOUT")return "TIMEOUT_POLICY_FAILURE";
  if(at==="PAGE_GET")return "PAGE_GET_FAILURE";
  if(at==="PAGE_RENDER")return "PAGE_RENDER_FAILURE";
  if(at==="CANVAS_PAINT")return "CANVAS_PAINT_FAILURE";
  return "INCONCLUSIVE";
}

function finishLibraryFailureMatrix(result,error=null,stage=""){
  if(!libraryFailureMatrix||libraryFailureMatrix.result!=="pending")return;
  if(libraryFailureMatrix.stageMarksMs.completed===undefined){
    libraryFailureMatrix.stageMarksMs.completed=Math.max(0,Math.round(performance.now()-libraryFailureMatrix.startedAt));
  }
  libraryFailureMatrix.result=["success","timeout","cancelled","error"].includes(result)?result:"error";
  libraryFailureMatrix.failureClass=result==="success"?"":libraryFailureClassFor(error,stage);
}

function libraryFailureMatrixSnapshot(){
  if(!libraryFailureMatrix)return null;
  const elapsed=libraryFailureMatrix.result==="pending"
    ?Math.max(0,Math.round(performance.now()-libraryFailureMatrix.startedAt))
    :Math.max(0,Number(libraryFailureMatrix.stageMarksMs.completed)||0);
  return Object.freeze({
    version:libraryFailureMatrix.version,
    result:libraryFailureMatrix.result,
    failureClass:libraryFailureMatrix.failureClass,
    elapsedMs:elapsed,
    totalBytes:Number(libraryFailureMatrix.totalBytes)||0,
    streamAttempts:Number(libraryFailureMatrix.streamAttempts)||0,
    streamRetries:Number(libraryFailureMatrix.streamRetries)||0,
    streamFailures:Object.freeze(libraryFailureMatrix.streamFailures.map(entry=>Object.freeze({...entry}))),
    fullBufferEligible:libraryFailureMatrix.fullBufferEligible,
    fullBufferConsentShown:Boolean(libraryFailureMatrix.fullBufferConsentShown),
    fullBufferAttempted:Boolean(libraryFailureMatrix.fullBufferAttempted),
    fullBufferDecision:libraryFailureMatrix.fullBufferDecision,
    stageMarksMs:Object.freeze({...libraryFailureMatrix.stageMarksMs})
  });
}

function libraryDiagnosticShareCode(){
  const snapshot=libraryDiagnosticSnapshot();
  if(!snapshot)return "";
  const safe=(value,fallback="NONE")=>cleanLibraryDiagnosticToken(value,fallback);
  return [
    "AVPDF039C",
    "reader="+safe(VERSION),
    "diag="+safe(snapshot.version),
    "stage="+safe(snapshot.stage),
    "result="+safe(snapshot.result),
    "elapsed_ms="+Math.max(0,Math.round(Number(snapshot.elapsedMs)||0)),
    "bytes="+Math.max(0,Math.round(Number(snapshot.totalBytes)||0)),
    "page="+Math.max(1,Math.round(Number(snapshot.page)||1)),
    "code="+safe(snapshot.errorCode),
    "name="+safe(snapshot.errorName),
    "pdfjs="+PDFJS_VERSION,
    "runtime="+safe(PDFJS_RUNTIME_REVISION),
    "build="+safe(snapshot.runtimeBuild),
    "category="+safe(snapshot.failureCategory),
    "cache="+safe(snapshot.runtimeRecovery.cache),
    "asset_failure="+safe(snapshot.runtimeRecovery.assetFailure),
    "cover_cleanup="+safe(snapshot.runtimeRecovery.coverCleanup),
    "worker="+safe(snapshot.workerInitialization),
    "received="+snapshot.bytesReceived,
    "http="+snapshot.httpStatus,
    "provider="+safe(snapshot.sourceProvider),
    "offline="+safe(snapshot.offlineState),
    "message="+safe(snapshot.errorMessage),
    "stack="+safe(snapshot.errorStack)
  ].join("|");
}

function updateLibraryDiagnosticShareUi(state=""){
  const codeNode=el("learningDocumentDiagnosticCode");
  const copyButton=el("learningDocumentCopyDiagnostic");
  const shareable=state==="error"&&libraryDiagnostic&&libraryDiagnostic.result!=="pending"&&libraryDiagnostic.result!=="success";
  const code=shareable?libraryDiagnosticShareCode():"";
  if(codeNode){
    codeNode.textContent=code;
    codeNode.hidden=!code;
  }
  if(copyButton)copyButton.hidden=!code;
}

function formatLibraryBytes(value){
  const bytes=Math.max(0,Number(value)||0);
  if(!bytes)return "ukuran belum diketahui";
  return (bytes/(1024*1024)).toLocaleString("id-ID",{maximumFractionDigits:1})+" MiB";
}

function settleLibraryRecoveryDecision(choice){
  const resolver=libraryRecoveryDecisionResolver;
  libraryRecoveryDecisionResolver=null;
  if(resolver)resolver(String(choice||"back"));
}

function libraryFullBufferEligible({totalBytes=0,fullBufferAllowed=false}={}){
  return fullBufferAllowed===true&&Number.isSafeInteger(totalBytes)&&totalBytes>0&&totalBytes<=MAX_LOCAL_BYTES;
}

function requestLibraryRecoveryDecision({totalBytes=0,fullBufferAllowed=false}={}){
  fullBufferAllowed=libraryFullBufferEligible({totalBytes,fullBufferAllowed});
  settleLibraryRecoveryDecision("back");
  const title=el("learningDocumentRecoveryTitle"),message=el("learningDocumentRecoveryMessage"),full=el("learningDocumentRecoveryFull");
  const oversized=Number(totalBytes)>MAX_LOCAL_BYTES;
  if(title)title.textContent=fullBufferAllowed?"Streaming buku belum berhasil":oversized?"Buku terlalu besar untuk pemulihan penuh":"Pemulihan penuh belum tersedia";
  if(message)message.textContent=fullBufferAllowed
    ?`Arbor Vitae dapat mencoba memuat seluruh file (${formatLibraryBytes(totalBytes)}) ke memori perangkat. Penggunaan RAM dapat lebih besar dari ukuran PDF. Lanjutkan hanya jika perangkat Anda cukup kuat.`
    :oversized?`Streaming belum berhasil. PDF berukuran ${formatLibraryBytes(totalBytes)} dan melewati batas aman pemulihan file penuh. Arbor Vitae tidak akan memaksa seluruh file masuk ke memori perangkat.`
    :"Streaming belum berhasil. Ukuran atau kelayakan file untuk pemulihan penuh belum dapat dipastikan. Coba streaming lagi atau kembali ke perpustakaan.";
  if(full)full.hidden=!fullBufferAllowed;
  setLoadingState("recovery");
  updateLibraryFailureMatrix({totalBytes:Number(totalBytes)||0,fullBufferEligible:Boolean(fullBufferAllowed),fullBufferConsentShown:true});
  return new Promise(resolve=>{libraryRecoveryDecisionResolver=resolve;});
}

async function copyLibraryDiagnostic(){
  const code=libraryDiagnosticShareCode();
  if(!code){
    status("Kode diagnosis belum tersedia.","error");
    return false;
  }
  try{
    await navigator.clipboard.writeText(code);
    status("Kode diagnosis disalin.");
    return true;
  }catch{
    status("Penyalinan otomatis ditolak browser. Kode diagnosis tetap tampil.","error");
    return false;
  }
}

function setLoadingState(state){
  syncAutoScroll();
  clearTimeout(loadingHintTimer);
  const node=el("learningDocumentLoadingState"),cat=el("learningDocumentCatLoader"),text=el("learningDocumentLoadingText"),actions=el("learningDocumentLoadingActions"),recovery=el("learningDocumentRecoveryConsent");
  if(!node)return;
  node.hidden=!state;
  if(cat)cat.hidden=state!=="loading"&&state!=="slow";
  if(actions)actions.hidden=state!=="error"&&state!=="slow";
  const retry=el("learningDocumentRetry");
  const renderFailure=["page_get","page_render","canvas_paint"].includes(libraryDiagnostic?.stage);
  if(retry){retry.hidden=state!=="error";retry.textContent=renderFailure?"Coba render lagi":"Coba streaming lagi";}
  const offline=el("learningDocumentFailureOffline");if(offline)offline.hidden=state!=="error"&&state!=="slow";
  if(recovery)recovery.hidden=state!=="recovery";
  updateLibraryDiagnosticShareUi(state);
  if(text){
    text.hidden=state==="recovery";
    text.textContent=state==="error"?(renderFailure?"Dokumen sudah diterima, tetapi halaman belum selesai diproses. Simpan salinan offline atau coba render lagi. Salinan offline tetap memerlukan pemrosesan halaman.":"Streaming buku belum berhasil. Coba streaming lagi atau simpan salinan offline ke penyimpanan perangkat."):state==="slow"?"Halaman pertama masih diproses. Anda dapat menyimpan salinan offline sambil menunggu, atau memilih Kembali untuk membatalkan pembacaan.":"Menyiapkan halaman pertama…";
  }
  if(state==="loading")loadingHintTimer=setTimeout(()=>{
    if(!node.hidden&&cat&&!cat.hidden&&text)text.textContent="Buku cukup besar. Arbor Vitae sedang mengambil bagian yang diperlukan terlebih dahulu.";
  },8000);
}

function clearNativeTextLayer(){
  textLayerSerial++;
  textLayerTask?.cancel?.();textLayerTask=null;
  const layer=el("learningDocumentTextLayer");
  if(layer){layer.replaceChildren();layer.hidden=true;}
}

function positionNativeTextLayer(){
  const layer=el("learningDocumentTextLayer"),canvas=el("learningDocumentCanvas");
  if(!layer||!canvas||canvas.hidden)return;
  layer.style.left=canvas.offsetLeft+"px";
  layer.style.top=canvas.offsetTop+"px";
  layer.style.width=canvas.style.width;
  layer.style.height=canvas.style.height;
}

async function renderNativeTextLayer(pageNo,serial){
  const doc=pdfDoc,layer=el("learningDocumentTextLayer");
  if(!doc||!layer)return;
  const token=++textLayerSerial;
  try{
    const module=await pdfjs(),page=await doc.getPage(pageNo);
    if(serial!==renderSerial||token!==textLayerSerial||doc!==pdfDoc||!module.TextLayer)return;
    const viewport=page.getViewport({scale:computeCssScale(page)});
    layer.style.setProperty("--total-scale-factor",String(viewport.scale));
    layer.style.setProperty("--scale-factor",String(viewport.scale));
    positionNativeTextLayer();layer.hidden=false;
    const task=new module.TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport});
    textLayerTask=task;
    await task.render();
    if(serial!==renderSerial||token!==textLayerSerial||doc!==pdfDoc)return;
    positionNativeTextLayer();
    void window.ArborPdfHighlights?.renderLayer(layer,{bookId:libraryCurrentBookId,page:pageNo,fingerprint:doc.fingerprints?.[0]});
  }catch{
    if(token===textLayerSerial){layer.replaceChildren();layer.hidden=true;}
  }finally{
    if(token===textLayerSerial)textLayerTask=null;
  }
}

function finishLibraryOpening(){
  libraryOpening=false;
  setLoadingState("");
}

function failLibraryOpening(bookId){
  const retry=libraryRetryBook,bytes=libraryContentBytes;
  const retained=["page_get","page_render","canvas_paint"].includes(libraryDiagnostic?.stage)?pdfDoc:null,mode=sourceMode;
  if(retained)pdfDoc=null;
  reset();
  if(retained){pdfDoc=retained;sourceMode=mode;}
  libraryRetryBook=retry;
  libraryCurrentBookId=String(bookId||"").toLowerCase();
  libraryContentBytes=bytes;
  if(!retained)sourceMode="library-loading";
  publishLibraryReaderActivity(false);
  setLoadingState("error");
  el("learningDocumentPlaceholder").hidden=true;
  void refreshOfflineUi(libraryCurrentBookId);
}

async function retryLibraryReader(){
  if(lessonReader)return openLessonPdf(lessonReader.material,lessonReader.read,lessonReader.options);
  const retry=libraryRetryBook,doc=pdfDoc;
  if(!retry)return;
  if(!doc||!["page_get","page_render","canvas_paint"].includes(libraryDiagnostic?.stage))return openLibraryBook(retry.bookId,retry.metadata);
  startLibraryDiagnostic();startLibraryFailureMatrix();
  updateLibraryDiagnosticTotalBytes(libraryContentBytes);updateLibraryFailureMatrix({totalBytes:libraryContentBytes,fullBufferEligible:libraryContentBytes>0&&libraryContentBytes<=MAX_LOCAL_BYTES});
  noteLibraryFailureMatrixMark("documentParseReady");
  libraryOpening=true;libraryFirstPageVisible=false;beginLibraryFirstPageBudget();setLoadingState("loading");
  try{await renderLibraryFirstPage();return pdfDoc===doc&&libraryFirstPageVisible;}
  catch(error){
    if(pdfDoc!==doc)return false;
    finishLibraryDiagnostic(libraryDiagnosticResultForError(error),error);failLibraryOpening(retry.bookId);return false;
  }
}

function beginLibraryFirstPageBudget(){
  clearTimeout(libraryFirstPageSoftTimer);
  const budget=++libraryFirstPageBudgetSerial;
  libraryFirstPageDeadlineAt=performance.now()+LIBRARY_FIRST_PAGE_HARD_MS;
  libraryFirstPageSoftTimer=setTimeout(()=>{
    if(budget!==libraryFirstPageBudgetSerial||!libraryOpening||libraryFirstPageVisible||libraryRecoveryDecisionResolver||libraryDiagnostic?.result!=="pending")return;
    noteLibraryFailureMatrixMark("firstPageSoftThreshold");
    setLoadingState("slow");
  },LIBRARY_FIRST_PAGE_SOFT_MS);
}

function remainingLibraryFirstPageMs(){
  return libraryFirstPageDeadlineAt?Math.max(0,libraryFirstPageDeadlineAt-performance.now()):LIBRARY_FIRST_PAGE_HARD_MS;
}

async function renderLibraryFirstPage(){
  const doc=pdfDoc;
  let timer,waiter;
  const painted=new Promise((resolve,reject)=>{waiter={doc,resolve,reject};});
  libraryFirstPageWaiter=waiter;
  try{
    const completion=Promise.race([painted,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Object.assign(Error("LIBRARY_FIRST_PAGE_TIMEOUT"),{code:"LIBRARY_FIRST_PAGE_TIMEOUT"})),remainingLibraryFirstPageMs());
    })]);
    void render(1).catch(error=>{if(libraryFirstPageWaiter===waiter)waiter.reject(error);});
    await completion;
    if(pdfDoc!==doc||!libraryFirstPageVisible)throw Object.assign(Error("LIBRARY_LOAD_CANCELLED"),{code:"LIBRARY_LOAD_CANCELLED"});
  }finally{
    clearTimeout(timer);
    if(libraryFirstPageWaiter===waiter)libraryFirstPageWaiter=null;
  }
}

function status(text,kind="",specific=false){
  const node=el("learningDocumentStatus");
  if(!node)return;
  node.textContent=libraryShell&&kind==='error'&&!specific?'Buku belum dapat dibuka. Periksa kode diagnostik.':String(text||"");
  if(kind)node.dataset.kind=kind;
  else delete node.dataset.kind;
}

function readPreferences(){
  try{
    const value=JSON.parse(localStorage.getItem(PREF_KEY)||"{}");
    if(FIT_MODES.has(value.fitMode))fitMode=value.fitMode;
    if(FLOW_MODES.has(value.flowMode))flowMode=value.flowMode;
  }catch{}
}

function savePreferences(){
  try{localStorage.setItem(PREF_KEY,JSON.stringify({fitMode,flowMode}));}catch{}
}

function applyPreferenceControls(){
  if(!continuousMode())stopAutoScroll();else syncAutoScroll();
  const fit=el("learningDocumentFitMode");
  const flow=el("learningDocumentFlowMode");
  if(fit)fit.value=fitMode;
  if(flow)flow.value=flowMode;
  const stage=el("learningDocumentStage");
  if(stage){
    stage.dataset.flow=flowMode;
    stage.setAttribute("aria-label","Halaman PDF, mode "+(flowMode==="vertical"?"vertikal":"horizontal"));
  }
}

function drive(url){
  if(!["drive.google.com","docs.google.com"].includes(url.hostname.toLowerCase()))return null;
  const match=url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
  const fileId=match?.[1]||url.searchParams.get("id")||"";
  if(!/^[A-Za-z0-9_-]{10,200}$/.test(fileId))return null;
  return {
    fileId,
    preview:"https://drive.google.com/file/d/"+fileId+"/preview",
    download:"https://drive.google.com/uc?export=download&id="+encodeURIComponent(fileId)
  };
}

function normalizeRemote(value){
  let url;
  try{url=new URL(String(value||"").trim());}catch{return null;}
  if(url.protocol!=="https:"||url.username||url.password)return null;
  const googleDrive=drive(url);
  const likelyPdf=/\.pdf$/i.test(url.pathname)||/(?:^|[?&])(format|type)=pdf(?:&|$)/i.test(url.search);
  return googleDrive
    ? {kind:"drive",fileId:googleDrive.fileId,preview:googleDrive.preview,download:googleDrive.download,url:url.toString(),frameSafe:true}
    : {kind:"direct",preview:url.toString(),download:url.toString(),url:url.toString(),frameSafe:likelyPdf};
}

function runtimeDeadline(promise,ms){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('PDFJS_RUNTIME_TIMEOUT'),{code:'PDFJS_RUNTIME_TIMEOUT'})),ms);})]).finally(()=>clearTimeout(timer));
}
function runtimeMessage(worker,type,ms=500){
  if(!worker)return Promise.resolve(null);
  return new Promise(resolve=>{
    const channel=new MessageChannel();let timer;
    const finish=value=>{clearTimeout(timer);channel.port1.close();channel.port2.close();resolve(value);};
    timer=setTimeout(()=>finish(null),ms);channel.port1.onmessage=event=>finish(event.data);
    try{worker.postMessage({type},[channel.port2]);}catch{finish(null);}
  });
}
function observeRuntime(info){
  if(info?.build!==RUNTIME_BUILD)return;
  runtimeRecovery.assetFailure=['PDF_RUNTIME_NETWORK_FAILURE','PDF_RUNTIME_MIME_MISMATCH','PDF_RUNTIME_CACHE_MISMATCH'].includes(info.asset_failure)?info.asset_failure:'';
  if(info.repaired>0)runtimeRecovery.cache='mismatch_repaired';
}
async function sanitizePdfRuntimeCache(){
  if(!window.caches)return;
  try{
    for(const name of await caches.keys()){
      if(!['arbor-pdf-runtime-5.6.205-054','arbor-pdf-runtime-5.6.205-056','arbor-pdf-runtime-5.6.205-060'].includes(name))continue;
      const cache=await caches.open(name);
      for(const key of await cache.keys()){
        const url=new URL(key.url);if(url.origin!==location.origin||!Object.hasOwn(PDFJS_RUNTIME_PINS,url.pathname))continue;
        const response=await cache.match(key);let valid=false;
        if(response?.ok&&(url.pathname.endsWith('.wasm')?/^application\/wasm\b/i:/(?:java|ecma)script/i).test(response.headers.get('Content-Type')||'')){
          const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await response.arrayBuffer()));
          valid=btoa(String.fromCharCode(...digest))===PDFJS_RUNTIME_PINS[url.pathname];
        }
        if(!valid){await cache.delete(key);runtimeRecovery.cache='mismatch_repaired';}
      }
    }
  }catch{runtimeRecovery.cache='storage_unavailable';}
}
async function activatePdfRuntime(registration){
  const worker=registration?.installing||registration?.waiting;
  if(!worker||worker.state==='activated'||worker.state==='redundant')return;
  await new Promise(resolve=>{
    const check=()=>{if(['activated','redundant'].includes(worker.state)){clearTimeout(timer);worker.removeEventListener('statechange',check);resolve();}};
    const timer=setTimeout(()=>{worker.removeEventListener('statechange',check);resolve();},2000);
    worker.addEventListener('statechange',check);check();
  });
}
function preparePdfRuntime({repair=false}={}){
  if(pdfRuntimeReady&&!repair)return pdfRuntimeReady;
  const pending=(async()=>{
    if(repair){runtimeRecovery.attempts++;await sanitizePdfRuntimeCache();}
    if(!navigator.serviceWorker){runtimeRecovery.serviceWorker='unsupported';return;}
    let registration;
    try{
      registration=await runtimeDeadline(navigator.serviceWorker.register('/service-worker.js',{scope:'/',updateViaCache:'none'}),3000);
      await activatePdfRuntime(registration);
      let info=await runtimeMessage(registration.active,'ARBOR_PDF_RUNTIME_STATUS_056');
      if(info?.build!==RUNTIME_BUILD||repair){
        try{await runtimeDeadline(registration.update(),2000);}catch{}
        await activatePdfRuntime(registration);
        info=await runtimeMessage(registration.active,'ARBOR_PDF_RUNTIME_STATUS_056');
      }
      if(info?.ok&&info.build===RUNTIME_BUILD){
        observeRuntime(info);
        runtimeRecovery.serviceWorker='current';
        runtimeRecovery.cache=info.repaired>0?'mismatch_repaired':'verified';
        if(repair){
          const result=await runtimeMessage(registration.active,'ARBOR_REPAIR_PDF_RUNTIME_056',5000);
          if(!result?.ok)runtimeRecovery.cache='repair_unavailable';
        }
        return;
      }
      runtimeRecovery.serviceWorker='legacy';
    }catch{runtimeRecovery.serviceWorker='unavailable';}
    await sanitizePdfRuntimeCache();
  })();
  pdfRuntimeReady=pending;return pending;
}
function runtimeFailureMessage(error){
  if(error?.code==='PDFJS_VERSION_MISMATCH'||error?.code==='PDFJS_CACHE_MISMATCH')return 'Aset reader tidak cocok setelah pemulihan otomatis. Dokumen offline tetap tersimpan. Coba lagi ketika koneksi tersedia.';
  if(['PDFJS_WORKER_FAILED','PDFJS_WORKER_TIMEOUT'].includes(error?.code))return 'Worker PDF gagal dimulai setelah pemulihan otomatis. Dokumen offline tetap tersimpan. Coba lagi ketika koneksi tersedia; kode diagnostik dapat disampaikan ke administrator.';
  return 'Mesin PDF belum dapat dimuat setelah pemulihan otomatis. Dokumen offline tetap tersimpan. Periksa koneksi lalu coba lagi.';
}
async function pdfjs({retry=false}={}){
  if(retry&&pdfjsRetryPromise)return pdfjsRetryPromise;
  if(!retry&&pdfjsPromise)return pdfjsPromise;
  const cleanup=window.ArborLibraryAutoCover?.whenIdle?.();
  if(cleanup){
    let timer;
    try{coverCleanupState=await Promise.race([Promise.resolve(cleanup).then(()=> 'released',()=> 'failed'),new Promise(resolve=>{timer=setTimeout(()=>resolve('timeout_isolated'),1500);})]);}
    finally{clearTimeout(timer);}
  }
  if(retry&&pdfjsRetryPromise)return pdfjsRetryPromise;
  if(!retry&&pdfjsPromise)return pdfjsPromise;
  await preparePdfRuntime({repair:retry});
  if(retry&&pdfjsRetryPromise)return pdfjsRetryPromise;
  if(!retry&&pdfjsPromise)return pdfjsPromise;
  status("Memuat mesin PDF…","working");
  const generation=pdfjsRuntimeGeneration,suffix=generation?'&worker_retry='+generation:retry?'&retry=1':'';
  const loading=import(PDFJS_MODULE_URL+suffix).then(module=>{
    if(!module?.getDocument)throw Error("PDFJS_INVALID_MODULE");
    if(module.version&&module.version!==PDFJS_VERSION)throw Object.assign(Error("PDFJS_VERSION_MISMATCH"),{code:"PDFJS_VERSION_MISMATCH"});
    module.GlobalWorkerOptions.workerSrc=PDFJS_WORKER_URL+suffix;
    // WASM runs in the PDF worker; the pinned JS decoder remains the fallback.
    return Object.freeze({...module,getDocument:options=>{
      pdfjsWorkerState="initializing";
      const task=module.getDocument({...options,isEvalSupported:false,enableScripting:false,wasmUrl:new URL(PDFJS_DECODER_URL,location.origin).href,useWasm:true});
      const worker=task._worker;
      if(worker?.promise)void worker.promise.then(()=>{pdfjsWorkerState="ready";},()=>{pdfjsWorkerState="failed";});
      void task.promise.then(()=>{
        pdfjsWorkerState="ready";
        void runtimeMessage(navigator.serviceWorker?.controller,'ARBOR_PDF_RUNTIME_STATUS_056').then(observeRuntime);
      },error=>{
        const message=String(error?.message||"");
        if(error?.name==='InvalidPDFException')error.code='LIBRARY_SOURCE_TYPE_INVALID';
        if(error?.name==='MissingPDFException')error.code='LIBRARY_SOURCE_UNAVAILABLE';
        if(message.startsWith("Setting up fake worker failed")||message.startsWith("The API version")){
          pdfjsWorkerState="failed";error.code=message.startsWith("The API version")?"PDFJS_VERSION_MISMATCH":"PDFJS_WORKER_FAILED";
          if(pdfjsPromise===loading)pdfjsPromise=null;
          if(pdfjsRetryPromise===loading)pdfjsRetryPromise=null;
          if(pdfjsRuntimeGeneration===generation)pdfjsRuntimeGeneration++;
          void runtimeMessage(navigator.serviceWorker?.controller,'ARBOR_PDF_RUNTIME_STATUS_056').then(observeRuntime);
        }
      });
      return task;
    }});
  }).catch(async error=>{
    if(pdfjsPromise===loading)pdfjsPromise=null;
    if(pdfjsRetryPromise===loading)pdfjsRetryPromise=null;
    if(pdfjsRuntimeGeneration===generation)pdfjsRuntimeGeneration++;
    if(!error.code){
      try{
        const response=await fetch(PDFJS_MODULE_URL,{method:"HEAD",cache:"no-store",signal:AbortSignal.timeout(2500)});
        error.status=response.status;
        error.code=response.status===404?"PDFJS_ASSET_MISSING":response.ok&&!/(?:java|ecma)script/i.test(response.headers.get("Content-Type")||"")?"PDFJS_ASSET_MIME":"PDFJS_MODULE_FETCH_FAILED";
      }catch{error.code="PDFJS_MODULE_FETCH_FAILED";}
    }
    const info=await runtimeMessage(navigator.serviceWorker?.controller,'ARBOR_PDF_RUNTIME_STATUS_056');observeRuntime(info);
    if(runtimeRecovery.assetFailure==='PDF_RUNTIME_CACHE_MISMATCH'&&error.code==='PDFJS_MODULE_FETCH_FAILED')error.code='PDFJS_CACHE_MISMATCH';
    throw error;
  });
  if(retry)pdfjsRetryPromise=loading;
  pdfjsPromise=loading;
  return loading;
}

async function tess(){
  if(window.Tesseract?.recognize)return window.Tesseract;
  if(tesseractPromise)return tesseractPromise;
  status("Memuat OCR lokal…","working");
  tesseractPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src=TESSERACT_SCRIPT_URL;
    script.async=true;
    script.crossOrigin="anonymous";
    script.referrerPolicy="no-referrer";
    script.onload=()=>window.Tesseract?.recognize?resolve(window.Tesseract):reject(Error("TESSERACT_INVALID_RUNTIME"));
    script.onerror=()=>reject(Error("TESSERACT_LOAD_FAILED"));
    document.head.appendChild(script);
  }).catch(error=>{
    tesseractPromise=null;
    throw error;
  });
  return tesseractPromise;
}

function destroyThumbnails(){
  pageListDoc=null;outlineDoc=null;
  thumbnailObserver?.disconnect?.();
  thumbnailObserver=null;
  const outline=el("learningDocumentOutlineList");
  const pages=el("learningDocumentPageList");
  if(outline)outline.replaceChildren();
  if(pages)pages.replaceChildren();
}

function stopLibraryWarmSession({notifyServer=true}={}){
  const bookId=libraryActiveBookId;
  libraryWarmSerial+=1;
  clearInterval(libraryWarmHeartbeatTimer);libraryWarmHeartbeatTimer=0;
  clearTimeout(libraryReadAheadTimer);libraryReadAheadTimer=0;
  libraryActiveBookId="";libraryContentBytes=0;
  if(notifyServer&&bookId&&readerOwner===window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id){
    const warm=window.ACMS_APP_BRIDGE?.requestLearningLibraryWarm;
    if(typeof warm==="function")void warm(bookId,{action:"stop"}).catch(()=>{});
  }
}

function startLibraryWarmSession(bookId,totalBytes){
  if(!(Number(totalBytes)>LIBRARY_TEMP_BUFFER_MIN_BYTES))return;
  const warm=window.ACMS_APP_BRIDGE?.requestLearningLibraryWarm;
  if(typeof warm!=="function")return;
  libraryActiveBookId=String(bookId||"");libraryContentBytes=Number(totalBytes)||0;
  const token=++libraryWarmSerial;
  const alive=()=>token===libraryWarmSerial&&libraryActiveBookId===bookId&&sourceMode==="library-pdfjs";
  void warm(bookId,{action:"touch"}).catch(()=>{});
  libraryWarmHeartbeatTimer=setInterval(()=>{if(alive())void warm(bookId,{action:"touch"}).catch(()=>{});},LIBRARY_WARM_HEARTBEAT_MS);
  if(Number(totalBytes)<LIBRARY_CLOUDFLARE_WARM_MIN_BYTES)return;
  void (async()=>{
    let offset=0;
    while(alive()){
      if(offlineDownloadActive){await new Promise(resolve=>setTimeout(resolve,900));continue;}
      let payload;
      try{payload=await warm(bookId,{action:"step",offset});}catch{break;}
      if(!alive())break;
      const state=payload?.warm;
      if(!state?.eligible||state.budget_full||state.paused_reason||state.complete)break;
      const next=Number(state.next_offset)||0;
      if(next<=offset)break;
      offset=next;
      await new Promise(resolve=>setTimeout(resolve,900));
    }
  })();
}

function closePageRenderEntry(entry){
  try{entry?.bitmap?.close?.();}catch{}
  if(entry?.canvas){
    try{entry.canvas.width=1;entry.canvas.height=1;}catch{}
  }
}

function clearPageRenderCache(){
  clearTimeout(pagePreRenderTimer);pagePreRenderTimer=0;
  pagePreRenderSerial+=1;
  pagePreRenderTask?.cancel?.();pagePreRenderTask=null;
  for(const entry of pageRenderCache.values())closePageRenderEntry(entry);
  pageRenderCache.clear();
  pageRenderCachePixels=0;
  pageRenderCacheBytes=0;
}

function renderCacheLimit(){
  return continuousMode()?7:PAGE_RENDER_CACHE_TARGET_ENTRIES;
}

function renderCacheByteLimit(){
  const memory=Number(navigator.deviceMemory||0);
  if(isMobileLayout()||memory>0&&memory<=4)return PAGE_RENDER_CACHE_MAX_BYTES_MOBILE;
  return PAGE_RENDER_CACHE_MAX_BYTES_DESKTOP;
}

function bestCachedPageEntry(pageNo){
  return [...pageRenderCache.values()]
    .filter(entry=>Number(entry.pageNumber)===Number(pageNo))
    .sort((a,b)=>{
      const quality=(b.quality==="full"?1:0)-(a.quality==="full"?1:0);
      return quality||Number(b.usedAt||0)-Number(a.usedAt||0);
    })[0]||null;
}

function pageRenderKey(pageNo,cssViewport,dpr){
  return [
    Number(pageNo)||1,
    Math.round(cssViewport.width),
    Math.round(cssViewport.height),
    Math.round(Number(dpr||1)*1000),
    effectiveFitMode(),
    Math.round(zoom*1000)
  ].join(":");
}

function prunePageRenderCache(centerPage){
  if(continuousMode()){
    for(const [key,entry] of pageRenderCache){
      if(continuousWanted.has(Number(entry.pageNumber))||Number(entry.pageNumber)===Number(centerPage))continue;
      pageRenderCache.delete(key);pageRenderCachePixels-=entry.pixels;pageRenderCacheBytes-=entry.bytes;closePageRenderEntry(entry);
    }
  }
  const maxEntries=renderCacheLimit();
  const entries=[...pageRenderCache.entries()];
  entries.sort((a,b)=>{
    const da=Math.abs(Number(a[1]?.pageNumber||0)-centerPage),db=Math.abs(Number(b[1]?.pageNumber||0)-centerPage);
    if(da!==db)return db-da;
    return Number(a[1]?.usedAt||0)-Number(b[1]?.usedAt||0);
  });
  while((pageRenderCache.size>maxEntries||pageRenderCacheBytes+continuousCanvasBytes()>renderCacheByteLimit())&&entries.length){
    const [key,entry]=entries.shift();
    if(!pageRenderCache.has(key))continue;
    pageRenderCache.delete(key);
    pageRenderCachePixels=Math.max(0,pageRenderCachePixels-Number(entry?.pixels||0));
    pageRenderCacheBytes=Math.max(0,pageRenderCacheBytes-Number(entry?.bytes||0));
    closePageRenderEntry(entry);
  }
}

async function buildPageRenderEntry(pageNo,{background=false,token=0,preview=false,serial=renderSerial}={}){
  const doc=pdfDoc;
  if(!doc)return null;
  const diagnoseFirstPage=!background&&Number(pageNo)===1&&libraryOpening&&(sourceMode==="library-pdfjs"||sourceMode==="library-offline");
  if(diagnoseFirstPage){noteLibraryDiagnostic("page_get",{page:1});noteLibraryFailureMatrixMark("pageGetStarted");}
  const page=await doc.getPage(pageNo);
  if(pdfDoc!==doc||(background?token!==pagePreRenderSerial:serial!==renderSerial))return null;
  ensureContinuousPages();
  if(background&&token!==pagePreRenderSerial)return null;
  if(continuousMode()&&continuousPages[pageNo-1]){
    continuousPages[pageNo-1]._base=page.getViewport({scale:1});
    resizeContinuousShell(continuousPages[pageNo-1]);
  }
  if(diagnoseFirstPage){noteLibraryFailureMatrixMark("pageGetReady");noteLibraryDiagnostic("page_render",{page:1});noteLibraryFailureMatrixMark("pageRenderStarted");}
  if(pdfDoc!==doc||!background&&serial!==renderSerial)return null;
  const cssScale=computeCssScale(page);
  const cssViewport=page.getViewport({scale:cssScale});
  const fullDpr=renderDpr(cssViewport);
  const dpr=preview?Math.min(1,fullDpr):fullDpr;
  if(preview){
    const reusable=bestCachedPageEntry(pageNo);
    if(reusable?.quality==="full")return reusable;
  }
  const renderViewport=page.getViewport({scale:cssScale*dpr});
  const key=pageRenderKey(pageNo,cssViewport,dpr);
  const cached=pageRenderCache.get(key);
  if(cached){
    cached.usedAt=performance.now();
    return cached;
  }
  if(background&&(token!==pagePreRenderSerial||pdfDoc!==doc))return null;

  const staging=document.createElement("canvas");
  staging.width=Math.max(1,Math.ceil(renderViewport.width));
  staging.height=Math.max(1,Math.ceil(renderViewport.height));
  const context=staging.getContext("2d",{alpha:false});
  const imageDependencies=new Set();
  let task;
  task=page.render({canvasContext:context,viewport:renderViewport,operationsFilter(index){
    // PDF.js 5.6.205 resolves a failed image dependency to null and still
    // resolves render(). Track executed image paints, including repeated images.
    // Hidden optional content and genuinely empty pages are valid.
    const internal=task?._internalRenderTask;
    const operation=internal?.operatorList?.fnArray[index];
    if((operation===85||operation===88)&&internal?.gfx?.contentVisible!==false){
      const objectId=internal.operatorList.argsArray[index]?.[0];
      if(typeof objectId==="string")imageDependencies.add(objectId);
    }
    return true;
  }});
  if(background)pagePreRenderTask=task;
  else renderTask=task;
  try{
    await task.promise;
    if(pdfDoc===doc&&(background?token===pagePreRenderSerial:serial===renderSerial)){
      const internal=task._internalRenderTask;
      for(const objectId of imageDependencies){
        const objects=objectId.startsWith("g_")?internal.commonObjs:internal.objs;
        if(objects?.has?.(objectId)&&objects.get(objectId)==null){
          throw Object.assign(Error("LIBRARY_IMAGE_DECODE_FAILED"),{code:"LIBRARY_IMAGE_DECODE_FAILED"});
        }
      }
    }
    if(diagnoseFirstPage&&pdfDoc===doc&&serial===renderSerial)noteLibraryFailureMatrixMark("pageRenderReady");
  }catch(error){
    staging.width=1;staging.height=1;
    if(error?.name==="RenderingCancelledException")return null;
    throw error;
  }finally{
    if(background&&pagePreRenderTask===task)pagePreRenderTask=null;
    if(!background&&renderTask===task)renderTask=null;
  }
  if(pdfDoc!==doc||background&&token!==pagePreRenderSerial||!background&&serial!==renderSerial){
    staging.width=1;staging.height=1;
    return null;
  }

  let bitmap=null;
  if(typeof window.createImageBitmap==="function"){
    try{bitmap=await window.createImageBitmap(staging);}catch{}
  }
  if(pdfDoc!==doc||background&&token!==pagePreRenderSerial||!background&&serial!==renderSerial){
    try{bitmap?.close?.();}catch{}
    staging.width=1;staging.height=1;
    return null;
  }

  const entry={
    key,
    pageNumber:pageNo,
    cssWidth:Math.max(1,Math.ceil(cssViewport.width)),
    cssHeight:Math.max(1,Math.ceil(cssViewport.height)),
    pixelWidth:staging.width,
    pixelHeight:staging.height,
    pixels:staging.width*staging.height,
    bytes:staging.width*staging.height*4,
    quality:preview&&dpr<fullDpr?"preview":"full",
    bitmap,
    canvas:bitmap?null:staging,
    renderViewportTransform:Array.from(renderViewport.transform||[]),
    renderViewportScale:Number(renderViewport.scale||0)||1,
    usedAt:performance.now()
  };
  if(bitmap){staging.width=1;staging.height=1;}
  if(entry.quality==="full"){
    for(const [otherKey,other] of [...pageRenderCache.entries()]){
      if(otherKey===key||Number(other.pageNumber)!==Number(pageNo))continue;
      pageRenderCache.delete(otherKey);
      pageRenderCachePixels=Math.max(0,pageRenderCachePixels-Number(other?.pixels||0));
      pageRenderCacheBytes=Math.max(0,pageRenderCacheBytes-Number(other?.bytes||0));
      closePageRenderEntry(other);
    }
  }
  pageRenderCache.set(key,entry);
  pageRenderCachePixels+=entry.pixels;
  pageRenderCacheBytes+=entry.bytes;
  prunePageRenderCache(Number(pageNumber)||pageNo);
  return entry;
}

function multiplyPdfTransform(a,b){
  if(!Array.isArray(a)||a.length<6||!Array.isArray(b)||b.length<6)return null;
  return [
    a[0]*b[0]+a[2]*b[1],
    a[1]*b[0]+a[3]*b[1],
    a[0]*b[2]+a[2]*b[3],
    a[1]*b[2]+a[3]*b[3],
    a[0]*b[4]+a[2]*b[5]+a[4],
    a[1]*b[4]+a[3]*b[5]+a[5]
  ];
}

function normalizeSearchToken(value){
  return String(value||"")
    .normalize("NFKD")
    .replace(/\p{M}+/gu,"")
    .toLocaleLowerCase("id")
    .replace(/[^\p{L}\p{N}]+/gu,"");
}

function searchQueryTokens(value){
  return String(value||"")
    .match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)
    ?.map(normalizeSearchToken)
    .filter(Boolean)||[];
}

function allowedTypoEdits(length){
  const size=Math.max(0,Number(length)||0);
  if(size<=3)return 0;
  if(size<=5)return 1;
  if(size<=8)return 2;
  if(size<=12)return 3;
  return 4;
}

function damerauLevenshtein(a,b,limit=Infinity){
  const left=String(a||""),right=String(b||"");
  if(left===right)return 0;
  if(!left.length)return right.length;
  if(!right.length)return left.length;
  if(Math.abs(left.length-right.length)>limit)return limit+1;
  let prevPrev=null,prev=Array.from({length:right.length+1},(_,index)=>index);
  for(let i=1;i<=left.length;i++){
    const current=[i],rowMin=current[0];
    let min=rowMin;
    for(let j=1;j<=right.length;j++){
      const cost=left[i-1]===right[j-1]?0:1;
      let value=Math.min(
        current[j-1]+1,
        prev[j]+1,
        prev[j-1]+cost
      );
      if(prevPrev&&i>1&&j>1&&left[i-1]===right[j-2]&&left[i-2]===right[j-1]){
        value=Math.min(value,prevPrev[j-2]+1);
      }
      current[j]=value;
      if(value<min)min=value;
    }
    if(min>limit)return limit+1;
    prevPrev=prev;
    prev=current;
  }
  return prev[right.length];
}

function textItemScale(item){
  const transform=Array.from(item?.transform||[]);
  return Math.max(
    1,
    Math.hypot(Number(transform[0])||0,Number(transform[1])||0),
    Math.hypot(Number(transform[2])||0,Number(transform[3])||0),
    Number(item?.height)||0
  );
}

function textItemSeparator(previous,current){
  if(!previous)return "";
  const left=String(previous?.str||""),right=String(current?.str||"");
  if(!left||!right)return " ";
  if(/\s$/.test(left)||/^\s/.test(right))return "";
  if(previous?.hasEOL){
    return /[-‐‑‒–—]$/.test(left)?"":" ";
  }
  const a=Array.from(previous?.transform||[]),b=Array.from(current?.transform||[]);
  if(a.length<6||b.length<6)return " ";
  const scale=Math.max(textItemScale(previous),textItemScale(current));
  const sameLine=Math.abs((Number(a[5])||0)-(Number(b[5])||0))<=Math.max(1.25,scale*.32);
  if(!sameLine)return " ";
  const previousEnd=(Number(a[4])||0)+(Number(previous?.width)||0);
  const gap=(Number(b[4])||0)-previousEnd;
  return gap<=Math.max(1.5,scale*.22)?"":" ";
}

function buildSearchWordIndex(textContent){
  const items=Array.isArray(textContent?.items)?textContent.items:[];
  let full="",cursor=0,previous=null;
  const itemSpans=[];
  items.forEach((item,index)=>{
    const value=String(item?.str||"");
    if(!value){previous=item;return;}
    const separator=textItemSeparator(previous,item);
    if(full&&separator){full+=separator;cursor+=separator.length;}
    const start=cursor;
    full+=value;
    cursor+=value.length;
    itemSpans.push({item,index,start,end:cursor,length:value.length});
    previous=item;
  });
  const words=[];
  for(const match of full.matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)){
    const raw=String(match[0]||""),start=Number(match.index)||0,end=start+raw.length,normalized=normalizeSearchToken(raw);
    if(!normalized)continue;
    const fragments=itemSpans.filter(span=>span.end>start&&span.start<end).map(span=>({
      item:span.item,
      index:span.index,
      start:Math.max(0,start-span.start),
      end:Math.min(span.length,end-span.start)
    })).filter(fragment=>fragment.end>fragment.start);
    if(!fragments.length)continue;
    words.push({raw,normalized,globalStart:start,globalEnd:end,fragments,index:words.length});
  }
  return {full,words};
}

function searchSentenceEvidence(full,start,end){
  let sentenceStart=0,sentenceEnd=full.length;
  for(let i=Math.max(0,start-1);i>=0;i--){if(/[.!?]/.test(full[i])){sentenceStart=i+1;break;}}
  for(let i=Math.max(start,end);i<full.length;i++){if(/[.!?]/.test(full[i])){sentenceEnd=i+1;break;}}
  return full.slice(sentenceStart,sentenceEnd).replace(/\s+/g," ").trim().slice(0,420);
}

function searchHighlightFragments(word){
  return (Array.isArray(word?.fragments)?word.fragments:[]).map(fragment=>{
    const source=String(fragment?.item?.str||"");
    return {
      str:String(word?.raw||""),
      sourceLength:Math.max(1,source.length),
      fragmentStart:Math.max(0,Number(fragment?.start)||0),
      fragmentEnd:Math.max(0,Number(fragment?.end)||0),
      width:Number(fragment?.item?.width||0)||0,
      height:Number(fragment?.item?.height||0)||0,
      transform:Array.from(fragment?.item?.transform||[])
    };
  });
}

function commonPrefixLength(a,b){
  const left=String(a||""),right=String(b||"");
  let index=0;
  while(index<left.length&&index<right.length&&left[index]===right[index])index++;
  return index;
}

function commonSuffixLength(a,b){
  const left=String(a||""),right=String(b||"");
  let count=0;
  while(count<left.length&&count<right.length&&left[left.length-1-count]===right[right.length-1-count])count++;
  return count;
}

function decisiveTypoPair(expected,actual,distance){
  const left=String(expected||""),right=String(actual||""),minimum=Math.min(left.length,right.length);
  if(distance===1)return minimum>=4;
  if(distance===2)return minimum>=6&&(commonPrefixLength(left,right)>=3||commonSuffixLength(left,right)>=2);
  if(distance===3)return minimum>=7&&(left.startsWith(right)||right.startsWith(left)||commonPrefixLength(left,right)>=5);
  return false;
}

function compareFuzzyEvidence(a,b){
  if(!a)return 1;
  if(!b)return -1;
  if(a.distance!==b.distance)return a.distance-b.distance;
  if(a.maxDistance!==b.maxDistance)return a.maxDistance-b.maxDistance;
  return Number(a.wordIndex||0)-Number(b.wordIndex||0);
}

function buildSearchEvidence(textContent,query){
  const {full,words}=buildSearchWordIndex(textContent);
  const needle=String(query||"").trim().replace(/\s+/g," ");
  if(!needle||!words.length)return null;
  const lower=full.toLocaleLowerCase("id"),rawNeedle=needle.toLocaleLowerCase("id");
  const rawStart=lower.indexOf(rawNeedle);
  if(rawStart>=0){
    const rawEnd=rawStart+rawNeedle.length;
    const matched=words.filter(word=>word.globalEnd>rawStart&&word.globalStart<rawEnd);
    if(matched.length){
      return {
        text:searchSentenceEvidence(full,rawStart,rawEnd),
        items:matched.flatMap(searchHighlightFragments),
        matchType:"exact",
        matchedText:matched.map(word=>word.raw).join(" "),
        distance:0,
        maxDistance:0,
        wordIndex:matched[0]?.index||0
      };
    }
  }

  const queryTokens=searchQueryTokens(needle);
  if(!queryTokens.length)return null;
  for(let start=0;start<=words.length-queryTokens.length;start++){
    let exact=true;
    for(let offset=0;offset<queryTokens.length;offset++){
      if(words[start+offset].normalized!==queryTokens[offset]){exact=false;break;}
    }
    if(exact){
      const matched=words.slice(start,start+queryTokens.length);
      return {
        text:searchSentenceEvidence(full,matched[0].globalStart,matched.at(-1).globalEnd),
        items:matched.flatMap(searchHighlightFragments),
        matchType:"normalized",
        matchedText:matched.map(word=>word.raw).join(" "),
        distance:0,
        maxDistance:0,
        wordIndex:start
      };
    }
  }

  let best=null;
  for(let start=0;start<=words.length-queryTokens.length;start++){
    const matched=words.slice(start,start+queryTokens.length);
    let totalDistance=0,maxDistance=0,valid=true,decisive=true;
    for(let offset=0;offset<queryTokens.length;offset++){
      const expected=queryTokens[offset],actual=matched[offset].normalized;
      if(expected===actual)continue;
      const allowance=allowedTypoEdits(expected.length);
      if(!allowance||Math.abs(expected.length-actual.length)>allowance){valid=false;break;}
      const distance=damerauLevenshtein(expected,actual,allowance);
      if(distance>allowance){valid=false;break;}
      totalDistance+=distance;
      maxDistance=Math.max(maxDistance,distance);
      if(!decisiveTypoPair(expected,actual,distance))decisive=false;
    }
    if(!valid||totalDistance===0)continue;
    const candidate={
      text:searchSentenceEvidence(full,matched[0].globalStart,matched.at(-1).globalEnd),
      items:matched.flatMap(searchHighlightFragments),
      matchType:"fuzzy",
      matchedText:matched.map(word=>word.raw).join(" "),
      distance:totalDistance,
      maxDistance,
      decisive,
      wordIndex:start
    };
    if(!best||compareFuzzyEvidence(candidate,best)<0)best=candidate;
  }
  return best;
}

function mergeSearchRects(rects){
  const ordered=rects.filter(rect=>rect.w>1&&rect.h>1).sort((a,b)=>a.y-b.y||a.x-b.x),merged=[];
  for(const rect of ordered){
    const last=merged.at(-1);
    const sameLine=last&&Math.abs((last.y+last.h/2)-(rect.y+rect.h/2))<=Math.max(last.h,rect.h)*.58;
    const close=sameLine&&rect.x<=last.x+last.w+Math.max(1.5,Math.min(last.h,rect.h)*.12);
    if(close){
      const right=Math.max(last.x+last.w,rect.x+rect.w),bottom=Math.max(last.y+last.h,rect.y+rect.h);
      last.x=Math.min(last.x,rect.x);last.y=Math.min(last.y,rect.y);last.w=right-last.x;last.h=bottom-last.y;
    }else merged.push({...rect});
  }
  return merged;
}

function ensureSearchHighlightLayer(){
  const stage=el("learningDocumentStage");
  if(!stage)return null;
  let layer=el("learningDocumentSearchHighlightLayer");
  if(!layer){
    layer=document.createElement("div");
    layer.id="learningDocumentSearchHighlightLayer";
    layer.className="learning-document-search-highlight-layer";
    layer.setAttribute("aria-hidden","true");
    stage.appendChild(layer);
  }
  return layer;
}

function clearSearchHighlightLayer(){
  const layer=el("learningDocumentSearchHighlightLayer");
  if(layer){
    layer.replaceChildren();
    layer.hidden=true;
  }
}

function renderSearchHighlightOverlay(entry,rects){
  const layer=ensureSearchHighlightLayer(),stage=el("learningDocumentStage"),canvas=el("learningDocumentCanvas");
  if(!layer||!stage||!canvas||!rects.length){clearSearchHighlightLayer();return;}
  const stageRect=stage.getBoundingClientRect(),canvasRect=canvas.getBoundingClientRect();
  const ratioX=entry.cssWidth/Math.max(1,entry.pixelWidth),ratioY=entry.cssHeight/Math.max(1,entry.pixelHeight);
  layer.style.left=Math.round(stage.scrollLeft+canvasRect.left-stageRect.left)+"px";
  layer.style.top=Math.round(stage.scrollTop+canvasRect.top-stageRect.top)+"px";
  layer.style.width=entry.cssWidth+"px";
  layer.style.height=entry.cssHeight+"px";
  layer.replaceChildren();
  for(const rect of rects){
    const mark=document.createElement("span");
    mark.className="learning-document-search-highlight-mark";
    mark.style.left=(rect.x*ratioX)+"px";
    mark.style.top=(rect.y*ratioY)+"px";
    mark.style.width=Math.max(2,rect.w*ratioX)+"px";
    mark.style.height=Math.max(2,rect.h*ratioY)+"px";
    layer.appendChild(mark);
  }
  layer.hidden=false;
}

function paintSearchHighlight(entry){
  const target=searchHighlight;
  if(!target||Number(target.page)!==Number(entry?.pageNumber)||!Array.isArray(target.items)||!target.items.length){
    clearSearchHighlightLayer();
    return;
  }
  const viewportTransform=entry.renderViewportTransform,scale=Number(entry.renderViewportScale||1)||1;
  const rects=[];
  for(const item of target.items){
    const tx=multiplyPdfTransform(viewportTransform,item.transform);
    if(!tx)continue;
    const h=Math.max(4,Math.hypot(tx[2],tx[3]));
    let w=Math.abs(Number(item.width||0)*scale);
    if(!Number.isFinite(w)||w<2)w=Math.max(6,Math.hypot(tx[0],tx[1])*Math.max(1,String(item.str||"").length*.45));
    const sourceLength=Math.max(1,Number(item.sourceLength)||String(item.str||"").length||1);
    const startRatio=Math.max(0,Math.min(1,(Number(item.fragmentStart)||0)/sourceLength));
    const endRatio=Math.max(startRatio,Math.min(1,(Number(item.fragmentEnd)||sourceLength)/sourceLength));
    const fullWidth=w;
    const x=tx[4]+fullWidth*startRatio,y=tx[5]-h;
    w=Math.max(2,fullWidth*Math.max(.01,endRatio-startRatio));
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
    rects.push({x:Math.max(0,x-2),y:Math.max(0,y-1),w:Math.min(entry.pixelWidth-x+2,w+4),h:Math.min(entry.pixelHeight-y+1,h+2)});
  }
  const merged=mergeSearchRects(rects);
  if(!merged.length){clearSearchHighlightLayer();return;}
  const ratioX=entry.cssWidth/Math.max(1,entry.pixelWidth),ratioY=entry.cssHeight/Math.max(1,entry.pixelHeight);
  const left=Math.min(...merged.map(rect=>rect.x))*ratioX,top=Math.min(...merged.map(rect=>rect.y))*ratioY;
  const right=Math.max(...merged.map(rect=>rect.x+rect.w))*ratioX,bottom=Math.max(...merged.map(rect=>rect.y+rect.h))*ratioY;
  target.cssBounds={x:left,y:top,w:right-left,h:bottom-top};
  target.rectCount=merged.length;
  renderSearchHighlightOverlay(entry,merged);
}

function scrollSearchHighlightIntoView(){
  const target=searchHighlight,stage=el("learningDocumentStage"),canvas=el("learningDocumentCanvas"),bounds=target?.cssBounds;
  if(!target?.autoScroll||Number(target.page)!==Number(pageNumber)||!stage||!canvas||!bounds)return;
  const sr=stage.getBoundingClientRect(),cr=canvas.getBoundingClientRect();
  const contentLeft=stage.scrollLeft+(cr.left-sr.left),contentTop=stage.scrollTop+(cr.top-sr.top);
  const maxX=Math.max(0,stage.scrollWidth-stage.clientWidth),maxY=Math.max(0,stage.scrollHeight-stage.clientHeight);
  stage.scrollLeft=Math.round(Math.max(0,Math.min(maxX,contentLeft+bounds.x+bounds.w/2-stage.clientWidth/2)));
  stage.scrollTop=Math.round(Math.max(0,Math.min(maxY,contentTop+bounds.y+bounds.h/2-stage.clientHeight/2)));
  target.autoScroll=false;
}

function repaintCurrentPageWithoutSearchHighlight(){
  const current=[...pageRenderCache.values()].filter(entry=>Number(entry.pageNumber)===Number(pageNumber)).sort((a,b)=>Number(b.usedAt||0)-Number(a.usedAt||0))[0];
  if(current)paintPageRenderEntry(current);
}

function clearSearchHighlight({repaint=false}={}){
  const hadCurrent=Number(searchHighlight?.page)===Number(pageNumber);
  searchHighlight=null;
  clearSearchHighlightLayer();
  if(repaint&&hadCurrent)repaintCurrentPageWithoutSearchHighlight();
}

function paintPageRenderEntry(entry){
  if(continuousMode())activateContinuousPage(entry.pageNumber);
  const canvas=el("learningDocumentCanvas");
  if(!canvas||!entry)return false;
  if(Number(entry.pageNumber)===1&&libraryOpening&&(sourceMode==="library-pdfjs"||sourceMode==="library-offline")){noteLibraryDiagnostic("canvas_paint",{page:1});noteLibraryFailureMatrixMark("canvasPaint");}
  const context=canvas.getContext("2d",{alpha:false});
  canvas.width=entry.pixelWidth;
  canvas.height=entry.pixelHeight;
  canvas.style.width=entry.cssWidth+"px";
  canvas.style.height=entry.cssHeight+"px";
  if(continuousMode()){
    const shell=continuousPages[entry.pageNumber-1];
    shell.style.width=entry.cssWidth+"px";shell.style.height=entry.cssHeight+"px";
    shell.dataset.painted=entry.key;shell.setAttribute("aria-busy","false");
  }
  canvas.style.removeProperty("transform");
  context.drawImage(entry.bitmap||entry.canvas,0,0,entry.pixelWidth,entry.pixelHeight);
  paintSearchHighlight(entry);
  canvas.hidden=false;
  el("learningDocumentFrame").hidden=true;
  el("learningDocumentPlaceholder").hidden=true;
  entry.usedAt=performance.now();
  return true;
}

function initialPreRenderTargets(currentPage){
  if(!pdfDoc)return [];
  const current=Number(currentPage)||1;
  if(continuousMode()){
    const stage=el('learningDocumentStage'),top=stage?.scrollTop||0,bottom=top+(stage?.clientHeight||0);
    const targets=[...continuousWanted].filter(n=>n!==current);
    const visible=targets.filter(n=>{const shell=continuousPages[n-1];return shell&&shell.offsetTop<bottom&&shell.offsetTop+shell.offsetHeight>top;});
    const neighbor=targets.filter(n=>!visible.includes(n)).sort((a,b)=>Math.abs(a-current)-Math.abs(b-current)||b-a);
    return [...visible,...neighbor.slice(0,navigator.connection?.saveData?0:1)];
  }
  return [current+1,current-1].filter(n=>n>=1&&n<=pdfDoc.numPages&&!bestCachedPageEntry(n)).slice(0,navigator.connection?.saveData?0:1);
}

function scheduleInitialPagePreRender(currentPage){
  clearTimeout(pagePreRenderTimer);pagePreRenderTimer=0;
  pagePreRenderTask?.cancel?.();pagePreRenderTask=null;
  const doc=pdfDoc;
  if(!doc||fullscreenRestoring||libraryShell&&!libraryFirstPageVisible||offlineDownloadActive&&!continuousMode())return;
  if(continuousMode()){
    const viewportTargets=continuousWindow();
    continuousWanted=new Set(viewportTargets[0]===Number(currentPage)?viewportTargets:[Number(currentPage),Number(currentPage)-1,Number(currentPage)+1].filter(n=>n>=1&&n<=doc.numPages));
    for(const shell of continuousPages){if(!continuousWanted.has(Number(shell.dataset.readerPage)))releaseContinuousPage(shell);}
  }
  const targets=initialPreRenderTargets(currentPage);
  if(!targets.length)return;
  const token=++pagePreRenderSerial;
  const delay=sourceMode==="library-offline"?PAGE_PRE_RENDER_DELAY_OFFLINE_MS:PAGE_PRE_RENDER_DELAY_ONLINE_MS;
  pagePreRenderTimer=setTimeout(()=>{
    pagePreRenderTimer=0;
    void (async()=>{
      for(const target of targets){
        if(token!==pagePreRenderSerial||pdfDoc!==doc)break;
        try{
          const entry=await buildPageRenderEntry(target,{background:true,token,preview:!continuousMode()});
          if(entry&&continuousMode())await paintContinuousNeighbor(entry,doc,token);
          prunePageRenderCache(currentPage);
        }catch{}
        if(token!==pagePreRenderSerial||pdfDoc!==doc)break;
        await new Promise(resolve=>setTimeout(resolve,sourceMode==="library-offline"?24:60));
      }
    })();
  },delay);
}

function scheduleLibraryReadAhead(currentPage){
  clearTimeout(libraryReadAheadTimer);libraryReadAheadTimer=0;
  if(!pdfDoc)return;
  scheduleInitialPagePreRender(currentPage);
}
function formatOfflineBytes(value){
  const bytes=Math.max(0,Number(value)||0);
  if(bytes>=1024*1024*1024)return (bytes/(1024*1024*1024)).toFixed(bytes>=10*1024*1024*1024?0:1)+" GB";
  if(bytes>=1024*1024)return (bytes/(1024*1024)).toFixed(bytes>=100*1024*1024?0:1)+" MB";
  if(bytes>=1024)return Math.round(bytes/1024)+" KB";
  return Math.round(bytes)+" B";
}

function applyOfflineControls(state){
  window.ArborPdfHighlights?.setOffline(state?.completed===true);
  const button=el("learningDocumentDownload"),cancel=el("learningDocumentOfflineCancel"),progress=el("learningDocumentOfflineProgress");
  if(!button)return;
  const libraryMode=libraryShell&&Boolean(libraryCurrentBookId);
  const openOffline=el("learningDocumentOfflineOpen");if(openOffline)openOffline.hidden=!libraryMode||!state?.completed;
  if(!libraryMode){
    button.textContent="Unduh";
    cancel?.classList.add("hidden");
    progress?.classList.add("hidden");
    if(progress)progress.textContent="";
    return;
  }
  if(!state?.supported){
    button.textContent="Offline tidak didukung";
    button.disabled=true;
    cancel?.classList.add("hidden");
    progress?.classList.remove("hidden");
    if(progress)progress.textContent="Browser ini belum menyediakan storage internal yang dibutuhkan.";
    return;
  }
  const total=Number(state.totalBytes||libraryContentBytes||0),done=Number(state.downloadedBytes||0);
  button.disabled=!Number.isSafeInteger(total)||total<=0;
  if(state.completed){
    button.textContent="Hapus Offline";
    cancel?.classList.add("hidden");
    progress?.classList.remove("hidden");
    if(progress)progress.textContent="Tersimpan offline · "+formatOfflineBytes(total)+(state.persistent?"":" · Browser dapat menghapus salinan ini saat penyimpanan penuh.");
    return;
  }
  if(state.state==="downloading"){
    button.textContent="Jeda";
    cancel?.classList.remove("hidden");
    progress?.classList.remove("hidden");
    if(progress)progress.textContent="Download berjalan · "+Number(state.percent||0).toFixed(1)+"% · "+formatOfflineBytes(done)+" / "+formatOfflineBytes(total)+(state.persistent?"":" · Penyimpanan browser belum persistent.");
    return;
  }
  if(["paused","partial","error"].includes(String(state.state||""))){
    button.textContent="Lanjutkan";
    cancel?.classList.remove("hidden");
    progress?.classList.remove("hidden");
    if(progress)progress.textContent=(state.state==="paused"?"Dijeda":"Download terputus")+" · "+formatOfflineBytes(done)+" / "+formatOfflineBytes(total)+(state.persistent?"":" · Penyimpanan browser belum persistent.");
    return;
  }
  button.textContent="Simpan Offline";
  cancel?.classList.add("hidden");
  progress?.classList.add("hidden");
  if(progress)progress.textContent="";
}

async function refreshOfflineUi(bookId=libraryCurrentBookId){
  const id=String(bookId||"");
  const token=++offlineUiSerial;
  const store=window.ArborLibraryOffline;
  if(!id||!store?.getStatus){applyOfflineControls(null);return null;}
  try{
    const state=await store.getStatus(id);
    if(token===offlineUiSerial&&id===libraryCurrentBookId)applyOfflineControls(state);
    return state;
  }catch{
    if(token===offlineUiSerial&&id===libraryCurrentBookId)applyOfflineControls({supported:false});
    return null;
  }
}

function offlineErrorMessage(error){
  const code=String(error?.code||"").toUpperCase();
  if(code==="OFFLINE_STORAGE_UNSUPPORTED")return "Browser ini belum mendukung penyimpanan offline internal Arbor Vitae.";
  if(code==="OFFLINE_STORAGE_INSUFFICIENT")return "Ruang penyimpanan perangkat tidak cukup untuk menyimpan buku ini.";
  if(code==="OFFLINE_RANGE_TIMEOUT")return "Download offline berhenti karena koneksi terlalu lama. Tekan Lanjutkan untuk meneruskan.";
  if(code==="OFFLINE_RANGE_UNAVAILABLE")return "Download offline terputus. Bagian yang sudah tersimpan aman dan dapat dilanjutkan.";
  if(code==="OFFLINE_FILE_INVALID")return "Salinan offline gagal diverifikasi. Batalkan lalu simpan ulang buku.";
  return "Penyimpanan offline belum dapat dilanjutkan. Bagian yang sudah tersimpan tetap dipertahankan.";
}

async function libraryOfflineAction(){
  const id=libraryCurrentBookId,store=window.ArborLibraryOffline;
  if(!id||!store)return;
  if(offlineStartPending===id)return;
  let state;
  try{state=await store.getStatus(id);}catch(error){status(offlineErrorMessage(error),"error",true);return;}
  if(!state?.supported){status("Browser ini belum mendukung penyimpanan offline internal Arbor Vitae.","error",true);return;}
  if(state.state==="downloading"){
    await store.pause(id);
    await refreshOfflineUi(id);
    status("Penyimpanan offline dijeda. Tekan Lanjutkan kapan saja.");
    return;
  }
  if(state.completed){
    if(!window.confirm("Hapus salinan offline buku ini dari penyimpanan Arbor Vitae?"))return;
    await store.remove(id);
    await refreshOfflineUi(id);
    status(sourceMode==="library-offline"?"Salinan offline dihapus. Buku yang sedang terbuka tetap dapat dibaca sampai Reader ditutup.":"Salinan offline dihapus.");
    return;
  }
  let total=Number(state.totalBytes||libraryContentBytes||0);
  if(!total){
    try{
      const info=await (lessonReader?.options.inspect?lessonReader.options.inspect():window.ACMS_APP_BRIDGE?.requestLearningLibraryContentInfo?.(id));
      total=Number(info?.totalBytes||0)||0;
      libraryContentBytes=total;
    }catch(error){status("Ukuran buku belum dapat diverifikasi untuk penyimpanan offline.","error");return;}
  }
  status(state.downloadedBytes?"Melanjutkan penyimpanan offline…":"Menyiapkan penyimpanan offline…","working");
  if(!Number.isSafeInteger(total)||total<=0){status("Ukuran buku belum dapat diverifikasi untuk penyimpanan offline.","error");return;}
  offlineStartPending=id;
  el("learningDocumentDownload").disabled=true;
  offlineDownloadActive=true;
  clearTimeout(pagePreRenderTimer);pagePreRenderTimer=0;
  pagePreRenderSerial++;pagePreRenderTask?.cancel?.();pagePreRenderTask=null;
  void store.start(id,{
    totalBytes:total,
    readRange:lessonReader?.options.readRange,
    beforeChunk:()=>new Promise(resolve=>setTimeout(resolve,renderTask?40:0)),
    onProgress:next=>{if(offlineStartPending===id)offlineStartPending="";if(id===libraryCurrentBookId)applyOfflineControls(next);}
  }).then(async finalState=>{
    if(id!==libraryCurrentBookId)return;
    applyOfflineControls(finalState);
    if(finalState?.completed){
      try{await prepareLessonOffline();}catch{if(id===libraryCurrentBookId)status('PDF tersimpan. Aset mesin reader belum siap untuk penggunaan tanpa jaringan. Coba lagi ketika online.','error',true);return;}
      if(id!==libraryCurrentBookId)return;
      status(finalState.persistent?"Buku selesai disimpan offline di Arbor Vitae.":"Buku selesai disimpan offline. Browser belum memberi jaminan persistent storage.");
    }
    else if(finalState?.state==="paused")status("Penyimpanan offline dijeda.");
  }).catch(async error=>{
    if(id===libraryCurrentBookId){
      await refreshOfflineUi(id);
      const message=offlineErrorMessage(error),progress=el("learningDocumentOfflineProgress");
      progress?.classList.remove("hidden");if(progress)progress.textContent=message;
      status(message,"error",true);
    }
  }).finally(()=>{
    if(offlineStartPending===id)offlineStartPending="";
    if(id!==libraryCurrentBookId)return;
    offlineDownloadActive=false;
    scheduleInitialPagePreRender(pageNumber);
  });
}

async function cancelLibraryOffline(){
  const id=libraryCurrentBookId,store=window.ArborLibraryOffline;
  if(!id||!store?.remove)return;
  try{
    await store.remove(id);
    await refreshOfflineUi(id);
    status("Penyimpanan offline dibatalkan dan data parsial dihapus.");
  }catch{status("Data offline belum dapat dihapus. Coba kembali.","error");}
}

function publishLibraryReaderActivity(active,extra={}){
  try{window.dispatchEvent(new CustomEvent("arbor-document-reader-activity",{detail:{active:Boolean(active),bookId:active?libraryCurrentBookId:"",...extra}}));}catch{}
}

function markLibraryFirstPageVisible(){
  if(libraryFirstPageVisible||!libraryCurrentBookId)return;
  libraryFirstPageVisible=true;
  clearTimeout(libraryFirstPageSoftTimer);
  if(libraryFirstPageWaiter?.doc===pdfDoc)libraryFirstPageWaiter.resolve();
  noteLibraryFailureMatrixMark("firstPageVisible");
  finishLibraryDiagnostic("success",null,"ready");
  finishLibraryOpening();
  libraryFirstPageVisibleAt=performance.now();
  publishLibraryReaderActivity(true,{firstPageVisible:true});
  try{window.dispatchEvent(new CustomEvent("arbor-document-first-page-visible",{detail:{bookId:libraryCurrentBookId,at:libraryFirstPageVisibleAt}}));}catch{}
}

function reset(){
  stopAutoScroll();
  window.ArborPdfHighlights?.clear();
  libraryOpeningController?.abort();
  libraryOpeningController=null;
  libraryFirstPageBudgetSerial++;
  clearTimeout(libraryFirstPageSoftTimer);
  libraryFirstPageDeadlineAt=0;
  libraryFirstPageWaiter?.reject(Object.assign(Error("LIBRARY_LOAD_CANCELLED"),{code:"LIBRARY_LOAD_CANCELLED",name:"AbortError"}));
  libraryFirstPageWaiter=null;
  settleLibraryRecoveryDecision("back");
  clearNativeTextLayer();
  clearContinuousPages();
  setLoadingState("");
  libraryOpening=false;offlineDownloadActive=false;
  searchSerial++;
  searchHighlight=null;
  searchTextCache.clear();
  clearSearchHighlightLayer();
  stopLibraryWarmSession();
  clearPageRenderCache();
  libraryCurrentBookId="";lessonReader=null;
  libraryContentBytes=0;
  libraryFirstPageVisible=false;
  libraryFirstPageVisibleAt=0;
  offlineUiSerial++;
  renderSerial++;
  if(libraryLoadTask)void libraryLoadTask.destroy().catch(()=>{});
  libraryLoadTask=null;
  renderTask?.cancel?.();
  renderTask=null;
  destroyThumbnails();
  pdfDoc?.destroy?.();
  pdfDoc=null;
  syncAutoScroll();
  pageNumber=1;
  zoom=1;
  sourceMode="none";
  downloadUrl="";
  localFileName="";
  pointerGesture=null;
  clearTimeout(zoomRenderTimer);
  zoomRenderTimer=0;
  if(localUrl){
    URL.revokeObjectURL(localUrl);
    localUrl="";
  }
  const canvas=el("learningDocumentCanvas");
  const frameNode=el("learningDocumentFrame");
  const placeholder=el("learningDocumentPlaceholder");
  if(canvas){
    canvas.width=1;canvas.height=1;
    canvas.hidden=true;
    canvas.style.removeProperty("width");
    canvas.style.removeProperty("height");
    canvas.style.removeProperty("transform");
  }
  if(frameNode){
    frameNode.hidden=true;
    frameNode.removeAttribute("src");
  }
  if(placeholder)placeholder.hidden=false;
  if(el("learningDocumentPageInput"))el("learningDocumentPageInput").value="1";
  if(el("learningDocumentPageCount"))el("learningDocumentPageCount").textContent="/ …";
  if(el("learningDocumentZoomValue"))el("learningDocumentZoomValue").textContent="100%";
  if(el("learningDocumentDownload")){el("learningDocumentDownload").disabled=true;el("learningDocumentDownload").textContent="Unduh";}
  el("learningDocumentOfflineCancel")?.classList.add("hidden");
  el("learningDocumentOfflineProgress")?.classList.add("hidden");
  if(el("learningDocumentOfflineProgress"))el("learningDocumentOfflineProgress").textContent="";
  el("learningDocumentTextPanel")?.classList.add("hidden");
  if(el("learningDocumentTextOutput"))el("learningDocumentTextOutput").textContent="";
  if(el("learningDocumentSearchResult"))el("learningDocumentSearchResult").textContent="";
  el("learningDocumentSidebar")?.classList.add("hidden");
  el("learningDocumentSidebarToggle")?.setAttribute("aria-expanded","false");
}

function isMobileLayout(){
  return window.matchMedia?.("(max-width: 720px)")?.matches??false;
}

function effectiveFitMode(){
  if(fitMode!=="auto")return fitMode;
  return isMobileLayout()?"width":"page";
}

function clampZoom(value){
  return Math.max(.25,Math.min(4,Number(value)||1));
}

function stageInnerSize(){
  const stage=el("learningDocumentStage");
  if(!stage)return {width:800,height:900};
  const styles=getComputedStyle(stage);
  const padX=(parseFloat(styles.paddingLeft)||0)+(parseFloat(styles.paddingRight)||0);
  const padY=(parseFloat(styles.paddingTop)||0)+(parseFloat(styles.paddingBottom)||0);
  return {
    width:Math.max(160,stage.clientWidth-padX-4),
    height:Math.max(180,stage.clientHeight-padY-4)
  };
}

function computeCssScale(page){
  const base=page.getViewport({scale:1});
  const mode=effectiveFitMode();
  const available=stageInnerSize();
  let scale=1.25;
  if(mode==="width")scale=available.width/base.width;
  else if(mode==="page")scale=Math.min(available.width/base.width,available.height/base.height);
  else if(mode==="actual")scale=1.25;
  return Math.max(.25,Math.min(6,scale*zoom));
}

function renderDpr(cssViewport){
  const native=Math.max(1,Math.min(2,Number(window.devicePixelRatio)||1));
  const pixels=Math.max(1,cssViewport.width*cssViewport.height);
  // Seven displayed/cached surfaces plus staging and bitmap creation fit the raster budget.
  const ceiling=continuousMode()?Math.min(MAX_CANVAS_PIXELS,Math.floor(renderCacheByteLimit()/4/18)):MAX_CANVAS_PIXELS;
  return Math.max(continuousMode()?.1:1,Math.min(native,Math.sqrt(ceiling/pixels)));
}

function updateCurrentPageUi(){
  syncAutoScroll();
  const pageInput=el("learningDocumentPageInput");
  if(pageInput){
    pageInput.max=String(pdfDoc?.numPages||1);
    if(document.activeElement!==pageInput)pageInput.value=String(pageNumber);
  }
  if(el("learningDocumentPageCount"))el("learningDocumentPageCount").textContent="/ "+(pdfDoc?.numPages||"…");
  if(el("learningDocumentZoomValue"))el("learningDocumentZoomValue").textContent=Math.round(zoom*100)+"%";
  document.querySelectorAll("[data-document-page]").forEach(node=>{
    const active=Number(node.dataset.documentPage)===pageNumber;
    node.classList.toggle("active",active);
    if(active)node.setAttribute("aria-current","page");
    else node.removeAttribute("aria-current");
  });
}

function restoreStagePosition(snapshot){
  const stage=el("learningDocumentStage");
  if(!stage||!snapshot)return;
  const maxX=Math.max(0,stage.scrollWidth-stage.clientWidth);
  const maxY=Math.max(0,stage.scrollHeight-stage.clientHeight);
  stage.scrollLeft=Math.round(maxX*snapshot.x);
  stage.scrollTop=Math.round(maxY*snapshot.y);
}

function snapshotStagePosition(){
  const stage=el("learningDocumentStage");
  if(!stage)return {x:0,y:0};
  const maxX=Math.max(1,stage.scrollWidth-stage.clientWidth);
  const maxY=Math.max(1,stage.scrollHeight-stage.clientHeight);
  return {x:stage.scrollLeft/maxX,y:stage.scrollTop/maxY};
}

function snapshotStageAnchor(viewport=null){
  const stage=el("learningDocumentStage");
  if(!stage)return {x:.5,y:.5};
  if(continuousMode()&&continuousPages[pageNumber-1]){
    const shell=continuousPages[pageNumber-1];
    const paddingShift=viewport?(parseFloat(getComputedStyle(stage).paddingTop)||0)-viewport.paddingTop:0;
    return {page:pageNumber,x:(stage.scrollLeft+(viewport?.width??stage.clientWidth)/2-shell.offsetLeft)/Math.max(1,shell.offsetWidth),y:(stage.scrollTop+(viewport?.height??stage.clientHeight)/2-shell.offsetTop+paddingShift)/Math.max(1,shell.offsetHeight)};
  }
  return {
    x:(stage.scrollLeft+stage.clientWidth/2)/Math.max(1,stage.scrollWidth),
    y:(stage.scrollTop+stage.clientHeight/2)/Math.max(1,stage.scrollHeight)
  };
}

function restoreStageAnchor(anchor){
  const stage=el("learningDocumentStage");
  if(!stage||!anchor)return;
  if(anchor.page&&continuousMode()&&continuousPages[anchor.page-1]){
    const shell=continuousPages[anchor.page-1];
    stage.scrollTop=Math.max(0,shell.offsetTop+anchor.y*shell.offsetHeight-stage.clientHeight/2);
    stage.scrollLeft=Math.max(0,shell.offsetLeft+anchor.x*shell.offsetWidth-stage.clientWidth/2);
    return;
  }
  const maxX=Math.max(0,stage.scrollWidth-stage.clientWidth);
  const maxY=Math.max(0,stage.scrollHeight-stage.clientHeight);
  const nextX=anchor.x*stage.scrollWidth-stage.clientWidth/2;
  const nextY=anchor.y*stage.scrollHeight-stage.clientHeight/2;
  stage.scrollLeft=Math.round(Math.max(0,Math.min(maxX,nextX)));
  stage.scrollTop=Math.round(Math.max(0,Math.min(maxY,nextY)));
}

async function render(next=pageNumber,{preserveScroll=false,edge="start",stageAnchor=null}={}){
  if(!pdfDoc)return "cancelled";
  const doc=pdfDoc;
  const serial=++renderSerial;
  ensureContinuousPages();
  const targetPage=Math.max(1,Math.min(pdfDoc.numPages,Number(next)||1));
  if(continuousMode()&&targetPage!==pageNumber){
    const previous=continuousPages[pageNumber-1],layer=el("learningDocumentTextLayer");
    // Completed neighboring text remains selectable. Pending/empty text is
    // rebuilt from its cached surface when the page becomes a neighbor.
    if(previous&&(textLayerTask||layer?.hidden||!layer?.childElementCount))delete previous.dataset.painted;
  }
  pageNumber=targetPage;
  if(continuousMode())activateContinuousPage(targetPage);
  clearNativeTextLayer();
  updateCurrentPageUi();
  const stage=el("learningDocumentStage");
  const position=preserveScroll?snapshotStagePosition():null;
  if(continuousMode()&&stage&&!preserveScroll&&!stageAnchor){
    const shell=continuousPages[targetPage-1];
    stage.scrollTop=Math.max(0,shell.offsetTop+(edge==="end"?Math.max(0,shell.offsetHeight-stage.clientHeight):0));
    stage.scrollLeft=0;
  }

  clearTimeout(pagePreRenderTimer);pagePreRenderTimer=0;
  pagePreRenderSerial+=1;
  pagePreRenderTask?.cancel?.();pagePreRenderTask=null;
  renderTask?.cancel?.();renderTask=null;

  const preview=bestCachedPageEntry(targetPage);
  if(preview){
    paintPageRenderEntry(preview);
    updateCurrentPageUi();
  }
  let entry;
  try{entry=await buildPageRenderEntry(targetPage,{background:false,serial});}
  catch(error){
    if(serial!==renderSerial||pdfDoc!==doc)return "stale";
    if(libraryFirstPageWaiter?.doc===doc)libraryFirstPageWaiter.reject(error);
    throw error;
  }
  if(serial!==renderSerial||pdfDoc!==doc)return "stale";
  if(!entry){
    if(libraryFirstPageWaiter?.doc===doc)libraryFirstPageWaiter.reject(Object.assign(Error("LIBRARY_LOAD_CANCELLED"),{code:"LIBRARY_LOAD_CANCELLED",name:"AbortError"}));
    return "cancelled";
  }
  try{
    if((!preview||preview.key!==entry.key)&&!paintPageRenderEntry(entry))throw Object.assign(Error("CANVAS_PAINT_UNAVAILABLE"),{code:"CANVAS_PAINT_UNAVAILABLE"});
  }catch(error){
    if(libraryFirstPageWaiter?.doc===doc)libraryFirstPageWaiter.reject(error);
    throw error;
  }
  void renderNativeTextLayer(targetPage,serial);
  prunePageRenderCache(targetPage);
  updateCurrentPageUi();
  const afterPaint=new Promise(resolve=>requestAnimationFrame(()=>{
    if(serial!==renderSerial||pdfDoc!==doc){resolve("stale");return;}
    if(stageAnchor)restoreStageAnchor(stageAnchor);
    // Native scroll remains live while paint is pending. The requested page
    // jump already happened before rendering; never rewind subsequent input.
    else if(!continuousMode()&&preserveScroll)restoreStagePosition(position);
    else if(stage&&!continuousMode()){
      if(edge==="end"){
        stage.scrollTop=Math.max(0,stage.scrollHeight-stage.clientHeight);
        stage.scrollLeft=Math.max(0,stage.scrollWidth-stage.clientWidth);
      }else{
        stage.scrollTop=0;
        stage.scrollLeft=0;
      }
    }
    positionNativeTextLayer();
    scrollSearchHighlightIntoView();
    if(targetPage===1&&(sourceMode==="library-pdfjs"||sourceMode==="library-offline"))markLibraryFirstPageVisible();
    if(continuousMode())requestContinuousViewport();
    resolve("painted");
  }));
  if(targetPage===1&&(sourceMode==="library-pdfjs"||sourceMode==="library-offline")){
    if(await afterPaint!=="painted")return "stale";
  }
  if(serial!==renderSerial||pdfDoc!==doc)return "stale";
  status("Halaman "+pageNumber+" dari "+pdfDoc.numPages+" siap.");
  scheduleLibraryReadAhead(pageNumber);
  return "painted";
}

async function navigate(delta,{edge="start"}={}){
  if(!pdfDoc)return;
  const next=Math.max(1,Math.min(pdfDoc.numPages,pageNumber+delta));
  if(next===pageNumber)return;
  await render(next,{preserveScroll:false,edge});
}

function setZoom(value,{defer=false,preserveScroll=true}={}){
  const anchor=preserveScroll?snapshotStageAnchor():null;
  zoom=clampZoom(value);
  clearPageRenderCache();
  updateCurrentPageUi();
  clearTimeout(zoomRenderTimer);
  clearTimeout(resizeRenderTimer);
  zoomResizeGuardUntil=performance.now()+(defer?420:300);
  if(!pdfDoc)return;
  const run=async()=>{
    await render(pageNumber,{preserveScroll:false,stageAnchor:anchor});
    zoomResizeGuardUntil=performance.now()+140;
  };
  if(defer)zoomRenderTimer=setTimeout(()=>void run(),110);
  else void run();
}

async function openPdfBytes(bytes,{mode="pdfjs",readyMessage=""}={}){
  if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength)throw Error("PDF_BYTES_EMPTY");
  const module=await pdfjs();
  pdfDoc=await module.getDocument({data:new Uint8Array(bytes)}).promise;
  sourceMode=mode;
  el("learningDocumentDownload").disabled=false;
  await prepareDocumentNavigation();
  await render(1);
  if(readyMessage)status(readyMessage);
}

async function local(file){
  if(!file)return;
  if(file.size>MAX_LOCAL_BYTES){
    status("PDF melebihi 100 MB.","error");
    return;
  }
  reset();
  libraryDiagnostic=null;
  libraryFailureMatrix=null;
  localUrl=URL.createObjectURL(file);
  localFileName=String(file.name||"arbor-vitae-document.pdf").replace(/[\\/:*?"<>|]+/g,"_").slice(0,160)||"arbor-vitae-document.pdf";
  downloadUrl=localUrl;
  try{
    await openPdfBytes(await file.arrayBuffer(),{
      mode:"pdfjs",
      readyMessage:(file.name||"PDF")+" dibuka lokal; tidak diunggah ke backend Arbor Vitae."
    });
  }catch(error){
    reset();
    status("PDF gagal dibuka: "+String(error?.message||error),"error");
  }
}

function frame(source,message){
  reset();
  libraryDiagnostic=null;
  libraryFailureMatrix=null;
  sourceMode=source.kind;
  downloadUrl=source.download;
  const frameNode=el("learningDocumentFrame");
  frameNode.src=source.preview;
  frameNode.hidden=false;
  el("learningDocumentPlaceholder").hidden=true;
  el("learningDocumentDownload").disabled=false;
  status(message);
}

async function openDrive(source){
  reset();
  libraryDiagnostic=null;
  libraryFailureMatrix=null;
  downloadUrl=source.download;
  el("learningDocumentDownload").disabled=false;
  try{
    const requestDrive=window.ACMS_APP_BRIDGE?.requestLearningDocumentDrive;
    if(typeof requestDrive!=="function")throw Error("DRIVE_BRIDGE_UNAVAILABLE");
    status("Mengambil PDF Google Drive untuk reader Arbor Vitae…","working");
    const bytes=await requestDrive(source.fileId);
    downloadUrl=source.download;
    await openPdfBytes(bytes,{
      mode:"drive-pdfjs",
      readyMessage:"Google Drive dibuka langsung di Arbor Vitae. Ekstraksi teks dan OCR halaman tersedia."
    });
  }catch(error){
    const reason=String(error?.message||"").replace(/\s+/g," ").trim().slice(0,180);
    frame(source,"Rendering langsung Google Drive belum tersedia"+(reason?": "+reason:"")+"; beralih ke preview tertanam. Tombol Unduh tetap dapat digunakan.");
  }
}

async function remote(raw){
  const source=normalizeRemote(raw);
  if(!source){
    status("Gunakan tautan HTTPS tanpa kredensial.","error");
    return;
  }
  if(source.kind==="drive"){
    await openDrive(source);
    return;
  }
  reset();
  libraryDiagnostic=null;
  libraryFailureMatrix=null;
  try{
    const module=await pdfjs();
    pdfDoc=await module.getDocument({url:source.url,withCredentials:false}).promise;
    sourceMode="pdfjs";
    downloadUrl=source.download;
    el("learningDocumentDownload").disabled=false;
    await prepareDocumentNavigation();
    await render(1);
  }catch{
    downloadUrl=source.download;
    el("learningDocumentDownload").disabled=false;
    if(source.frameSafe)frame(source,"Server tidak mengizinkan rendering langsung; beralih ke preview PDF browser.");
    else status("Tautan tidak dapat diverifikasi sebagai PDF untuk preview tertanam. Gunakan Unduh untuk membukanya di luar reader.","error");
  }
}

let lessonWarmPromise=null;
async function prepareLessonOffline(){
  if(lessonWarmPromise)return lessonWarmPromise;
  const serial=renderSerial;
  publishLibraryReaderActivity(true,{lesson:true,warming:true});
  lessonWarmPromise=(async()=>{
    if(!navigator.serviceWorker)throw Error('OFFLINE_RUNTIME_UNSUPPORTED');
    const registration=await navigator.serviceWorker.register('/service-worker.js',{scope:'/',updateViaCache:'none'});
    const worker=registration.installing||registration.waiting||registration.active;
    if(!worker)throw Error('OFFLINE_RUNTIME_UNAVAILABLE');
    if(worker.state!=='activated')await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{worker.removeEventListener('statechange',check);reject(Error('OFFLINE_RUNTIME_TIMEOUT'));},20000);const check=()=>{if(worker.state==='activated'){clearTimeout(timer);worker.removeEventListener('statechange',check);resolve();}else if(worker.state==='redundant'){clearTimeout(timer);worker.removeEventListener('statechange',check);reject(Error('OFFLINE_RUNTIME_UNAVAILABLE'));}};worker.addEventListener('statechange',check);check();});
    await new Promise((resolve,reject)=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error('OFFLINE_RUNTIME_TIMEOUT'));},20000);channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();event.data?.ok?resolve():reject(Error('OFFLINE_RUNTIME_UNAVAILABLE'));};worker.postMessage({type:'ARBOR_CACHE_PDF_RUNTIME_056'},[channel.port2]);});
    await pdfjs();
  })().finally(()=>{lessonWarmPromise=null;if(serial===renderSerial&&!libraryCurrentBookId)publishLibraryReaderActivity(false);});
  return lessonWarmPromise;
}

async function openLessonPdf(material,read,options={}){
  reset();libraryDiagnostic=null;libraryFailureMatrix=null;libraryRetryBook=null;
  const serial=renderSerial;
  libraryOpeningController=new AbortController();const signal=libraryOpeningController.signal;
  open({id:material.id,title:material.title,author_text:"Materi pelajaran Arbor Vitae"});
  lessonReader={material,read,options};
  el('learningDocumentReader').classList.add('lesson-reading-view');
  if(options.fileActions){
    const header=el('learningDocumentReader').querySelector('.learning-document-reader-header-actions'),menu=document.createElement('details');menu.className='lesson-file-menu';menu.dataset.lessonFileMenu='true';
    const summary=document.createElement('summary');summary.textContent='⋮';summary.setAttribute('aria-label','Pilihan file');menu.append(summary);const list=document.createElement('div');menu.append(list);
    for(const [label,action] of [['Simpan offline',options.fileActions.save],['Edit',options.fileActions.edit]]){if(!action)continue;const button=document.createElement('button');button.type='button';button.className='button';button.textContent=label;button.onclick=()=>{menu.open=false;Promise.resolve(action()).catch(error=>status(error.message,'error'));};list.append(button);}header?.prepend(menu);
  }
  libraryCurrentBookId=options.offlineId||material.id;libraryContentBytes=Number(material.total_bytes)||0;
  setLoadingState("loading");el("learningDocumentPlaceholder").hidden=true;
  void refreshOfflineUi(libraryCurrentBookId);
  status("Mengambil PDF pelajaran…","working");publishLibraryReaderActivity(true,{lesson:true});
  try{
    const saved=await window.ArborLibraryOffline?.getStatus(libraryCurrentBookId);if(serial!==renderSerial)return;
    if(saved?.completed){
      let local;
      for(let attempt=0;attempt<2;attempt++){
        const module=await pdfjs({retry:attempt>0});if(serial!==renderSerial)return;
        local=await window.ArborLibraryOffline.openDocument(libraryCurrentBookId,module);libraryLoadTask=local.task;
        try{const loaded=await local.task.promise;if(serial!==renderSerial){await loaded.destroy();return;}pdfDoc=loaded;break;}catch(error){await local.task.destroy().catch(()=>{});if(attempt||!['PDFJS_WORKER_FAILED','PDFJS_VERSION_MISMATCH'].includes(error.code))throw error;}
      }
      if(serial!==renderSerial){await pdfDoc?.destroy?.();return;}
      libraryLoadTask=null;sourceMode="lesson-offline";libraryContentBytes=local.totalBytes;await refreshOfflineUi(libraryCurrentBookId);
      const doc=pdfDoc;await prepareDocumentNavigation();if(serial!==renderSerial)return;await render(1);
      if(pdfDoc===doc){setLoadingState("");status("Materi dibuka dari salinan offline perangkat.");}return;
    }
    const bytes=await read(signal);if(serial!==renderSerial)return;
    if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>MAX_LOCAL_BYTES)throw Error("LESSON_PDF_SIZE_INVALID");
    libraryContentBytes=bytes.byteLength;
    const sourceBlob=new Blob([bytes],{type:"application/pdf"});localUrl=URL.createObjectURL(sourceBlob);downloadUrl=localUrl;
    localFileName=String(material.title||"materi").replace(/[\\/:*?"<>|]+/g,"_").slice(0,150)+".pdf";
    let loaded;
    for(let attempt=0;attempt<2;attempt++){
      const module=await pdfjs({retry:attempt>0});if(serial!==renderSerial)return;
      const data=new Uint8Array(attempt?await sourceBlob.arrayBuffer():bytes);if(serial!==renderSerial)return;
      const task=module.getDocument({data});libraryLoadTask=task;
      try{loaded=await task.promise;break;}
      catch(error){
        if(libraryLoadTask===task)libraryLoadTask=null;await task.destroy().catch(()=>{});
        if(serial!==renderSerial)return;
        if(attempt||!["PDFJS_WORKER_FAILED","PDFJS_VERSION_MISMATCH"].includes(error.code))throw error;
      }
    }
    if(serial!==renderSerial){await loaded?.destroy?.();return;}
    libraryLoadTask=null;pdfDoc=loaded;sourceMode="lesson-pdfjs";el("learningDocumentDownload").disabled=false;
    await prepareDocumentNavigation();if(serial!==renderSerial)return;
    await refreshOfflineUi(libraryCurrentBookId);if(serial!==renderSerial)return;
    await render(1);if(pdfDoc===loaded){setLoadingState("");status(material.title);}
  }catch(error){if(serial===renderSerial){setLoadingState("error");status("PDF pelajaran belum dapat dibuka: "+String(error?.message||error),"error");}}
}

async function openLibraryBook(bookId,metadata={}){
  if(libraryDiagnostic?.result==="pending")finishLibraryDiagnostic("cancelled",{code:"LIBRARY_LOAD_CANCELLED",name:"AbortError"});
  open({...metadata,id:bookId});
  reset();
  startLibraryDiagnostic();
  if(libraryDiagnostic)libraryDiagnostic.sourceProvider=["google_drive","r2","r2_object"].includes(metadata?.source_provider)?metadata.source_provider:"unknown";
  startLibraryFailureMatrix();
  noteLibraryFailureMatrixMark("readerOpen");
  libraryRetryBook={bookId,metadata};
  libraryOpening=true;
  beginLibraryFirstPageBudget();
  const openingBudget=libraryFirstPageBudgetSerial;
  const openingController=new AbortController();
  libraryOpeningController=openingController;
  const cancelled=new Promise((_,reject)=>openingController.signal.addEventListener("abort",()=>reject(Object.assign(Error("LIBRARY_LOAD_CANCELLED"),{code:"LIBRARY_LOAD_CANCELLED",name:"AbortError"})),{once:true}));
  void cancelled.catch(()=>{});
  setLoadingState("loading");
  el("learningDocumentPlaceholder").hidden=true;
  const serial=renderSerial;
  status("Memuat buku...","working");
  const bounded=(promise,ms,code)=>{
    let timer;
    return Promise.race([promise,cancelled,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error(code),{code})),Math.min(ms,remainingLibraryFirstPageMs()));})]).finally(()=>clearTimeout(timer));
  };
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const codeOf=error=>String(error?.code||"").toUpperCase();
  const statusOf=error=>Number(error?.status||0)||0;
  const retryableRangeError=error=>{
    const code=codeOf(error);
    if(code.startsWith("PDFJS_"))return false;
    const statusCode=statusOf(error);
    if(["LIBRARY_LOAD_CANCELLED","LIBRARY_CONTENT_INVALID","LIBRARY_BRIDGE_UNAVAILABLE","LIBRARY_BOOK_NOT_FOUND","LIBRARY_SOURCE_UNAVAILABLE","LIBRARY_SOURCE_NOT_PUBLIC","LIBRARY_SOURCE_TYPE_INVALID","LIBRARY_SOURCE_TOO_LARGE","LIBRARY_DATA_API_UNAVAILABLE"].includes(code))return false;
    if([400,401,403,404,409,413,415,416].includes(statusCode))return false;
    return true;
  };
  const recoverableWithFullFile=error=>{
    const code=codeOf(error);
    if(code.startsWith("PDFJS_"))return false;
    const statusCode=statusOf(error);
    if(["LIBRARY_LOAD_CANCELLED","LIBRARY_CONTENT_INVALID","LIBRARY_BRIDGE_UNAVAILABLE","LIBRARY_BOOK_NOT_FOUND","LIBRARY_SOURCE_UNAVAILABLE","LIBRARY_SOURCE_NOT_PUBLIC","LIBRARY_SOURCE_TYPE_INVALID","LIBRARY_SOURCE_TOO_LARGE","LIBRARY_DATA_API_UNAVAILABLE"].includes(code))return false;
    if([400,401,403,404,409,413,415,416].includes(statusCode))return false;
    return true;
  };
  const destroyLibraryLoadTask=async()=>{
    if(!libraryLoadTask)return;
    const task=libraryLoadTask;
    libraryLoadTask=null;
    try{await task.destroy();}catch{}
  };
  libraryCurrentBookId=String(bookId||"").toLowerCase();
  sourceMode="library-loading";
  el("learningDocumentDownload").disabled=false;
  el("learningDocumentDownload").textContent="Simpan Offline";
  void refreshOfflineUi(libraryCurrentBookId);
  libraryFirstPageVisible=false;
  libraryFirstPageVisibleAt=0;
  publishLibraryReaderActivity(true,{firstPageVisible:false});
  let contentInfo=null,loaded=null,module=null,loadError=null;
  const offlineStore=window.ArborLibraryOffline;
  try{
    const saved=await bounded(offlineStore?.getStatus?.(libraryCurrentBookId),15000,"LIBRARY_OFFLINE_STATUS_TIMEOUT");
    if(libraryDiagnostic)libraryDiagnostic.offlineState=saved?.completed?"ready":saved?.supported===false?"unsupported":saved?.downloadedBytes>0?"partial":"none";
    if(serial!==renderSerial)return false;
    if(saved?.completed){
      status("Membuka salinan offline dari perangkat…","working");
      for(let offlineAttempt=0;offlineAttempt<2;offlineAttempt++){
      try{
      module=await bounded(pdfjs({retry:offlineAttempt>0}),15000,"PDFJS_LOAD_TIMEOUT");
      if(serial!==renderSerial)return false;
      noteLibraryDiagnostic("document_parse");
      const offlineOpen=Promise.resolve(offlineStore.openDocument(libraryCurrentBookId,module));
      void offlineOpen.then(value=>{if(openingController.signal.aborted)void value?.task?.destroy?.().catch?.(()=>{});},()=>{});
      const local=await bounded(offlineOpen,15000,"LIBRARY_OFFLINE_OPEN_TIMEOUT");
      if(local?.task){
        libraryLoadTask=local.task;
        loaded=await bounded(local.task.promise,30000,"LIBRARY_OFFLINE_PARSE_TIMEOUT");
        if(libraryLoadTask===local.task)libraryLoadTask=null;
        if(serial!==renderSerial){await loaded?.destroy?.().catch(()=>{});return false;}
        libraryContentBytes=Number(local.totalBytes||saved.totalBytes||0)||0;
        updateLibraryDiagnosticTotalBytes(libraryContentBytes);
        updateLibraryFailureMatrix({totalBytes:libraryContentBytes});
        noteLibraryFailureMatrixMark("documentParseReady");
        pdfDoc=loaded;
        sourceMode="library-offline";
        libraryContentBytes=Number(local.totalBytes||saved.totalBytes||0)||0;
        el("learningDocumentDownload").disabled=false;
        await renderLibraryFirstPage();
        if(pdfDoc!==loaded)return false;
        scheduleDocumentNavigation(loaded);
        void refreshOfflineUi(libraryCurrentBookId);
        status("Buku dibuka langsung dari penyimpanan offline Arbor Vitae.");
        return true;
      }
      break;
      }catch(error){
        await destroyLibraryLoadTask();
        if(offlineAttempt||!['PDFJS_WORKER_FAILED','PDFJS_VERSION_MISMATCH','PDFJS_LOAD_TIMEOUT','PDFJS_MODULE_FETCH_FAILED','PDFJS_CACHE_MISMATCH'].includes(error.code))throw error;
      }
      }
    }
  }catch(error){
    if(serial!==renderSerial)return false;
    loadError=error;
    await destroyLibraryLoadTask();
    if(String(error?.code||'').startsWith('PDFJS_')){
      finishLibraryDiagnostic(libraryDiagnosticResultForError(error),error);
      failLibraryOpening(bookId);status(runtimeFailureMessage(error),'error',true);return false;
    }
  }
  const inspect=window.ACMS_APP_BRIDGE?.requestLearningLibraryContentInfo;
  const contentInfoPromise=typeof inspect==="function"
    ? bounded(inspect(bookId,{signal:openingController.signal}),15000,"LIBRARY_INFO_TIMEOUT").catch(()=>null)
    : Promise.resolve(null);
  const primaryModulePromise=bounded(pdfjs(),15000,"PDFJS_LOAD_TIMEOUT");
  let firstPagePainted=false,openedDocument=null;
  void contentInfoPromise.then(value=>{
    if(serial!==renderSerial&&(!openedDocument||pdfDoc!==openedDocument))return;
    contentInfo=value;libraryContentBytes=Number(value?.totalBytes||0)||0;
    if(libraryDiagnostic?.result==="pending"&&["google_drive","r2_object"].includes(value?.sourceProvider))libraryDiagnostic.sourceProvider=value.sourceProvider;
    if(libraryDiagnostic?.result==="pending"&&value?.httpStatus===200)libraryDiagnostic.httpStatus=200;
    updateLibraryDiagnosticTotalBytes(libraryContentBytes);
    updateLibraryFailureMatrix({totalBytes:libraryContentBytes,fullBufferEligible:libraryFullBufferEligible(value||{})});
    noteLibraryFailureMatrixMark("contentInfoReady");
    void refreshOfflineUi(libraryCurrentBookId);
    if(firstPagePainted&&pdfDoc===openedDocument&&libraryContentBytes>LIBRARY_TEMP_BUFFER_MIN_BYTES)startLibraryWarmSession(bookId,libraryContentBytes);
  });
  try{
    let firstModuleError=null;
    await primaryModulePromise.then(value=>{if(serial!==renderSerial)return;module=value;noteLibraryFailureMatrixMark("pdfjsModuleReady");noteLibraryDiagnostic("document_parse");}).catch(error=>{firstModuleError=error;});
    if(!module&&firstModuleError){
      if(serial!==renderSerial)return false;
      status("Mesin PDF belum siap. Mencoba memuat ulang sekali…","working");
      try{
        module=await bounded(pdfjs({retry:true}),15000,"PDFJS_RETRY_TIMEOUT");
        if(serial!==renderSerial)return false;
        noteLibraryFailureMatrixMark("pdfjsModuleReady");
        noteLibraryDiagnostic("document_parse");
      }catch(secondModuleError){
        loadError=secondModuleError||firstModuleError;
      }
    }
    if(serial!==renderSerial)return false;
    if(module){
      const request=window.ACMS_APP_BRIDGE?.requestLearningLibraryDocument;
      if(typeof request!=="function")throw Error("LIBRARY_BRIDGE_UNAVAILABLE");
      const loadRange=()=>request(bookId,async options=>{
        if(serial!==renderSerial)throw Error("LIBRARY_LOAD_CANCELLED");
        if(openingBudget!==libraryFirstPageBudgetSerial||remainingLibraryFirstPageMs()<=0)throw Object.assign(Error("LIBRARY_LOAD_TIMEOUT"),{code:"LIBRARY_LOAD_TIMEOUT"});
        const url=new URL(options.url,location.origin);
        if(url.origin!==location.origin||!/^\/api\/learning\/library\/books\/[0-9a-f-]{36}\/content$/i.test(url.pathname)||url.search||url.hash)throw Error("LIBRARY_CONTENT_INVALID");
        await destroyLibraryLoadTask();
        if(serial!==renderSerial)throw Error("LIBRARY_LOAD_CANCELLED");
        noteLibraryDiagnostic("document_parse");
        libraryLoadTask=module.getDocument({url:url.href,httpHeaders:options.httpHeaders,withCredentials:true,disableRange:false,disableStream:true,disableAutoFetch:true,rangeChunkSize:LIBRARY_RANGE_CHUNK_BYTES});
        libraryLoadTask.onProgress=progress=>{
          const bytes=Number(progress?.loaded);
          if(libraryDiagnostic?.result==="pending"&&serial===renderSerial&&Number.isSafeInteger(bytes)&&bytes>=0)libraryDiagnostic.bytesReceived=Math.max(libraryDiagnostic.bytesReceived,bytes);
        };
        let timer;
        try{
          return await Promise.race([libraryLoadTask.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error("LIBRARY_LOAD_TIMEOUT"),{code:"LIBRARY_LOAD_TIMEOUT"})),remainingLibraryFirstPageMs());})]);
        }finally{clearTimeout(timer);}
      });
      for(let attempt=1;attempt<=2&&!loaded&&remainingLibraryFirstPageMs()>0;attempt++){
        updateLibraryFailureMatrix({streamAttempts:attempt,streamRetries:Math.max(0,attempt-1)});
        noteLibraryFailureMatrixMark("streamAttempt"+attempt+"Started");
        try{
          if(attempt>1){
            status("Streaming buku terputus. Mencoba menyambungkan ulang sekali…","working");
            await wait(350);
            if(serial!==renderSerial)return false;
          }
          loaded=await bounded(loadRange(),remainingLibraryFirstPageMs(),"LIBRARY_LOAD_TIMEOUT");
          if(serial!==renderSerial){await loaded?.destroy?.().catch?.(()=>{});return false;}
          if(loaded)noteLibraryFailureMatrixMark("streamAttempt"+attempt+"Ready");
          if(loaded)noteLibraryFailureMatrixMark("documentParseReady");
        }catch(error){
          loadError=error;
          if(serial!==renderSerial)return false;
          if(libraryFailureMatrix?.result==="pending"&&libraryFailureMatrix.streamFailures.length<2){
            const code=cleanLibraryDiagnosticToken(error?.code);
            libraryFailureMatrix.streamFailures.push({attempt,stage:"DOCUMENT_PARSE",code:LIBRARY_DIAGNOSTIC_ERROR_CODES.has(code)?code:"UNCLASSIFIED_ERROR",elapsedMs:Math.max(0,Math.round(performance.now()-libraryFailureMatrix.startedAt))});
            noteLibraryFailureMatrixMark("streamAttempt"+attempt+"Failed");
          }
          await destroyLibraryLoadTask();
          if(attempt===1&&["PDFJS_WORKER_FAILED","PDFJS_VERSION_MISMATCH"].includes(codeOf(error))){
            status("Mesin PDF belum siap. Mencoba memuat ulang sekali…","working");
            module=await bounded(pdfjs({retry:true}),15000,"PDFJS_RETRY_TIMEOUT");
            if(serial!==renderSerial)return false;
            continue;
          }
          // Deadline timers can fire just before the fractional deadline.
          // A budget timeout is terminal even if the clock reports a remainder.
          if(codeOf(error)==="LIBRARY_LOAD_TIMEOUT"||!retryableRangeError(error))break;
        }
      }
    }
  }catch(error){loadError=error;}
  if(serial!==renderSerial){if(loaded)await loaded.destroy().catch(()=>{});return false;}
  if(!loaded&&module&&recoverableWithFullFile(loadError)){
    await destroyLibraryLoadTask();
    status("Memeriksa jalur pemulihan aman untuk buku ini…","working");
    try{
      const inspect=window.ACMS_APP_BRIDGE?.requestLearningLibraryContentInfo;
      const fetchBytes=window.ACMS_APP_BRIDGE?.requestLearningLibraryPdfBytes;
      if(typeof inspect!=="function"||typeof fetchBytes!=="function")throw Error("LIBRARY_BRIDGE_UNAVAILABLE");
      noteLibraryDiagnostic("content_info");
      const recoveryInfo=contentInfo||await contentInfoPromise||{totalBytes:0,fullBufferAllowed:false};
      updateLibraryDiagnosticTotalBytes(recoveryInfo?.totalBytes);
      updateLibraryFailureMatrix({totalBytes:Number(recoveryInfo?.totalBytes||0)||0,fullBufferEligible:libraryFullBufferEligible(recoveryInfo||{})});
      noteLibraryFailureMatrixMark("recoveryInfoReady");
      if(serial!==renderSerial)return false;

      const recoveryDecision=await requestLibraryRecoveryDecision({
        totalBytes:Number(recoveryInfo?.totalBytes||0)||0,
        fullBufferAllowed:recoveryInfo?.fullBufferAllowed===true
      });
      if(serial!==renderSerial)return false;
      updateLibraryFailureMatrix({fullBufferDecision:recoveryDecision});

      if(recoveryDecision==="retry"){
        finishLibraryDiagnostic("cancelled",{code:"LIBRARY_RECOVERY_RETRY",name:"AbortError"});
        setLoadingState("loading");
        status("Mencoba streaming buku kembali…","working");
        setTimeout(()=>{if(libraryRetryBook?.bookId===bookId)void openLibraryBook(bookId,metadata);},0);
        return null;
      }
      if(recoveryDecision!=="full"){
        finishLibraryDiagnostic("cancelled",{code:"LIBRARY_RECOVERY_CANCELLED",name:"AbortError"});
        close();
        return false;
      }
      if(!libraryFullBufferEligible(recoveryInfo||{}))throw Object.assign(Error("LIBRARY_FULL_BUFFER_FORBIDDEN"),{code:"LIBRARY_FULL_BUFFER_FORBIDDEN"});

      beginLibraryFirstPageBudget();

      updateLibraryFailureMatrix({fullBufferAttempted:true});
      noteLibraryFailureMatrixMark("fullBufferStarted");
      setLoadingState("loading");
      status("Memuat seluruh PDF ke memori perangkat sesuai pilihan Anda…","working");
      const bytes=await bounded(fetchBytes(bookId,{contentInfo:recoveryInfo,signal:openingController.signal}),LIBRARY_FIRST_PAGE_HARD_MS,"LIBRARY_FULL_BUFFER_TIMEOUT");
      if(serial!==renderSerial)return false;
      if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>MAX_LOCAL_BYTES)throw Object.assign(Error("LIBRARY_FULL_BUFFER_FORBIDDEN"),{code:"LIBRARY_FULL_BUFFER_FORBIDDEN"});
      noteLibraryFailureMatrixMark("fullBufferReady");
      if(serial!==renderSerial)return false;
      noteLibraryDiagnostic("document_parse");
      const fullTask=module.getDocument({data:new Uint8Array(bytes)});
      libraryLoadTask=fullTask;
      loaded=await bounded(fullTask.promise,30000,"LIBRARY_DOCUMENT_PARSE_TIMEOUT");
      if(libraryLoadTask===fullTask)libraryLoadTask=null;
      if(serial!==renderSerial){await loaded?.destroy?.().catch?.(()=>{});return false;}
      if(loaded)noteLibraryFailureMatrixMark("documentParseReady");
    }catch(error){loadError=error;}
  }
  if(serial!==renderSerial){if(loaded)await loaded.destroy().catch(()=>{});return false;}
  if(!loaded){
    finishLibraryDiagnostic(libraryDiagnosticResultForError(loadError),loadError);
    const code=codeOf(loadError);
    const message=String(loadError?.name||'').toUpperCase()==='INVALIDPDFEXCEPTION'?"Sumber yang diterima bukan PDF yang valid atau struktur PDF rusak. Salinan offline tetap dipertahankan.":
      code==="LIBRARY_BOOK_NOT_FOUND"||code==="LIBRARY_SOURCE_UNAVAILABLE"?"Buku atau sumber PDF belum dapat diakses.":
      code==="LIBRARY_SOURCE_NOT_PUBLIC"?"PDF Google Drive tidak lagi dapat dibaca. Hubungi Administrator.":
      code==="LIBRARY_SOURCE_TYPE_INVALID"?"Sumber buku tidak mengembalikan PDF yang valid.":
      code==="LIBRARY_DATA_API_UNAVAILABLE"?"Verifikasi akses katalog sedang tidak tersedia.":
      code==="LIBRARY_CONTENT_TIMEOUT"?"Pengambilan PDF melewati batas waktu. Periksa koneksi lalu coba kembali.":
      code==="LIBRARY_STREAM_RETRY_EXHAUSTED"||code==="LIBRARY_FULL_BUFFER_FORBIDDEN"||code==="LIBRARY_FULL_BUFFER_UNAVAILABLE"?"Streaming buku gagal setelah percobaan ulang. File penuh tidak diunduh untuk melindungi memori perangkat. Periksa koneksi lalu buka buku kembali.":
      code==="LIBRARY_LOAD_TIMEOUT"?"Streaming buku melewati batas waktu setelah percobaan ulang. Periksa koneksi lalu buka buku kembali.":
      code==="PDFJS_ASSET_MISSING"?"Aset mesin PDF tidak tersedia di server (404). Sampaikan kode diagnostik ke administrator.":
      code==="PDFJS_WORKER_FAILED"||code==="PDFJS_WORKER_TIMEOUT"?"Worker PDF gagal dimulai setelah pemulihan otomatis. Dokumen offline tetap tersimpan. Coba lagi ketika koneksi tersedia; kode diagnostik dapat disampaikan ke administrator.":
      code==="PDFJS_CACHE_MISMATCH"?"Aset reader tidak cocok setelah pemulihan cache. Dokumen offline tetap tersimpan. Coba lagi ketika koneksi tersedia.":
      code==="PDFJS_ASSET_MIME"||code==="PDFJS_VERSION_MISMATCH"?"Aset mesin PDF tidak cocok setelah pemulihan otomatis. Coba lagi ketika koneksi tersedia; kode diagnostik dapat disampaikan ke administrator.":
      code==="PDFJS_MODULE_FETCH_FAILED"?"Mesin PDF gagal dimuat. Periksa koneksi, lalu coba lagi. Kode diagnostik tersedia untuk administrator.":
      code==="PDFJS_LOAD_TIMEOUT"||code==="PDFJS_RETRY_TIMEOUT"?"Mesin PDF belum berhasil dimuat setelah percobaan ulang. Muat ulang halaman lalu buka buku kembali.":
      Number(loadError?.status)===401||Number(loadError?.status)===403?"Sesi atau izin membaca buku perlu diperbarui.":
      "PDF buku belum dapat dimuat setelah percobaan ulang. Coba kembali atau hubungi Administrator.";
    publishLibraryReaderActivity(false);
    failLibraryOpening(bookId);status(message,"error",true);return false;
  }
  libraryLoadTask=null;
  pdfDoc=loaded;
  openedDocument=loaded;
  sourceMode="library-pdfjs";
  el("learningDocumentDownload").disabled=false;
  try{
    await renderLibraryFirstPage();
    if(pdfDoc!==loaded)return false;
    firstPagePainted=true;
    scheduleDocumentNavigation(loaded);
    void refreshOfflineUi(libraryCurrentBookId);
    status("Buku Encephalon dibuka di Arbor Vitae.");
    if(libraryContentBytes>LIBRARY_TEMP_BUFFER_MIN_BYTES)startLibraryWarmSession(bookId,libraryContentBytes);
    return true;
  }catch(error){
    if(pdfDoc!==loaded)return false;
    finishLibraryDiagnostic(libraryDiagnosticResultForError(error),error);
    if(pdfDoc===loaded){failLibraryOpening(bookId);status("Halaman PDF gagal dirender. Coba buka buku kembali.","error",true);}
    return false;
  }
}

async function extract(){
  if(!pdfDoc){
    status("Ekstraksi teks hanya tersedia untuk PDF yang dirender langsung.","error");
    return;
  }
  try{
    const page=await pdfDoc.getPage(pageNumber);
    const content=await page.getTextContent();
    const text=(content.items||[]).map(item=>String(item?.str||"")).filter(Boolean).join(" ").replace(/\s+/g," ").trim();
    el("learningDocumentTextOutput").textContent=text||"[Text layer kosong; gunakan OCR halaman.]";
    el("learningDocumentTextPanel").classList.remove("hidden");
    status(text?"Teks native berhasil diekstrak.":"Text layer kosong; OCR disarankan.");
  }catch(error){
    status("Ekstraksi teks gagal: "+String(error?.message||error),"error");
  }
}

async function ocr(){
  const canvas=el("learningDocumentCanvas");
  if(!pdfDoc||canvas.hidden){
    status("OCR lokal memerlukan halaman PDF yang dirender di canvas.","error");
    return;
  }
  try{
    const Tesseract=await tess();
    const result=await Tesseract.recognize(canvas,"eng+ind",{
      logger:event=>{
        if(event?.status&&Number.isFinite(event.progress)){
          status("OCR: "+event.status+" "+Math.round(event.progress*100)+"%","working");
        }
      }
    });
    const text=String(result?.data?.text||"").trim();
    el("learningDocumentTextOutput").textContent=text||"[OCR tidak menemukan teks.]";
    el("learningDocumentTextPanel").classList.remove("hidden");
    status(text?"OCR halaman selesai di perangkat.":"OCR selesai tanpa teks.");
  }catch(error){
    status("OCR gagal: "+String(error?.message||error),"error");
  }
}

async function destinationPage(dest,doc=pdfDoc){
  try{
    if(!doc||doc!==pdfDoc)return null;
    let resolved=dest;
    if(typeof resolved==="string")resolved=await doc.getDestination(resolved);
    if(doc!==pdfDoc)return null;
    if(!Array.isArray(resolved)||!resolved.length)return null;
    const first=resolved[0];
    if(Number.isInteger(first))return first+1;
    const index=await doc.getPageIndex(first);
    return index+1;
  }catch{return null;}
}

async function flattenOutline(items,depth=0,out=[],doc=pdfDoc){
  for(const item of items||[]){
    if(doc!==pdfDoc)break;
    const target=await destinationPage(item.dest,doc);
    out.push({title:String(item.title||"Bagian"),page:target,depth});
    if(item.items?.length)await flattenOutline(item.items,depth+1,out,doc);
  }
  return out;
}

async function buildOutline(){
  const list=el("learningDocumentOutlineList");
  if(!list||!pdfDoc||outlineDoc===pdfDoc)return;
  const doc=pdfDoc;outlineDoc=doc;
  list.replaceChildren();
  let outline=[];
  try{outline=await doc.getOutline()||[];}catch{}
  const flat=await flattenOutline(outline,0,[],doc);
  if(pdfDoc!==doc)return;
  if(!flat.length){
    const empty=document.createElement("p");
    empty.className="learning-document-sidebar-empty";
    empty.textContent="PDF ini tidak menyediakan daftar isi/bookmark.";
    list.appendChild(empty);
    return;
  }
  const fragment=document.createDocumentFragment();
  for(const item of flat){
    const button=document.createElement("button");
    button.type="button";
    button.className="learning-document-outline-item";
    button.style.setProperty("--outline-depth",String(Math.min(4,item.depth)));
    button.textContent=item.title+(item.page?" · "+item.page:"");
    button.disabled=!item.page;
    if(item.page){
      button.dataset.documentPage=String(item.page);
      button.addEventListener("click",()=>void render(item.page));
    }
    fragment.appendChild(button);
  }
  list.appendChild(fragment);
}

async function renderThumbnail(pageNo,host){
  if(!pdfDoc||host.dataset.rendered==="true"||host.dataset.rendered==="loading")return;
  if(pagePreRenderTask||pagePreRenderTimer){setTimeout(()=>void renderThumbnail(pageNo,host),300);return;}
  host.dataset.rendered="loading";
  try{
    const page=await pdfDoc.getPage(pageNo);
    const base=page.getViewport({scale:1});
    const cssWidth=112;
    const scale=cssWidth/base.width;
    const dpr=Math.max(1,Math.min(1.5,Number(window.devicePixelRatio)||1));
    const viewport=page.getViewport({scale:scale*dpr});
    const canvas=document.createElement("canvas");
    canvas.setAttribute("aria-hidden","true");
    canvas.width=Math.ceil(viewport.width);
    canvas.height=Math.ceil(viewport.height);
    canvas.style.width=cssWidth+"px";
    canvas.style.height=Math.round(base.height*scale)+"px";
    await page.render({canvasContext:canvas.getContext("2d",{alpha:false}),viewport}).promise;
    if(!host.isConnected)return;
    host.replaceChildren(canvas);
    host.dataset.rendered="true";
  }catch{
    host.dataset.rendered="error";
  }
}

function buildPageList(){
  const list=el("learningDocumentPageList");
  if(!list||!pdfDoc||pageListDoc===pdfDoc)return;
  pageListDoc=pdfDoc;
  list.replaceChildren();
  thumbnailObserver?.disconnect?.();
  const fragment=document.createDocumentFragment();
  for(let page=1;page<=pdfDoc.numPages;page++){
    const button=document.createElement("button");
    button.type="button";
    button.className="learning-document-page-thumb";
    button.dataset.documentPage=String(page);
    button.setAttribute("aria-label","Buka halaman "+page);
    const host=document.createElement("span");
    host.className="learning-document-page-thumb-preview";
    host.dataset.thumbnailPage=String(page);
    host.setAttribute("aria-hidden","true");
    const label=document.createElement("span");
    label.className="learning-document-page-thumb-label";
    label.textContent=String(page);
    button.append(host,label);
    button.addEventListener("click",()=>void render(page));
    fragment.appendChild(button);
  }
  list.appendChild(fragment);
  if("IntersectionObserver" in window){
    thumbnailObserver=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        const host=entry.target;
        thumbnailObserver.unobserve(host);
        void renderThumbnail(Number(host.dataset.thumbnailPage),host);
      }
    },{root:list,rootMargin:"180px"});
    list.querySelectorAll("[data-thumbnail-page]").forEach(host=>thumbnailObserver.observe(host));
  }else{
    list.querySelectorAll("[data-thumbnail-page]").forEach((host,index)=>{
      if(index<12)void renderThumbnail(Number(host.dataset.thumbnailPage),host);
    });
  }
}

async function prepareDocumentNavigation(){
  if(!pdfDoc)return;
  if(el("learningDocumentPageCount"))el("learningDocumentPageCount").textContent="/ "+pdfDoc.numPages;
}

function scheduleDocumentNavigation(doc=pdfDoc){
  const run=()=>{if(pdfDoc===doc)void prepareDocumentNavigation();};
  if(typeof window.requestIdleCallback==="function")window.requestIdleCallback(run,{timeout:1200});
  else setTimeout(run,0);
}

function setSidebarTab(tab){
  const outline=el("learningDocumentOutlinePanel");
  const pages=el("learningDocumentPagesPanel");
  const outlineButton=el("learningDocumentOutlineTab");
  const pagesButton=el("learningDocumentPagesTab");
  const isPages=tab==="pages";
  if(isPages)buildPageList();else void buildOutline();
  outline?.classList.toggle("hidden",isPages);
  pages?.classList.toggle("hidden",!isPages);
  outlineButton?.classList.toggle("active",!isPages);
  pagesButton?.classList.toggle("active",isPages);
  outlineButton?.setAttribute("aria-selected",String(!isPages));
  pagesButton?.setAttribute("aria-selected",String(isPages));
}

function toggleSidebar(force){
  const sidebar=el("learningDocumentSidebar");
  const toggle=el("learningDocumentSidebarToggle");
  if(!sidebar||!toggle)return;
  const open=typeof force==="boolean"?force:sidebar.classList.contains("hidden");
  sidebar.classList.toggle("hidden",!open);
  toggle.setAttribute("aria-expanded",String(open));
  if(open)setSidebarTab("outline");
  if(pdfDoc&&fitMode!=="actual")setTimeout(()=>void render(pageNumber,{preserveScroll:true}),60);
}

function nativeFullscreenActive(){
  return document.fullscreenElement===el("learningDocumentReader");
}

function syncAutoScroll(){
  const host=el('learningDocumentAutoScroll');if(!host)return;
  host.hidden=!nativeFullscreenActive();
  const button=el('learningDocumentAutoScrollToggle');
  button.disabled=!autoScrollRunning&&(!pdfDoc||!continuousMode()||libraryOpening||el('learningDocumentCanvas')?.hidden);
  button.textContent=autoScrollRunning?'Jeda':'Auto-scroll';
  button.setAttribute('aria-label',autoScrollRunning?'Jeda auto-scroll':'Mulai auto-scroll');
  button.setAttribute('aria-pressed',String(autoScrollRunning));
  button.title=button.disabled?'Buka PDF dalam mode vertikal untuk auto-scroll.':'Berhenti saat PDF disentuh atau Anda mulai mencatat.';
  if(host.hidden)host.querySelector('details').open=false;
}

function stopAutoScroll(){
  autoScrollRunning=false;cancelAnimationFrame(autoScrollFrame);autoScrollFrame=0;autoScrollLast=0;
  syncAutoScroll();
}

function tickAutoScroll(now){
  autoScrollFrame=0;
  if(!autoScrollRunning)return;
  if(!nativeFullscreenActive()||!pdfDoc||!continuousMode()||libraryOpening||document.hidden){stopAutoScroll();return;}
  const stage=el('learningDocumentStage');
  if(!fullscreenRestoring){
    const seconds=autoScrollLast?Math.min(100,Math.max(0,now-autoScrollLast))/1000:0;
    const end=Math.max(0,stage.scrollHeight-stage.clientHeight);
    autoScrollPosition=Math.min(end,autoScrollPosition+autoScrollSpeed*seconds);
    stage.scrollTop=autoScrollPosition;
    if(autoScrollPosition>=end){stopAutoScroll();return;}
  }
  autoScrollLast=now;autoScrollFrame=requestAnimationFrame(tickAutoScroll);
}

function initAutoScroll(){
  const reader=el('learningDocumentReader');if(!reader)return;
  const host=document.createElement('div');host.id='learningDocumentAutoScroll';host.className='av-reader-autoscroll';host.hidden=true;
  host.innerHTML='<button type="button" id="learningDocumentAutoScrollToggle" aria-pressed="false">Auto-scroll</button><details><summary>Kecepatan</summary><div class="av-reader-autoscroll-settings"><label for="learningDocumentAutoScrollSpeed">Kecepatan gulir</label><input id="learningDocumentAutoScrollSpeed" type="range" min="10" max="120" step="5" value="30" aria-describedby="learningDocumentAutoScrollHelp"><output for="learningDocumentAutoScrollSpeed" id="learningDocumentAutoScrollValue">30 px/detik</output><p id="learningDocumentAutoScrollHelp">Sentuh PDF atau mulai mencatat untuk menjeda.</p></div></details>';
  (reader.querySelector('.learning-document-reader-shell')||reader).append(host);
  el('learningDocumentAutoScrollToggle').addEventListener('click',()=>{
    if(autoScrollRunning){stopAutoScroll();return;}
    if(!pdfDoc||!continuousMode()||libraryOpening||!nativeFullscreenActive()||document.hidden)return;
    autoScrollRunning=true;autoScrollPosition=el('learningDocumentStage').scrollTop;autoScrollLast=0;
    syncAutoScroll();autoScrollFrame=requestAnimationFrame(tickAutoScroll);
  });
  el('learningDocumentAutoScrollSpeed').addEventListener('input',event=>{
    const value=Number(event.target.value);if(!Number.isFinite(value))return;
    autoScrollSpeed=Math.max(10,Math.min(120,value));
    el('learningDocumentAutoScrollValue').textContent=autoScrollSpeed+' px/detik';
  });
  const manual=event=>{if(!host.contains(event.target)&&autoScrollRunning)stopAutoScroll();};
  reader.addEventListener('pointerdown',manual,{capture:true,passive:true});
  reader.addEventListener('wheel',manual,{capture:true,passive:true});
  reader.addEventListener('focusin',event=>{if(event.target.matches('input,textarea,[contenteditable="true"]'))manual(event);});
  reader.addEventListener('keydown',event=>{
    if(host.contains(event.target)){
      if(event.key!=='Tab')event.stopPropagation();
      if(event.key==='Escape'&&host.querySelector('details').open){event.preventDefault();event.stopPropagation();host.querySelector('details').open=false;host.querySelector('summary').focus();}
    }else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End','Escape',' '].includes(event.key))manual(event);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAutoScroll();});
  document.addEventListener('click',event=>{if(!host.contains(event.target))host.querySelector('details').open=false;});
  syncAutoScroll();
}

function captureFullscreenSnapshot(){
  if(fullscreenSnapshot)return;
  fullscreenRestoreToken+=1;fullscreenRestoring=false;
  fullscreenSnapshot={
    pageNumber,
    zoom,
    fitMode,
    flowMode,
    stageAnchor:snapshotStageAnchor()
  };
}

async function restoreFullscreenSnapshot(){
  const snapshot=fullscreenSnapshot;
  fullscreenSnapshot=null;
  if(!snapshot||!pdfDoc)return;
  const token=++fullscreenRestoreToken,doc=pdfDoc;
  fullscreenRestoring=true;
  cancelAnimationFrame(continuousFrame);continuousFrame=0;
  clearPageRenderCache();
  fullscreenResizeGuardUntil=performance.now()+520;
  clearTimeout(resizeRenderTimer);
  pageNumber=snapshot.pageNumber;
  zoom=snapshot.zoom;
  fitMode=snapshot.fitMode;
  flowMode=snapshot.flowMode;
  applyPreferenceControls();

  try{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(token!==fullscreenRestoreToken||doc!==pdfDoc)return;
    await render(snapshot.pageNumber,{preserveScroll:false,stageAnchor:snapshot.stageAnchor});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(token!==fullscreenRestoreToken||doc!==pdfDoc)return;
    restoreStageAnchor(snapshot.stageAnchor);
    fullscreenResizeGuardUntil=performance.now()+180;
  }finally{
    if(token===fullscreenRestoreToken){
      fullscreenRestoring=false;
      if(doc===pdfDoc){requestContinuousViewport();scheduleInitialPagePreRender(pageNumber);}
    }
  }
}

function updateFullscreenUi(){
  if(!nativeFullscreenActive())stopAutoScroll();
  syncAutoScroll();
  const reader=el("learningDocumentReader");
  const active=nativeFullscreenActive();
  const wasActive=Boolean(reader?.classList.contains("is-fullscreen"));
  reader?.classList.toggle("is-fullscreen",active);
  const button=el("learningDocumentFullscreen");
  if(button){
    button.textContent=active?"Keluar":"Layar penuh";
    button.setAttribute('aria-label',active?'Keluar layar penuh':'Layar penuh');
    button.setAttribute("aria-pressed",String(active));
  }
  if(!active&&fullscreenSnapshot){
    void restoreFullscreenSnapshot();
    return;
  }
  if(active&&!wasActive&&pdfDoc&&fitMode!=="actual"){
    fullscreenResizeGuardUntil=performance.now()+420;
    clearTimeout(resizeRenderTimer);
    const doc=pdfDoc;
    setTimeout(()=>{if(nativeFullscreenActive()&&pdfDoc===doc&&!fullscreenRestoring)void render(pageNumber,{preserveScroll:true});},70);
  }
}

async function toggleFullscreen(){
  const reader=el("learningDocumentReader");
  if(!reader)return;
  if(nativeFullscreenActive()){
    fullscreenResizeGuardUntil=performance.now()+520;
    clearTimeout(resizeRenderTimer);
    await document.exitFullscreen?.();
    return;
  }
  if(!reader.requestFullscreen){
    status("Browser ini tidak mendukung layar penuh native.","error");
    return;
  }
  captureFullscreenSnapshot();
  fullscreenResizeGuardUntil=performance.now()+420;
  clearTimeout(resizeRenderTimer);
  try{
    await reader.requestFullscreen({navigationUI:"hide"});
    if(!nativeFullscreenActive())throw Error("FULLSCREEN_NOT_ACTIVE");
    updateFullscreenUi();
  }catch{
    fullscreenSnapshot=null;
    fullscreenResizeGuardUntil=0;
    reader.classList.remove("is-fullscreen");
    status("Layar penuh ditolak browser. Tampilan normal dipertahankan.","error");
  }
}

function atBoundary(direction){
  const stage=el("learningDocumentStage");
  if(!stage)return true;
  const epsilon=3;
  if(flowMode==="vertical"){
    if(direction>0)return stage.scrollTop+stage.clientHeight>=stage.scrollHeight-epsilon;
    return stage.scrollTop<=epsilon;
  }
  if(direction>0)return stage.scrollLeft+stage.clientWidth>=stage.scrollWidth-epsilon;
  return stage.scrollLeft<=epsilon;
}

function canPan(){
  const stage=el("learningDocumentStage");
  if(!stage)return false;
  return stage.scrollWidth>stage.clientWidth+3||stage.scrollHeight>stage.clientHeight+3;
}

function handleWheel(event){
  if(!pdfDoc)return;
  if(event.ctrlKey||event.metaKey){
    event.preventDefault();
    const factor=event.deltaY<0?1.1:.9;
    setZoom(zoom*factor,{defer:true,preserveScroll:true});
    return;
  }
  if(flowMode==="vertical")return;
  const now=Date.now();
  if(now<wheelLockedUntil)return;
  const mainDelta=flowMode==="vertical"
    ? event.deltaY
    : (Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:(event.shiftKey?event.deltaY:0));
  if(!mainDelta)return;
  const direction=mainDelta>0?1:-1;
  if(canPan()&&!atBoundary(direction))return;
  event.preventDefault();
  wheelAccumulator+=mainDelta;
  clearTimeout(wheelResetTimer);
  wheelResetTimer=setTimeout(()=>{wheelAccumulator=0;},180);
  if(Math.abs(wheelAccumulator)<80)return;
  wheelAccumulator=0;
  wheelLockedUntil=now+460;
  void navigate(direction,{edge:direction<0?"end":"start"});
}

function handlePointerDown(event){
  if(flowMode==="vertical")return;
  if(event.target?.closest?.(".av-pdf-text-layer"))return;
  if(!pdfDoc||event.pointerType==="mouse"&&event.button!==0)return;
  if(event.pointerType==="touch"&&!event.isPrimary){
    pointerGesture=null;
    return;
  }
  const stage=el("learningDocumentStage");
  if(!stage)return;
  if(event.pointerType!=="touch")stage.setPointerCapture?.(event.pointerId);
  pointerGesture={
    id:event.pointerId,
    startX:event.clientX,
    startY:event.clientY,
    lastX:event.clientX,
    lastY:event.clientY,
    startScrollLeft:stage.scrollLeft,
    startScrollTop:stage.scrollTop,
    startedAtPrevBoundary:atBoundary(-1),
    startedAtNextBoundary:atBoundary(1),
    startedAt:performance.now(),
    panning:false
  };
}

function handlePointerMove(event){
  if(flowMode==="vertical")return;
  if(!pointerGesture||pointerGesture.id!==event.pointerId)return;
  const stage=el("learningDocumentStage");
  if(!stage)return;
  pointerGesture.lastX=event.clientX;
  pointerGesture.lastY=event.clientY;
  const dx=event.clientX-pointerGesture.startX;
  const dy=event.clientY-pointerGesture.startY;
  if(canPan()&&(Math.abs(dx)>3||Math.abs(dy)>3)){
    event.preventDefault();
    pointerGesture.panning=true;
    stage.scrollLeft=pointerGesture.startScrollLeft-dx;
    stage.scrollTop=pointerGesture.startScrollTop-dy;
  }
}

function finishPointer(event){
  if(flowMode==="vertical"){pointerGesture=null;return;}
  if(!pointerGesture||pointerGesture.id!==event.pointerId)return;
  const stage=el("learningDocumentStage");
  if(!stage){pointerGesture=null;return;}
  const dx=(pointerGesture.lastX??event.clientX)-pointerGesture.startX;
  const dy=(pointerGesture.lastY??event.clientY)-pointerGesture.startY;
  const elapsed=performance.now()-pointerGesture.startedAt;
  const axisDelta=flowMode==="vertical"?dy:dx;
  const crossDelta=flowMode==="vertical"?dx:dy;
  const threshold=58;
  if(elapsed<900&&Math.abs(axisDelta)>threshold&&Math.abs(axisDelta)>Math.abs(crossDelta)*1.2){
    const direction=axisDelta<0?1:-1;
    const boundaryOk=direction>0?pointerGesture.startedAtNextBoundary:pointerGesture.startedAtPrevBoundary;
    if(!canPan()||boundaryOk)void navigate(direction,{edge:direction<0?"end":"start"});
  }
  pointerGesture=null;
}

function keyboardHandler(event){
  if(event.defaultPrevented)return;
  if(event.target.closest?.('#focusCompanionPanel'))return;
  const reader=el("learningDocumentReader");
  if(!reader||reader.classList.contains("hidden"))return;
  if(libraryShell&&event.key==='Tab'){
    const controls=[...reader.querySelectorAll('button,input,select,[tabindex="0"]')].filter(item=>!item.disabled&&item.getClientRects().length);
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&(event.target===first||!reader.contains(event.target))){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&(event.target===last||!reader.contains(event.target))){event.preventDefault();first?.focus();}
    return;
  }
  const tag=event.target?.tagName?.toLowerCase();
  const typing=tag==="input"||tag==="textarea"||tag==="select";
  if(event.key==="Escape"){
    const menu=reader.querySelector('.av-reader-mobile-menu[open]');
    if(menu){event.preventDefault();menu.open=false;menu.querySelector('summary')?.focus();return;}
    if(document.fullscreenElement===reader)return;
    event.preventDefault();
    close();
    return;
  }
  if(typing)return;
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key==="PageDown"||event.key==="ArrowRight"){
    event.preventDefault();
    void navigate(1);
  }else if(event.key==="PageUp"||event.key==="ArrowLeft"){
    event.preventDefault();
    void navigate(-1,{edge:"end"});
  }else if(event.key==="Home"){
    event.preventDefault();
    void render(1);
  }else if(event.key==="End"){
    event.preventDefault();
    if(pdfDoc)void render(pdfDoc.numPages);
  }else if(event.key==="+"||event.key==="="){
    event.preventDefault();
    setZoom(zoom+.1);
  }else if(event.key==="-"){
    event.preventDefault();
    setZoom(zoom-.1);
  }else if(event.key==="0"){
    event.preventDefault();
    setZoom(1);
  }else if((event.key==="f"||event.key==="F")&&!event.ctrlKey&&!event.metaKey){
    event.preventDefault();
    void toggleFullscreen();
  }
}

function open(book=null){
  discussionContext=null;discussionDocument=null;
  readerOwner=window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
  const reader=el("learningDocumentReader");
  const nextLibraryShell=Boolean(book?.id);
  if(nextLibraryShell){
    if(!libraryShell&&nonLibraryFlowMode===null)nonLibraryFlowMode=flowMode;
    flowMode="vertical";
  }else if(libraryShell&&FLOW_MODES.has(nonLibraryFlowMode)){
    flowMode=nonLibraryFlowMode;
    nonLibraryFlowMode=null;
  }
  libraryShell=nextLibraryShell;
  reader.classList.toggle('library-reading-view',libraryShell);
  reader.classList.remove('lesson-reading-view');
  reader.querySelectorAll('[data-lesson-file-menu]').forEach(menu=>menu.remove());
  el('learningDocumentReaderTitle').textContent=libraryShell?(book.title||'Buku tanpa judul'):'PDF Reader';
  el('learningDocumentReaderSubtitle').textContent=libraryShell?[book.author_text,book.edition].filter(Boolean).join(' · '):'Baca, ekstrak teks native, atau OCR halaman scan tanpa mengunggah dokumen ke backend Arbor Vitae.';
  el('learningDocumentLibraryBack')?.classList.toggle('hidden',!libraryShell);
  el('learningDocumentSearchToggle')?.classList.toggle('hidden',!libraryShell);
  if(libraryShell&&!shellBackground.length){
    shellBodyOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    let ancestor=reader;
    while(ancestor.parentElement){
      for(const sibling of ancestor.parentElement.children){if(sibling!==ancestor&&sibling.id!=='acmsCompanionOrb'&&!sibling.inert){sibling.inert=true;shellBackground.push(sibling);}}
      ancestor=ancestor.parentElement;if(ancestor===document.body)break;
    }
  }
  reader.classList.remove("hidden");
  reader.setAttribute("aria-hidden","false");
  applyPreferenceControls();
  el(libraryShell?'learningDocumentLibraryBack':"learningDocumentFileInput")?.focus({preventScroll:true});
}

function close(){
  discussionContext=null;discussionDocument=null;setCompanionOverlay(false);
  window.ArborPdfHighlights?.clear();
  const reader=el("learningDocumentReader");
  const wasLibrary=libraryShell;
  searchSerial++;
  el('learningDocumentSearchForm')?.classList.add('hidden');
  el('learningDocumentSearchToggle')?.setAttribute('aria-expanded','false');
  if(document.fullscreenElement===reader)void document.exitFullscreen?.();
  fullscreenFallback=false;
  fullscreenSnapshot=null;
  fullscreenRestoreToken+=1;fullscreenRestoring=false;
  reader.classList.remove("is-fullscreen");
  reader.classList.add("hidden");
  reader.setAttribute("aria-hidden","true");
  publishLibraryReaderActivity(false);
  if(wasLibrary&&libraryDiagnostic?.result==="pending")finishLibraryDiagnostic("cancelled",{code:"LIBRARY_LOAD_CANCELLED",name:"AbortError"});
  reset();
  shellBackground.forEach(item=>{item.inert=false;});shellBackground=[];
  if(wasLibrary)document.body.style.overflow=shellBodyOverflow;
  libraryShell=false;reader.classList.remove('library-reading-view');
  if(wasLibrary&&FLOW_MODES.has(nonLibraryFlowMode))flowMode=nonLibraryFlowMode;
  if(wasLibrary)nonLibraryFlowMode=null;
  applyPreferenceControls();
  status("Pilih PDF lokal atau masukkan tautan HTTPS.");
  if(wasLibrary)window.dispatchEvent(new CustomEvent('arbor-library-reader-close'));
  else el("learningOpenDocumentReaderButton")?.focus({preventScroll:true});
}

async function getSearchPageText(doc,pageNo){
  const key=Number(pageNo)||0;
  if(searchTextCache.has(key))return searchTextCache.get(key);
  const promise=doc.getPage(key).then(page=>page.getTextContent()).catch(error=>{
    searchTextCache.delete(key);
    throw error;
  });
  searchTextCache.set(key,promise);
  return promise;
}

async function searchBook(event){
  event.preventDefault();
  const query=String(el('learningDocumentSearchInput')?.value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('id');
  const output=el('learningDocumentSearchResult'),doc=pdfDoc,token=++searchSerial;
  if(!query||!doc){output.textContent='Masukkan kata pencarian setelah buku terbuka.';return;}
  clearSearchHighlight({repaint:true});
  output.textContent='Mencari...';
  const start=pageNumber;
  const traversal=Array.from({length:doc.numPages},(_,index)=>(start+index-1)%doc.numPages+1);
  searchScanCount=0;
  let bestFuzzy=null;

  const showEvidence=async(candidate,{fuzzy=false}={})=>{
    searchHighlight={
      page:candidate.page,
      query,
      evidence:candidate.text,
      items:candidate.items,
      matchType:fuzzy?"fuzzy":candidate.matchType,
      matchedText:candidate.matchedText,
      distance:candidate.distance,
      decisive:Boolean(candidate.decisive),
      rectCount:0,
      cssBounds:null,
      autoScroll:true
    };
    await render(candidate.page);
    if(token!==searchSerial||pdfDoc!==doc)return false;
    output.textContent=fuzzy
      ? 'Ditemukan "'+candidate.matchedText+'" pada halaman '+candidate.page+' · typo dinormalisasi · kata disorot'
      : 'Ditemukan pada halaman '+candidate.page+' · kata disorot';
    return true;
  };

  try{
    for(let batchStart=0;batchStart<traversal.length;batchStart+=SEARCH_TEXT_BATCH_SIZE){
      if(token!==searchSerial||pdfDoc!==doc)return;
      const numbers=traversal.slice(batchStart,batchStart+SEARCH_TEXT_BATCH_SIZE);
      const texts=await Promise.all(numbers.map(number=>getSearchPageText(doc,number)));
      searchScanCount+=numbers.length;
      if(token!==searchSerial||pdfDoc!==doc)return;

      let decisiveFuzzy=null;
      for(let index=0;index<numbers.length;index++){
        const number=numbers[index],evidence=buildSearchEvidence(texts[index],query);
        if(!evidence)continue;
        const candidate={...evidence,page:number,offset:batchStart+index+1};
        if(evidence.matchType!=="fuzzy"){
          await showEvidence(candidate);
          return;
        }
        if(!bestFuzzy||compareFuzzyEvidence(candidate,bestFuzzy)<0)bestFuzzy=candidate;
        if(candidate.decisive&&(!decisiveFuzzy||compareFuzzyEvidence(candidate,decisiveFuzzy)<0))decisiveFuzzy=candidate;
      }

      if(decisiveFuzzy){
        await showEvidence(decisiveFuzzy,{fuzzy:true});
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,0));
    }

    if(bestFuzzy){
      await showEvidence(bestFuzzy,{fuzzy:true});
      return;
    }
    output.textContent='Tidak ditemukan dalam teks buku.';
  }catch{if(token===searchSerial)output.textContent='Pencarian belum dapat diselesaikan.';}
}

async function download(){
  if(libraryShell&&libraryCurrentBookId){
    await libraryOfflineAction();
    return;
  }
  if(!downloadUrl)return;
  const anchor=document.createElement("a");
  anchor.href=downloadUrl;
  anchor.target="_blank";
  anchor.rel="noopener noreferrer";
  if(localUrl&&downloadUrl===localUrl)anchor.download=localFileName||"arbor-vitae-document.pdf";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function initMobileToolbar(){
  const reader=el('learningDocumentReader'),toolbar=reader.querySelector('.learning-document-toolbar');
  const actions=reader.querySelector('.learning-document-reader-header-actions');
  if(!toolbar||!actions)return;
  const menu=document.createElement('details');menu.className='av-reader-mobile-menu';
  menu.innerHTML='<summary aria-label="Pilihan buku">⋮</summary><div class="av-reader-mobile-menu-content"></div>';
  actions.append(menu);
  const content=menu.querySelector('div');
  const ids=['learningDocumentDownload','learningDocumentOfflineOpen','learningDocumentOfflineCancel','learningDocumentOfflineProgress'];
  const homes=new Map();
  for(const id of [...ids,'learningDocumentFullscreen']){
    const node=el(id),anchor=document.createComment(id+' position');node.before(anchor);homes.set(id,anchor);
  }
  const media=window.matchMedia('(max-width:720px)');
  const sync=()=>{
    menu.open=false;
    menu.hidden=reader.classList.contains('lesson-reading-view');
    const compact=media.matches&&reader.classList.contains('library-reading-view')&&!reader.classList.contains('lesson-reading-view');
    for(const id of ids){
      const node=el(id);
      if(compact)content.append(node);
      else if(reader.classList.contains('library-reading-view')&&id==='learningDocumentOfflineProgress')el('learningDocumentStatus').after(node);
      else if(reader.classList.contains('library-reading-view')&&id==='learningDocumentOfflineOpen')actions.append(node);
      else homes.get(id).after(node);
    }
    if(!compact&&reader.classList.contains('library-reading-view'))toolbar.append(el('learningDocumentDownload'));
    if(compact&&!nativeFullscreenActive())toolbar.append(el('learningDocumentFullscreen'));
    else if(reader.classList.contains('library-reading-view')&&!nativeFullscreenActive())el('learningDocumentDownload').before(el('learningDocumentFullscreen'));
    else homes.get('learningDocumentFullscreen').after(el('learningDocumentFullscreen'));
  };
  media.addEventListener('change',sync);sync();
  document.addEventListener('fullscreenchange',sync);
  new MutationObserver(sync).observe(reader,{attributes:true,attributeFilter:['class']});
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();menu.open=false;menu.querySelector('summary').focus();}});
  document.addEventListener('click',event=>{if(menu.open&&!menu.contains(event.target))menu.open=false;});
}

function init(){
  bindDiscussion();
  initAutoScroll();
  for(const [id,host] of [["learningDocumentFailureOffline",el("learningDocumentLoadingActions")],["learningDocumentRecoveryOffline",el("learningDocumentRecoveryConsent")?.querySelector(".learning-document-recovery-actions")||el("learningDocumentRecoveryConsent")]]){
    if(!host||el(id))continue;
    const button=document.createElement("button");button.id=id;button.type="button";button.className=id==="learningDocumentRecoveryOffline"?"button primary":"button";button.textContent="Simpan offline";
    button.addEventListener("click",()=>void libraryOfflineAction());host.prepend(button);
  }
  el("learningDocumentRecoveryFull")?.classList.remove("primary");
  const downloadButton=el("learningDocumentDownload");
  if(downloadButton&&!el("learningDocumentOfflineOpen")){
    const button=document.createElement("button");button.id="learningDocumentOfflineOpen";button.type="button";button.className="button";button.textContent="Buka salinan offline";button.hidden=true;
    button.addEventListener("click",()=>{if(lessonReader)void openLessonPdf(lessonReader.material,lessonReader.read,lessonReader.options);else if(libraryRetryBook)void openLibraryBook(libraryRetryBook.bookId,libraryRetryBook.metadata);});downloadButton.after(button);
  }
  if(!el("learningDocumentReader"))return;
  readPreferences();
  applyPreferenceControls();
  reset();
  initMobileToolbar();

  el("learningOpenDocumentReaderButton")?.addEventListener("click",open);
  el("learningDocumentReaderClose")?.addEventListener("click",close);
  el('learningDocumentLibraryBack')?.addEventListener('click',close);
  el('learningDocumentSearchToggle')?.addEventListener('click',()=>{
    const form=el('learningDocumentSearchForm'),expanded=form.classList.toggle('hidden')===false;
    el('learningDocumentSearchToggle').setAttribute('aria-expanded',String(expanded));
    if(expanded)el('learningDocumentSearchInput')?.focus();else searchSerial++;
  });
  el('learningDocumentSearchForm')?.addEventListener('submit',event=>void searchBook(event));
  el('learningDocumentSearchInput')?.addEventListener('input',()=>{
    searchSerial++;
    clearSearchHighlight({repaint:true});
    if(el('learningDocumentSearchResult'))el('learningDocumentSearchResult').textContent='';
  });
  el("learningDocumentFullscreen")?.addEventListener("click",()=>void toggleFullscreen());
  el("learningDocumentSidebarToggle")?.addEventListener("click",()=>toggleSidebar());
  el("learningDocumentSidebarClose")?.addEventListener("click",()=>toggleSidebar(false));
  el("learningDocumentOutlineTab")?.addEventListener("click",()=>setSidebarTab("outline"));
  el("learningDocumentPagesTab")?.addEventListener("click",()=>setSidebarTab("pages"));

  el("learningDocumentFileInput")?.addEventListener("change",event=>{
    const file=event.target.files?.[0];
    if(file)void local(file);
    event.target.value="";
  });
  el("learningDocumentOpenUrlButton")?.addEventListener("click",()=>void remote(el("learningDocumentUrlInput")?.value));
  el("learningDocumentPrevPage")?.addEventListener("click",()=>void navigate(-1,{edge:"end"}));
  el("learningDocumentNextPage")?.addEventListener("click",()=>void navigate(1));
  const commitPageInput=value=>{
    clearTimeout(resizeRenderTimer);resizeRenderTimer=0;
    clearTimeout(zoomRenderTimer);zoomRenderTimer=0;
    void render(value);
  };
  el("learningDocumentPageInput")?.addEventListener("change",event=>commitPageInput(event.target.value));
  el("learningDocumentNeuroScribe")?.addEventListener("click",event=>{
    if(!pdfDoc){status("Buka PDF terlebih dahulu untuk mencatat sumber.","warning");return;}
    const documentId=lessonReader?"":libraryCurrentBookId||libraryActiveBookId;
    const key=lessonReader?`lesson:${lessonReader.material.id}`:documentId||`local:${pdfDoc?.fingerprints?.[0]||localFileName}`;
    window.ArborNeuroScribe?.capture({key,title:el("learningDocumentReaderTitle")?.textContent||localFileName||"PDF",menu:lessonReader?"Ruang Pelajaran":"Encephalon",documentId},event.currentTarget);
  });
  el("learningDocumentPageInput")?.addEventListener("keydown",event=>{
    if(event.key==="Enter"){
      event.preventDefault();
      const target=event.currentTarget,requested=target.value;
      target.blur();
      if(Number(requested)!==pageNumber)commitPageInput(requested);
    }
  });

  el("learningDocumentZoomOut")?.addEventListener("click",()=>setZoom(zoom-.1));
  el("learningDocumentZoomIn")?.addEventListener("click",()=>setZoom(zoom+.1));
  el("learningDocumentFitMode")?.addEventListener("change",event=>{
    if(FIT_MODES.has(event.target.value)){
      fitMode=event.target.value;
      zoom=1;
      clearPageRenderCache();
      savePreferences();
      applyPreferenceControls();
      if(pdfDoc)void render(pageNumber);
    }
  });
  el("learningDocumentFlowMode")?.addEventListener("change",event=>{
    if(FLOW_MODES.has(event.target.value)){
      flowMode=event.target.value;
      savePreferences();
      applyPreferenceControls();
      if(pdfDoc)void render(pageNumber,{preserveScroll:true});
    }
  });

  el("learningDocumentExtractText")?.addEventListener("click",()=>void extract());
  el("learningDocumentOcrPage")?.addEventListener("click",()=>void ocr());
  el("learningDocumentRetry")?.addEventListener("click",()=>void retryLibraryReader());
  el("learningDocumentFailureBack")?.addEventListener("click",close);
  el("learningDocumentCopyDiagnostic")?.addEventListener("click",()=>void copyLibraryDiagnostic());
  el("learningDocumentRecoveryFull")?.addEventListener("click",()=>settleLibraryRecoveryDecision("full"));
  el("learningDocumentRecoveryRetry")?.addEventListener("click",()=>settleLibraryRecoveryDecision("retry"));
  el("learningDocumentRecoveryBack")?.addEventListener("click",()=>settleLibraryRecoveryDecision("back"));
  el("learningDocumentDownload")?.addEventListener("click",download);
  el("learningDocumentOfflineCancel")?.addEventListener("click",()=>void cancelLibraryOffline());
  window.addEventListener("arbor-library-offline-change",event=>{if(String(event?.detail?.bookId||"")===libraryCurrentBookId)void refreshOfflineUi(libraryCurrentBookId);});
  el("learningDocumentCopyText")?.addEventListener("click",async()=>{
    try{
      await navigator.clipboard.writeText(el("learningDocumentTextOutput")?.textContent||"");
      status("Teks disalin.");
    }catch{
      status("Penyalinan otomatis ditolak browser.","error");
    }
  });

  const stage=el("learningDocumentStage");
  stage?.addEventListener("wheel",handleWheel,{passive:false});
  stage?.addEventListener("scroll",requestContinuousViewport,{passive:true});
  stage?.addEventListener("pointerdown",handlePointerDown,{passive:false});
  stage?.addEventListener("pointermove",handlePointerMove,{passive:false});
  stage?.addEventListener("pointerup",finishPointer,{passive:false});
  stage?.addEventListener("pointercancel",finishPointer,{passive:false});

  document.addEventListener("keydown",keyboardHandler);
  document.addEventListener("fullscreenchange",updateFullscreenUi);

  if("ResizeObserver" in window&&stage){
  resizeObserver=new ResizeObserver(()=>{
      positionNativeTextLayer();
      clearTimeout(resizeRenderTimer);
      const guardedUntil=Math.max(fullscreenResizeGuardUntil,zoomResizeGuardUntil);
      if(!pdfDoc||fitMode==="actual"||performance.now()<guardedUntil)return;
      resizeRenderTimer=setTimeout(()=>{
        if(performance.now()<Math.max(fullscreenResizeGuardUntil,zoomResizeGuardUntil))return;
        clearPageRenderCache();
        void render(pageNumber,{preserveScroll:true}).catch(()=>{});
      },120);
    });
    resizeObserver.observe(stage);
  }
}

document.readyState==="loading"
  ? document.addEventListener("DOMContentLoaded",init,{once:true})
  : init();

window.ArborDocumentReader=Object.freeze({
  version:VERSION,
  open,
  openLibraryBook,
  openLessonPdf,
  prepareLessonOffline,
  prepareOfflineRuntime:prepareLessonOffline,
  goToPage:(page)=>render(Math.max(1,Math.min(Number(pdfDoc?.numPages||1),Number(page)||1))),
  close,
  normalizeRemote,
  getDiagnosticReport:libraryDiagnosticShareCode,
  getDiscussionContext,
  offerDiscussion,
  activateDiscussion,
  setCompanionOverlay,
  captureVisibleImage:discussionImage,
  getFailureMatrixSnapshot:libraryFailureMatrixSnapshot,
  getState:()=>Object.freeze({
    sourceMode,
    pageNumber,
    pageCount:Number(pdfDoc?.numPages||0),
    zoom,
    fitMode,
    effectiveFitMode:effectiveFitMode(),
    flowMode,
    fullscreen:nativeFullscreenActive(),
    autoScroll:Object.freeze({running:autoScrollRunning,speed:autoScrollSpeed}),
    fullscreenRestoring,
    pdfLoaded:Boolean(pdfDoc),
    nativeTextSpans:el("learningDocumentTextLayer")?.querySelectorAll("span").length||0,
    libraryOpening,
    libraryDiagnostic:libraryDiagnosticSnapshot(),
    libraryFailureMatrix:libraryFailureMatrixSnapshot(),
    renderCacheEntries:pageRenderCache.size,
    renderCachePages:[...new Set([...pageRenderCache.values()].map(entry=>entry.pageNumber))].sort((a,b)=>a-b),
    renderCachePixels:pageRenderCachePixels,
    renderCacheBytes:pageRenderCacheBytes,
    renderCacheByteLimit:renderCacheByteLimit(),
    continuousPageShells:continuousPages.length,
    activeCanvasCount:continuousPages.reduce((n,s)=>n+s.querySelectorAll("canvas").length,0),
    displayedCanvasBytes:continuousCanvasBytes(),
    rasterBytes:pageRenderCacheBytes+continuousCanvasBytes(),
    viewportCancelledRenders:continuousCancelled,
    viewportPagesWanted:[...continuousWanted].sort((a,b)=>a-b),
    rangeChunkBytes:LIBRARY_RANGE_CHUNK_BYTES,
    firstPageVisible:libraryFirstPageVisible,
    firstPageVisibleAt:libraryFirstPageVisibleAt,
    searchHighlightPage:Number(searchHighlight?.page||0),
    searchHighlightRects:Number(searchHighlight?.rectCount||0),
    searchEvidence:String(searchHighlight?.evidence||""),
    searchMatchedText:String(searchHighlight?.matchedText||""),
    searchMatchType:String(searchHighlight?.matchType||""),
    searchEditDistance:Number(searchHighlight?.distance||0),
    searchTextCachePages:searchTextCache.size,
    searchScanCount,
    searchDecisive:Boolean(searchHighlight?.decisive)
  })
});
})();

