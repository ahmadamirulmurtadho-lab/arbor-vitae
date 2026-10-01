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
const sql=fs.readFileSync(path.join(root,"database/ACMS_ENCEPHALON_LIBRARY_032.sql"),"utf8");

let passed=0;
function test(name,fn){fn();passed+=1;console.log("PASS "+passed+": "+name);}

test("work package is Encephalon Library stage 2",()=>{
  assert.equal(LEARNING_LIBRARY_WORK_PACKAGE,"ENCEPHALON-LIBRARY-032");
});

test("Drive source normalization accepts Google Drive IDs or Drive URLs only",()=>{
  assert.equal(cleanLibraryDriveFileId("1AbCdEfGhIjKlMnOpQrStUvWxYz"),"1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(cleanLibraryDriveFileId("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view"),"1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(cleanLibraryDriveFileId("https://evil.example/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view"),"");
  assert.equal(cleanLibraryDriveFileId("javascript:alert(1)"),"");
});

test("private source locator stays in R2 and never enters public status",()=>{
  assert.match(source,/__learning\/library\/sources\/\$\{bookId\}\.json/);
  assert.match(source,/librarySourceStatus[\s\S]*configured:true,provider:source\.provider,updated_at:source\.updated_at/);
  assert.doesNotMatch(source,/librarySourceStatus[\s\S]{0,350}locator:source\.locator/);
  assert.match(source,/record_type:"learning_library_source"/);
});

test("Drive source is validated as PDF before private source replacement",()=>{
  assert.match(source,/export async function validateLibraryDrivePdf/);
  assert.match(source,/Range:"bytes=0-4095"/);
  assert.match(source,/probe\.includes\("%PDF-"\)/);
  assert.match(source,/export async function validateLibrarySourceInput/);
  assert.match(worker,/\/api\/learning\/library\/admin-source-validate/);
  const writer=source.match(/export async function writeLibrarySource[\s\S]*?return \{book_id:id,provider:"google_drive"/)?.[0]||"";
  assert.ok(writer.indexOf("validateLibraryDrivePdf(fileId)")>=0);
  assert.ok(writer.indexOf("validateLibraryDrivePdf(fileId)")<writer.indexOf("ACMS_USER_ASSETS.put(sourceKey(id)"));
});

test("Founder minimal book editor requires only Drive source and leaves metadata optional",()=>{
  const form=html.slice(html.indexOf('id="learningLibraryBookForm"'),html.indexOf('id="learningLibraryAdminBookList"'));
  assert.match(form,/id="learningLibraryBookSource"[^>]*type="url"[^>]*required/);
  assert.match(form,/id="learningLibraryBookTitle"/);
  assert.doesNotMatch(form,/id="learningLibraryBookTitle"[^>]*required/);
  assert.match(form,/id="learningLibraryBookAuthor"/);
  assert.match(form,/id="learningLibraryBookEdition"/);
  assert.match(form,/id="learningLibraryBookDescription"/);
  for(const stale of ["learningLibraryBookSlug","learningLibraryBookSubtitle","learningLibraryBookPublisher","learningLibraryBookYear","learningLibraryBookStatus","learningLibraryBookFeatured","learningLibraryBookSort"])assert.doesNotMatch(form,new RegExp(stale));
  assert.doesNotMatch(app,/extract.*metadata|metadata.*extract|OCR.*metadata|auto.*cover/i);
  assert.match(app,/isNew&&!sourceInput/);
  assert.match(app,/desiredStatus=!isNew&&Boolean\(el\("learningLibraryBookArchived"\)\?\.checked\)\?"archived":"published"/);
});

test("cover upload accepts only AVIF or WebP and no automatic conversion",()=>{
  assert.match(html,/accept="image\/avif,image\/webp,\.avif,\.webp"/);
  assert.match(source,/new Set\(\["image\/avif","image\/webp"\]\)/);
  assert.match(source,/type==="image\/avif"/);
  assert.match(source,/type==="image\/webp"/);
  assert.doesNotMatch(source,/type==="image\/png"|type==="image\/jpeg"/);
  assert.doesNotMatch(source,/sharp\(|convert\(|canvas|createImageBitmap/);
});

test("empty metadata remains empty in storage but UI supplies non-data placeholders",()=>{
  assert.match(app,/title\.textContent=String\(book\.title\|\|""\)\.trim\(\)\|\|"Tanpa judul"/);
  assert.match(app,/author\.textContent=String\(book\.author_text\|\|""\)\.trim\(\)\|\|"Metadata belum diisi"/);
  assert.match(app,/placeholder\.textContent="Tanpa sampul"/);
});

test("database schema defaults new books to published with empty manual metadata",()=>{
  assert.match(sql,/title text not null default ''/i);
  assert.match(sql,/author_text text not null default ''/i);
  assert.match(sql,/edition text not null default ''/i);
  assert.match(sql,/description text not null default ''/i);
  assert.match(sql,/status text not null default 'published'/i);
  assert.doesNotMatch(sql,/\bsubtitle\b|\bpublisher\b|publication_year|\bslug\b/i);
  assert.doesNotMatch(sql,/bytea|large object|av_library_audit_log/i);
});

test("database security exposes read plus scoped admin mutation without book hard delete",()=>{
  assert.match(sql,/enable row level security/i);
  assert.match(sql,/av_library_manage_scope/);
  assert.match(sql,/grant select,insert on public\.av_library_books to authenticated/i);
  assert.doesNotMatch(sql,/grant delete on public\.av_library_books/i);
  assert.doesNotMatch(sql,/grant delete on public\.av_library_labels/i);
  assert.match(sql,/grant select,insert,delete on public\.av_library_book_labels/i);
  assert.match(sql,/on delete restrict/i);
});

test("content resolver is authenticated and checks DB visibility before private source",()=>{
  assert.match(worker,/requireVisibleLearningLibraryBook\(request,env,bookId\)/);
  assert.match(worker,/verifyLibraryBookVisible\(env,token,bookId\)/);
  assert.match(worker,/readLibrarySource\(env,bookId\)/);
  assert.match(worker,/handleLearningLibraryContent\(request,env,bookId\)/);
  assert.match(source,/headers\.Range=range/);
  assert.match(source,/Cache-Control":"private, no-store, max-age=0"/);
});

test("administrator control reuses learning.manage and current-tab password unlock",()=>{
  assert.match(worker,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
  assert.match(worker,/validateMaintainerUnlock\(request,env,auth\)/);
  assert.match(worker,/issueLibraryManageCapability\(env,auth\.user\.id\)/);
  assert.match(source,/av_library_manage_scope:"learning\.manage"/);
  assert.match(source,/LIBRARY_CAPABILITY_TTL_SECONDS=180/);
});

test("no new client-side secret is introduced",()=>{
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
  const libraryReader=reader.slice(reader.indexOf("async function openLibraryBook"),reader.indexOf("async function remote"));
  assert.ok(libraryReader.includes("/api/learning/library/books/"));
  assert.equal(libraryReader.includes("drive.google.com"),false);
  assert.doesNotMatch(worker,/source\.locator/);
});

test("book and label hard delete are not exposed; archive/deactivate is used instead",()=>{
  assert.match(html,/id="learningLibraryBookArchived"/);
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
