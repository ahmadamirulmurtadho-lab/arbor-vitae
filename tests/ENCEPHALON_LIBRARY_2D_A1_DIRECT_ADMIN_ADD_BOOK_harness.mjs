import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  cleanDirectAdminBookDraft,
  validateLibraryDbUrl
} from "../worker/learning-library-direct-admin.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");
const worker=read("worker/index.js");
const app=read("public/assets/app.js");
const html=read("public/index.html");
const sql=read("database/ACMS_ENCEPHALON_LIBRARY_2D_A1_DIRECT_ADMIN_ADD_BOOK.sql");
const source=read("worker/learning-library-source.js");
const workflow=read(".github/workflows/arbor-vitae-ci-cd.yml");

let passed=0;
function test(name,fn){fn();passed+=1;console.log("PASS "+passed+": "+name);}
function segment(text,start,end){
  const a=text.indexOf(start);assert.ok(a>=0,"missing "+start);
  const b=text.indexOf(end,a+start.length);assert.ok(b>a,"missing "+end);
  return text.slice(a,b);
}

test("minimal Add Book form lives directly inside Encephalon",()=>{
  assert.match(html,/id="learningEncephalonPanel"/);
  assert.match(html,/id="learningEncephalonAdminAddBookButton"/);
  assert.match(html,/id="learningEncephalonAdminAddBookDialog"/);
  assert.match(html,/id="learningEncephalonAddBookForm"/);
  assert.match(html,/id="learningEncephalonBookSource"[^>]*required/);
  assert.match(html,/id="learningEncephalonSourceModeUpload"/);
  assert.match(html,/id="learningEncephalonBookFile"[^>]*accept="application\/pdf,\.pdf"/);
  assert.match(html,/id="learningEncephalonBookSubmit"/);
});

test("Add Book UI uses scoped Drive capability while PDF upload remains Administrator-only",()=>{
  const sync=segment(app,"function syncEncephalonAdminPanel","async function submitEncephalonAdminBook");
  assert.match(sync,/state\.libraryCanAddDrive!==true/);
  assert.match(sync,/upload\.disabled=state\.libraryCanUploadPdf!==true/);
  const submit=segment(app,"async function submitEncephalonAdminBook","function syncLearningContextLabels");
  assert.match(submit,/state\.libraryCanAddDrive!==true/);
  assert.match(submit,/mode==="upload"/);
});

test("direct Administrator flow does not request System Maintainer password or unlock",()=>{
  const submit=segment(app,"async function submitEncephalonAdminBook","function syncLearningContextLabels");
  assert.doesNotMatch(submit,/System Maintainer|unlockSystemMaintainer|maintainerUnlock|password|sandi/i);
  const handler=segment(worker,"async function handleLearningLibraryDirectAdminBooks","async function handleLearningLibrarySourceAdmin");
  assert.doesNotMatch(handler,/validateMaintainerUnlock|MAINTAINER_UNLOCK|STEP_UP_REQUIRED|password|sandi/i);
});

test("backend reuses existing Arbor Vitae Administrator authorization",()=>{
  const handler=segment(worker,"async function handleLearningLibraryDirectAdminBooks","async function handleLearningLibrarySourceAdmin");
  assert.match(handler,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
  assert.doesNotMatch(handler,/founder_only/);
});

test("form posts only through authenticated same-origin application API",()=>{
  const submit=segment(app,"async function submitEncephalonAdminBook","function syncLearningContextLabels");
  assert.match(submit,/accessControlRequest\("\/api\/learning\/library\/books",\{method:"POST",body:payload\}\)/);
  assert.doesNotMatch(submit,/rawRestRequest|av_library_books|postgres|neon\.tech/);
});

test("Drive and direct R2 sources remain private behind one authenticated Add Book handler",()=>{
  const handler=segment(worker,"async function handleLearningLibraryDirectAdminBooks","async function handleLearningLibrarySourceAdmin");
  assert.equal((handler.match(/writeLibrarySource\(/g)||[]).length,1);
  assert.equal((handler.match(/writeR2LibrarySource\(/g)||[]).length,1);
  assert.match(handler,/provider="r2_object"/);
  assert.match(handler,/source:\{configured:true,provider,total_bytes:/);
  assert.doesNotMatch(handler,/source\.locator|source\.file_id|drive\.google\.com|drive\.usercontent\.google\.com/);
});

test("failed database creation rolls provisional source back",()=>{
  const handler=segment(worker,"async function handleLearningLibraryDirectAdminBooks","async function handleLearningLibrarySourceAdmin");
  const sourcePos=handler.indexOf("writeLibrarySource(");
  const dbPos=handler.indexOf("mutateEncephalonBook(");
  const rollbackPos=handler.indexOf("cleanupUncommittedEncephalonSource(");
  assert.ok(sourcePos>=0&&dbPos>sourcePos&&rollbackPos>dbPos);
  assert.match(source,/export async function deleteStagedLibrarySource/);
});


test("ARCH-LB06 upload path claims only a completed R2 upload and deletes the object on creation failure",()=>{
  const handler=segment(worker,"async function handleLearningLibraryDirectAdminBooks","async function handleLearningLibrarySourceAdmin");
  assert.match(handler,/takeReadyR2LibraryUpload\(/);
  assert.match(handler,/writeR2LibrarySource\(/);
  assert.match(handler,/releaseReadyR2LibraryUploadSession\(/);
  assert.match(handler,/deleteR2LibraryObjectForRollback\(/);
});

test("metadata is optional and bounded",()=>{
  assert.deepEqual(cleanDirectAdminBookDraft({}),{title:"",author_text:"",edition:"",description:""});
  const bounded=cleanDirectAdminBookDraft({
    title:"x".repeat(300),author_text:"y".repeat(400),edition:"z".repeat(100),description:"d".repeat(6000)
  });
  assert.equal(bounded.title.length,240);
  assert.equal(bounded.author_text.length,300);
  assert.equal(bounded.edition.length,80);
  assert.equal(bounded.description.length,5000);
});

test("new books are always Published for 2D-A1",()=>{
  assert.match(sql,/0,'published'/);
  const form=segment(html,'<form id="learningEncephalonAddBookForm">','</form>');
  assert.doesNotMatch(form,/archived|status/i);
});

test("2D-A1 introduces no second application or PostgreSQL login role",()=>{
  assert.doesNotMatch(sql,/create\s+role|alter\s+role|grant\s+[^;]*\s+to\s+av_library_/i);
  assert.doesNotMatch(sql,/password\s+['"]/i);
  assert.match(sql,/security definer/i);
  assert.match(sql,/revoke all on function av_internal\.library_create_book_v1[\s\S]*from public/i);
  assert.match(sql,/revoke all on function av_internal\.library_create_book_v1[\s\S]*from authenticated/i);
  assert.match(sql,/revoke all on function av_internal\.library_create_book_v1[\s\S]*from anonymous/i);
  assert.doesNotMatch(html,/ACMS_LIBRARY_DB_URL|postgresql:\/\//i);
});

test("database URL accepts only the existing least-privileged recovery bridge role",()=>{
  assert.equal(validateLibraryDbUrl(""),"");
  assert.equal(validateLibraryDbUrl("postgresql://neondb_owner:test@ep-example.neon.tech/neondb"),"");
  assert.equal(validateLibraryDbUrl("postgresql://acms_recovery_bridge_login@ep-test.neon.tech/neondb"),"");
  assert.equal(validateLibraryDbUrl("postgresql://acms_recovery_bridge_login:test@evil.example/neondb"),"");
  const safe="postgresql://acms_recovery_bridge_login:test@ep-example.ap-southeast-1.aws.neon.tech/neondb?sslmode=require";
  assert.equal(validateLibraryDbUrl(safe),safe);
});

test("2D-A1 reuses the already-configured recovery database secret before management API fallback",()=>{
  const moduleSource=read("worker/learning-library-direct-admin.js");
  const recoveryPos=moduleSource.indexOf("ACMS_NEON_RECOVERY_DATABASE_URL");
  const managementPos=moduleSource.indexOf("ACMS_NEON_MANAGEMENT_API_KEY");
  assert.ok(recoveryPos>0&&managementPos>recoveryPos);
  assert.match(moduleSource,/role_name:LIBRARY_DB_ROLE/);
  assert.match(moduleSource,/const LIBRARY_DB_ROLE="acms_recovery_bridge_login"/);
});

test("known Add Book failures are shown as safe actionable messages",()=>{
  const helper=segment(app,"function encephalonAddBookErrorMessage","async function submitEncephalonAdminBook");
  assert.match(helper,/LIBRARY_SOURCE_NOT_PUBLIC/);
  assert.match(helper,/Anyone with the link/);
  assert.match(helper,/LIBRARY_DB_BRIDGE_UNAVAILABLE/);
  assert.match(helper,/LIBRARY_DB_WRITE_FAILED/);
  const submit=segment(app,"async function submitEncephalonAdminBook","function syncLearningContextLabels");
  assert.match(submit,/const message=encephalonAddBookErrorMessage\(error\)/);
  assert.match(submit,/report\.referenceId/);
});

test("existing user RLS policies are not weakened by 2D-A1 migration",()=>{
  assert.doesNotMatch(sql,/disable row level security|drop policy|alter policy/i);
  assert.doesNotMatch(sql,/grant .* authenticated/i);
  assert.doesNotMatch(sql,/grant .* anonymous/i);
});

test("CI explicitly checks the 2D-A1 code and contract",()=>{
  assert.match(workflow,/node --check worker\/learning-library-direct-admin\.js/);
  assert.match(workflow,/node tests\/ENCEPHALON_LIBRARY_2D_A1_DIRECT_ADMIN_ADD_BOOK_harness\.mjs/);
});

console.log("\nENCEPHALON_LIBRARY_2D_A1_PASS "+passed+"/"+passed);
