import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const sql=fs.readFileSync(path.join(root,"database/ACMS_ENCEPHALON_LIBRARY_2A_CORE.sql"),"utf8");
const ddl=sql.replace(/^--.*$/gm,"");

let passed=0;
function test(name,fn){fn();passed+=1;console.log("PASS "+passed+": "+name);}

test("only minimal General Library tables are introduced",()=>{
  for(const name of ["av_library_books","av_library_labels","av_library_book_labels"])assert.match(sql,new RegExp("create table public\\."+name));
  assert.doesNotMatch(sql,/av_library_audit_log|bytea|large object|source_locator|drive_file|pdf_blob|cover_blob/i);
});

test("book metadata is optional and new books default published",()=>{
  assert.match(sql,/title text not null default ''/i);
  assert.match(sql,/author_text text not null default ''/i);
  assert.match(sql,/edition text not null default ''/i);
  assert.match(sql,/description text not null default ''/i);
  assert.match(sql,/status text not null default 'published'/i);
  assert.match(sql,/status in \('published','archived'\)/i);
  assert.doesNotMatch(sql,/\bsubtitle\b|\bpublisher\b|publication_year|\bslug\b/i);
});

test("PostgreSQL stores only cover version metadata",()=>{
  assert.match(sql,/cover_version integer not null default 0/i);
  assert.doesNotMatch(sql,/image\/|webp|avif|cover_url|cover_key/i);
});

test("label model is many-to-many and avoids folders",()=>{
  assert.match(sql,/primary key \(book_id,label_id\)/i);
  assert.match(sql,/references public\.av_library_books\(id\) on delete restrict/i);
  assert.match(sql,/references public\.av_library_labels\(id\) on delete restrict/i);
  assert.doesNotMatch(sql,/folder|parent_label|tree_path/i);
});

test("RLS lets authenticated users read published books while mutation needs temporary learning.manage capability",()=>{
  assert.match(sql,/enable row level security/i);
  assert.match(sql,/status='published'/i);
  assert.match(sql,/av_library_manage_scope'\)='learning\.manage'/i);
  assert.match(sql,/av_library_manage_until/i);
  assert.match(sql,/updated_by_user_id=auth\.user_id\(\)::uuid/i);
});

test("books and labels cannot be hard-deleted by authenticated role",()=>{
  assert.match(sql,/grant select,insert on public\.av_library_books to authenticated/i);
  assert.match(sql,/grant select,insert on public\.av_library_labels to authenticated/i);
  assert.doesNotMatch(sql,/grant delete on public\.av_library_books/i);
  assert.doesNotMatch(sql,/grant delete on public\.av_library_labels/i);
  assert.match(sql,/grant select,insert,delete on public\.av_library_book_labels to authenticated/i);
});

test("indexes match the expected catalog and label access paths",()=>{
  assert.match(sql,/av_library_books_catalog_idx/i);
  assert.match(sql,/\(status, published_at desc, created_at desc\)/i);
  assert.match(sql,/av_library_labels_name_unique_ci/i);
  assert.match(sql,/av_library_book_labels_label_idx/i);
});

test("catalog view is security-invoker and exposes only metadata plus labels",()=>{
  assert.match(sql,/create view public\.av_library_catalog_v1[\s\S]*security_invoker=true/i);
  assert.match(sql,/jsonb_build_object\('id',l\.id,'name',l\.name\)/i);
  assert.doesNotMatch(ddl,/source|drive|pdf|binary/i);
});

console.log("\nENCEPHALON_LIBRARY_2A_DB_CORE_PASS "+passed+"/"+passed);
