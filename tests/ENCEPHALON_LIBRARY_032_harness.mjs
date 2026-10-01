import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {cleanLibraryDriveFileId,LEARNING_LIBRARY_WORK_PACKAGE} from "../worker/learning-library.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const source=fs.readFileSync(path.join(root,"worker/learning-library.js"),"utf8");
const app=fs.readFileSync(path.join(root,"public/assets/app.js"),"utf8");
const reader=fs.readFileSync(path.join(root,"public/assets/arbor-document-reader.js"),"utf8");
const html=fs.readFileSync(path.join(root,"public/index.html"),"utf8");
const css=fs.readFileSync(path.join(root,"public/assets/arbor-learning-dashboard.css"),"utf8");
const wrangler=fs.readFileSync(path.join(root,"wrangler.jsonc"),"utf8");

let passed=0;
function test(name,fn){fn();passed+=1;console.log("PASS "+passed+": "+name);}

test("work package is Encephalon Library stage 2",()=>{
  assert.equal(LEARNING_LIBRARY_WORK_PACKAGE,"ENCEPHALON-LIBRARY-032");
});

test("Drive source normalization accepts only Google Drive IDs or URLs",()=>{
  assert.equal(cleanLibraryDriveFileId("1AbCdEfGhIjKlMnOpQrStUvWxYz"),"1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(cleanLibraryDriveFileId("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view"),"1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(cleanLibraryDriveFileId("https://evil.example/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view"),"");
  assert.equal(cleanLibraryDriveFileId("javascript:alert(1)"),"");
});

test("private source locator stays in R2 namespace and never enters public status",()=>{
  assert.match(source,/__learning\/library\/sources\/\$\{bookId\}\.json/);
  assert.match(source,/librarySourceStatus[\s\S]*configured:true,provider:source\.provider,updated_at:source\.updated_at/);
  assert.doesNotMatch(source,/librarySourceStatus[\s\S]{0,350}locator:source\.locator/);
  assert.match(source,/record_type:"learning_library_source"/);
});

test("source replacement probes Google Drive and requires PDF content before persistence",()=>{
  assert.match(source,/async function validateLibraryDrivePdf/);
  assert.match(source,/Range:"bytes=0-4095"/);
  assert.match(source,/probe\.includes\("%PDF-"\)/);
  const writer=source.match(/export async function writeLibrarySource[\s\S]*?return \{book_id:id,provider:"google_drive"/)?.[0]||"";
  assert.ok(writer.indexOf("validateLibraryDrivePdf(fileId)")>=0);
  assert.ok(writer.indexOf("validateLibraryDrivePdf(fileId)")<writer.indexOf("ACMS_USER_ASSETS.put(sourceKey(id)"));
});

test("content resolver is authenticated and checks DB visibility before private source",()=>{
  assert.match(worker,/requireVisibleLearningLibraryBook\(request,env,bookId\)/);
  assert.match(worker,/verifyLibraryBookVisible\(env,token,bookId\)/);
  assert.match(worker,/readLibrarySource\(env,bookId\)/);
  assert.match(worker,/handleLearningLibraryContent\(request,env,bookId\)/);
  assert.match(worker,/learning\\\/library\\\/books/);
  assert.match(source,/headers\.Range=range/);
  assert.match(source,/Cache-Control":"private, no-store, max-age=0"/);
});

test("administrator control reuses learning.manage and current-tab unlock",()=>{
  assert.match(worker,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
  assert.match(worker,/validateMaintainerUnlock\(request,env,auth\)/);
  assert.match(worker,/issueLibraryManageCapability\(env,auth\.user\.id\)/);
  assert.match(source,/av_library_manage_scope:"learning\.manage"/);
  assert.match(source,/LIBRARY_CAPABILITY_TTL_SECONDS=180/);
});

test("no new client secret is introduced",()=>{
  assert.match(wrangler,/ACMS_NEON_DATA_API_URL/);
  assert.doesNotMatch(wrangler,/DATABASE_URL|SERVICE_ROLE|SECRET_KEY/);
  assert.doesNotMatch(html,/av_library_manage_scope|ACMS_SUPABASE_SECRET_KEY|ACMS_SUPABASE_SERVICE_ROLE_KEY/);
});

test("Encephalon renders a real catalog and contextual admin editor",()=>{
  for(const id of ["learningEncephalonBookGrid","learningLibraryManageButton","learningLibraryAdminPanel","learningLibraryBookForm","learningLibraryLabelForm","learningLibraryBookSource","learningLibraryBookCover"])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(app,/rawRestRequest\("av_library_catalog_v1"/);
  assert.match(app,/rawRestRequest\("av_library_labels"/);
  assert.match(app,/learningLibraryFilter/);
  assert.match(css,/\.encephalon-book-card/);
  assert.match(css,/--encephalon-blue:#315f8f/);
});

test("book clicks open the canonical Reader through an internal protected URL",()=>{
  assert.match(app,/ArborDocumentReader\.openBook/);
  assert.match(reader,/openBook:openLibraryBook/);
  assert.match(reader,/\/api\/learning\/library\/books\/\$\{encodeURIComponent\(bookId\)\}\/content/);
  assert.match(reader,/httpHeaders:\{Authorization:`Bearer \$\{token\}`\}/);
  assert.doesNotMatch(app,/drive\.google\.com\/file\/d\//);
});

test("admin edits use archive/deactivate rather than book or label hard delete",()=>{
  assert.match(html,/<option value="archived">Archived<\/option>/);
  assert.match(html,/id="learningLibraryLabelActive"/);
  assert.doesNotMatch(app,/rawRestRequest\("av_library_books",\{method:"DELETE"/);
  assert.doesNotMatch(app,/rawRestRequest\("av_library_labels",\{method:"DELETE"/);
});

test("source and cover writes are audited without returning source locators",()=>{
  assert.match(source,/learning_library_source_audit/);
  assert.match(source,/learning_library_cover_audit/);
  assert.match(worker,/admin-source/);
  assert.match(worker,/admin-cover/);
  assert.doesNotMatch(worker,/source\.locator/);
});

console.log("\nENCEPHALON_LIBRARY_032_PASS "+passed+"/"+passed);
