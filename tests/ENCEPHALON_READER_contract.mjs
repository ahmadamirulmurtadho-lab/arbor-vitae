import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {proxyLibraryPdf} from "../worker/learning-library-source.js";

const reader=readFileSync(new URL("../public/assets/arbor-document-reader.js",import.meta.url),"utf8");
const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const readerCss=readFileSync(new URL("../public/assets/arbor-document-reader.css",import.meta.url),"utf8");
const id="11111111-1111-4111-8111-111111111111";
assert.match(reader,/const VERSION="arbor-document-reader-031e";/);
assert.match(html,/arbor-document-reader\.js\?v=document-reader-031e&amp;library=007/);

assert.match(app,/ArborDocumentReader\?\.openLibraryBook\(bookId,book\|\|\{\}\)/);
assert.match(reader,/openLibraryBook,/);
assert.match(reader,/module\.getDocument\(\{url:url\.href,httpHeaders:options\.httpHeaders/);
assert.match(app,/\/api\/learning\/library\/books\/\$\{id\}\/content/);
assert.match(app,/const LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES=100\*1024\*1024;/);
const contentInfo=app.slice(app.indexOf("async function requestLearningLibraryContentInfo"),app.indexOf("async function readLearningLibraryPdfBytesBounded"));
assert.match(contentInfo,/Range:"bytes=0-0"/);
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
assert.doesNotMatch(readerLibraryOpen,/rangeChunkSize:(?!65536)/);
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
let captured;
try{
  globalThis.fetch=async(url,options)=>{
    captured={url:String(url),range:options.headers.Range||null};
    const partial=Boolean(captured.range);
    const headers={"Content-Type":"application/pdf","Accept-Ranges":"bytes","Content-Length":partial?"65536":"27113895"};
    if(partial)headers["Content-Range"]="bytes 131072-196607/27113895";
    return new Response(new Uint8Array(partial?65536:8),{status:partial?206:200,headers});
  };
  const source={provider:"google_drive",locator:"fixture_pdf_123456"};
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
  console.log("PASS protected PDF proxy forwards Range and preserves 206/Content-Range/Accept-Ranges (mocked upstream)");
}finally{globalThis.fetch=original;}

assert.match(reader,/const commitPageInput=value=>/);
assert.match(reader,/const target=event\.currentTarget,requested=target\.value;/);
assert.match(reader,/document\.activeElement!==pageInput/);

assert.match(reader,/sourceMode="library-offline"/);
assert.match(reader,/libraryOfflineAction/);
assert.match(html,/arbor-library-offline\.js\?v=offline-books-001/);

assert.match(reader,/PAGE_RENDER_CACHE_MAX_ENTRIES_OFFLINE=5/);
assert.match(reader,/PAGE_RENDER_CACHE_MAX_ENTRIES_ONLINE=3/);
assert.match(reader,/PAGE_RENDER_CACHE_MAX_PIXELS=20_000_000/);
assert.match(reader,/function buildPageRenderEntry/);
assert.match(reader,/const staging=document\.createElement\("canvas"\)/);
assert.match(reader,/function paintPageRenderEntry/);
assert.match(reader,/context\.drawImage\(entry\.bitmap\|\|entry\.canvas/);
assert.match(reader,/sourceMode==="library-offline"\?\[1,-1,2,-2\]:\[1,-1\]/);
assert.match(reader,/scheduleAdjacentPagePreRender/);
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
