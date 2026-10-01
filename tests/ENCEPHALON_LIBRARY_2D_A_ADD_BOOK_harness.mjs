import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  cleanLibraryBookDraft,
  validateLibraryDbUrl,
  LEARNING_LIBRARY_DB_ROLE
} from "../worker/learning-library-admin.js";
import {deleteLibrarySourceForRollback} from "../worker/learning-library-source.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");
const worker=read("worker/index.js");
const adminModule=read("worker/learning-library-admin.js");
const sourceModule=read("worker/learning-library-source.js");
const html=read("public/index.html");
const maintainer=read("public/assets/system-maintainer-learning.js");
const sql=read("database/ACMS_ENCEPHALON_LIBRARY_2D_A_ADMIN_ADD_BOOK_BRIDGE.sql");
const wrangler=read("wrangler.jsonc");
const workflow=read(".github/workflows/arbor-vitae-ci-cd.yml");

let passed=0;
async function test(name,fn){
  await fn();
  passed+=1;
  console.log("PASS "+passed+": "+name);
}
function segment(source,start,end){
  const a=source.indexOf(start);
  assert.ok(a>=0,"missing start: "+start);
  const b=source.indexOf(end,a+start.length);
  assert.ok(b>a,"missing end: "+end);
  return source.slice(a,b);
}

await test("2D-A form is intentionally limited to Add Book MVP",async()=>{
  for(const id of [
    "systemMaintainerLibraryBookForm",
    "systemMaintainerLibraryBookSource",
    "systemMaintainerLibraryBookTitle",
    "systemMaintainerLibraryBookAuthor",
    "systemMaintainerLibraryBookEdition",
    "systemMaintainerLibraryBookDescription",
    "systemMaintainerLibraryBookSubmit"
  ]) assert.match(html,new RegExp('id="'+id+'"'));
  const form=segment(html,'<form id="systemMaintainerLibraryBookForm">','</form>');
  assert.match(form,/systemMaintainerLibraryBookSource[^>]*type="url"[^>]*required/);
  assert.doesNotMatch(form,/type="password"|cover|label/i);
});

await test("Administrator authentication is exactly the existing System Maintainer gate",async()=>{
  const handler=segment(worker,"async function handleLearningLibraryAdminBooks","async function handleLearningLibrarySourceAdmin");
  assert.match(handler,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
  assert.match(handler,/validateMaintainerUnlock\(request,env,auth\)/);
  assert.doesNotMatch(handler,/password|pin|admin-capability|issueLibraryManageCapability/i);
  assert.match(html,/Tidak ada autentikasi Library tambahan/);
});

await test("no Supabase service-role or Library-specific auth secret is introduced",async()=>{
  for(const source of [adminModule,sql,maintainer]){
    assert.doesNotMatch(source,/SUPABASE_(?:SERVICE_ROLE|SECRET)_KEY|service[-_ ]role|sb_secret_/i);
  }
  assert.doesNotMatch(wrangler,/ACMS_LIBRARY_DB_URL/);
  assert.match(adminModule,/env\?\.ACMS_LIBRARY_DB_URL/);
});

await test("database bridge uses a dedicated least-privilege role",async()=>{
  assert.equal(LEARNING_LIBRARY_DB_ROLE,"av_library_worker_runtime");
  assert.match(sql,/create role av_library_worker\s+\n?\s* nologin/i);
  assert.match(sql,/create role av_library_worker_runtime\s+\n?\s* login/i);
  assert.match(sql,/nobypassrls/i);
  assert.match(sql,/security definer/i);
  assert.match(sql,/revoke all on schema av_internal from public/i);
  assert.match(sql,/grant execute on function av_internal\.library_create_book_v1[\s\S]*to av_library_worker/i);
  assert.doesNotMatch(sql,/grant\s+(?:select|insert|update|delete).*av_library_books.*av_library_worker/i);
  assert.doesNotMatch(sql,/password\s+['"]/i);
});

await test("runtime DB URL fails closed unless it is the dedicated Neon role",async()=>{
  assert.equal(validateLibraryDbUrl(""),"");
  assert.equal(validateLibraryDbUrl("postgresql://neondb_owner:x@example.neon.tech/neondb"),"");
  assert.equal(validateLibraryDbUrl("postgresql://av_library_worker_runtime:x@evil.example/neondb"),"");
  const safe="postgresql://av_library_worker_runtime:fixture@ep-example.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";
  assert.equal(validateLibraryDbUrl(safe),safe);
});

await test("metadata is optional and bounded before the database call",async()=>{
  const clean=cleanLibraryBookDraft({
    title:"  A  ",
    author_text:"  B  ",
    edition:"  E  ",
    description:"  D  "
  });
  assert.deepEqual(clean,{title:"A",author_text:"B",edition:"E",description:"D"});
  const capped=cleanLibraryBookDraft({
    title:"x".repeat(400),
    author_text:"y".repeat(400),
    edition:"z".repeat(100),
    description:"d".repeat(6000)
  });
  assert.equal(capped.title.length,240);
  assert.equal(capped.author_text.length,300);
  assert.equal(capped.edition.length,80);
  assert.equal(capped.description.length,5000);
});

await test("new book is always Published in the narrow DB function",async()=>{
  assert.match(sql,/values\s*\([\s\S]*0,'published'/i);
  assert.doesNotMatch(segment(html,'<form id="systemMaintainerLibraryBookForm">','</form>'),/archiv|status/i);
});

await test("source is validated/stored once before DB creation and rolled back on DB failure",async()=>{
  const handler=segment(worker,"async function handleLearningLibraryAdminBooks","async function handleLearningLibrarySourceAdmin");
  const sourceWrite=handler.indexOf("writeLibrarySource(");
  const dbWrite=handler.indexOf("createLibraryBookRecord(");
  const rollback=handler.indexOf("deleteLibrarySourceForRollback(");
  assert.ok(sourceWrite>=0&&dbWrite>sourceWrite&&rollback>dbWrite);
  assert.equal((handler.match(/writeLibrarySource\(/g)||[]).length,1);
  assert.doesNotMatch(handler,/validateLibrarySourceInput\(/);
});

await test("rollback helper removes provisional R2 source and leaves an audit record",async()=>{
  const deleted=[],puts=[];
  const env={ACMS_USER_ASSETS:{
    delete:async(key)=>deleted.push(key),
    put:async(key,value,options)=>puts.push({key,value:String(value),options})
  }};
  const ok=await deleteLibrarySourceForRollback(env,{
    bookId:"11111111-1111-4111-8111-111111111111",
    actorUserId:"22222222-2222-4222-8222-222222222222",
    reason:"LIBRARY_DB_WRITE_FAILED"
  });
  assert.equal(ok,true);
  assert.deepEqual(deleted,["__learning/library/sources/11111111-1111-4111-8111-111111111111.json"]);
  assert.equal(puts.length,1);
  assert.match(puts[0].value,/ROLLBACK_SOURCE/);
  assert.doesNotMatch(puts[0].value,/drive\.google\.com/);
});

await test("successful API response never exposes Google Drive locator or URL",async()=>{
  const handler=segment(worker,"async function handleLearningLibraryAdminBooks","async function handleLearningLibrarySourceAdmin");
  assert.match(handler,/source:\{configured:true,provider:"google_drive",total_bytes:/);
  assert.doesNotMatch(handler,/source\.file_id|source\.locator|drive\.google\.com|drive\.usercontent\.google\.com/);
  assert.doesNotMatch(adminModule,/return[\s\S]{0,220}(?:ACMS_LIBRARY_DB_URL|databaseUrl)/);
});

await test("System Maintainer UI calls only the protected Worker endpoint",async()=>{
  const save=segment(maintainer,"async function saveLibraryBook","async function load()");
  assert.match(save,/request\("\/api\/learning\/library\/admin-books",\{method:"POST"/);
  assert.doesNotMatch(save,/rawRestRequest|av_library_books|ensureFreshSession|signIn|unlockSystemMaintainer/);
  assert.match(save,/form\.reset\(\)/);
});

await test("existing 2A RLS remains untouched by the 2D-A bridge",async()=>{
  assert.doesNotMatch(sql,/alter policy|drop policy|disable row level security|force row level security/i);
  assert.doesNotMatch(sql,/grant .* authenticated/i);
  assert.doesNotMatch(sql,/grant .* anonymous/i);
});

await test("CI explicitly syntax-checks and gates the 2D-A candidate",async()=>{
  assert.match(workflow,/node --check worker\/learning-library-admin\.js/);
  assert.match(workflow,/node tests\/ENCEPHALON_LIBRARY_2D_A_ADD_BOOK_harness\.mjs/);
});

console.log("\nENCEPHALON_LIBRARY_2D_A_PASS "+passed+"/"+passed);
