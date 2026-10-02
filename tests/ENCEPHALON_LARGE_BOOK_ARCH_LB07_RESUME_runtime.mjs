import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  startR2LibraryUpload,statusR2LibraryUpload,uploadR2LibraryPart,completeR2LibraryUpload,
  abortR2LibraryUpload,cleanupStaleR2LibraryUploads,LIBRARY_R2_UPLOAD_SESSION_TTL_MS
} from "../worker/learning-library-r2-upload.js";

const MIB=1024*1024;
const actor="22222222-2222-4222-8222-222222222222";
const fingerprint="sha256:"+"7".repeat(64);

class FakeR2 {
  constructor(){this.objects=new Map();this.uploads=new Map();this.aborted=[];}
  async put(key,value,options={}){
    let bytes;
    if(typeof value==="string")bytes=new TextEncoder().encode(value);
    else if(value instanceof Uint8Array)bytes=value;
    else if(value instanceof ArrayBuffer)bytes=new Uint8Array(value);
    else if(value?.arrayBuffer)bytes=new Uint8Array(await value.arrayBuffer());
    else throw new Error("unsupported fake put");
    const object={key,size:bytes.byteLength,etag:"etag-"+key,httpEtag:'"etag-'+key+'"',httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{},bytes};
    this.objects.set(key,object);return object;
  }
  async get(key,options){
    const object=this.objects.get(key);if(!object)return null;
    let bytes=object.bytes,range=null;
    if(options?.range){const offset=Number(options.range.offset||0),length=Number(options.range.length||bytes.length-offset);bytes=bytes.subarray(offset,Math.min(object.bytes.length,offset+length));range={offset,length:bytes.length};}
    return {...object,range,body:new Blob([bytes]).stream(),arrayBuffer:async()=>bytes.slice().buffer,text:async()=>new TextDecoder().decode(bytes)};
  }
  async head(key){const object=this.objects.get(key);return object?{...object}:null;}
  async delete(key){for(const item of Array.isArray(key)?key:[key])this.objects.delete(item);}
  async list({prefix="",cursor}={}){
    const objects=[...this.objects.values()].filter(object=>object.key.startsWith(prefix)).map(object=>({key:object.key,size:object.size,customMetadata:object.customMetadata}));
    return {objects,truncated:false,cursor};
  }
  createMultipartUpload(key,options={}){
    const uploadId="upload-"+crypto.randomUUID(),state={key,uploadId,parts:new Map(),options};
    this.uploads.set(uploadId,state);return this._handle(state);
  }
  resumeMultipartUpload(key,uploadId){
    const state=this.uploads.get(uploadId);if(!state||state.key!==key)throw new Error("missing multipart");return this._handle(state);
  }
  _handle(state){
    const bucket=this;
    return {key:state.key,uploadId:state.uploadId,
      async uploadPart(partNumber,stream){
        const chunks=[];let total=0;const reader=stream.getReader();
        for(;;){const part=await reader.read();if(part.done)break;const bytes=part.value instanceof Uint8Array?part.value:new Uint8Array(part.value);chunks.push(bytes);total+=bytes.byteLength;}
        const merged=new Uint8Array(total);let offset=0;for(const bytes of chunks){merged.set(bytes,offset);offset+=bytes.byteLength;}
        const etag=`private-etag-${partNumber}-${total}`;state.parts.set(partNumber,{bytes:merged,etag});return {partNumber,etag};
      },
      async complete(parts){
        for(const part of parts){const stored=state.parts.get(part.partNumber);if(!stored||stored.etag!==part.etag)throw new Error("bad part");}
        const ordered=parts.map(part=>state.parts.get(part.partNumber).bytes),total=ordered.reduce((sum,bytes)=>sum+bytes.byteLength,0),merged=new Uint8Array(total);let offset=0;
        for(const bytes of ordered){merged.set(bytes,offset);offset+=bytes.byteLength;}
        const object={key:state.key,size:total,etag:"complete-etag",httpEtag:'"complete-etag"',httpMetadata:state.options.httpMetadata||{},customMetadata:state.options.customMetadata||{},bytes:merged};
        bucket.objects.set(state.key,object);bucket.uploads.delete(state.uploadId);return object;
      },
      async abort(){bucket.aborted.push(state.uploadId);bucket.uploads.delete(state.uploadId);}
    };
  }
}

function pdfBytes(size){const bytes=new Uint8Array(size);bytes.fill(32);bytes.set(new TextEncoder().encode("%PDF-1.7\n"),0);return bytes;}

const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket};
const bookId="11111111-1111-4111-8111-111111111111",total=13*MIB;
const started=await startR2LibraryUpload(env,{actorUserId:actor,totalBytes:total,bookId,fileFingerprint:fingerprint});
const first=pdfBytes(8*MIB);
const receipt=await uploadR2LibraryPart(env,{bookId,actorUserId:actor,fileFingerprint:fingerprint,partNumber:1,body:new Blob([first]).stream(),declaredBytes:first.byteLength});
assert.deepEqual(Object.keys(receipt).sort(),["book_id","bytes","partNumber","uploaded_at"]);
const resumed=await statusR2LibraryUpload(env,{bookId,actorUserId:actor,fileFingerprint:fingerprint});
assert.deepEqual(resumed.uploaded_part_numbers,[1]);
assert.equal(resumed.uploaded_bytes,8*MIB);
assert.equal(resumed.total_bytes,total);
assert.equal(Object.hasOwn(resumed,"etag"),false);
assert.equal(Object.hasOwn(resumed,"object_key"),false);
await assert.rejects(statusR2LibraryUpload(env,{bookId,actorUserId:actor,fileFingerprint:"sha256:"+"8".repeat(64)}),error=>error?.code==="LIBRARY_UPLOAD_FINGERPRINT_MISMATCH");
console.log("PASS ARCH-LB07 status exposes byte-accurate safe resume state without ETag or object key");

const second=pdfBytes(5*MIB);
await uploadR2LibraryPart(env,{bookId,actorUserId:actor,fileFingerprint:fingerprint,partNumber:2,body:new Blob([second]).stream(),declaredBytes:second.byteLength});
const completed=await completeR2LibraryUpload(env,{bookId,actorUserId:actor,fileFingerprint:fingerprint,parts:[{partNumber:1,etag:"browser-poison"}]});
assert.equal(completed.ready,true);
assert.equal((await bucket.head(`__learning/library/books/${bookId}/v1.pdf`)).size,total);
console.log("PASS ARCH-LB07 completion uses the private server manifest instead of a browser ETag list");

const cancelId="66666666-6666-4666-8666-666666666666";
await startR2LibraryUpload(env,{actorUserId:actor,totalBytes:13*MIB,bookId:cancelId,fileFingerprint:fingerprint});
await uploadR2LibraryPart(env,{bookId:cancelId,actorUserId:actor,fileFingerprint:fingerprint,partNumber:1,body:new Blob([first]).stream(),declaredBytes:first.byteLength});
await abortR2LibraryUpload(env,{bookId:cancelId,actorUserId:actor,fileFingerprint:fingerprint});
assert.equal(await bucket.get(`__learning/library/uploads/${cancelId}.json`),null);
assert.equal((await bucket.list({prefix:`__learning/library/uploads/${cancelId}/parts/`})).objects.length,0);
assert.equal([...bucket.uploads.values()].some(upload=>upload.key.includes(cancelId)),false);
console.log("PASS ARCH-LB07 explicit cancel aborts multipart state and removes private resume receipts");

async function createExpiredCandidate(id,{ready=false}={}){
  await startR2LibraryUpload(env,{actorUserId:actor,totalBytes:MIB,bookId:id,fileFingerprint:fingerprint});
  if(ready){const bytes=pdfBytes(MIB);await uploadR2LibraryPart(env,{bookId:id,actorUserId:actor,fileFingerprint:fingerprint,partNumber:1,body:new Blob([bytes]).stream(),declaredBytes:bytes.length});await completeR2LibraryUpload(env,{bookId:id,actorUserId:actor,fileFingerprint:fingerprint});}
}
const uploadingId="33333333-3333-4333-8333-333333333333";
const readyAttachedId="44444444-4444-4444-8444-444444444444";
const readyOrphanId="55555555-5555-4555-8555-555555555555";
await createExpiredCandidate(uploadingId);
await createExpiredCandidate(readyAttachedId,{ready:true});
await createExpiredCandidate(readyOrphanId,{ready:true});
const cleanup=await cleanupStaleR2LibraryUploads(env,{now:Date.now()+LIBRARY_R2_UPLOAD_SESSION_TTL_MS+1000,isPublishedSource:async session=>[bookId,readyAttachedId].includes(session.book_id)});
assert.equal(cleanup.aborted,1);
assert.equal(cleanup.ready_preserved,2);
assert.equal(cleanup.ready_deleted,1);
assert.ok(await bucket.head(`__learning/library/books/${readyAttachedId}/v1.pdf`));
assert.equal(await bucket.head(`__learning/library/books/${readyOrphanId}/v1.pdf`),null);
assert.equal(await bucket.get(`__learning/library/uploads/${readyAttachedId}.json`),null);
console.log("PASS ARCH-LB07 stale cleanup aborts uploading sessions and preserves an attached ready object");

const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const resumeStorage=app.slice(app.indexOf("function readEncephalonUploadResumes"),app.indexOf("async function fingerprintEncephalonPdf"));
assert.match(app,/LEARNING_LIBRARY_UPLOAD_CONCURRENCY=3/);
assert.match(app,/\[750,1500,3000\]/);
assert.match(app,/admin-upload\/status/);
assert.match(app,/fingerprintEncephalonPdf/);
assert.match(app,/runtime\.controllers\.add\(controller\)/);
assert.match(app,/if\(runtime\.cancelled\)/);
assert.match(app,/uploadedBytes\+=blob\.size/);
assert.match(resumeStorage,/book_id/);
assert.match(resumeStorage,/file_fingerprint/);
assert.doesNotMatch(resumeStorage,/etag|object_key|access_token|refresh_token|credential/i);
assert.match(html,/id="learningEncephalonBookUploadCancel"[^>]*>Batalkan Upload</);
assert.match(worker,/admin-upload\/status/);
assert.match(worker,/cleanupStaleR2LibraryUploads/);
assert.doesNotMatch(app.slice(app.indexOf("async function uploadEncephalonPdfToR2"),app.indexOf("async function submitEncephalonAdminBook")),/admin-upload\/abort/);
console.log("PASS ARCH-LB07 browser uses sampled fingerprint, bounded retry, parallel missing-part upload, safe resume metadata, and explicit cancel");

console.log("\nARCH_LB07_RESUMABLE_UPLOAD_PASS");
