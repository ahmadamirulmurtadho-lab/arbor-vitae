import { isEphemeralLibraryChunkRequest, readEphemeralLibraryChunk, writeEphemeralLibraryChunk, hasEphemeralLibraryChunk, inspectEphemeralLibraryBudget, touchEphemeralLibrarySession, LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES } from "./learning-library-buffer.js";
import { microsoftFileUrl, fetchMicrosoftPdf } from './learning-library-microsoft.js';

const LEGACY_LIBRARY_SOURCE_VERSION="arbor-vitae.library-source.v1";
const LIBRARY_SOURCE_VERSION="arbor-vitae.library-source.v2";
const MIB=1024*1024;
const GIB=1024*MIB;
const LIBRARY_MAX_BOOK_BYTES=1*GIB;
const LIBRARY_ACTIVE_SOURCE_MAX_BYTES=LIBRARY_MAX_BOOK_BYTES;
export const LEARNING_LIBRARY_CLOUDFLARE_WARM_MIN_BYTES=100*MIB;
// ARCH-LB03: activate the Founder-approved 1 GiB Encephalon source ceiling.
// Browser full-file recovery remains independently bounded at 100 MiB by ARCH-LB02.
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
  if(url.protocol!=="https:"||String(url.hostname||"").toLowerCase()!=="drive.google.com"||url.username||url.password||url.port)return "";
  const pathMatch=url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,200})(?:\/(?:view|preview|edit))?\/?$/);
  if(pathMatch&&DRIVE_ID_RE.test(pathMatch[1]))return pathMatch[1];
  if(!/^\/(?:open|uc)\/?$/.test(url.pathname))return "";
  const queryId=String(url.searchParams.get("id")||"").trim();
  return DRIVE_ID_RE.test(queryId)?queryId:"";
}

function sourceKey(bookId,revision=null){return revision?`__learning/library/source-revisions/${bookId}/${revision}.json`:`__learning/library/sources/${bookId}.json`;}
function r2BookKey(bookId){return `__learning/library/books/${bookId}/v1.pdf`;}
function cleanStoredLibraryR2Key(value,bookId){const key=String(value||"").trim();return key===r2BookKey(bookId)?key:"";}
function sourceAuditKey(){return `__system_maintainer/audit/learning-library/${Date.now()}-source-${crypto.randomUUID()}.json`;}

function driveDownloadUrl(fileId){
  const url=new URL("https://drive.usercontent.google.com/download");
  url.searchParams.set("id",fileId);
  url.searchParams.set("export","download");
  url.searchParams.set("confirm","t");
  return url;
}

function driveThumbnailUrl(fileId,width=600){
  const url=new URL("https://drive.google.com/thumbnail");
  url.searchParams.set("id",fileId);
  url.searchParams.set("sz",`w${Math.max(1,Math.min(1200,Number(width)||600))}`);
  return url;
}

function validLibraryThumbnail(bytes,type){
  const value=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||0);
  if(type==="image/png")return value.length>=8&&value[0]===0x89&&value[1]===0x50&&value[2]===0x4e&&value[3]===0x47&&value[4]===0x0d&&value[5]===0x0a&&value[6]===0x1a&&value[7]===0x0a;
  if(type==="image/jpeg")return value.length>=3&&value[0]===0xff&&value[1]===0xd8&&value[2]===0xff;
  if(type==="image/webp")return value.length>=12&&String.fromCharCode(...value.subarray(0,4))==="RIFF"&&String.fromCharCode(...value.subarray(8,12))==="WEBP";
  return false;
}

export async function fetchLibraryFirstPageThumbnail(source,{maxBytes=2*MIB,width=600}={}){
  const locator=cleanStoredLibraryDriveFileId(source?.locator),limit=Math.max(1,Math.min(2*MIB,Number(maxBytes)||2*MIB));
  if(source?.provider!=="google_drive"||!locator)throw libraryError("LIBRARY_THUMBNAIL_UNAVAILABLE","PDF thumbnail is unavailable.",404);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);let upstream;
  try{upstream=await fetch(driveThumbnailUrl(locator,width).toString(),{method:"GET",redirect:"follow",headers:{Accept:"image/webp,image/png,image/jpeg;q=0.9,*/*;q=0.1"},signal:controller.signal});}
  catch{clearTimeout(timer);throw libraryError("LIBRARY_THUMBNAIL_UPSTREAM_FAILED","PDF thumbnail request failed.",502);}
  try{
  if(!upstream.ok){try{await upstream.body?.cancel?.();}catch{}throw libraryError("LIBRARY_THUMBNAIL_UNAVAILABLE","PDF thumbnail is unavailable.",404);}
  const type=String(upstream.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  const declared=Number(upstream.headers.get("Content-Length")||0)||0;
  if(!["image/png","image/jpeg","image/webp"].includes(type)||declared>limit){try{await upstream.body?.cancel?.();}catch{}throw libraryError("LIBRARY_THUMBNAIL_UNAVAILABLE","PDF thumbnail is unavailable.",404);}
  const reader=upstream.body?.getReader?.();
  if(!reader)throw libraryError("LIBRARY_THUMBNAIL_UNAVAILABLE","PDF thumbnail is unavailable.",404);
  const chunks=[];let total=0;
  try{
    for(;;){
      const part=await reader.read();if(part.done)break;
      const bytes=part.value instanceof Uint8Array?part.value:new Uint8Array(part.value||0);
      total+=bytes.byteLength;
      if(total>limit)throw libraryError("LIBRARY_THUMBNAIL_UNAVAILABLE","PDF thumbnail is unavailable.",404);
      chunks.push(bytes);
    }
  }catch(error){try{await reader.cancel();}catch{}throw error;}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  if(!validLibraryThumbnail(bytes,type))throw libraryError("LIBRARY_THUMBNAIL_UNAVAILABLE","PDF thumbnail is unavailable.",404);
  return {bytes,contentType:type};
  }finally{clearTimeout(timer);}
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
  if(!Number.isSafeInteger(totalBytes)||totalBytes<1||(upstream.status===206&&!/\/\d+$/.test(upstream.headers.get("Content-Range")||"")))throw libraryError("LIBRARY_SOURCE_SIZE_UNKNOWN","PDF size could not be verified.",409);
  if(totalBytes>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError("LIBRARY_SOURCE_TOO_LARGE","PDF exceeds the Library size limit.",413);
  const reader=upstream.body?.getReader?.();
  if(!reader)throw libraryError("LIBRARY_SOURCE_TYPE_INVALID","Drive source body is unavailable.",415);
  const bytes=new Uint8Array(Math.min(4096,totalBytes));let count=0;
  try{while(count<bytes.length){const part=await reader.read();if(part.done)break;const take=Math.min(part.value.length,bytes.length-count);bytes.set(part.value.subarray(0,take),count);count+=take;}}finally{try{await reader.cancel();}catch{}}
  if(!containsPdfMagic(bytes))throw libraryError("LIBRARY_SOURCE_TYPE_INVALID","Drive source does not contain a PDF signature.",415);
  return {file_id:fileId,total_bytes:totalBytes,content_type:"application/pdf"};
}

export async function validateLibrarySourceInput(sourceInput){
  const microsoft=microsoftFileUrl(sourceInput);
  if(microsoft){
    const response=await fetchMicrosoftPdf(microsoft.href,{range:'bytes=0-4095'});
    const total=contentTotalBytes(response.headers),reader=response.body?.getReader();
    if(!reader)throw libraryError('LIBRARY_SOURCE_TYPE_INVALID','PDF unavailable.',415);
    const prefix=new Uint8Array(4096);let count=0;
    try{while(count<prefix.length){const part=await reader.read();if(part.done)break;const n=Math.min(part.value.length,prefix.length-count);prefix.set(part.value.subarray(0,n),count);count+=n;}}finally{await reader.cancel().catch(()=>{});}
    if(!containsPdfMagic(prefix.subarray(0,count)))throw libraryError('LIBRARY_SOURCE_TYPE_INVALID','Source does not contain a PDF signature.',415);
    if(!Number.isSafeInteger(total)||total<1)throw libraryError('LIBRARY_SOURCE_SIZE_UNKNOWN','PDF size unavailable.',409);
    if(response.status===206&&response.headers.get('Content-Range')!==`bytes 0-${Math.min(4095,total-1)}/${total}`)throw libraryError('LIBRARY_RANGE_INVALID','Source returned an invalid validation range.',502);
    if(total>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError('LIBRARY_SOURCE_TOO_LARGE','PDF exceeds the Library size limit.',413);
    return {provider:'microsoft_drive',file_id:microsoft.href,total_bytes:total,content_type:'application/pdf'};
  }
  const fileId=extractLibraryDriveFileId(sourceInput);
  if(!fileId)throw libraryError("LIBRARY_SOURCE_INVALID","A valid individual Google Drive, OneDrive or SharePoint PDF URL is required.",400);
  const validated=await validateDrivePdf(fileId);
  return {provider:"google_drive",file_id:validated.file_id,total_bytes:validated.total_bytes,content_type:validated.content_type};
}

export async function writeLibrarySource(env,{bookId,sourceInput,actorUserId,expectedEtag=null,sourceRevision=null}={}){
  const id=cleanLibraryBookId(bookId);
  if(!id)throw libraryError("LIBRARY_BOOK_INVALID","Library book ID is invalid.",400);
  if(sourceRevision!==null&&!cleanLibraryBookId(sourceRevision))throw libraryError('LIBRARY_SOURCE_INVALID','Source revision invalid.',400);
  if(!env?.ACMS_USER_ASSETS)throw libraryError("LIBRARY_STORE_UNAVAILABLE","Library source store is unavailable.",503);

  const validated=await validateLibrarySourceInput(sourceInput);
  const now=new Date().toISOString();
  const record={
    version:LIBRARY_SOURCE_VERSION,
    book_id:id,
    provider:validated.provider,
    locator:validated.file_id,
    total_bytes:validated.total_bytes||0,
    updated_at:now,
    updated_by:String(actorUserId||"")
  };
  const saved=await env.ACMS_USER_ASSETS.put(sourceKey(id,sourceRevision),JSON.stringify(record),{
    ...(sourceRevision?{onlyIf:{etagDoesNotMatch:'*'}}:expectedEtag?{onlyIf:{etagMatches:expectedEtag}}:{}),
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{record_type:"learning_library_source",book_id:id,version:LIBRARY_SOURCE_VERSION}
  });
  if(!saved)throw libraryError("LIBRARY_BOOK_CONFLICT","Source changed.",409);
  await env.ACMS_USER_ASSETS.put(sourceAuditKey(),JSON.stringify({
    schema_version:"arbor-vitae.library-source-audit.v1",
    changed_at:now,
    actor_user_id:String(actorUserId||""),
    book_id:id,
    provider:validated.provider,
    action:"SAVE_SOURCE"
  }),{
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_source_audit"}
  });
  return Object.defineProperty({book_id:id,provider:validated.provider,configured:true,updated_at:now,total_bytes:validated.total_bytes||0},'storedEtag',{value:saved.etag});
}

export async function librarySourceRevision(source){
  if(!source)return null;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([source.provider,source.locator,source.updated_at,source.etag||'',source.total_bytes])));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function snapshotLibrarySource(env,bookId){
  const object=await env.ACMS_USER_ASSETS.get(sourceKey(cleanLibraryBookId(bookId)));
  return object?{text:await object.text(),etag:object.etag}:null;
}

export async function restoreLibrarySource(env,bookId,snapshot,expectedEtag){
  if(!snapshot||!expectedEtag)return false;
  return Boolean(await env.ACMS_USER_ASSETS.put(sourceKey(cleanLibraryBookId(bookId)),snapshot.text,{onlyIf:{etagMatches:expectedEtag},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store, max-age=0'},customMetadata:{record_type:'learning_library_source',book_id:bookId,version:LIBRARY_SOURCE_VERSION}}));
}

export async function writeR2LibrarySource(env,{bookId,objectKey,totalBytes,etag="",actorUserId,sourceRevision=null}={}){
  const id=cleanLibraryBookId(bookId),key=cleanStoredLibraryR2Key(objectKey,id),size=Number(totalBytes||0)||0;
  if(!id||!key)throw libraryError("LIBRARY_BOOK_INVALID","Library book or object identity is invalid.",400);
  if(sourceRevision!==null&&!cleanLibraryBookId(sourceRevision))throw libraryError('LIBRARY_SOURCE_INVALID','Source revision invalid.',400);
  if(!env?.ACMS_USER_ASSETS)throw libraryError("LIBRARY_STORE_UNAVAILABLE","Library source store is unavailable.",503);
  if(!Number.isSafeInteger(size)||size<1||size>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError("LIBRARY_SOURCE_TOO_LARGE","PDF exceeds the Library size limit.",413);
  const object=await env.ACMS_USER_ASSETS.head(key);
  if(!object||Number(object.size)!==size)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Uploaded PDF object is unavailable.",404);
  const now=new Date().toISOString();
  const record={
    version:LIBRARY_SOURCE_VERSION,book_id:id,provider:"r2_object",locator:key,total_bytes:size,
    etag:String(etag||object.httpEtag||object.etag||"").slice(0,256),updated_at:now,updated_by:String(actorUserId||"")
  };
  const saved=await env.ACMS_USER_ASSETS.put(sourceKey(id,sourceRevision),JSON.stringify(record),{
    ...(sourceRevision?{onlyIf:{etagDoesNotMatch:'*'}}:{}),
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{record_type:"learning_library_source",book_id:id,version:LIBRARY_SOURCE_VERSION}
  });
  if(sourceRevision&&!saved)throw libraryError('LIBRARY_BOOK_CONFLICT','Source revision already exists.',409);
  await env.ACMS_USER_ASSETS.put(sourceAuditKey(),JSON.stringify({
    schema_version:"arbor-vitae.library-source-audit.v1",changed_at:now,actor_user_id:String(actorUserId||""),
    book_id:id,provider:"r2_object",action:"SAVE_SOURCE"
  }),{
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{purpose:"system-maintainer-audit",record_type:"learning_library_source_audit"}
  });
  return {book_id:id,provider:"r2_object",configured:true,updated_at:now,total_bytes:size};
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

export async function readLibrarySource(env,bookId,sourceRevision=null){
  const id=cleanLibraryBookId(bookId);
  if(!id||!env?.ACMS_USER_ASSETS)return null;
  if(sourceRevision!==null&&!cleanLibraryBookId(sourceRevision))return null;
  const object=await env.ACMS_USER_ASSETS.get(sourceKey(id,sourceRevision));
  if(!object)return null;
  try{
    const value=JSON.parse(await object.text());
    if(value?.book_id!==id||![LEGACY_LIBRARY_SOURCE_VERSION,LIBRARY_SOURCE_VERSION].includes(value?.version))return null;
    const size=Number(value.total_bytes||0)||0;
    if(size<0||size>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)return null;
    if(value?.provider==="google_drive"){
      const locator=cleanStoredLibraryDriveFileId(value?.locator);
      if(!locator)return null;
      return {version:value.version,book_id:id,provider:"google_drive",locator,total_bytes:size,updated_at:String(value.updated_at||"").slice(0,40)};
    }
    if(value?.provider==='microsoft_drive'&&microsoftFileUrl(value.locator))return {version:value.version,book_id:id,provider:value.provider,locator:value.locator,total_bytes:size,updated_at:String(value.updated_at||'').slice(0,40)};
    if(value?.version===LIBRARY_SOURCE_VERSION&&value?.provider==="r2_object"){
      const locator=cleanStoredLibraryR2Key(value?.locator,id);
      if(!locator)return null;
      return {version:value.version,book_id:id,provider:"r2_object",locator,total_bytes:size,etag:String(value.etag||"").slice(0,256),updated_at:String(value.updated_at||"").slice(0,40)};
    }
    return null;
  }catch{return null;}
}
export async function deleteStagedLibrarySource(env,bookId,revision){
  if(!cleanLibraryBookId(bookId)||!cleanLibraryBookId(revision))return false;
  await env.ACMS_USER_ASSETS.delete(sourceKey(bookId,revision));return true;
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

function parseLibraryRange(value,totalBytes){
  const raw=String(value||"").trim();
  if(!raw)return null;
  const match=raw.match(/^bytes=(\d*)-(\d*)$/i);
  if(!match||(!match[1]&&!match[2]))throw libraryError("LIBRARY_RANGE_INVALID","Invalid PDF byte range.",416);
  const total=Number(totalBytes||0)||0;
  if(!total)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library source size is unavailable.",404);
  if(!match[1]){
    const suffix=Number(match[2]);
    if(!Number.isSafeInteger(suffix)||suffix<1)throw libraryError("LIBRARY_RANGE_INVALID","Invalid PDF byte range.",416);
    const length=Math.min(suffix,total);
    return {offset:total-length,length,end:total-1};
  }
  const start=Number(match[1]),requestedEnd=match[2]?Number(match[2]):total-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(requestedEnd)||start<0||start>=total||requestedEnd<start)throw libraryError("LIBRARY_RANGE_INVALID","Invalid PDF byte range.",416);
  const end=Math.min(requestedEnd,total-1);
  return {offset:start,length:end-start+1,end};
}

function libraryPdfResponseHeaders(){
  return new Headers({
    "Content-Type":"application/pdf","Content-Disposition":"inline; filename=\"arbor-vitae-library.pdf\"",
    "Cache-Control":"private, no-store, max-age=0","Vary":"Authorization","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"
  });
}

function libraryPdfHeadResponse(source){
  const total=Number(source?.total_bytes||0)||0;
  if(!Number.isSafeInteger(total)||total<1||total>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library source size is unavailable.",404);
  const headers=libraryPdfResponseHeaders();
  headers.set("Accept-Ranges","bytes");
  headers.set("Content-Length",String(total));
  if(["google_drive","r2_object"].includes(source?.provider))headers.set("X-Arbor-PDF-Provider",source.provider);
  const etag=String(source?.etag||"").trim();
  if(etag)headers.set("ETag",etag.slice(0,256));
  return new Response(null,{status:200,headers});
}

async function readLibraryRangeBody(body){
  const reader=body?.getReader?.();
  if(!reader)throw libraryError("LIBRARY_SOURCE_UPSTREAM_FAILED","Drive source response is unavailable.",502);
  const chunks=[];let total=0;
  for(;;){
    const part=await reader.read();if(part.done)break;
    const bytes=part.value instanceof Uint8Array?part.value:new Uint8Array(part.value||0);
    total+=bytes.byteLength;
    if(total>LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES){try{await reader.cancel();}catch{}throw libraryError("LIBRARY_SOURCE_UPSTREAM_FAILED","Drive range response exceeded the buffer limit.",502);}
    chunks.push(bytes);
  }
  const merged=new Uint8Array(total);let offset=0;
  for(const bytes of chunks){merged.set(bytes,offset);offset+=bytes.byteLength;}
  return merged;
}

async function proxyDriveLibraryPdf(request,source,env,bufferContext={}){
  const locator=cleanStoredLibraryDriveFileId(source?.locator);
  if(!source||source.provider!=="google_drive"||!locator)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library source is unavailable.",404);
  const range=String(request.headers.get("Range")||"").trim();
  if(range&&!RANGE_RE.test(range))throw libraryError("LIBRARY_RANGE_INVALID","Invalid PDF byte range.",416);
  const bufferRequest={source,actorUserId:bufferContext.actorUserId,rangeHeader:range};
  const cached=await readEphemeralLibraryChunk(env,bufferRequest);
  if(cached){
    const headers=libraryPdfResponseHeaders();
    headers.set("Accept-Ranges","bytes");headers.set("Content-Length",String(cached.bytes));headers.set("Content-Range",cached.content_range);
    if(cached.etag)headers.set("ETag",cached.etag);if(cached.last_modified)headers.set("Last-Modified",cached.last_modified);
    return new Response(cached.body,{status:206,headers});
  }
  const headers={Accept:"application/pdf,application/octet-stream;q=0.9,*/*;q=0.1"};
  if(range)headers.Range=range;
  let upstream;
  try{upstream=await fetch(driveDownloadUrl(locator).toString(),{method:"GET",redirect:"follow",headers,signal:request.signal});}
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
  const expectedTotal=Number(source?.total_bytes||0)||Number(totalBytes||0)||0;
  const requestedRange=range?parseLibraryRange(range,expectedTotal):null;
  if(range){
    if(upstream.status!==206){
      try{await upstream.body?.cancel?.();}catch{}
      throw libraryError("LIBRARY_RANGE_UNAVAILABLE","Drive ignored the requested PDF byte range.",502);
    }
    const match=String(upstream.headers.get("Content-Range")||"").match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
    const actualStart=Number(match?.[1]),actualEnd=Number(match?.[2]),actualTotal=Number(match?.[3]);
    const declared=Number(upstream.headers.get("Content-Length")||0);
    if(!requestedRange||actualStart!==requestedRange.offset||actualEnd!==requestedRange.end||
      !Number.isSafeInteger(actualTotal)||actualTotal!==expectedTotal||
      declared&&declared!==requestedRange.length){
      try{await upstream.body?.cancel?.();}catch{}
      throw libraryError("LIBRARY_RANGE_INVALID","Drive returned an invalid PDF byte range.",502);
    }
  }
  const responseHeaders=libraryPdfResponseHeaders();
  for(const name of ["Content-Length","Content-Range","Accept-Ranges","ETag","Last-Modified"]){const value=upstream.headers.get(name);if(value)responseHeaders.set(name,value);}
  if(upstream.status===206&&isEphemeralLibraryChunkRequest(bufferRequest)){
    if(typeof bufferContext.waitUntil==='function'&&upstream.body){
      const [client,cache]=upstream.body.tee();
      bufferContext.waitUntil(readLibraryRangeBody(cache).then(bytes=>writeEphemeralLibraryChunk(env,{...bufferRequest,body:bytes,responseHeaders})).catch(()=>false));
      return new Response(client,{status:206,headers:responseHeaders});
    }
    let bytes;
    try{bytes=await readLibraryRangeBody(upstream.body);}
    catch{throw libraryError("LIBRARY_SOURCE_UPSTREAM_FAILED","Drive source response failed.",502);}
    const persist=writeEphemeralLibraryChunk(env,{...bufferRequest,body:bytes,responseHeaders}).catch(()=>false);
    if(typeof bufferContext.waitUntil==="function")bufferContext.waitUntil(persist);
    else await persist;
    return new Response(bytes,{status:206,headers:responseHeaders});
  }
  return new Response(upstream.body,{status:upstream.status===206?206:200,headers:responseHeaders});
}

export async function warmLibraryPdfSegments(env,{source,actorUserId,offset=0,maxSegments=2,now=Date.now()}={}){
  const locator=cleanStoredLibraryDriveFileId(source?.locator),total=Number(source?.total_bytes||0)||0;
  if(source?.provider!=="google_drive"||!locator||total<LEARNING_LIBRARY_CLOUDFLARE_WARM_MIN_BYTES||total>LIBRARY_ACTIVE_SOURCE_MAX_BYTES){
    return {eligible:false,total_bytes:total,next_offset:0,complete:false,warmed_segments:0,skipped_segments:0,budget_full:false};
  }
  const limit=Math.max(1,Math.min(4,Number(maxSegments)||2));
  let cursor=Math.max(0,Math.min(total,Math.floor((Number(offset)||0)/LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES)*LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES));
  let warmed=0,skipped=0;
  await touchEphemeralLibrarySession(env,{actorUserId,bookId:source.book_id,now,state:"open"});
  for(let index=0;index<limit&&cursor<total;index+=1){
    const start=cursor,end=Math.min(total-1,start+LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES-1),length=end-start+1;
    const rangeHeader=`bytes=${start}-${end}`;
    if(await hasEphemeralLibraryChunk(env,{source,actorUserId,rangeHeader,now})){skipped+=1;cursor=end+1;continue;}
    let budget;
    try{budget=await inspectEphemeralLibraryBudget(env);}catch{return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:false,paused_reason:"budget_unavailable"};}
    if(!budget.available||budget.remaining_bytes<length)return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:true};
    let upstream;
    try{upstream=await fetch(driveDownloadUrl(locator).toString(),{method:"GET",redirect:"follow",headers:{Accept:"application/pdf,application/octet-stream;q=0.9,*/*;q=0.1",Range:rangeHeader}});}
    catch{return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:false,paused_reason:"origin_unavailable"};}
    if(upstream.status!==206)return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:false,paused_reason:"origin_range_unavailable"};
    const type=String(upstream.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
    const upstreamTotal=contentTotalBytes(upstream.headers);
    if(type==="text/html"||type==="application/xhtml+xml"||(type&&type!=="application/pdf"&&type!=="application/octet-stream")||upstreamTotal!==total){
      try{await upstream.body?.cancel?.();}catch{}
      return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:false,paused_reason:"origin_changed"};
    }
    const responseHeaders=libraryPdfResponseHeaders();
    for(const name of ["Content-Length","Content-Range","Accept-Ranges","ETag","Last-Modified"]){const value=upstream.headers.get(name);if(value)responseHeaders.set(name,value);}
    let bytes;
    try{bytes=await readLibraryRangeBody(upstream.body);}catch{return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:false,paused_reason:"origin_body_failed"};}
    const stored=await writeEphemeralLibraryChunk(env,{source,actorUserId,rangeHeader,body:bytes,responseHeaders,now}).catch(()=>false);
    if(!stored)return {eligible:true,total_bytes:total,next_offset:cursor,complete:false,warmed_segments:warmed,skipped_segments:skipped,budget_full:false,paused_reason:"cache_write_skipped"};
    warmed+=1;cursor=end+1;
  }
  return {eligible:true,total_bytes:total,next_offset:cursor,complete:cursor>=total,warmed_segments:warmed,skipped_segments:skipped,budget_full:false};
}
async function proxyR2LibraryPdf(request,source,env){
  const id=cleanLibraryBookId(source?.book_id),key=cleanStoredLibraryR2Key(source?.locator,id),total=Number(source?.total_bytes||0)||0;
  if(!id||!key||!env?.ACMS_USER_ASSETS||total<1||total>LIBRARY_ACTIVE_SOURCE_MAX_BYTES)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library source is unavailable.",404);
  const requested=String(request.headers.get("Range")||"").trim();
  const range=parseLibraryRange(requested,total);
  const object=await env.ACMS_USER_ASSETS.get(key,range?{range:{offset:range.offset,length:range.length}}:undefined);
  if(!object?.body)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library PDF object is unavailable.",404);
  const metadata=object.customMetadata||{};
  if(metadata.record_type!=="learning_library_pdf"||metadata.book_id!==id)throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library PDF metadata is invalid.",404);
  const headers=new Headers({
    "Content-Type":"application/pdf","Content-Disposition":"inline; filename=\"arbor-vitae-library.pdf\"","Accept-Ranges":"bytes",
    "Cache-Control":"private, no-store, max-age=0","Vary":"Authorization","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin",
    "ETag":String(object.httpEtag||object.etag||source.etag||"")
  });
  if(range){
    headers.set("Content-Length",String(range.length));
    headers.set("Content-Range",`bytes ${range.offset}-${range.end}/${total}`);
    return new Response(object.body,{status:206,headers});
  }
  headers.set("Content-Length",String(total));
  return new Response(object.body,{status:200,headers});
}

export async function proxyLibraryPdf(request,source,env,bufferContext){
  if(request?.method==="HEAD")return libraryPdfHeadResponse(source);
  if(source?.provider==='microsoft_drive')return proxyMicrosoftLibraryPdf(request,source);
  if(source?.provider==="google_drive")return proxyDriveLibraryPdf(request,source,env,bufferContext);
  if(source?.provider==="r2_object")return proxyR2LibraryPdf(request,source,env);
  throw libraryError("LIBRARY_SOURCE_UNAVAILABLE","Library source is unavailable.",404);
}

async function proxyMicrosoftLibraryPdf(request,source){
  const total=Number(source.total_bytes),rangeHeader=request.headers.get('Range')||'',range=parseLibraryRange(rangeHeader,total);
  const upstream=await fetchMicrosoftPdf(source.locator,{range:rangeHeader||undefined,signal:request.signal});
  if(contentTotalBytes(upstream.headers)!==total){await upstream.body?.cancel();throw libraryError('LIBRARY_SOURCE_CHANGED','PDF source changed; revalidate its source.',409);}
  if(range){
    const actual=upstream.headers.get('Content-Range');
    if(upstream.status!==206||actual!==`bytes ${range.offset}-${range.end}/${total}`){await upstream.body?.cancel();throw libraryError('LIBRARY_RANGE_UNAVAILABLE','Source ignored or changed the requested byte range.',502);}
  }else if(upstream.status!==200){await upstream.body?.cancel();throw libraryError('LIBRARY_RANGE_INVALID','Unexpected partial PDF.',502);}
  const headers=libraryPdfResponseHeaders();
  for(const key of ['Content-Length','Content-Range','Accept-Ranges','ETag','Last-Modified'])if(upstream.headers.has(key))headers.set(key,upstream.headers.get(key));
  return new Response(upstream.body,{status:upstream.status,headers});
}

export const LEARNING_LIBRARY_SOURCE_WORK_PACKAGE="ENCEPHALON-LIBRARY-2B";
export const LEARNING_LIBRARY_MAX_BOOK_BYTES=LIBRARY_MAX_BOOK_BYTES;
export const LEARNING_LIBRARY_ACTIVE_SOURCE_MAX_BYTES=LIBRARY_ACTIVE_SOURCE_MAX_BYTES;
// Backward-compatible export for existing Stage 2B tests/consumers. It now
// resolves to the active 1 GiB Encephalon source ceiling.
export const LEARNING_LIBRARY_MAX_PDF_BYTES=LIBRARY_ACTIVE_SOURCE_MAX_BYTES;
