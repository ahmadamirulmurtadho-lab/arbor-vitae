import { neon } from "@neondatabase/serverless";

const LIBRARY_DB_ROLE="acms_recovery_bridge_login";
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
  let username;
  try{username=decodeURIComponent(String(url.username||""));}catch{return "";}
  if(username!==LIBRARY_DB_ROLE||!String(url.password||""))return "";
  if(!String(url.hostname||"").toLowerCase().endsWith(".neon.tech"))return "";
  if(!String(url.pathname||"").replace(/^\//,""))return "";
  return raw;
}

export async function resolveLibraryDbUrl(env){
  const explicit=validateLibraryDbUrl(env?.ACMS_LIBRARY_DB_URL);
  if(explicit)return explicit;

  const recovery=validateLibraryDbUrl(env?.ACMS_NEON_RECOVERY_DATABASE_URL);
  if(recovery)return recovery;

  const apiKey=String(env?.ACMS_NEON_MANAGEMENT_API_KEY||"").trim();
  const projectId=String(env?.ACMS_NEON_PROJECT_ID||"").trim();
  if(!apiKey||!projectId)return "";

  const query=new URLSearchParams({
    database_name:"neondb",
    role_name:LIBRARY_DB_ROLE,
    pooled:"true"
  });
  const response=await fetch(
    `https://console.neon.tech/api/v2/projects/${encodeURIComponent(projectId)}/connection_uri?${query.toString()}`,
    {headers:{Authorization:`Bearer ${apiKey}`,Accept:"application/json"}}
  );
  if(!response.ok)return "";
  const payload=await response.json().catch(()=>null);
  return validateLibraryDbUrl(payload?.uri||payload?.connection_uri||"");
}

export async function createDirectAdminLibraryBook(env,{bookId,actorUserId,draft,coverVersion=0}={}){
  const id=String(bookId||"").trim().toLowerCase();
  const actor=String(actorUserId||"").trim().toLowerCase();
  if(!BOOK_ID_RE.test(id)||!BOOK_ID_RE.test(actor)||!Number.isInteger(coverVersion)||coverVersion<0||coverVersion>1){
    throw err("LIBRARY_BOOK_ARGUMENT_INVALID","Book or Administrator identity is invalid.",400);
  }
  if(Array.isArray(draft?.labels)||draft?.publisher||draft?.subtitle||draft?.publication_year){
    return mutateLibraryBook(env,{bookId:id,actorUserId:actor,action:"create",metadata:draft,coverVersion});
  }
  let databaseUrl="";
  try{databaseUrl=await resolveLibraryDbUrl(env);}catch{}
  if(!databaseUrl){
    throw err("LIBRARY_DB_BRIDGE_UNAVAILABLE","Library database bridge is not configured.",503);
  }
  const safe=cleanDirectAdminBookDraft(draft);
  let rows;
  try{
    const sql=neon(databaseUrl);
    rows=coverVersion===0?await sql`select * from av_internal.library_create_book_v1(
      ${id}::uuid,
      ${actor}::uuid,
      ${safe.title},
      ${safe.author_text},
      ${safe.edition},
      ${safe.description}
    )`:await sql`select * from av_internal.library_create_book_v1(
      ${id}::uuid,${actor}::uuid,${safe.title}::text,${safe.author_text}::text,
      ${safe.edition}::text,${safe.description}::text,${coverVersion}::integer
    )`;
  }catch(error){
    const sqlstate=/^[0-9A-Z]{5}$/.test(String(error?.code||""))?String(error.code):"unknown";
    console.error(JSON.stringify({event:"learning_library_db_write_failed",sqlstate}));
    const message=String(error?.message||"");
    if(/duplicate key|unique constraint/i.test(message))throw err("LIBRARY_BOOK_ID_CONFLICT","Book ID already exists.",409);
    if(/LIBRARY_BOOK_.*TOO_LONG|LIBRARY_BOOK_ARGUMENT_INVALID/i.test(message))throw err("LIBRARY_BOOK_METADATA_INVALID","Book metadata is invalid.",400);
    throw err("LIBRARY_DB_WRITE_FAILED","Library book could not be created in Neon.",503);
  }
  const row=Array.isArray(rows)?rows[0]:null;
  if(!row||String(row.id||"").toLowerCase()!==id)throw err("LIBRARY_DB_WRITE_FAILED","Neon did not return the created book.",503);
  return Object.freeze({
    id,
    cover_version:coverVersion,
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

export function validateCatalogMetadata(value){
  if(!value||typeof value!=="object"||Array.isArray(value))throw err("LIBRARY_BOOK_METADATA_INVALID","Invalid metadata.",400);
  const result={};
  for(const [field,max] of Object.entries({title:240,subtitle:300,author_text:300,edition:80,publisher:240,description:5000})){
    const input=value[field]??"";
    if(typeof input!=="string"||input.length>max)throw err("LIBRARY_BOOK_METADATA_INVALID","Invalid metadata.",400);
    result[field]=input.trim();
  }
  const labels=value.labels??[];
  if(!Array.isArray(labels)||labels.length>20||labels.some(label=>typeof label!=="string"||!label.trim()||label.length>80))throw err("LIBRARY_LABELS_INVALID","Invalid labels.",400);
  result.labels=[...new Map(labels.map(label=>[label.trim().toLowerCase(),label.trim()])).values()];
  const year=value.publication_year;
  if(year!=null&&year!==""&&(!Number.isInteger(year)||year<1000||year>9999))throw err("LIBRARY_BOOK_METADATA_INVALID","Invalid year.",400);
  result.publication_year=year===""||year==null?null:year;
  return result;
}

export async function mutateLibraryBook(env,{bookId,actorUserId,action,metadata={},coverVersion=null,expectedUpdatedAt=null}={}){
  if(!BOOK_ID_RE.test(String(bookId||""))||!BOOK_ID_RE.test(String(actorUserId||""))||!["create","edit","delete"].includes(action))throw err("LIBRARY_BOOK_ARGUMENT_INVALID","Invalid identity.",400);
  if(coverVersion!==null&&(!Number.isSafeInteger(coverVersion)||coverVersion<0||coverVersion>2147483647))throw err("LIBRARY_BOOK_METADATA_INVALID","Invalid cover.",400);
  if(action!=="create"&&(!expectedUpdatedAt||!Number.isFinite(Date.parse(expectedUpdatedAt))))throw err("LIBRARY_BOOK_CONFLICT","Reload the book.",409);
  const safe=action==="delete"?{}:validateCatalogMetadata(metadata);
  const databaseUrl=await resolveLibraryDbUrl(env);
  if(!databaseUrl)throw err("LIBRARY_DB_BRIDGE_UNAVAILABLE","Database bridge unavailable.",503);
  try{
    const sql=neon(databaseUrl);
    const rows=await sql`select av_internal.library_mutate_book_v2(${bookId}::uuid,${actorUserId}::uuid,${action}::text,${JSON.stringify(safe)}::jsonb,${coverVersion}::integer,${expectedUpdatedAt}::timestamptz) as book`;
    if(!rows[0]?.book?.id)throw err("LIBRARY_DB_WRITE_FAILED","Database did not confirm the mutation.",503);
    return rows[0].book;
  }catch(error){
    if(error?.code==="40001")throw err("LIBRARY_BOOK_CONFLICT","Reload the book.",409);
    if(error?.code==="P0002")throw err("LIBRARY_BOOK_NOT_FOUND","Book unavailable.",404);
    if(["22023","23514","22P02"].includes(error?.code))throw err("LIBRARY_BOOK_METADATA_INVALID","Invalid metadata.",400);
    console.error(JSON.stringify({event:"learning_library_mutation_failed",action,book_id:bookId}));
    throw err("LIBRARY_DB_WRITE_FAILED","Catalog mutation unavailable.",503);
  }
}

export const LEARNING_LIBRARY_DIRECT_ADMIN_WORK_PACKAGE="ENCEPHALON-LIBRARY-2D-A1";
