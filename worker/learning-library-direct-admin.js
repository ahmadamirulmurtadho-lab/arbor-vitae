import { neon } from "@neondatabase/serverless";

const LIBRARY_DB_ROLE="av_library_worker_runtime";
const BOOK_ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function err(code,message,status=500){
  return Object.assign(new Error(message||code),{code,status});
}

function text(value,max){
  return String(value??"").replace(/\r\n?/g,"\n").trim().slice(0,max);
}

export function cleanDirectAdminBookDraft(value){
  const source=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  return Object.freeze({
    title:text(source.title,240),
    author_text:text(source.author_text,300),
    edition:text(source.edition,80),
    description:text(source.description,5000)
  });
}

export function validateLibraryDbUrl(value){
  const raw=String(value||"").trim();
  if(!raw)return "";
  let url;
  try{url=new URL(raw);}catch{return "";}
  if(!["postgres:","postgresql:"].includes(url.protocol))return "";
  if(String(url.username||"")!==LIBRARY_DB_ROLE)return "";
  if(!String(url.hostname||"").toLowerCase().endsWith(".neon.tech"))return "";
  if(!String(url.pathname||"").replace(/^\//,""))return "";
  return raw;
}

export async function createDirectAdminLibraryBook(env,{bookId,actorUserId,draft}={}){
  const id=String(bookId||"").trim().toLowerCase();
  const actor=String(actorUserId||"").trim().toLowerCase();
  if(!BOOK_ID_RE.test(id)||!BOOK_ID_RE.test(actor)){
    throw err("LIBRARY_BOOK_ARGUMENT_INVALID","Book or Administrator identity is invalid.",400);
  }
  const databaseUrl=validateLibraryDbUrl(env?.ACMS_LIBRARY_DB_URL);
  if(!databaseUrl){
    throw err("LIBRARY_DB_BRIDGE_UNAVAILABLE","Library database bridge is not configured.",503);
  }
  const safe=cleanDirectAdminBookDraft(draft);
  let rows;
  try{
    const sql=neon(databaseUrl);
    rows=await sql`select * from av_internal.library_create_book_v1(
      ${id}::uuid,
      ${actor}::uuid,
      ${safe.title},
      ${safe.author_text},
      ${safe.edition},
      ${safe.description}
    )`;
  }catch(error){
    const message=String(error?.message||"");
    if(/duplicate key|unique constraint/i.test(message))throw err("LIBRARY_BOOK_ID_CONFLICT","Book ID already exists.",409);
    if(/LIBRARY_BOOK_.*TOO_LONG|LIBRARY_BOOK_ARGUMENT_INVALID/i.test(message))throw err("LIBRARY_BOOK_METADATA_INVALID","Book metadata is invalid.",400);
    throw err("LIBRARY_DB_WRITE_FAILED","Library book could not be created in Neon.",503);
  }
  const row=Array.isArray(rows)?rows[0]:null;
  if(!row||String(row.id||"").toLowerCase()!==id)throw err("LIBRARY_DB_WRITE_FAILED","Neon did not return the created book.",503);
  return Object.freeze({
    id,
    title:String(row.title||"").slice(0,240),
    author_text:String(row.author_text||"").slice(0,300),
    edition:String(row.edition||"").slice(0,80),
    description:String(row.description||"").slice(0,5000),
    status:String(row.status||"published")==="published"?"published":"archived",
    published_at:typeof row.published_at==="string"?row.published_at:new Date(row.published_at).toISOString(),
    created_at:typeof row.created_at==="string"?row.created_at:new Date(row.created_at).toISOString(),
    updated_at:typeof row.updated_at==="string"?row.updated_at:new Date(row.updated_at).toISOString()
  });
}

export const LEARNING_LIBRARY_DIRECT_ADMIN_WORK_PACKAGE="ENCEPHALON-LIBRARY-2D-A1";
export const LEARNING_LIBRARY_DB_ROLE=LIBRARY_DB_ROLE;
