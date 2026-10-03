import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {neonConfig} from "@neondatabase/serverless";
import {createDirectAdminLibraryBook,cleanDirectAdminBookDraft,validateLibraryDbUrl} from "../worker/learning-library-direct-admin.js";
import {mutateEncephalonBook,lookupEncephalonSourceRevision} from '../worker/learning-library-ownership.js';
import {cleanLibraryBookId,writeLibrarySource,deleteLibrarySourceForRollback,deleteStagedLibrarySource} from "../worker/learning-library-source.js";
import {readLibraryBookForm,writeLibraryCover,deleteLibraryCoverForRollback} from "../worker/learning-library-cover.js";

const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const handler=worker.slice(worker.indexOf("async function handleLearningLibraryDirectAdminBooks("),worker.indexOf("async function handleLearningLibrarySourceAdmin("));
const id="11111111-1111-4111-8111-111111111111";
const actor="22222222-2222-4222-8222-222222222222";
const draft={source:"https://drive.google.com/file/d/fixture_pdf_123456/view",title:"Test book"};
const images=JSON.parse(readFileSync(new URL("fixtures/library-cover-images.json",import.meta.url)));
const secret="postgresql://acms_recovery_bridge_login:fixture-only@ep-fixture.neon.tech/neondb";
const originalFetch=globalThis.fetch,originalNeon=neonConfig.fetchFunction;
let dbCalls=0,dbFailure=false,dbExpectedCover=0;
neonConfig.fetchFunction=async(_url,options)=>{
  dbCalls++;
  assert.equal(options.headers["Neon-Connection-String"],secret);
  const statement=JSON.parse(options.body);
  if(statement.query.includes('library_source_revision_v3'))return Response.json({fields:[{name:'source_revision',dataTypeID:2950}],rows:[[null]]});
  assert.match(statement.query,/library_mutate_book_v3/);
  assert.equal(statement.params.length,10);
  assert.equal(statement.params[6],null);
  if(dbExpectedCover)assert.equal(statement.params[5],"1");
  if(dbFailure)return new Response(JSON.stringify({message:"fixture database failure",code:"XX000"}),{status:400});
  const row={id,title:"Test book",author_text:"",edition:"",description:"",status:"published",published_at:"2026-10-02T00:00:00Z",created_at:"2026-10-02T00:00:00Z",updated_at:"2026-10-02T00:00:00Z"};
  row.cover_version=dbExpectedCover;
  return Response.json({fields:[{name:'book',dataTypeID:3802}],rows:[[JSON.stringify(row)]]});
};
globalThis.fetch=async url=>{
  assert.equal(new URL(url).hostname,"drive.usercontent.google.com","must not call management API with the existing database secret");
  return new Response("%PDF-1.7\nfixture",{status:206,headers:{"Content-Type":"application/pdf","Content-Range":"bytes 0-15/27113895"}});
};
const logs=[];
const context=vm.createContext({
  crypto:{randomUUID:()=>id},
  console:{error:value=>logs.push(JSON.parse(value))},
  authorizedMaintainerUser:async()=>({user:{id:actor}}),
  sameOriginAllowed:()=>true,
  cleanLibraryBookId,
  readBoundedJson:request=>request.json(),cleanDirectAdminBookDraft,
  readLibraryBookForm,writeLibraryCover,deleteLibraryCoverForRollback,
  writeLibrarySource,deleteLibrarySourceForRollback,
  takeReadyR2LibraryUpload:async()=>{throw new Error("unexpected R2 path");},
  writeR2LibrarySource:async()=>{throw new Error("unexpected R2 path");},
  releaseReadyR2LibraryUploadSession:async()=>true,
  deleteR2LibraryObjectForRollback:async()=>true,
  createDirectAdminLibraryBook,
  mutateEncephalonBook,deleteStagedLibrarySource,
  cleanupUncommittedEncephalonSource:async(env,bookId,revision)=>{if(await lookupEncephalonSourceRevision(env,bookId)===revision)return false;return deleteStagedLibrarySource(env,bookId,revision);},
  LEARNING_LIBRARY_DIRECT_ADMIN_WORK_PACKAGE:"ENCEPHALON-LIBRARY-2D-A1",
  json:(value,status,headers)=>Response.json(value,{status,headers}),
  fail:(code,message,status)=>Response.json({code,message},{status}),
  directAdminLibraryErrorResponse:error=>Response.json({code:error.code||"UNKNOWN"},{status:error.status||503})
});
vm.runInContext(handler,context);
async function run({auditFailure=false,cleanupFailure=false,cover}={}){
  const objects=new Map();
  const env={ACMS_NEON_RECOVERY_DATABASE_URL:secret,ACMS_USER_ASSETS:{
    put:async(key,value)=>{if(auditFailure&&key.includes("/audit/"))throw Object.assign(new Error("private fixture error"),{code:"AUDIT_FAILED"});objects.set(key,value);return {etag:'fixture-etag'};},
    delete:async key=>{if(cleanupFailure)throw new Error("private cleanup error");objects.delete(key);}
  }};
  let body=JSON.stringify(draft);
  if(cover){body=new FormData();body.append("metadata",JSON.stringify(draft));body.append("cover",new File([Buffer.from(images[cover],"base64")],`hidden-name.${cover}`,{type:`image/${cover}`}));}
  const result=await context.handleLearningLibraryDirectAdminBooks(new Request("https://fixture.invalid/api/learning/library/admin-books",{method:"POST",body}),env);
  return {result,objects};
}
try{
  assert.equal(validateLibraryDbUrl("postgresql://%ZZ:fixture@ep-fixture.neon.tech/neondb"),"");
  const success=await run();
  assert.equal(success.result.status,201);
  assert.equal((await success.result.json()).book.status,"published");
  assert.equal(dbCalls,1);
  console.log("PASS no-cover Add Book uses existing recovery secret and returns Published (mocked upstreams)");
  dbExpectedCover=1;
  for(const format of ["avif","webp"]){
    const covered=await run({cover:format});
    assert.equal(covered.result.status,201);
    assert.equal((await covered.result.json()).book.cover_version,1);
    assert.ok([...covered.objects.keys()].some(key=>key.endsWith(`/v1.${format}`)));
  }
  console.log("PASS AVIF/WebP Add Book uses private v3 ownership/source function (mocked upstreams)");
  dbExpectedCover=0;
  dbFailure=true;
  const failed=await run();
  assert.equal((await failed.result.json()).code,"LIBRARY_DB_WRITE_FAILED");
  assert.equal([...failed.objects.keys()].some(key=>key.includes("/sources/")||key.includes('/source-revisions/')),false);
  console.log("PASS DB failure removes provisional source");
  dbFailure=false;
  const callsBefore=dbCalls;
  const audit=await run({auditFailure:true});
  assert.equal((await audit.result.json()).code,"AUDIT_FAILED");
  assert.equal(dbCalls,callsBefore);
  assert.equal([...audit.objects.keys()].some(key=>key.includes("/sources/")||key.includes('/source-revisions/')),false);
  console.log("PASS audit failure after source write removes provisional source and skips DB");
  const cleanup=await run({auditFailure:true,cleanupFailure:true});
  assert.equal((await cleanup.result.json()).code,"AUDIT_FAILED");
  assert.ok(logs.some(log=>log.event==="learning_library_cleanup_failed"));
  assert.doesNotMatch(JSON.stringify(logs),/fixture-only|private|drive|postgresql|__learning/);
  console.log("PASS cleanup failure preserves original error and logs no locator or credentials");
}finally{globalThis.fetch=originalFetch;neonConfig.fetchFunction=originalNeon;}
