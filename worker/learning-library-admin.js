import { neon } from "@neondatabase/serverless";

const LIBRARY_DB_ROLE="av_library_worker_runtime";
const BOOK_ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function libraryAdminError(code,message,status=500){
  return Object.assign(new Error(message||code),{code,status});
}

function cleanText(value,max){
  return String(value??"").replace(/\r\n?/g,"\n").trim().slice(0,max);
}

export function cleanLibraryBookDraft(value){
  const source=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  return Object.freeze({
    title:cleanText(source.title,240),
    author_text:cleanText(source.author_text,300),
    edition:cleanText(source.edition,80),
    description:cleanText(source.description,5000)
  });
}

export function validateLibraryDbUrl(value){
  const raw=String(value||"").trim();
  if(!raw)return "";
  let url;
  try{url=new URL(raw);}catch{return "";}
  if(!["postgres:","postgresql:"].includes(url.protocol))return "";
  if(String(url.username||"")!==LIBRARY_DB_ROLE)return "";
  const host=String(url.hostname||"").toLowerCase();
  if(!host.endsWith(".neon.tech"))return "";
  if(!String(url.pathname||"").replace(/^\//,""))return "";
  return raw;
}

export async function createLibraryBookRecord(env,{bookId,actorUserId,draft}={}){
  const id=String(bookId||"").trim().toLowerCase();
  const actor=String(actorUserId||"").trim().toLowerCase();
  if(!BOOK_ID_RE.test(id)||!BOOK_ID_RE.test(actor)){
    throw libraryAdminError("LIBRARY_BOOK_ARGUMENT_INVALID","Library book or actor ID is invalid.",400);
  }
  const databaseUrl=validateLibraryDbUrl(env?.ACMS_LIBRARY_DB_URL);
  if(!databaseUrl){
    throw libraryAdminError("LIBRARY_DB_BRIDGE_UNAVAILABLE","Library database bridge is not configured.",503);
  }
  const safe=cleanLibraryBookDraft(draft);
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
    if(/duplicate key|unique constraint/i.test(message)){
      throw libraryAdminError("LIBRARY_BOOK_ID_CONFLICT","Library book ID already exists.",409);
    }
    if(/LIBRARY_BOOK_.*TOO_LONG|LIBRARY_BOOK_ARGUMENT_INVALID/i.test(message)){
      throw libraryAdminError("LIBRARY_BOOK_METADATA_INVALID","Library book metadata is invalid.",400);
    }
    throw libraryAdminError("LIBRARY_DB_WRITE_FAILED","Library book could not be created in Neon.",503);
  }
  const row=Array.isArray(rows)?rows[0]:null;
  if(!row||String(row.id||"").toLowerCase()!==id){
    throw libraryAdminError("LIBRARY_DB_WRITE_FAILED","Library database did not return the created book.",503);
  }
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

export async function writeLibraryBookAdminAudit(env,{book,actorUserId,sourceBytes=0}={}){
  if(!env?.ACMS_USER_ASSETS||!book?.id)return false;
  const now=new Date().toISOString();
  const key=`__system_maintainer/audit/learning-library/${Date.now()}-book-create-${crypto.randomUUID()}.json`;
  try{
    await env.ACMS_USER_ASSETS.put(key,JSON.stringify({
      schema_version:"arbor-vitae.library-book-admin-audit.v1",
      changed_at:now,
      actor_user_id:String(actorUserId||""),
      book_id:String(book.id),
      action:"CREATE_PUBLISHED_BOOK",
      source_provider:"google_drive",
      source_bytes:Math.max(0,Number(sourceBytes)||0),
      metadata_fields:{
        title:Boolean(book.title),
        author_text:Boolean(book.author_text),
        edition:Boolean(book.edition),
        description:Boolean(book.description)
      }
    }),{
      httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
      customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_book_admin_audit"}
    });
    return true;
  }catch{return false;}
}

export const LEARNING_LIBRARY_ADMIN_WORK_PACKAGE="ENCEPHALON-LIBRARY-2D-A";
export const LEARNING_LIBRARY_DB_ROLE=LIBRARY_DB_ROLE;
