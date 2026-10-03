import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {proxyLibraryPdf} from "../worker/learning-library-source.js";

const reader=readFileSync(new URL("../public/assets/arbor-document-reader.js",import.meta.url),"utf8");
const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const readerCss=readFileSync(new URL("../public/assets/arbor-document-reader.css",import.meta.url),"utf8");
const id="11111111-1111-4111-8111-111111111111";
assert.match(reader,/const VERSION="arbor-document-reader-032a";/);
assert.match(html,/arbor-document-reader\.js\?v=document-reader-032a&amp;library=008/);

assert.match(app,/ArborDocumentReader\?\.openLibraryBook\(bookId,book\|\|\{\}\)/);
assert.match(reader,/openLibraryBook,/);
assert.match(reader,/module\.getDocument\(\{url:url\.href,httpHeaders:options\.httpHeaders/);
assert.match(app,/\/api\/learning\/library\/books\/\$\{id\}\/content/);
assert.match(app,/const LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES=100\*1024\*1024;/);
const contentInfo=app.slice(app.indexOf("async function requestLearningLibraryContentInfo"),app.indexOf("async function readLearningLibraryPdfBytesBounded"));
assert.match(contentInfo,/method:"HEAD"/);
assert.doesNotMatch(contentInfo,/Range:"bytes=0-0"/);
assert.match(contentInfo,/fullBufferAllowed:totalBytes>0&&totalBytes<=LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES/);
const bytesFallback=app.slice(app.indexOf("async function requestLearningLibraryPdfBytes"),app.indexOf("window.ACMS_APP_BRIDGE"));
assert.match(bytesFallback,/LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES/);
assert.match(bytesFallback,/readLearningLibraryPdfBytesBounded/);
assert.match(bytesFallback,/LIBRARY_FULL_BUFFER_FORBIDDEN/);
assert.doesNotMatch(bytesFallback,/\.arrayBuffer\(\)/);
assert.doesNotMatch(bytesFallback,/1024\*1024\*1024/);
const readerLibraryOpen=reader.slice(reader.indexOf("async function openLibraryBook"),reader.indexOf("async function extract"));
assert.match(readerLibraryOpen,/requestLearningLibraryContentInfo/);
assert.match(readerLibraryOpen,/recoveryInfo\?\.fullBufferAllowed/);
assert.match(readerLibraryOpen,/LIBRARY_FULL_BUFFER_FORBIDDEN/);
assert.match(readerLibraryOpen,/attempt<=2/);
assert.match(readerLibraryOpen,/pdfjs\(\{retry:true\}\)/);
assert.match(readerLibraryOpen,/LIBRARY_STREAM_RETRY_EXHAUSTED/);
assert.match(readerLibraryOpen,/Streaming buku terputus\. Mencoba menyambungkan ulang sekali/);
assert.match(readerLibraryOpen,/rangeChunkSize:LIBRARY_RANGE_CHUNK_BYTES/);
assert.match(reader,/const LIBRARY_RANGE_CHUNK_BYTES=512\*1024;/);
assert.doesNotMatch(reader.slice(reader.indexOf("async function openLibraryBook"),reader.indexOf("async function extract")),/iframe|drive\.google|usercontent|createElement\("canvas"\)/i);
for(const control of ["PrevPage","NextPage","PageInput","PageCount","ZoomIn","ZoomOut","FitMode","FlowMode","SidebarToggle","OutlineTab","PagesTab","ExtractText","OcrPage","Download","Fullscreen"]){
  assert.ok(html.includes(`id="learningDocument${control}"`),`missing canonical ${control}`);
}
for(const behavior of ["toggleFullscreen","fullscreenSnapshot","fullscreenFallback","navigate","handleWheel","keyboardHandler","setSidebarTab","prepareDocumentNavigation","ocr","extract","download"]){
  assert.ok(reader.includes(behavior),`missing canonical ${behavior}`);
}
assert.match(reader,/sourceMode="library-pdfjs"/);
assert.match(reader,/disableRange:false,disableStream:true,disableAutoFetch:!allowProgressiveAutoFetch/);
console.log("PASS canonical Reader adapter and existing controls remain present (source contract)");

const original=globalThis.fetch;
let captured,fetchCalls=0;
try{
  globalThis.fetch=async(url,options)=>{
    fetchCalls+=1;
    captured={url:String(url),range:options.headers.Range||null};
    const partial=Boolean(captured.range);
    const headers={"Content-Type":"application/pdf","Accept-Ranges":"bytes","Content-Length":partial?"65536":"27113895"};
    if(partial)headers["Content-Range"]="bytes 131072-196607/27113895";
    return new Response(new Uint8Array(partial?65536:8),{status:partial?206:200,headers});
  };
  const source={provider:"google_drive",locator:"fixture_pdf_123456",total_bytes:27113895};
  const head=await proxyLibraryPdf(new Request(`https://fixture.invalid/api/learning/library/books/${id}/content`,{method:"HEAD"}),source);
  assert.equal(head.status,200);
  assert.equal(head.headers.get("Content-Length"),"27113895");
  assert.equal(head.headers.get("Accept-Ranges"),"bytes");
  assert.equal(fetchCalls,0);
  const partial=await proxyLibraryPdf(new Request(`https://fixture.invalid/api/learning/library/books/${id}/content`,{headers:{Range:"bytes=131072-196607"}}),source);
  assert.equal(partial.status,206);
  assert.equal(captured.range,"bytes=131072-196607");
  assert.equal(partial.headers.get("Content-Range"),"bytes 131072-196607/27113895");
  assert.equal(partial.headers.get("Accept-Ranges"),"bytes");
  assert.equal(partial.headers.get("Content-Length"),"65536");
  assert.equal(partial.headers.get("Content-Type"),"application/pdf");
  assert.equal(partial.headers.get("X-Content-Type-Options"),"nosniff");
  assert.doesNotMatch(JSON.stringify([...partial.headers]),/fixture_pdf|drive\.google|__learning/);
  const initial=await proxyLibraryPdf(new Request(`https://fixture.invalid/api/learning/library/books/${id}/content`),source);
  assert.equal(initial.status,200);
  assert.equal(captured.range,null);
  assert.equal(initial.headers.get("Content-Length"),"27113895");
  await assert.rejects(proxyLibraryPdf(new Request("https://fixture.invalid/content",{headers:{Range:"bytes=garbage"}}),source),{status:416});
  globalThis.fetch=async()=>new Response(new Uint8Array(27113895),{status:200,headers:{"Content-Type":"application/pdf","Content-Length":"27113895"}});
  await assert.rejects(
    proxyLibraryPdf(new Request("https://fixture.invalid/content",{headers:{Range:"bytes=131072-196607"}}),source),
    error=>error?.code==="LIBRARY_RANGE_UNAVAILABLE"&&error?.status===502
  );
  globalThis.fetch=async()=>new Response(new Uint8Array(65536),{status:206,headers:{
    "Content-Type":"application/pdf","Content-Length":"65536","Content-Range":"bytes 0-65535/27113895"
  }});
  await assert.rejects(
    proxyLibraryPdf(new Request("https://fixture.invalid/content",{headers:{Range:"bytes=131072-196607"}}),source),
    error=>error?.code==="LIBRARY_RANGE_INVALID"&&error?.status===502
  );
  console.log("PASS protected PDF proxy enforces HEAD metadata and exact 206/Content-Range semantics");
}finally{globalThis.fetch=original;}

assert.match(reader,/const commitPageInput=value=>/);
assert.match(reader,/const target=event\.currentTarget,requested=target\.value;/);
assert.match(reader,/document\.activeElement!==pageInput/);

assert.match(reader,/sourceMode="library-offline"/);
assert.match(reader,/libraryOfflineAction/);
assert.match(html,/arbor-library-offline\.js\?v=offline-books-001/);

assert.match(reader,/PAGE_RENDER_CACHE_TARGET_ENTRIES=10/);
assert.match(reader,/PAGE_RENDER_CACHE_MAX_BYTES_DESKTOP=96\*1024\*1024/);
assert.match(reader,/PAGE_RENDER_CACHE_MAX_BYTES_MOBILE=48\*1024\*1024/);
assert.match(reader,/PAGE_PRE_RENDER_TARGET=10/);
assert.match(reader,/function buildPageRenderEntry/);
assert.match(reader,/const staging=document\.createElement\("canvas"\)/);
assert.match(reader,/function paintPageRenderEntry/);
assert.match(reader,/context\.drawImage\(entry\.bitmap\|\|entry\.canvas/);
assert.match(reader,/function initialPreRenderTargets/);
assert.match(reader,/for\(let page=2;page<=max;page\+=1\)/);
assert.match(reader,/scheduleInitialPagePreRender/);
assert.doesNotMatch(reader,/getOperatorList\(\)/);
assert.match(reader,/renderCachePages:/);

assert.match(reader,/function buildSearchEvidence/);
assert.match(reader,/function normalizeSearchToken/);
assert.match(reader,/function allowedTypoEdits/);
assert.match(reader,/function damerauLevenshtein/);
assert.match(reader,/matchType:"fuzzy"/);
assert.match(reader,/typo dinormalisasi/);
assert.match(reader,/fragmentStart:/);
assert.match(reader,/fragmentEnd:/);
assert.match(reader,/function paintSearchHighlight/);
assert.match(reader,/kata disorot/);
assert.match(reader,/searchHighlightRects:/);
assert.match(reader,/scrollSearchHighlightIntoView/);


assert.match(reader,/function textItemSeparator/);
assert.match(reader,/function buildSearchWordIndex/);
assert.match(reader,/function searchHighlightFragments/);
assert.match(reader,/function decisiveTypoPair/);
assert.match(reader,/function ensureSearchHighlightLayer/);
assert.match(reader,/function renderSearchHighlightOverlay/);
assert.match(reader,/candidate\.decisive/);
assert.match(reader,/searchTextCachePages:/);
assert.match(html,/arbor-document-reader\.css\?v=document-reader-031b/);
assert.match(readerCss,/learning-document-search-highlight-layer/);
assert.match(readerCss,/learning-document-search-highlight-mark/);
assert.match(readerCss,/rgba\(255,226,64,.58\)/);
assert.match(reader,/searchScanCount,/);
assert.match(reader,/searchDecisive:/);
assert.match(reader,/SEARCH_TEXT_BATCH_SIZE=4/);
assert.match(reader,/getSearchPageText/);
