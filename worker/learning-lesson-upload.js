import {LIBRARY_R2_UPLOAD_PART_BYTES} from './learning-library-r2-upload.js';
export const LESSON_HTML_LIMIT=200*1024*1024;
export const LESSON_HTML_PART_BYTES=LIBRARY_R2_UPLOAD_PART_BYTES;
const meta={contentType:'application/json',cacheControl:'private, no-store'};
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const sha=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
const validHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const html=bytes=>/<(?:!doctype\s+html|html|body|main|section)\b/i.test(new TextDecoder().decode(bytes.subarray(0,4096)));
async function session(bucket,key,actor){
 const object=await bucket.get(key+'session.json');if(!object)throw fail('LESSON_UPLOAD_NOT_FOUND',404);
 const value=JSON.parse(await object.text());if(value.actor!==actor)throw fail('LESSON_UPLOAD_NOT_FOUND',404);
 if(value.expires_at<Date.now())throw fail('LESSON_UPLOAD_EXPIRED',409);return value;
}
async function parts(bucket,key,value){
 const page=await bucket.list({prefix:key+'parts/',limit:1000,include:['customMetadata']});
 const result=(page.objects||[]).map(object=>({digest:object.customMetadata?.digest,bytes:Number(object.customMetadata?.bytes),index:Number(object.key.slice((key+'parts/').length).replace(/\.json$/,''))})).filter(part=>Number.isInteger(part.index)&&part.index>=0&&part.index<value.part_count&&validHash(part.digest)&&part.bytes===Math.min(LESSON_HTML_PART_BYTES,value.total_bytes-part.index*LESSON_HTML_PART_BYTES)).sort((a,b)=>a.index-b.index);
 return result;
}
export async function lessonUpload(request,bucket,root,id,actor,readJson){
 const key=root+'uploads/'+id+'/',part=new URL(request.url).searchParams.get('part');
 if(part!==null){
  const value=await session(bucket,key,actor),index=Number(part),expected=Math.min(LESSON_HTML_PART_BYTES,value.total_bytes-index*LESSON_HTML_PART_BYTES),digest=request.headers.get('X-Arbor-Content-SHA256');
  if(!/^\d+$/.test(part)||index<0||index>=value.part_count||!validHash(digest))throw fail('LESSON_UPLOAD_PART_INVALID');
  const declared=Number(request.headers.get('Content-Length'));if(declared&&declared!==expected)throw fail('LESSON_UPLOAD_PART_SIZE',413);
  const reader=request.body?.getReader();if(!reader)throw fail('LESSON_UPLOAD_PART_INVALID');
  const buffers=[];let length=0;
  try{for(;;){const chunk=await reader.read();if(chunk.done)break;length+=chunk.value.length;if(length>expected)throw fail('LESSON_UPLOAD_PART_SIZE',413);buffers.push(chunk.value);}}finally{await reader.cancel().catch(()=>{});}
  if(length!==expected)throw fail('LESSON_UPLOAD_PART_SIZE',413);
  const bytes=new Uint8Array(length);let offset=0;for(const buffer of buffers){bytes.set(buffer,offset);offset+=buffer.length;}
  if(await sha(bytes)!==digest||index===0&&!html(bytes))throw fail('LESSON_HTML_INVALID',415);
  const recordKey=key+'parts/'+index+'.json',record={digest,bytes:length},existing=await bucket.get(recordKey);
  if(existing&&JSON.parse(await existing.text()).digest!==digest)throw fail('IDEMPOTENCY_CONFLICT',409);
  const objectKey=key+'chunks/'+index+'-'+digest;
  await bucket.put(objectKey,bytes,{httpMetadata:{contentType:'application/octet-stream',cacheControl:'private, no-store'},customMetadata:{sha256:digest}});
  const verified=await bucket.get(objectKey);if(!verified||await sha(await verified.arrayBuffer())!==digest)throw fail('LESSON_STORAGE_READBACK_FAILED',503);
  const receipt=await bucket.put(recordKey,JSON.stringify(record),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:meta,customMetadata:{digest,bytes:String(length)}});
  if(!receipt){const other=await bucket.get(recordKey);if(!other||JSON.parse(await other.text()).digest!==digest)throw fail('IDEMPOTENCY_CONFLICT',409);}
  return {part:index,bytes:length,readback:true};
 }
 const body=await readJson(request,4096);
 if(body.action==='start'){
  if(!Number.isSafeInteger(body.total_bytes)||body.total_bytes<1||body.total_bytes>LESSON_HTML_LIMIT||!validHash(body.fingerprint))throw fail('LESSON_HTML_TOO_LARGE',413);
  const value={actor,total_bytes:body.total_bytes,fingerprint:body.fingerprint,part_count:Math.ceil(body.total_bytes/LESSON_HTML_PART_BYTES),expires_at:Date.now()+6*3600000};
  await bucket.put(key+'session.json',JSON.stringify(value),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:meta});
  const owned=await session(bucket,key,actor);if(owned.total_bytes!==value.total_bytes||owned.fingerprint!==value.fingerprint)throw fail('IDEMPOTENCY_CONFLICT',409);
  const completed=await parts(bucket,key,owned);return {id,total_bytes:owned.total_bytes,part_size:LESSON_HTML_PART_BYTES,uploaded_parts:completed.map(x=>x.index),expires_at:owned.expires_at};
 }
 if(body.action!=='complete')throw fail('LESSON_UPLOAD_ACTION_INVALID');
 const value=await session(bucket,key,actor),uploaded=await parts(bucket,key,value);
 if(uploaded.length!==value.part_count||uploaded.some((part,index)=>part.index!==index))throw fail('LESSON_UPLOAD_INCOMPLETE',409);
 const digest=await sha(new TextEncoder().encode(JSON.stringify(uploaded))),storageKey=root+'materials/'+id+'/'+digest+'.html';
 const head=await bucket.head(storageKey);
 if(!head){
  let index=0,reader=null;
  const stream=new ReadableStream({async pull(controller){
   try{for(;;){
    if(reader){const chunk=await reader.read();if(!chunk.done){controller.enqueue(chunk.value);return;}reader.releaseLock();reader=null;index++;}
    if(index>=uploaded.length){controller.close();return;}
    const part=uploaded[index],object=await bucket.get(key+'chunks/'+part.index+'-'+part.digest);if(!object)throw fail('LESSON_UPLOAD_INCOMPLETE',409);reader=object.body.getReader();
   }}catch(error){controller.error(error);}
  },cancel:reason=>reader?.cancel(reason)});
  let bodyStream=stream,pipe;
  if(typeof FixedLengthStream!=='undefined'){const fixed=new FixedLengthStream(value.total_bytes);pipe=stream.pipeTo(fixed.writable);void pipe.catch(()=>{});bodyStream=fixed.readable;}
  try{await bucket.put(storageKey,bodyStream,{httpMetadata:{contentType:'text/html; charset=utf-8',cacheControl:'private, no-store'},customMetadata:{chunk_manifest_sha256:digest}});await pipe;}catch(error){await bodyStream.cancel().catch(()=>{});throw error;}
 }
 const verified=await bucket.head(storageKey);if(!verified||verified.size!==value.total_bytes||verified.customMetadata?.chunk_manifest_sha256!==digest)throw fail('LESSON_STORAGE_READBACK_FAILED',503);
 return {id,total_bytes:value.total_bytes,storage_key:storageKey,digest,ready:true};
}
