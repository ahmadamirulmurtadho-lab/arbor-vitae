import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {validateLibraryCover,readLibraryBookForm,writeLibraryCover,deleteLibraryCoverForRollback,serveLibraryCover,libraryCoverFromThumbnail,LIBRARY_COVER_MAX_BYTES} from "../worker/learning-library-cover.js";
import {cleanLibraryBookId,writeLibrarySource,deleteLibrarySourceForRollback,deleteStagedLibrarySource} from "../worker/learning-library-source.js";
import {cleanDirectAdminBookDraft} from "../worker/learning-library-direct-admin.js";

const images=JSON.parse(readFileSync(new URL("fixtures/library-cover-images.json",import.meta.url)));
const file=(type="webp",bytes=Buffer.from(images[type],"base64"),mime=`image/${type}`)=>new File([bytes],`private-user-name.${type}`,{type:mime});
let passed=0;
async function test(name,fn){await fn();console.log(`PASS ${++passed}: ${name}`);}
await test("COVER-02 valid AVIF accepted",async()=>assert.equal((await validateLibraryCover(file("avif"))).contentType,"image/avif"));
await test("COVER-03 valid WebP accepted",async()=>assert.equal((await validateLibraryCover(file())).contentType,"image/webp"));
for(const [id,type,mime,bytes] of [["04","png","image/png",[137,80,78,71]],["05","jpg","image/jpeg",[255,216,255]],["06","svg","image/svg+xml","<svg/>"]]){
  await test(`COVER-${id} ${type} rejected`,()=>assert.rejects(validateLibraryCover(file(type,typeof bytes==="string"?bytes:Uint8Array.from(bytes),mime)),{code:"LIBRARY_COVER_TYPE_INVALID"}));
}
await test("COVER-07 fake .webp containing JPEG rejected",()=>assert.rejects(validateLibraryCover(file("webp",Uint8Array.of(255,216,255),"image/webp")),{code:"LIBRARY_COVER_FORMAT_INVALID"}));
await test("COVER-08 empty image rejected",()=>assert.rejects(validateLibraryCover(file("webp",new Uint8Array())),{code:"LIBRARY_COVER_EMPTY"}));
await test("COVER-09 oversized cover rejected",()=>assert.rejects(validateLibraryCover(file("webp",new Uint8Array(LIBRARY_COVER_MAX_BYTES+1))),{code:"LIBRARY_COVER_TOO_LARGE"}));
await test("MIME and actual format must agree",()=>assert.rejects(validateLibraryCover(file("webp",Buffer.from(images.avif,"base64"))),{code:"LIBRARY_COVER_FORMAT_INVALID"}));
await test("missing selected file rejected",()=>assert.rejects(validateLibraryCover("missing.webp"),{code:"LIBRARY_COVER_MISSING"}));
await test("truncated container rejected",()=>assert.rejects(validateLibraryCover(file("webp",Buffer.from(images.webp,"base64").subarray(0,30))),{code:"LIBRARY_COVER_FORMAT_INVALID"}));
await test("explicit null cover uses no-cover JSON path",async()=>{
  const request=new Request("https://fixture.invalid/admin-books",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source:"fixture",cover:null})});
  const parsed=await readLibraryBookForm(request,r=>r.json());
  assert.equal(parsed.cover,null);
});

const id="11111111-1111-4111-8111-111111111111",actor="22222222-2222-4222-8222-222222222222";
const source=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const handler=source.slice(source.indexOf("async function handleLearningLibraryDirectAdminBooks("),source.indexOf("async function handleLearningLibrarySourceAdmin("));
const draft={source:"https://drive.google.com/file/d/fixture_pdf_123456/view",title:"QA cover"};
const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>new Response("%PDF-1.7\nfixture",{status:206,headers:{"Content-Type":"application/pdf","Content-Range":"bytes 0-15/27113895"}});
async function submit({cover,dbFailure=false,coverFailure=false,cleanupFailure=false}={}){
  const objects=new Map(),calls=[],logs=[];
  const env={ACMS_USER_ASSETS:{
    put:async(key,value,options)=>{objects.set(key,{value,options});if(coverFailure&&key.includes("/covers/"))throw Object.assign(new Error("private R2 error"),{code:"LIBRARY_STORE_UNAVAILABLE",status:503});return {etag:'fixture-etag'};},
    delete:async key=>{if(cleanupFailure)throw new Error("cleanup denied");objects.delete(key);}
  }};
  const ctx=vm.createContext({crypto:{randomUUID:()=>id},console:{error:v=>logs.push(v)},authorizedMaintainerUser:async()=>({user:{id:actor}}),sameOriginAllowed:()=>true,cleanLibraryBookId,readBoundedJson:r=>r.json(),
    readLibraryBookForm,cleanDirectAdminBookDraft,writeLibrarySource,deleteLibrarySourceForRollback,writeLibraryCover,deleteLibraryCoverForRollback,
    attemptFirstPageCover:async(_env,{book})=>({book,cover:{status:'pending_browser_render'}}),
    mutateEncephalonBook:async(_env,args)=>{calls.push(args);if(dbFailure)throw Object.assign(new Error("private SQL failure"),{code:"LIBRARY_DB_WRITE_FAILED",status:503});return {id,status:"published",cover_version:args.coverVersion};},
    deleteStagedLibrarySource,cleanupUncommittedEncephalonSource:deleteStagedLibrarySource,
    LEARNING_LIBRARY_DIRECT_ADMIN_WORK_PACKAGE:"ENCEPHALON-LIBRARY-2D-A1",json:(value,status,headers)=>Response.json(value,{status,headers}),
    fail:(code,_message,status)=>Response.json({code},{status}),directAdminLibraryErrorResponse:e=>Response.json({code:e.code},{status:e.status||500})
  });
  vm.runInContext(handler,ctx);
  let body=JSON.stringify(draft),headers={"Content-Type":"application/json"};
  if(cover!==undefined){body=new FormData();body.append("metadata",JSON.stringify(draft));body.append("cover",cover);headers={};}
  const response=await ctx.handleLearningLibraryDirectAdminBooks(new Request("https://fixture.invalid/api/learning/library/admin-books",{method:"POST",headers,body}),env);
  return {status:response.status,data:await response.json(),objects,calls,logs};
}
try{
  await test("Plugin upload attempts Drive page-one cover and reports success or browser fallback",async()=>{
    const helper=source.slice(source.indexOf('async function attemptFirstPageCover('),source.indexOf('async function handleEncephalonContribution('));
    let revision='committed',thumbnailAvailable=true,writes=0;
    const context=vm.createContext({
      lookupEncephalonSourceRevision:async()=>revision,
      readCommittedEncephalonSource:async()=>({provider:'google_drive',locator:'fixture'}),
      fetchLibraryFirstPageThumbnail:async()=>{if(!thumbnailAvailable)throw Object.assign(Error('unavailable'),{code:'LIBRARY_THUMBNAIL_UNAVAILABLE',status:404});return {bytes:Uint8Array.of(137,80,78,71,13,10,26,10),contentType:'image/png'};},
      librarySourceRevision:async()=> 'source-hash',libraryCoverFromThumbnail,
      writeLibraryCover:async(_env,coverId,cover)=>{assert.equal(coverId,id);assert.equal(cover.page,1);writes++;return {...cover,version:1};},
      mutateEncephalonBook:async(_env,args)=>{assert.equal(args.action,'cover');return {id,cover_version:1,updated_at:'next'};},
      deleteLibraryCoverForRollback:async()=>{}
    });
    vm.runInContext(helper,context);
    const args={bookId:id,sourceRevision:'committed',book:{id,cover_version:0,updated_at:'old'},actorUserId:actor,isAdmin:true};
    const saved=await context.attemptFirstPageCover({},args);
    assert.equal(saved.cover.status,'saved');assert.equal(saved.book.cover_version,1);assert.equal(writes,1);
    thumbnailAvailable=false;
    const pending=await context.attemptFirstPageCover({},args);
    assert.equal(pending.cover.status,'pending_browser_render');assert.equal(pending.cover.reason,'LIBRARY_THUMBNAIL_UNAVAILABLE');assert.equal(writes,1);
    revision='changed';
    assert.equal((await context.attemptFirstPageCover({},args)).cover.reason,'SOURCE_CHANGED');assert.equal(writes,1);
  });
  await test("Drive first-page PNG thumbnail is stored and served as an automatic cover",async()=>{
    const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,1]);
    const cover=libraryCoverFromThumbnail({bytes,contentType:'image/png'},'source-revision');
    const objects=new Map(),bucket={
      get:async key=>objects.get(key)||null,
      put:async(key,value,options)=>{const object={body:value,httpMetadata:options.httpMetadata,customMetadata:options.customMetadata,etag:'fixture'};objects.set(key,object);return object;}
    };
    const env={ACMS_USER_ASSETS:bucket};
    const written=await writeLibraryCover(env,id,cover);
    assert.equal(written.version,1);
    assert.equal(objects.get(`__learning/library/covers/${id}/v1.png`).customMetadata.page,'1');
    const response=await serveLibraryCover(new Request('https://fixture.invalid/cover'),env,{id,status:'published',cover_version:1});
    assert.equal(response.headers.get('Content-Type'),'image/png');
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
  });
  await test("COVER-01 / COVER-12 no cover succeeds with version zero",async()=>{const r=await submit();assert.equal(r.status,201);assert.equal(r.data.book.cover_version,0);assert.equal(r.calls[0].coverVersion,0);});
  for(const format of ["avif","webp"])await test(`COVER-13 ${format} first cover version one`,async()=>{
    const r=await submit({cover:file(format)});assert.equal(r.status,201);assert.equal(r.data.book.cover_version,1);
    const object=r.objects.get(`__learning/library/covers/${id}/v1.${format}`);assert.ok(object);
    assert.equal(object.options.httpMetadata.contentType,`image/${format}`);
    assert.deepEqual(Object.keys(object.options.customMetadata).sort(),["book_id","content_type","cover_version","origin","record_type"]);
    assert.equal(object.options.customMetadata.origin,'MANUAL');
    assert.deepEqual(object.options.onlyIf,{etagDoesNotMatch:'*'});
    assert.doesNotMatch(JSON.stringify(r.data),/private-user|__learning|fixture_pdf|locator|r2/i);
  });
  await test("COVER-10 confirmed uncommitted DB failure removes provisional source and cover",async()=>{const r=await submit({cover:file(),dbFailure:true});assert.equal(r.status,503);assert.equal([...r.objects.keys()].filter(k=>k.includes("/sources/")||k.includes('/source-revisions/')||/\.(webp|avif)$/.test(k)||k.endsWith('.claim.json')).length,0);assert.ok([...r.objects.keys()].some(k=>k.endsWith('/version-counter.json')));});
  await test("COVER-11 cover reservation failure skips DB and cleans uncommitted source",async()=>{const r=await submit({cover:file(),coverFailure:true});assert.equal(r.calls.length,0);assert.equal([...r.objects.keys()].filter(k=>k.includes("/sources/")||k.includes('/source-revisions/')||/\.(webp|avif)$/.test(k)).length,0);assert.ok([...r.objects.keys()].every(k=>!k.includes('/covers/')||k.endsWith('/version-counter.json')));});
  await test("invalid cover leaves no DB call or R2 write",async()=>{const r=await submit({cover:file("webp","JPEG")});assert.equal(r.status,415);assert.equal(r.calls.length,0);assert.equal(r.objects.size,0);});
  await test("cleanup failure preserves DB error",async()=>{const r=await submit({cover:file(),dbFailure:true,cleanupFailure:true});assert.equal(r.data.code,"LIBRARY_DB_WRITE_FAILED");assert.match(r.logs.join(''),/learning_library_cleanup_failed/);assert.doesNotMatch(r.logs.join(""),/private|locator|__learning/);});
  await test("COVER-14 protected cover response excludes storage key and has safe headers",async()=>{
    const cover=await validateLibraryCover(file());
    const env={ACMS_USER_ASSETS:{get:async key=>key.endsWith(".webp")?{body:cover.bytes,httpMetadata:{contentType:cover.contentType},customMetadata:{record_type:"learning_library_cover",book_id:id,cover_version:"1",content_type:cover.contentType}}:null}};
    const request=new Request("https://fixture.invalid/cover"),book={id,status:"published",cover_version:1};
    const response=await serveLibraryCover(request,env,book);assert.equal(response.status,200);assert.equal(response.headers.get("Content-Type"),"image/webp");assert.equal(response.headers.get("X-Content-Type-Options"),"nosniff");assert.equal(response.headers.get("Vary"),"Authorization");assert.doesNotMatch(JSON.stringify([...response.headers]),/__learning|\.r2\./);
    assert.equal((await serveLibraryCover(new Request(request,{headers:{"If-None-Match":response.headers.get("ETag")}}),env,book)).status,304);
    await assert.rejects(serveLibraryCover(request,env,{...book,cover_version:0}),{status:404});
    await assert.rejects(serveLibraryCover(request,env,{...book,status:"archived"}),{status:404});
  });
  await test("cover endpoint checks Arbor Vitae access and published visibility",async()=>{
    const route=source.slice(source.indexOf("async function handleLearningLibraryCover("),source.indexOf("function learningTokenKey("));
    let permitted=false,queries=0,reads=0;
    const context=vm.createContext({
      URL,
      requireVisibleLearningLibraryBook:async()=>permitted?{token:"fixture-access"}:{error:Response.json({code:"ACCESS_REQUIRED"},{status:403})},
      fetch:async url=>{queries++;assert.equal(new URL(url).searchParams.get("status"),"eq.published");return Response.json([{id,status:"published",cover_version:1}]);},
      serveLibraryCover:async()=>{reads++;return new Response("cover",{headers:{"Content-Type":"image/webp"}});},
      fail:(code,_message,status)=>Response.json({code},{status}),
      librarySourceErrorResponse:error=>Response.json({code:error.code},{status:error.status||500})
    });
    vm.runInContext(route,context);
    const request=new Request(`https://fixture.invalid/api/learning/library/books/${id}/cover`);
    const env={ACMS_NEON_DATA_API_URL:"https://fixture.neon.tech/rest/v1"};
    const denied=await context.handleLearningLibraryCover(request,env,id);
    assert.equal(denied.status,403);assert.equal(queries,0);assert.equal(reads,0);
    permitted=true;
    const allowed=await context.handleLearningLibraryCover(request,env,id);
    assert.equal(allowed.status,200);assert.equal(queries,1);assert.equal(reads,1);
    assert.doesNotMatch(JSON.stringify([...allowed.headers]),/__learning|r2|fixture-access/);
  });
}finally{globalThis.fetch=originalFetch;}
console.log(`ENCEPHALON_COVER_PASS ${passed}/${passed}`);
