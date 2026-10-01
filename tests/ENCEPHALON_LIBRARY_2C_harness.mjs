import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const html=fs.readFileSync(path.join(root,"public/index.html"),"utf8");
const app=fs.readFileSync(path.join(root,"public/assets/app.js"),"utf8");
const reader=fs.readFileSync(path.join(root,"public/assets/arbor-document-reader.js"),"utf8");
const css=fs.readFileSync(path.join(root,"public/assets/arbor-learning-dashboard.css"),"utf8");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const workflow=fs.readFileSync(path.join(root,".github/workflows/arbor-vitae-ci-cd.yml"),"utf8");

let passed=0;
function test(name,fn){
  fn();
  passed+=1;
  console.log("PASS "+passed+": "+name);
}
function segment(source,start,end){
  const a=source.indexOf(start);
  assert.ok(a>=0,"missing start segment: "+start);
  const b=source.indexOf(end,a+start.length);
  assert.ok(b>a,"missing end segment: "+end);
  return source.slice(a,b);
}

test("Encephalon remains one block-independent General Library surface",()=>{
  const panelTag=html.match(/<section[^>]*id="learningEncephalonPanel"[^>]*>|<section[^>]*data-learning-panel="encephalon"[^>]*>/)?.[0]||"";
  assert.match(panelTag,/id="learningEncephalonPanel"/);
  assert.match(panelTag,/data-library-scope="global"/);
  assert.match(panelTag,/data-block-independent="true"/);
  assert.match(html,/General Library · Semua blok/);
  assert.match(html,/id="learningEncephalonBookGrid"/);
  assert.match(html,/id="learningEncephalonStatus"/);
  assert.match(html,/id="learningEncephalonRefreshButton"/);
});

test("catalog reads the Stage 2A security-invoker view through the authenticated client",()=>{
  const loader=segment(app,"async function loadEncephalonLibrary","let learningCompanionOriginalParent");
  assert.match(loader,/state\.api\.rawRestRequest\("av_library_catalog_v1"/);
  assert.match(loader,/select:"id,title,author_text,edition,description,cover_version,status,published_at,created_at,updated_at,labels"/);
  assert.match(loader,/published_at\.desc,created_at\.desc/);
});

test("General Library loading is not bound to learning block state",()=>{
  const library=segment(app,"function cleanLearningLibraryLabelClient","function syncLearningContextLabels");
  assert.doesNotMatch(library,/learningBlockId|currentLearningBlock|selectedBlock/);
});

test("catalog payload is normalized before rendering",()=>{
  const clean=segment(app,"function cleanLearningLibraryBookClient","function libraryBookSearchText");
  assert.match(clean,/\[0-9a-f\]\{8\}/);
  assert.match(clean,/slice\(0,240\)/);
  assert.match(clean,/slice\(0,300\)/);
  assert.match(clean,/slice\(0,5000\)/);
  assert.match(clean,/cleanLearningLibraryLabelClient/);
});

test("search covers title author edition description and labels",()=>{
  const search=segment(app,"function libraryBookSearchText","async function openLearningLibraryBook");
  for(const token of ["book?.title","book?.author_text","book?.edition","book?.description","label?.name"])assert.ok(search.includes(token),token);
  assert.match(search,/learningEncephalonSearchInput/);
  assert.match(search,/learningLibraryFilter/);
});

test("labels are interactive filters and cards open the canonical Reader without HTML injection",()=>{
  const opener=segment(app,"async function openLearningLibraryBook","function renderLearningLibraryLabels");
  const labels=segment(app,"function renderLearningLibraryLabels","function renderEncephalonLibraryShell");
  assert.match(labels,/aria-pressed/);
  assert.match(labels,/state\.learningLibraryFilter/);
  assert.match(opener,/window\.ArborDocumentReader\.openBook/);
  assert.match(opener,/state\.api\.ensureFreshSession/);
  assert.doesNotMatch(labels,/innerHTML\s*=/);
  assert.match(labels,/\.textContent=/);
});

test("canonical PDF Reader opens only the protected Stage 2B internal content route",()=>{
  assert.match(reader,/async function openLibraryBook/);
  assert.match(reader,/\/api\/learning\/library\/books\/\$\{encodeURIComponent\(bookId\)\}\/content/);
  assert.match(reader,/httpHeaders:\{Authorization:`Bearer \$\{token\}`\}/);
  assert.match(reader,/openBook:openLibraryBook/);
  assert.doesNotMatch(segment(reader,"async function openLibraryBook","async function remote"),/drive\.google\.com|drive\.usercontent\.google\.com/);
});

test("Reader library mode hides manual source input and restores it on close",()=>{
  const openBook=segment(reader,"async function openLibraryBook","async function remote");
  const close=segment(reader,"function close()","async function download()");
  assert.match(openBook,/sourceRow\.hidden=true/);
  assert.match(openBook,/reader\.dataset\.libraryMode="true"/);
  assert.match(close,/sourceRow\.hidden=false/);
  assert.match(close,/delete reader\.dataset\.libraryMode/);
  assert.match(close,/libraryAccessToken=""/);
});

test("library download stays authenticated instead of navigating directly to a private source",()=>{
  const download=segment(reader,"async function download()","function init()");
  assert.match(download,/libraryMode&&libraryAccessToken/);
  assert.match(download,/Authorization:`Bearer \$\{libraryAccessToken\}`/);
  assert.match(download,/response\.blob\(\)/);
});

test("Stage 2B protected Worker content route remains the only book-content backend",()=>{
  assert.ok(worker.includes("url.pathname.match(/^\\/api\\/learning\\/library\\/books\\/([0-9a-f-]{36})\\/content$/i)"));
  assert.match(worker,/requireVisibleLearningLibraryBook/);
  assert.match(worker,/proxyLibraryPdf/);
});

test("responsive catalog cards and accessible focus affordances are present",()=>{
  assert.match(css,/\.encephalon-library-book-grid\{/);
  assert.match(css,/grid-template-columns:repeat\(auto-fill,minmax\(170px,1fr\)\)/);
  assert.match(css,/@media \(max-width:560px\)/);
  assert.match(css,/\.encephalon-book-open:focus-visible/);
});

test("cache-bust and CI production smoke contracts track Stage 2C assets",()=>{
  assert.match(html,/arbor-learning-dashboard\.css\?v=encephalon-general-library-2c/);
  assert.match(html,/arbor-document-reader\.js\?v=document-reader-028c-encephalon-2c/);
  assert.match(html,/encephalon=032c/);
  assert.match(workflow,/node tests\/ENCEPHALON_LIBRARY_2C_harness\.mjs/);
  assert.match(workflow,/arbor-learning-dashboard\.css\?v=encephalon-general-library-2c/);
  assert.match(workflow,/arbor-document-reader\.js\?v=document-reader-028c-encephalon-2c/);
});

console.log("\nENCEPHALON_LIBRARY_2C_PASS "+passed+"/"+passed);
