const MIB=1024*1024;
const GIB=1024*MIB;
const BOOK_ID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ACTOR_ID_RE=BOOK_ID_RE;

export const LIBRARY_R2_UPLOAD_VERSION="arbor-vitae.library-r2-upload.v1";
export const LIBRARY_R2_UPLOAD_PART_BYTES=8*MIB;
export const LIBRARY_R2_UPLOAD_MAX_BYTES=1*GIB;
export const LIBRARY_R2_UPLOAD_SESSION_TTL_MS=6*60*60*1000;

const uploadError=(code,message,status=400)=>Object.assign(new Error(message||code),{code,status});
const cleanId=value=>BOOK_ID_RE.test(String(value||"").trim())?String(value).trim().toLowerCase():"";
const cleanActor=value=>ACTOR_ID_RE.test(String(value||"").trim())?String(value).trim().toLowerCase():"";
const sessionKey=bookId=>`__learning/library/uploads/${bookId}.json`;
export const libraryPdfObjectKey=bookId=>`__learning/library/books/${bookId}/v1.pdf`;

function safeInteger(value){
  const number=Number(value);
  return Number.isSafeInteger(number)?number:0;
}
function partCountFor(totalBytes){return Math.ceil(totalBytes/LIBRARY_R2_UPLOAD_PART_BYTES);}
function expectedPartBytes(totalBytes,partNumber){
  const count=partCountFor(totalBytes);
  if(partNumber<1||partNumber>count)return 0;
  if(partNumber<count)return LIBRARY_R2_UPLOAD_PART_BYTES;
  return totalBytes-LIBRARY_R2_UPLOAD_PART_BYTES*(count-1);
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
function safeSessionValue(raw){
  if(!raw||raw.version!==LIBRARY_R2_UPLOAD_VERSION)return null;
  const bookId=cleanId(raw.book_id),actor=cleanActor(raw.actor_user_id);
  const totalBytes=safeInteger(raw.total_bytes),partSize=safeInteger(raw.part_size),partCount=safeInteger(raw.part_count);
  const key=String(raw.object_key||""),uploadId=String(raw.upload_id||"");
  const status=String(raw.status||"");
  if(!bookId||!actor||key!==libraryPdfObjectKey(bookId)||!uploadId||!totalBytes||totalBytes>LIBRARY_R2_UPLOAD_MAX_BYTES||
     partSize!==LIBRARY_R2_UPLOAD_PART_BYTES||partCount!==partCountFor(totalBytes)||!["uploading","ready"].includes(status))return null;
  return {...raw,book_id:bookId,actor_user_id:actor,total_bytes:totalBytes,part_size:partSize,part_count:partCount,object_key:key,upload_id:uploadId,status};
}
async function readSession(env,bookId){
  if(!env?.ACMS_USER_ASSETS)throw uploadError("LIBRARY_STORE_UNAVAILABLE","Library storage is unavailable.",503);
  const id=cleanId(bookId);
  if(!id)throw uploadError("LIBRARY_UPLOAD_INVALID","Upload identity is invalid.",400);
  const object=await env.ACMS_USER_ASSETS.get(sessionKey(id));
  if(!object)return null;
  try{return safeSessionValue(JSON.parse(await object.text()));}catch{return null;}
}
async function writeSession(env,session){
  await env.ACMS_USER_ASSETS.put(sessionKey(session.book_id),JSON.stringify(session),{
    httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{record_type:"learning_library_upload_session",book_id:session.book_id,version:LIBRARY_R2_UPLOAD_VERSION,status:session.status}
  });
}
function requireOwnedSession(session,actorUserId,{status}={}){
  const actor=cleanActor(actorUserId);
  if(!session||!actor||session.actor_user_id!==actor)throw uploadError("LIBRARY_UPLOAD_NOT_FOUND","Upload session is unavailable.",404);
  if(Date.parse(session.expires_at||"")<=Date.now())throw uploadError("LIBRARY_UPLOAD_EXPIRED","Upload session has expired.",409);
  if(status&&session.status!==status)throw uploadError("LIBRARY_UPLOAD_STATE_INVALID","Upload session is not in the expected state.",409);
  return session;
}
function safeParts(parts,session){
  if(!Array.isArray(parts)||parts.length!==session.part_count)throw uploadError("LIBRARY_UPLOAD_PARTS_INVALID","Uploaded part list is incomplete.",400);
  const clean=parts.map(part=>({
    partNumber:safeInteger(part?.partNumber),
    etag:String(part?.etag||"").trim()
  })).sort((a,b)=>a.partNumber-b.partNumber);
  for(let i=0;i<clean.length;i+=1){
    if(clean[i].partNumber!==i+1||!clean[i].etag||clean[i].etag.length>256)throw uploadError("LIBRARY_UPLOAD_PARTS_INVALID","Uploaded part list is invalid.",400);
  }
  return clean;
}
function countedStream(stream,expectedBytes){
  let seen=0;
  const counter=new TransformStream({
    transform(chunk,controller){
      const length=chunk?.byteLength??chunk?.length??0;
      seen+=Number(length)||0;
      if(seen>expectedBytes)throw uploadError("LIBRARY_UPLOAD_PART_SIZE_INVALID","Upload part exceeds the expected size.",400);
      controller.enqueue(chunk);
    }
  });
  return {stream:stream.pipeThrough(counter),bytes:()=>seen};
}

export async function startR2LibraryUpload(env,{actorUserId,totalBytes,bookId=crypto.randomUUID()}={}){
  if(!env?.ACMS_USER_ASSETS)throw uploadError("LIBRARY_STORE_UNAVAILABLE","Library storage is unavailable.",503);
  const actor=cleanActor(actorUserId),id=cleanId(bookId),size=safeInteger(totalBytes);
  if(!actor||!id)throw uploadError("LIBRARY_UPLOAD_INVALID","Upload identity is invalid.",400);
  if(size<1)throw uploadError("LIBRARY_UPLOAD_EMPTY","PDF file is empty.",400);
  if(size>LIBRARY_R2_UPLOAD_MAX_BYTES)throw uploadError("LIBRARY_SOURCE_TOO_LARGE","PDF exceeds the 1 GiB Library limit.",413);
  const key=libraryPdfObjectKey(id);
  const upload=await env.ACMS_USER_ASSETS.createMultipartUpload(key,{
    httpMetadata:{contentType:"application/pdf",contentDisposition:"inline; filename=\"arbor-vitae-library.pdf\"",cacheControl:"private, no-store, max-age=0"},
    customMetadata:{record_type:"learning_library_pdf",book_id:id,source_provider:"r2_object",version:"1"}
  });
  const now=Date.now();
  const session={
    version:LIBRARY_R2_UPLOAD_VERSION,book_id:id,actor_user_id:actor,object_key:key,upload_id:String(upload.uploadId),
    total_bytes:size,part_size:LIBRARY_R2_UPLOAD_PART_BYTES,part_count:partCountFor(size),status:"uploading",
    created_at:new Date(now).toISOString(),expires_at:new Date(now+LIBRARY_R2_UPLOAD_SESSION_TTL_MS).toISOString()
  };
  try{await writeSession(env,session);}
  catch(error){try{await upload.abort();}catch{}throw error;}
  return Object.freeze({book_id:id,total_bytes:size,part_size:session.part_size,part_count:session.part_count,expires_at:session.expires_at});
}

export async function uploadR2LibraryPart(env,{bookId,actorUserId,partNumber,body,declaredBytes=0}={}){
  const session=requireOwnedSession(await readSession(env,bookId),actorUserId,{status:"uploading"});
  const number=safeInteger(partNumber),expected=expectedPartBytes(session.total_bytes,number);
  if(!expected||!body||typeof body.pipeThrough!=="function")throw uploadError("LIBRARY_UPLOAD_PART_INVALID","Upload part is invalid.",400);
  const declared=safeInteger(declaredBytes);
  if(declared&&declared!==expected)throw uploadError("LIBRARY_UPLOAD_PART_SIZE_INVALID","Upload part size does not match the expected size.",400);
  const counted=countedStream(body,expected);
  const upload=env.ACMS_USER_ASSETS.resumeMultipartUpload(session.object_key,session.upload_id);
  let result;
  try{result=await upload.uploadPart(number,counted.stream);}
  catch(error){
    if(error?.code?.startsWith?.("LIBRARY_"))throw error;
    throw uploadError("LIBRARY_UPLOAD_PART_FAILED","R2 did not accept the upload part.",502);
  }
  if(counted.bytes()!==expected)throw uploadError("LIBRARY_UPLOAD_PART_SIZE_INVALID","Upload part size does not match the expected size.",400);
  return Object.freeze({book_id:session.book_id,partNumber:Number(result.partNumber||number),etag:String(result.etag||"")});
}

export async function completeR2LibraryUpload(env,{bookId,actorUserId,parts}={}){
  const session=requireOwnedSession(await readSession(env,bookId),actorUserId,{status:"uploading"});
  const clean=safeParts(parts,session);
  const upload=env.ACMS_USER_ASSETS.resumeMultipartUpload(session.object_key,session.upload_id);
  try{await upload.complete(clean);}
  catch{throw uploadError("LIBRARY_UPLOAD_COMPLETE_FAILED","R2 could not complete the multipart upload.",502);}
  const object=await env.ACMS_USER_ASSETS.head(session.object_key);
  if(!object||Number(object.size)!==session.total_bytes){
    try{await env.ACMS_USER_ASSETS.delete(session.object_key);}catch{}
    throw uploadError("LIBRARY_UPLOAD_SIZE_MISMATCH","Completed PDF size does not match the selected file.",409);
  }
  const first=await env.ACMS_USER_ASSETS.get(session.object_key,{range:{offset:0,length:Math.min(4096,session.total_bytes)}});
  if(!first?.body){
    try{await env.ACMS_USER_ASSETS.delete(session.object_key);}catch{}
    throw uploadError("LIBRARY_SOURCE_TYPE_INVALID","Completed upload cannot be validated as PDF.",415);
  }
  const bytes=new Uint8Array(await first.arrayBuffer());
  if(!containsPdfMagic(bytes)){
    try{await env.ACMS_USER_ASSETS.delete(session.object_key);}catch{}
    try{await env.ACMS_USER_ASSETS.delete(sessionKey(session.book_id));}catch{}
    throw uploadError("LIBRARY_SOURCE_TYPE_INVALID","Uploaded file does not contain a PDF signature.",415);
  }
  const ready={...session,status:"ready",completed_at:new Date().toISOString(),etag:String(object.httpEtag||object.etag||"")};
  await writeSession(env,ready);
  return Object.freeze({book_id:ready.book_id,total_bytes:ready.total_bytes,part_count:ready.part_count,ready:true});
}

export async function takeReadyR2LibraryUpload(env,{bookId,actorUserId}={}){
  const session=requireOwnedSession(await readSession(env,bookId),actorUserId,{status:"ready"});
  const object=await env.ACMS_USER_ASSETS.head(session.object_key);
  if(!object||Number(object.size)!==session.total_bytes)throw uploadError("LIBRARY_UPLOAD_NOT_FOUND","Completed PDF object is unavailable.",404);
  return Object.freeze({book_id:session.book_id,object_key:session.object_key,total_bytes:session.total_bytes,etag:String(object.httpEtag||object.etag||session.etag||"")});
}

export async function releaseReadyR2LibraryUploadSession(env,{bookId,actorUserId}={}){
  const session=requireOwnedSession(await readSession(env,bookId),actorUserId,{status:"ready"});
  await env.ACMS_USER_ASSETS.delete(sessionKey(session.book_id));
  return true;
}

export async function abortR2LibraryUpload(env,{bookId,actorUserId}={}){
  const session=requireOwnedSession(await readSession(env,bookId),actorUserId);
  if(session.status==="uploading"){
    try{await env.ACMS_USER_ASSETS.resumeMultipartUpload(session.object_key,session.upload_id).abort();}catch{}
  }else{
    try{await env.ACMS_USER_ASSETS.delete(session.object_key);}catch{}
  }
  await env.ACMS_USER_ASSETS.delete(sessionKey(session.book_id));
  return true;
}

export async function deleteR2LibraryObjectForRollback(env,{bookId}={}){
  const id=cleanId(bookId);
  if(!id||!env?.ACMS_USER_ASSETS)return false;
  let ok=true;
  try{await env.ACMS_USER_ASSETS.delete(libraryPdfObjectKey(id));}catch{ok=false;}
  try{await env.ACMS_USER_ASSETS.delete(sessionKey(id));}catch{ok=false;}
  return ok;
}

export const LEARNING_LIBRARY_R2_UPLOAD_WORK_PACKAGE="ARCH-LB06";
