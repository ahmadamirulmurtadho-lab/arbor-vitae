const LIBRARY_SOURCE_VERSION="arbor-vitae.library-source.v1";
const LIBRARY_CAPABILITY_TTL_SECONDS=180;
const LIBRARY_MAX_PDF_BYTES=100*1024*1024;
const LIBRARY_MAX_COVER_BYTES=4*1024*1024;
const BOOK_ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DRIVE_ID_RE=/^[A-Za-z0-9_-]{10,200}$/;
const RANGE_RE=/^bytes=\d*-\d*$/i;

function cleanSupabaseUrl(value){
  const raw=String(value||"").trim().replace(/\/+$/,"");
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(raw)?raw:"";
}
function supabaseAdminConfig(env){
  const url=cleanSupabaseUrl(env?.ACMS_SUPABASE_URL);
  const key=String(env?.ACMS_SUPABASE_SECRET_KEY||env?.ACMS_SUPABASE_SERVICE_ROLE_KEY||"").trim();
  if(!url||!key)throw Object.assign(new Error("LIBRARY_ADMIN_CAPABILITY_UNAVAILABLE"),{code:"LIBRARY_ADMIN_CAPABILITY_UNAVAILABLE"});
  return {url,key};
}
function supabaseAdminHeaders(key){
  const headers={apikey:key,Accept:"application/json","Content-Type":"application/json"};
  if(!String(key).startsWith("sb_secret_"))headers.Authorization=`Bearer ${key}`;
  return headers;
}
async function readJsonResponse(response){
  const text=await response.text();
  let data=null;
  if(text){try{data=JSON.parse(text);}catch{data=null;}}
  if(!response.ok)throw Object.assign(new Error("LIBRARY_ADMIN_CAPABILITY_UPSTREAM_FAILED"),{code:"LIBRARY_ADMIN_CAPABILITY_UPSTREAM_FAILED",status:response.status});
  return data;
}

export function cleanLibraryBookId(value){
  const id=String(value||"").trim();
  return BOOK_ID_RE.test(id)?id.toLowerCase():"";
}

export function cleanLibraryDriveFileId(value){
  const raw=String(value||"").trim();
  if(DRIVE_ID_RE.test(raw))return raw;
  let url;
  try{url=new URL(raw);}catch{return "";}
  const host=String(url.hostname||"").toLowerCase();
  if(!host.endsWith("drive.google.com")&&!host.endsWith("googleusercontent.com"))return "";
  const pathMatch=url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,200})/);
  if(pathMatch&&DRIVE_ID_RE.test(pathMatch[1]))return pathMatch[1];
  const queryId=String(url.searchParams.get("id")||"");
  return DRIVE_ID_RE.test(queryId)?queryId:"";
}

function cleanLibraryDriveAdminUrl(value){
  let url;
  try{url=new URL(String(value||"").trim());}catch{return "";}
  if(url.protocol!=="https:"||String(url.hostname||"").toLowerCase()!=="drive.google.com")return "";
  const pathMatch=url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,200})/);
  if(pathMatch&&DRIVE_ID_RE.test(pathMatch[1]))return pathMatch[1];
  const queryId=String(url.searchParams.get("id")||"");
  return DRIVE_ID_RE.test(queryId)?queryId:"";
}

function sourceKey(bookId){return `__learning/library/sources/${bookId}.json`;}
function coverKey(bookId){return `__learning/library/covers/${bookId}`;}
function sourceAuditKey(){return `__system_maintainer/audit/learning-library/${Date.now()}-source-${crypto.randomUUID()}.json`;}
function coverAuditKey(){return `__system_maintainer/audit/learning-library/${Date.now()}-cover-${crypto.randomUUID()}.json`;}

export async function issueLibraryManageCapability(env,userId,{ttlSeconds=LIBRARY_CAPABILITY_TTL_SECONDS}={}){
  const id=cleanLibraryBookId(userId);
  if(!id)throw Object.assign(new Error("LIBRARY_ADMIN_USER_INVALID"),{code:"LIBRARY_ADMIN_USER_INVALID"});
  const {url,key}=supabaseAdminConfig(env),headers=supabaseAdminHeaders(key);
  const current=await readJsonResponse(await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(id)}`,{headers}));
  const currentMeta=current?.app_metadata&&typeof current.app_metadata==="object"&&!Array.isArray(current.app_metadata)?current.app_metadata:{};
  const expiresAt=new Date(Date.now()+Math.max(60,Math.min(300,Number(ttlSeconds)||LIBRARY_CAPABILITY_TTL_SECONDS))*1000).toISOString();
  const appMetadata={...currentMeta,av_library_manage_scope:"learning.manage",av_library_manage_until:expiresAt};
  await readJsonResponse(await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(id)}`,{method:"PUT",headers,body:JSON.stringify({app_metadata:appMetadata})}));
  return Object.freeze({scope:"learning.manage",expires_at:expiresAt,ttl_seconds:Math.round((Date.parse(expiresAt)-Date.now())/1000)});
}

function libraryDriveDownloadUrl(fileId){
  const url=new URL("https://drive.usercontent.google.com/download");
  url.searchParams.set("id",fileId);
  url.searchParams.set("export","download");
  url.searchParams.set("confirm","t");
  return url;
}

export async function validateLibraryDrivePdf(fileId){
  const upstream=await fetch(libraryDriveDownloadUrl(fileId).toString(),{
    method:"GET",
    redirect:"follow",
    headers:{Accept:"application/pdf,application/octet-stream;q=0.9,*/*;q=0.1",Range:"bytes=0-4095"}
  });
  if(!upstream.ok&&upstream.status!==206)throw Object.assign(new Error("LIBRARY_SOURCE_UPSTREAM_FAILED"),{code:"LIBRARY_SOURCE_UPSTREAM_FAILED",status:upstream.status});
  const type=String(upstream.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  if(type==="text/html"||type==="application/xhtml+xml")throw Object.assign(new Error("LIBRARY_SOURCE_NOT_PUBLIC"),{code:"LIBRARY_SOURCE_NOT_PUBLIC"});
  if(type&&type!=="application/pdf"&&type!=="application/octet-stream")throw Object.assign(new Error("LIBRARY_SOURCE_TYPE_INVALID"),{code:"LIBRARY_SOURCE_TYPE_INVALID"});
  const total=contentTotalBytes(upstream.headers);
  if(total>LIBRARY_MAX_PDF_BYTES)throw Object.assign(new Error("LIBRARY_SOURCE_TOO_LARGE"),{code:"LIBRARY_SOURCE_TOO_LARGE"});
  const reader=upstream.body?.getReader?.();
  if(!reader)throw Object.assign(new Error("LIBRARY_SOURCE_TYPE_INVALID"),{code:"LIBRARY_SOURCE_TYPE_INVALID"});
  const first=await reader.read();try{await reader.cancel();}catch{}
  const bytes=first?.value instanceof Uint8Array?first.value:new Uint8Array();
  const probe=new TextDecoder("latin1").decode(bytes.slice(0,1024));
  if(!probe.includes("%PDF-"))throw Object.assign(new Error("LIBRARY_SOURCE_TYPE_INVALID"),{code:"LIBRARY_SOURCE_TYPE_INVALID"});
  return true;
}

export async function validateLibrarySourceInput(sourceInput){
  const fileId=cleanLibraryDriveAdminUrl(sourceInput);
  if(!fileId)throw Object.assign(new Error("LIBRARY_SOURCE_INVALID"),{code:"LIBRARY_SOURCE_INVALID"});
  await validateLibraryDrivePdf(fileId);
  return Object.freeze({provider:"google_drive",valid:true});
}

export async function writeLibrarySource(env,{bookId,sourceInput,actorUserId}={}){
  const id=cleanLibraryBookId(bookId),fileId=cleanLibraryDriveAdminUrl(sourceInput);
  if(!id||!fileId)throw Object.assign(new Error("LIBRARY_SOURCE_INVALID"),{code:"LIBRARY_SOURCE_INVALID"});
  if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("LIBRARY_STORE_UNAVAILABLE"),{code:"LIBRARY_STORE_UNAVAILABLE"});
  await validateLibraryDrivePdf(fileId);
  const now=new Date().toISOString();
  const record={version:LIBRARY_SOURCE_VERSION,book_id:id,provider:"google_drive",locator:fileId,updated_at:now,updated_by:String(actorUserId||"")};
  await env.ACMS_USER_ASSETS.put(sourceKey(id),JSON.stringify(record),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:{record_type:"learning_library_source",book_id:id}});
  await env.ACMS_USER_ASSETS.put(sourceAuditKey(),JSON.stringify({schema_version:"arbor-vitae.library-source-audit.v1",changed_at:now,actor_user_id:String(actorUserId||""),book_id:id,provider:"google_drive",action:"SAVE_SOURCE"}),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_source_audit"}});
  return {book_id:id,provider:"google_drive",configured:true,updated_at:now};
}

export async function readLibrarySource(env,bookId){
  const id=cleanLibraryBookId(bookId);
  if(!id||!env?.ACMS_USER_ASSETS)return null;
  const object=await env.ACMS_USER_ASSETS.get(sourceKey(id));
  if(!object)return null;
  try{
    const value=JSON.parse(await object.text());
    const locator=cleanLibraryDriveFileId(value?.locator);
    if(value?.version!==LIBRARY_SOURCE_VERSION||value?.book_id!==id||value?.provider!=="google_drive"||!locator)return null;
    return {version:LIBRARY_SOURCE_VERSION,book_id:id,provider:"google_drive",locator,updated_at:String(value.updated_at||"").slice(0,40)};
  }catch{return null;}
}

export async function librarySourceStatus(env,bookId){
  const source=await readLibrarySource(env,bookId);
  return source?{configured:true,provider:source.provider,updated_at:source.updated_at}:{configured:false,provider:null,updated_at:null};
}

function validCoverMagic(bytes,type){
  const b=new Uint8Array(bytes.slice(0,40));
  if(type==="image/webp")return b.length>=12&&b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50;
  if(type==="image/avif"){
    if(b.length<16||b[4]!==0x66||b[5]!==0x74||b[6]!==0x79||b[7]!==0x70)return false;
    const brands=new TextDecoder("latin1").decode(b.slice(8,40));
    return /avif|avis/.test(brands);
  }
  return false;
}

export async function writeLibraryCover(env,{bookId,file,actorUserId}={}){
  const id=cleanLibraryBookId(bookId);
  if(!id||!(file instanceof File))throw Object.assign(new Error("LIBRARY_COVER_INVALID"),{code:"LIBRARY_COVER_INVALID"});
  if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("LIBRARY_STORE_UNAVAILABLE"),{code:"LIBRARY_STORE_UNAVAILABLE"});
  const type=String(file.type||"").toLowerCase();
  if(!new Set(["image/avif","image/webp"]).has(type))throw Object.assign(new Error("LIBRARY_COVER_TYPE_INVALID"),{code:"LIBRARY_COVER_TYPE_INVALID"});
  if(file.size<1||file.size>LIBRARY_MAX_COVER_BYTES)throw Object.assign(new Error("LIBRARY_COVER_SIZE_INVALID"),{code:"LIBRARY_COVER_SIZE_INVALID"});
  const bytes=await file.arrayBuffer();
  if(!validCoverMagic(bytes,type))throw Object.assign(new Error("LIBRARY_COVER_INVALID"),{code:"LIBRARY_COVER_INVALID"});
  const now=new Date().toISOString();
  await env.ACMS_USER_ASSETS.put(coverKey(id),bytes,{httpMetadata:{contentType:type,cacheControl:"private, max-age=3600"},customMetadata:{record_type:"learning_library_cover",book_id:id,updated_at:now}});
  await env.ACMS_USER_ASSETS.put(coverAuditKey(),JSON.stringify({schema_version:"arbor-vitae.library-cover-audit.v1",changed_at:now,actor_user_id:String(actorUserId||""),book_id:id,content_type:type,size:file.size,action:"SAVE_COVER"}),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_cover_audit"}});
  return {book_id:id,configured:true,content_type:type,size:file.size,updated_at:now};
}

export async function readLibraryCover(env,bookId){
  const id=cleanLibraryBookId(bookId);
  if(!id||!env?.ACMS_USER_ASSETS)return null;
  return env.ACMS_USER_ASSETS.get(coverKey(id));
}

export async function verifyLibraryBookVisible(env,token,bookId){
  const id=cleanLibraryBookId(bookId),base=String(env?.ACMS_NEON_DATA_API_URL||"").trim().replace(/\/+$/,"");
  if(!id||!/^https:\/\//i.test(base)||!token)return false;
  const url=new URL(`${base}/av_library_books`);
  url.searchParams.set("id",`eq.${id}`);
  url.searchParams.set("select","id");
  url.searchParams.set("limit","1");
  try{
    const response=await fetch(url.toString(),{headers:{Authorization:`Bearer ${token}`,Accept:"application/json"},cache:"no-store"});
    if(!response.ok)return false;
    const data=await response.json().catch(()=>[]);
    return Array.isArray(data)&&data.length===1&&String(data[0]?.id||"").toLowerCase()===id;
  }catch{return false;}
}

function contentTotalBytes(headers){
  const range=String(headers.get("Content-Range")||"");
  const match=range.match(/\/([0-9]+)$/);
  if(match)return Number(match[1])||0;
  return Number(headers.get("Content-Length")||0)||0;
}

export async function proxyLibraryPdf(request,source){
  if(!source||source.provider!=="google_drive"||!cleanLibraryDriveFileId(source.locator))throw Object.assign(new Error("LIBRARY_SOURCE_UNAVAILABLE"),{code:"LIBRARY_SOURCE_UNAVAILABLE"});
  const upstreamUrl=libraryDriveDownloadUrl(source.locator);
  const headers={Accept:"application/pdf,application/octet-stream;q=0.9,*/*;q=0.1"};
  const range=String(request.headers.get("Range")||"").trim();
  if(range&&RANGE_RE.test(range))headers.Range=range;
  const upstream=await fetch(upstreamUrl.toString(),{method:"GET",redirect:"follow",headers});
  if(!upstream.ok&&upstream.status!==206)throw Object.assign(new Error("LIBRARY_SOURCE_UPSTREAM_FAILED"),{code:"LIBRARY_SOURCE_UPSTREAM_FAILED",status:upstream.status});
  const contentType=String(upstream.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  if(contentType==="text/html"||contentType==="application/xhtml+xml")throw Object.assign(new Error("LIBRARY_SOURCE_NOT_PUBLIC"),{code:"LIBRARY_SOURCE_NOT_PUBLIC"});
  if(contentType&&contentType!=="application/pdf"&&contentType!=="application/octet-stream")throw Object.assign(new Error("LIBRARY_SOURCE_TYPE_INVALID"),{code:"LIBRARY_SOURCE_TYPE_INVALID"});
  const totalBytes=contentTotalBytes(upstream.headers);
  if(totalBytes>LIBRARY_MAX_PDF_BYTES)throw Object.assign(new Error("LIBRARY_SOURCE_TOO_LARGE"),{code:"LIBRARY_SOURCE_TOO_LARGE"});
  const responseHeaders=new Headers({"Content-Type":"application/pdf","Content-Disposition":"inline; filename=\"arbor-vitae-library.pdf\"","Cache-Control":"private, no-store, max-age=0","Vary":"Authorization","X-Content-Type-Options":"nosniff"});
  for(const name of ["Content-Length","Content-Range","Accept-Ranges","ETag","Last-Modified"]){const value=upstream.headers.get(name);if(value)responseHeaders.set(name,value);}
  return new Response(upstream.body,{status:upstream.status===206?206:200,headers:responseHeaders});
}

export const LEARNING_LIBRARY_WORK_PACKAGE="ENCEPHALON-LIBRARY-032";
export const LEARNING_LIBRARY_CAPABILITY_TTL_SECONDS=LIBRARY_CAPABILITY_TTL_SECONDS;
