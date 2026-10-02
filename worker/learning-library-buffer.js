const MIB=1024*1024;
const GIB=1024*MIB;
const ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CLOSED_RANGE_RE=/^bytes=(\d+)-(\d+)$/i;
const CONTENT_RANGE_RE=/^bytes (\d+)-(\d+)\/(\d+)$/i;
const BUFFER_PREFIX="__learning/library/ephemeral-buffer/v1/";

export const LIBRARY_EPHEMERAL_BUFFER_VERSION="arbor-vitae.library-buffer.v1";
export const LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES=8*MIB;
export const LIBRARY_EPHEMERAL_BUFFER_TTL_MS=60*60*1000;
export const LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES=5*GIB;

const cleanId=value=>ID_RE.test(String(value||"").trim())?String(value).trim().toLowerCase():"";

function sourceIdentity(source){
  const bookId=cleanId(source?.book_id);
  const provider=String(source?.provider||"");
  const locator=String(source?.locator||"").trim();
  const totalBytes=Number(source?.total_bytes||0)||0;
  if(!bookId||provider!=="google_drive"||!locator||!Number.isSafeInteger(totalBytes)||totalBytes<0||totalBytes>GIB)return null;
  return {
    bookId,provider,locator,totalBytes,
    updatedAt:String(source?.updated_at||"").slice(0,40),
    etag:String(source?.etag||"").slice(0,256)
  };
}

function rangeIdentity(value,totalBytes){
  const match=String(value||"").trim().match(CLOSED_RANGE_RE);
  if(!match)return null;
  const start=Number(match[1]),requestedEnd=Number(match[2]);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(requestedEnd)||start<0||requestedEnd<start)return null;
  if(totalBytes>0&&start>=totalBytes)return null;
  const end=totalBytes>0?Math.min(requestedEnd,totalBytes-1):requestedEnd;
  const length=end-start+1;
  if(length<1||length>LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES)return null;
  return {start,end,length};
}

async function sha256Hex(value){
  const bytes=new TextEncoder().encode(value);
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
}

async function bufferEntry({source,actorUserId,rangeHeader}){
  const actorId=cleanId(actorUserId),identity=sourceIdentity(source);
  if(!actorId||!identity)return null;
  const range=rangeIdentity(rangeHeader,identity.totalBytes);
  if(!range)return null;
  const revision=await sha256Hex([
    identity.provider,identity.locator,identity.totalBytes,identity.updatedAt,identity.etag
  ].join("\n"));
  const key=`${BUFFER_PREFIX}users/${actorId}/books/${identity.bookId}/sources/${revision}/ranges/${range.start}-${range.end}.bin`;
  return {...identity,actorId,revision,range,key};
}

async function removeInvalidEntry(bucket,key){
  try{await bucket.delete(key);}catch{}
}

async function listEphemeralLibraryUsage(bucket){
  let bytes=0,objects=0,cursor="";
  do{
    const options={prefix:BUFFER_PREFIX,limit:1000};
    if(cursor)options.cursor=cursor;
    const page=await bucket.list(options);
    const listed=Array.isArray(page?.objects)?page.objects:[];
    for(const object of listed){
      const size=Number(object?.size);
      if(!Number.isSafeInteger(size)||size<0)throw new Error("Invalid ephemeral buffer object size.");
      bytes+=size;objects+=1;
      if(!Number.isSafeInteger(bytes))throw new Error("Ephemeral buffer usage exceeds safe integer range.");
    }
    if(!page?.truncated)break;
    const next=String(page?.cursor||"");
    if(!next||next===cursor)throw new Error("Invalid ephemeral buffer list cursor.");
    cursor=next;
  }while(true);
  return {bytes,objects};
}

export async function inspectEphemeralLibraryBudget(env){
  const bucket=env?.ACMS_USER_ASSETS;
  if(!bucket)return Object.freeze({available:false,bytes:0,objects:0,budget_bytes:LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES,remaining_bytes:0});
  const usage=await listEphemeralLibraryUsage(bucket);
  return Object.freeze({
    available:true,bytes:usage.bytes,objects:usage.objects,budget_bytes:LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES,
    remaining_bytes:Math.max(0,LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES-usage.bytes)
  });
}

export function isEphemeralLibraryChunkRequest({source,actorUserId,rangeHeader}={}){
  const identity=sourceIdentity(source);
  return Boolean(cleanId(actorUserId)&&identity&&rangeIdentity(rangeHeader,identity.totalBytes));
}

export async function readEphemeralLibraryChunk(env,{source,actorUserId,rangeHeader,now=Date.now()}={}){
  const bucket=env?.ACMS_USER_ASSETS;
  if(!bucket)return null;
  let entry;
  try{entry=await bufferEntry({source,actorUserId,rangeHeader});}catch{return null;}
  if(!entry)return null;
  let object;
  try{object=await bucket.get(entry.key);}catch{return null;}
  if(!object)return null;
  const metadata=object.customMetadata||{};
  const totalBytes=Number(metadata.total_bytes||0)||0;
  const expiresAt=Date.parse(String(metadata.expires_at||""));
  const valid=metadata.record_type==="learning_library_ephemeral_chunk"&&
    metadata.version===LIBRARY_EPHEMERAL_BUFFER_VERSION&&metadata.actor_id===entry.actorId&&
    metadata.book_id===entry.bookId&&metadata.source_revision===entry.revision&&
    Number(metadata.range_start)===entry.range.start&&Number(metadata.range_end)===entry.range.end&&
    Number(object.size)===entry.range.length&&Number(metadata.bytes)===entry.range.length&&
    Number.isSafeInteger(totalBytes)&&totalBytes>=entry.range.end+1&&Number.isFinite(expiresAt)&&expiresAt>now&&object.body;
  if(!valid){await removeInvalidEntry(bucket,entry.key);return null;}
  return Object.freeze({
    body:object.body,bytes:entry.range.length,total_bytes:totalBytes,
    content_range:`bytes ${entry.range.start}-${entry.range.end}/${totalBytes}`,
    etag:String(metadata.upstream_etag||"").slice(0,256),
    last_modified:String(metadata.upstream_last_modified||"").slice(0,128)
  });
}

export async function writeEphemeralLibraryChunk(env,{source,actorUserId,rangeHeader,body,responseHeaders,now=Date.now()}={}){
  const bucket=env?.ACMS_USER_ASSETS;
  if(!bucket)return false;
  const entry=await bufferEntry({source,actorUserId,rangeHeader});
  if(!entry)return false;
  const bytes=body instanceof Uint8Array?body:body instanceof ArrayBuffer?new Uint8Array(body):null;
  if(!bytes||bytes.byteLength!==entry.range.length)return false;
  const headers=responseHeaders instanceof Headers?responseHeaders:new Headers(responseHeaders||{});
  const contentRange=String(headers.get("Content-Range")||"").match(CONTENT_RANGE_RE);
  if(!contentRange)return false;
  const start=Number(contentRange[1]),end=Number(contentRange[2]),totalBytes=Number(contentRange[3]);
  if(start!==entry.range.start||end!==entry.range.end||!Number.isSafeInteger(totalBytes)||totalBytes<end+1||totalBytes>GIB)return false;
  const type=String(headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase();
  if(type&&type!=="application/pdf"&&type!=="application/octet-stream")return false;

  let currentSize=0,usage;
  try{
    const current=await bucket.head(entry.key);
    currentSize=current?Number(current.size):0;
    if(!Number.isSafeInteger(currentSize)||currentSize<0)return false;
    usage=await listEphemeralLibraryUsage(bucket);
  }catch{return false;}
  const projectedBytes=usage.bytes-currentSize+bytes.byteLength;
  if(!Number.isSafeInteger(projectedBytes)||projectedBytes>LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES)return false;

  const createdAt=new Date(now).toISOString(),expiresAt=new Date(now+LIBRARY_EPHEMERAL_BUFFER_TTL_MS).toISOString();
  await bucket.put(entry.key,bytes,{
    httpMetadata:{contentType:"application/pdf",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{
      record_type:"learning_library_ephemeral_chunk",version:LIBRARY_EPHEMERAL_BUFFER_VERSION,
      actor_id:entry.actorId,book_id:entry.bookId,source_revision:entry.revision,
      range_start:String(entry.range.start),range_end:String(entry.range.end),bytes:String(bytes.byteLength),
      total_bytes:String(totalBytes),created_at:createdAt,expires_at:expiresAt,
      upstream_etag:String(headers.get("ETag")||"").slice(0,256),
      upstream_last_modified:String(headers.get("Last-Modified")||"").slice(0,128)
    }
  });

  try{
    const after=await listEphemeralLibraryUsage(bucket);
    if(after.bytes>LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES){await removeInvalidEntry(bucket,entry.key);return false;}
  }catch{
    await removeInvalidEntry(bucket,entry.key);
    return false;
  }
  return true;
}

export const LEARNING_LIBRARY_EPHEMERAL_BUFFER_WORK_PACKAGE="ARCH-LB08";
export const LEARNING_LIBRARY_EPHEMERAL_BUDGET_WORK_PACKAGE="ARCH-LB09";
