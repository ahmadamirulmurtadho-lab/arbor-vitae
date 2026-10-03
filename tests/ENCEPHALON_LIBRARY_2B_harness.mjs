import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  cleanLibraryBookId,
  extractLibraryDriveFileId,
  writeLibrarySource,
  librarySourceStatus,
  visibleLibraryBookExists,
  proxyLibraryPdf,
  LEARNING_LIBRARY_SOURCE_WORK_PACKAGE,
  LEARNING_LIBRARY_MAX_BOOK_BYTES,
  LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES,
  LEARNING_LIBRARY_MAX_PDF_BYTES
} from "../worker/learning-library-source.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const source=fs.readFileSync(path.join(root,"worker/learning-library-source.js"),"utf8");
const wrangler=fs.readFileSync(path.join(root,"wrangler.jsonc"),"utf8");
const workflow=fs.readFileSync(path.join(root,".github/workflows/arbor-vitae-ci-cd.yml"),"utf8");

let passed=0;
async function test(name,fn){
  await fn();
  passed+=1;
  console.log("PASS "+passed+": "+name);
}

const bookId="11111111-1111-4111-8111-111111111111";
const driveId="1AbCdEfGhIjKlMnOpQrStUvWxYz";
const driveUrl=`https://drive.google.com/file/d/${driveId}/view?usp=sharing`;

await test("ARCH-LB03 activates the Founder-approved 1 GiB Encephalon source ceiling",async()=>{
  assert.equal(LEARNING_LIBRARY_SOURCE_WORK_PACKAGE,"ENCEPHALON-LIBRARY-2B");
  assert.equal(LEARNING_LIBRARY_MAX_BOOK_BYTES,1024*1024*1024);
  assert.equal(LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES,1024*1024*1024);
  assert.equal(LEARNING_LIBRARY_MAX_PDF_BYTES,LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES);
  assert.equal(LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES,LEARNING_LIBRARY_MAX_BOOK_BYTES);
});

await test("book IDs and Drive URLs are normalized narrowly",async()=>{
  assert.equal(cleanLibraryBookId(bookId),bookId);
  assert.equal(cleanLibraryBookId("bad"),"");
  assert.equal(extractLibraryDriveFileId(driveUrl),driveId);
  assert.equal(extractLibraryDriveFileId(`https://drive.google.com/open?id=${driveId}`),driveId);
  assert.equal(extractLibraryDriveFileId(driveId),"");
  assert.equal(extractLibraryDriveFileId(`https://evil.example/file/d/${driveId}/view`),"");
  assert.equal(extractLibraryDriveFileId("javascript:alert(1)"),"");
});

await test("source save validates Drive exactly once, then stores locator privately",async()=>{
  const originalFetch=globalThis.fetch;
  const puts=[];
  let fetchCount=0;
  globalThis.fetch=async(url,options={})=>{
    fetchCount+=1;
    assert.match(String(url),/^https:\/\/drive\.usercontent\.google\.com\/download\?/);
    assert.equal(options?.headers?.Range,"bytes=0-4095");
    const body=new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");
    return new Response(body,{status:206,headers:{"Content-Type":"application/pdf","Content-Range":`bytes 0-${body.length-1}/${body.length}`,"Accept-Ranges":"bytes"}});
  };
  try{
    const env={ACMS_USER_ASSETS:{put:async(key,value,options)=>{puts.push({key,value:String(value),options});return {etag:'fixture-source-etag'};}}};
    const result=await writeLibrarySource(env,{bookId,sourceInput:driveUrl,actorUserId:"22222222-2222-4222-8222-222222222222"});
    assert.equal(fetchCount,1);
    assert.equal(puts.length,2);
    assert.equal(puts[0].key,`__learning/library/sources/${bookId}.json`);
    const stored=JSON.parse(puts[0].value);
    assert.equal(stored.locator,driveId);
    assert.equal(stored.provider,"google_drive");
    assert.equal(puts[0].options.customMetadata.record_type,"learning_library_source");
    assert.equal(puts[1].options.customMetadata.record_type,"learning_library_source_audit");
    assert.equal(Object.hasOwn(result,"locator"),false);
    assert.equal(Object.hasOwn(result,"file_id"),false);
    assert.equal(JSON.stringify(result).includes(driveId),false);
  }finally{globalThis.fetch=originalFetch;}
});

await test("public source status never returns the private locator",async()=>{
  const record={version:"arbor-vitae.library-source.v1",book_id:bookId,provider:"google_drive",locator:driveId,total_bytes:1234,updated_at:"2026-10-01T00:00:00.000Z"};
  const env={ACMS_USER_ASSETS:{get:async(key)=>key===`__learning/library/sources/${bookId}.json`?{text:async()=>JSON.stringify(record)}:null}};
  const status=await librarySourceStatus(env,bookId);
  assert.deepEqual(status,{configured:true,provider:"google_drive",updated_at:"2026-10-01T00:00:00.000Z",total_bytes:1234});
  assert.equal(Object.hasOwn(status,"locator"),false);
});

await test("Neon visibility check uses the authenticated JWT and published RLS surface",async()=>{
  const originalFetch=globalThis.fetch;
  let requestUrl="",authorization="";
  globalThis.fetch=async(url,options={})=>{
    requestUrl=String(url);
    authorization=String(options?.headers?.Authorization||"");
    return new Response(JSON.stringify([{id:bookId}]),{status:200,headers:{"Content-Type":"application/json"}});
  };
  try{
    const visible=await visibleLibraryBookExists({ACMS_NEON_DATA_API_URL:"https://example.neon.tech/neondb/rest/v1"},"jwt-fixture",bookId);
    assert.equal(visible,true);
    assert.match(requestUrl,/\/av_library_books\?/);
    assert.match(requestUrl,/select=id/);
    assert.equal(authorization,"Bearer jwt-fixture");
  }finally{globalThis.fetch=originalFetch;}
});

await test("content proxy forwards valid byte ranges but never redirects to Drive",async()=>{
  const originalFetch=globalThis.fetch;
  let upstreamRange="";
  globalThis.fetch=async(url,options={})=>{
    assert.match(String(url),/^https:\/\/drive\.usercontent\.google\.com\/download\?/);
    upstreamRange=String(options?.headers?.Range||"");
    const body=new TextEncoder().encode("%PDF-1.7");
    return new Response(body,{status:206,headers:{"Content-Type":"application/pdf","Content-Range":"bytes 0-7/8","Accept-Ranges":"bytes","ETag":"fixture"}});
  };
  try{
    const request=new Request(`https://app.example/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=0-7",Authorization:"Bearer jwt-fixture"}});
    const response=await proxyLibraryPdf(request,{provider:"google_drive",locator:driveId});
    assert.equal(upstreamRange,"bytes=0-7");
    assert.equal(response.status,206);
    assert.equal(response.headers.get("Content-Type"),"application/pdf");
    assert.equal(response.headers.get("Cache-Control"),"private, no-store, max-age=0");
    assert.equal(response.headers.get("Vary"),"Authorization");
    assert.equal(response.headers.get("Location"),null);
    assert.equal([...response.headers.values()].join(" ").includes(driveId),false);
  }finally{globalThis.fetch=originalFetch;}
});

await test("worker routes enforce learning.manage, tab unlock, visibility, and internal content URL",async()=>{
  assert.match(worker,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
  assert.match(worker,/validateMaintainerUnlock\(request,env,auth\)/);
  assert.match(worker,/visibleLibraryBookExists\(env,auth\.token,target\)/);
  assert.match(worker,/requireVisibleLearningLibraryBook\(request,env,bookId\)/);
  assert.match(worker,/readCommittedEncephalonSource\(env,bookId\)/);
  assert.match(worker,/readLibrarySource\(env,bookId,await lookupEncephalonSourceRevision\(env,bookId\)\)/);
  assert.match(worker,/proxyLibraryPdf\(request,source,env,\{actorUserId:visible\.user\.id/);
  assert.match(worker,/\/api\/learning\/library\/admin-source/);
  assert.ok(worker.includes("url.pathname.match(/^\\/api\\/learning\\/library\\/books\\/([0-9a-f-]{36})\\/content$/i)"));
  assert.doesNotMatch(worker,/\/api\/learning\/library\/admin-source-validate/);
});

await test("source implementation has one validation call per save and never emits a Drive redirect",async()=>{
  const start=source.indexOf('export async function writeLibrarySource(');
  const end=source.indexOf('\nexport async function ',start+1);
  const writer=source.slice(start,end);
  assert.ok(writer);
  assert.equal((writer.match(/validateLibrarySourceInput\(sourceInput\)/g)||[]).length,1);
  assert.ok(writer.indexOf("validateLibrarySourceInput(sourceInput)")<writer.indexOf("ACMS_USER_ASSETS.put(sourceKey(id,sourceRevision)"));
  assert.doesNotMatch(source,/headers\.set\(["']Location["']/);
  assert.doesNotMatch(source,/return\s+Response\.redirect/);
});

await test("R2 binding is reused and Neon Data API URL is client-safe infrastructure only",async()=>{
  assert.match(wrangler,/"binding": "ACMS_USER_ASSETS"/);
  assert.match(wrangler,/"ACMS_NEON_DATA_API_URL": "https:\/\//);
  assert.doesNotMatch(wrangler,/SERVICE_ROLE|DATABASE_URL|NEON_DATABASE_PASSWORD/);
  assert.doesNotMatch(source,/SERVICE_ROLE|DATABASE_URL|SUPABASE_SECRET_KEY|NEON_DATABASE_PASSWORD/);
});

await test("CI syntax and regression gate explicitly cover Stage 2B",async()=>{
  assert.match(workflow,/node --check worker\/learning-library-source\.js/);
  assert.match(workflow,/node tests\/ENCEPHALON_LIBRARY_2B_harness\.mjs/);
});

console.log(`\nENCEPHALON_LIBRARY_2B_PASS ${passed}/${passed}`);
