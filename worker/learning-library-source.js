const LIBRARY_SOURCE_VERSION="arbor-vitae.library-source.v1";
const MIB=1024*1024;
const GIB=1024*MIB;
const LIBRARY_MAX_BOOK_BYTES=1*GIB;
const LIBRARY_ACTIVE_SOURCE_MAX_BYTES=100*MIB;
// ARCH-LB01: the Founder-approved 1 GiB product ceiling is separated from the
// current 100 MiB runtime gate. The larger ceiling is activated only after
// large-book Reader safety is hardened in the next work package.
const BOOK_ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DRIVE_ID_RE=/^[A-Za-z0-9_-]{10,200}$/;
const RANGE_RE=/^bytes=\d*-\d*$/i;

function libraryError(code,message,status){
  return Object.assign(new Error(message||code),{code,status});
}

export function cleanLibraryBookId(value){
  const id=String(value||"").trim();
  return BOOK_ID_RE.test(id)?id.toLowerCase():"";
}

function cleanStoredLibraryDriveFileId(value){
  const id=String(value||"").trim();
  return DRIVE_ID_RE.test(id)?id:"";
}

export function extractLibraryDriveFileId(value){
  let url;
  try{url=new URL(String(value||"").trim());}catch{return "";}
  if(url.protocol!=="https:"||String(url.hostname||"").toLowerCase()!=="drive.google.com")return "";
  const pathMatch=url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,200})(?:\/|$)/);
  if(pathMatch&&DRIVE_ID_RE.test(pathMatch[1]))return pathMatch[1];
  const queryId=String(url.searchParams.get("id")||"").trim();
  return DRIVE_ID_RE.test(queryId)?queryId:"";
}

function sourceKey(bookId){return `__learning/library/sources/${bookId}.json`;}
function sourceAuditKey(){return `__system_maintainer/audit/learning-library/${Date.now()}-source-${crypto.randomUUID()}.json`;}

function driveDownloadUrl(fileId){
  const url=new URL("https://drive.usercontent.google.com/download");
  url.searchParams.set("id",fileId);
  url.searchParams.set("export","download");
  url.searchParams.set("confirm","t");
  return url;
}

function contentTotalBytes(headers){
  const range=String(headers.get("Content-Range")||"");
  const match=range.match(/\/([0-9]+)$/);
  if(match)return Number(match[1])||0;
  return Number(headers.get("Content-Length")||0)||0;
}

function containsPdfMagic(bytes){
  const value=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||0);
  const limit=Math.min(value.length,1024);
  const magic=[0x25,0x50,0x44,0x46,0x2d];
  for(let i=0;i<=limit-magic.length;i+=1){
    let match=true;
    for(let j=0;j<magic.length;j+=1){if(value[i+j]!==magic[j]){match=false;break;}}
    if(match)return true;
  }
  return false;
}

async function validateDrivePdf(fileId){
  const upstream=await fetch(driveDownloadUrl(fileId).toString(),{
    method:"GET",
    redirect:"follow",
    headers:{Accept:"application/pdf,application/octet-stream;q=0.9,*/*;q=0.1",Range:"bytes=0-4095"}
  });
  if(!upstream.ok&&upstream.status!==206){
    if(upstream.status===401||upstream.status===403||upstream.status===404)throw libraryError("LIBRARY_SOURCE_NOT_PUBLIC","Drive source is not publicly readable.",409);
    throw libraryError("LIBRARY_SOURCE_UPSTREAM_FAILED","Drive source validation failed.",502);
  }
  const type=String(upstream.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  if(type==="text/html"||type==="application/xhtml+xml")throw libraryError("LIBRARY_SOURCE_NOT_PUBLIC","Drive returned HTML instead of the document.",409);
  if(type&&type!=="application/pdf"&&type!=="application/octet-stream")throw libraryError("LIBRARY_SOURCE_TYPE_INVALID","Drive source is not a PDF.",415);
  const totalBytes=contentTotalBytes(upstream.headers);
  if(totalBytes>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError("LIBRARY_SOURCE_TOO_LARGE","PDF exceeds the Library size limit.",413);
  const reader=upstream.body?.getReader?.();
  if(!reader)throw libraryError("LIBRARY_SOURCE_TYPE_INVALID","Drive source body is unavailable.",415);
  const first=await reader.read();
  try{await reader.cancel();}catch{}
  const bytes=first?.value instanceof Uint8Array?first.value:new Uint8Array();
  if(!containsPdfMagic(bytes))throw libraryError("LIBRARY_SOURCE_TYPE_INVALID","Drive source does not contain a PDF signature.",415);
  return {file_id:fileId,total_bytes:totalBytes,content_type:"application/pdf"};
}

export async function validateLibrarySourceInput(sourceInput){
  const fileId=extractLibraryDriveFileId(sourceInput);
  if(!fileId)throw libraryError("LIBRARY_SOURCE_INVALID","A valid Google Drive file URL is required.",400);
  const validated=await validateDrivePdf(fileId);
  return {provider:"google_drive",file_id:validated.file_id,total_bytes:validated.total_bytes,content_type:validated.content_type};
}

export async function writeLibrarySource(env,{bookId,sourceInput,actorUserId}={}){
  const id=cleanLibraryBookId(bookId);
  if(!id)throw libraryError("LIBRARY_BOOK_INVALID","Library book ID is invalid.",400);
  if(!env?.ACMS_USER_ASSETS)throw libraryError("LIBRARY_STORE_UNAVAILABLE","Library source store is unavailable.",503);

  // Single upstream validation per save. The validated locator is never returned to the caller.
  const validated=await validateLibrarySourceInput(sourceInput);
  const now=new Date().toISOString();
  const record={
    version:LIBRARY_SOURCE_VERSION,
    book_id:id,
    provider:"google_drive",
    locator:validated.file_id,
    total_bytes:validated.total_bytes||0,
    updated_at:now,
    updated_by:String(actorUserId||"")
  };
  await env.ACMS_USER_ASSETS.put(sourceKey(id),JSON.stringify(record),{
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{record_type:"learning_library_source",book_id:id,version:LIBRARY_SOURCE_VERSION}
  });
  await env.ACMS_USER_ASSETS.put(sourceAuditKey(),JSON.stringify({
    schema_version:"arbor-vitae.library-source-audit.v1",
    changed_at:now,
    actor_user_id:String(actorUserId||""),
    book_id:id,
    provider:"google_drive",
    action:"SAVE_SOURCE"
  }),{
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_source_audit"}
  });
  return {book_id:id,provider:"google_drive",configured:true,updated_at:now,total_bytes:validated.total_bytes||0};
}

export async function deleteLibrarySourceForRollback(env,{bookId,actorUserId,reason="DB_WRITE_FAILED"}={}){
  const id=cleanLibraryBookId(bookId);
  if(!id||!env?.ACMS_USER_ASSETS)return false;
  try{
    await env.ACMS_USER_ASSETS.delete(sourceKey(id));
    const now=new Date().toISOString();
    await env.ACMS_USER_ASSETS.put(sourceAuditKey(),JSON.stringify({
      schema_version:"arbor-vitae.library-source-audit.v1",
      changed_at:now,
      actor_user_id:String(actorUserId||""),
      book_id:id,
      provider:"google_drive",
      action:"ROLLBACK_SOURCE",
      reason:String(reason||"DB_WRITE_FAILED").slice(0,120)
    }),{
      httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
      customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_source_audit"}
    });
    return true;
  }catch{return false;}
}

export async function readLibrarySource(env,bookId){
  const id=cleanLibraryBookId(bookId);
  if(!id||!env?.ACMS_USER_ASSETS)return null;
  const object=await env.ACMS_USER_ASSETS.get(sourceKey(id));
  if(!object)return null;
  try{
    const value=JSON.parse(await object.text());
    const locator=cleanStoredLibraryDriveFileId(value?.locator);
    if(value?.version!==LIBRARY_SOURCE_VERSION||value?.book_id!==id||value?.provider!=="google_drive"||!locator)return null;
    return {
      version:LIBRARY_SOURCE_VERSION,
      book_id:id,
      provider:"google_drive",
      locator,
      total_bytes:Number(value.total_bytes||0)||0,
      updated_at:String(value.updated_at||"").slice(0,40)
    };
  }catch{return null;}
}

export async function librarySourceStatus(env,bookId){
  const source=await readLibrarySource(env,bookId);
  return source
    ?{configured:true,provider:source.provider,updated_at:source.updated_at,total_bytes:source.total_bytes||0}
    :{configured:false,provider:null,updated_at:null,total_bytes:0};
}

function cleanDataApiBase(value){
  const raw=String(value||"").trim().replace(/\/+$/,"");
  return /^https:\/\/[^\s]+\/rest\/v1$/i.test(raw)?raw:"";
}

export async function visibleLibraryBookExists(env,token,bookId){
  const id=cleanLibraryBookId(bookId),base=cleanDataApiBase(env?.ACMS_NEON_DATA_API_URL);
  if(!id)throw libraryError("LIBRARY_BOOK_INVALID","Library book ID is invalid.",400);
  if(!base||!token)throw libraryError("LIBRARY_DATA_API_UNAVAILABLE","Library Data API verification is unavailable.",503);
  const url=new URL(`${base}/av_library_books`);
  url.searchParams.set("id",`eq.${id}`);
  url.searchParams.set("select","id");
  url.searchParams.set("limit","1");
  let response;
  try{
    response=await fetch(url.toString(),{headers:{Authorization:`Bearer ${token}`,Accept:"application/json"},cache:"no-store"});
  }catch{
    throw libraryError("LIBRARY_DATA_API_UNAVAILABLE","Library Data API request failed.",503);
  }
  if(!response.ok)throw libraryError("LIBRARY_DATA_API_UNAVAILABLE","Library Data API rejected visibility verification.",503);
  const data=await response.json().catch(()=>null);
  if(!Array.isArray(data))throw libraryError("LIBRARY_DATA_API_UNAVAILABLE","Library Data API returned an invalid response.",503);
  return data.length===1&&String(data[0]?.id||"").toLowerCase()===id;
}

export async function proxyLibraryPdf(request,source){
  const locator=cleanStoredLibraryDriveFileId(source?.locator);
  if(!source||source.provider!=="google_drive"||!locator)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library source is unavailable.",404);

  const range=String(request.headers.get("Range")||"").trim();
  if(range&&!RANGE_RE.test(range))throw libraryError("LIBRARY_RANGE_INVALID","Invalid PDF byte range.",416);

  const headers={Accept:"application/pdf,application/octet-stream;q=0.9,*/*;q=0.1"};
  if(range)headers.Range=range;

  let upstream;
  try{upstream=await fetch(driveDownloadUrl(locator).toString(),{method:"GET",redirect:"follow",headers});}
  catch{throw libraryError("LIBRARY_SOURCE_UPSTREAM_FAILED","Drive source request failed.",502);}

  if(!upstream.ok&&upstream.status!==206){
    if(upstream.status===416)throw libraryError("LIBRARY_RANGE_INVALID","Requested PDF byte range is not satisfiable.",416);
    if(upstream.status===401||upstream.status===403||upstream.status===404)throw libraryError("LIBRARY_SOURCE_NOT_PUBLIC","Drive source is no longer publicly readable.",409);
    throw libraryError("LIBRARY_SOURCE_UPSTREAM_FAILED","Drive source request failed.",502);
  }

  const type=String(upstream.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  if(type==="text/html"||type==="application/xhtml+xml")throw libraryError("LIBRARY_SOURCE_NOT_PUBLIC","Drive returned HTML instead of the PDF.",409);
  if(type&&type!=="application/pdf"&&type!=="application/octet-stream")throw libraryError("LIBRARY_SOURCE_TYPE_INVALID","Drive source is no longer a PDF.",415);

  const totalBytes=contentTotalBytes(upstream.headers);
  if(totalBytes>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError("LIBRARY_SOURCE_TOO_LARGE","PDF exceeds the Library size limit.",413);

  const responseHeaders=new Headers({
    "Content-Type":"application/pdf",
    "Content-Disposition":"inline; filename=\"arbor-vitae-library.pdf\"",
    "Cache-Control":"private, no-store, max-age=0",
    "Vary":"Authorization",
    "X-Content-Type-Options":"nosniff",
    "Cross-Origin-Resource-Policy":"same-origin"
  });
  for(const name of ["Content-Length","Content-Range","Accept-Ranges","ETag","Last-Modified"]){
    const value=upstream.headers.get(name);
    if(value)responseHeaders.set(name,value);
  }
  return new Response(upstream.body,{status:upstream.status===206?206:200,headers:responseHeaders});
}

export const LEARNING_LIBRARY_SOURCE_WORK_PACKAGE="ENCEPHALON-LIBRARY-2B";
export const LEARNING_LIBRARY_MAX_BOOK_BYTES=LIBRARY_MAX_BOOK_BYTES;
export const LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES=LIBRARY_ACTIVE_SOURCE_MAX_BYTES;
// Backward-compatible export for existing Stage 2B tests/consumers. It remains
// the active runtime gate until ARCH-LB02/03 deliberately activate 1 GiB.
export const LEARNING_LIBRARY_MAX_PDF_BYTES=LIBRARY_ACTIVE_SOURCE_MAX_BYTES;
