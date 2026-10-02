import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  startR2LibraryUpload,uploadR2LibraryPart,completeR2LibraryUpload,takeReadyR2LibraryUpload,
  releaseReadyR2LibraryUploadSession,deleteR2LibraryObjectForRollback,
  LIBRARY_R2_UPLOAD_PART_BYTES,LIBRARY_R2_UPLOAD_MAX_BYTES
} from "../worker/learning-library-r2-upload.js";
import {
  writeR2LibrarySource,readLibrarySource,librarySourceStatus,proxyLibraryPdf
} from "../worker/learning-library-source.js";

const MIB=1024*1024,GIB=1024*MIB;
const actor="22222222-2222-4222-8222-222222222222";
const bookId="11111111-1111-4111-8111-111111111111";
const fingerprint="sha256:"+"a".repeat(64);

class FakeR2 {
  constructor(){this.objects=new Map();this.uploads=new Map();}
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
    if(options?.range){
      const offset=Number(options.range.offset||0),length=Number(options.range.length||bytes.length-offset);
      bytes=bytes.subarray(offset,Math.min(object.bytes.length,offset+length));range={offset,length:bytes.length};
    }
    return {
      ...object,range,body:new Blob([bytes]).stream(),
      arrayBuffer:async()=>bytes.slice().buffer,
      text:async()=>new TextDecoder().decode(bytes)
    };
  }
  async head(key){const object=this.objects.get(key);return object?{...object}:null;}
  async delete(key){for(const item of Array.isArray(key)?key:[key])this.objects.delete(item);}
  async list({prefix="",cursor}={}){
    const objects=[...this.objects.values()].filter(object=>object.key.startsWith(prefix)).map(object=>({key:object.key,size:object.size,customMetadata:object.customMetadata}));
    return {objects,truncated:false,cursor};
  }
  createMultipartUpload(key,options={}){
    const uploadId="upload-"+crypto.randomUUID();
    const state={key,uploadId,parts:new Map(),options};
    this.uploads.set(uploadId,state);
    return this._handle(state);
  }
  resumeMultipartUpload(key,uploadId){
    const state=this.uploads.get(uploadId);
    if(!state||state.key!==key)throw new Error("missing multipart");
    return this._handle(state);
  }
  _handle(state){
    const bucket=this;
    return {
      key:state.key,uploadId:state.uploadId,
      async uploadPart(partNumber,stream){
        const chunks=[];let total=0;
        const reader=stream.getReader();
        for(;;){const part=await reader.read();if(part.done)break;const bytes=part.value instanceof Uint8Array?part.value:new Uint8Array(part.value);chunks.push(bytes);total+=bytes.byteLength;}
        const merged=new Uint8Array(total);let offset=0;for(const bytes of chunks){merged.set(bytes,offset);offset+=bytes.byteLength;}
        const etag="part-"+partNumber+"-"+total;state.parts.set(partNumber,{bytes:merged,etag});return {partNumber,etag};
      },
      async complete(parts){
        for(const part of parts){const stored=state.parts.get(part.partNumber);if(!stored||stored.etag!==part.etag)throw new Error("bad part");}
        const ordered=parts.map(part=>state.parts.get(part.partNumber).bytes);
        const total=ordered.reduce((sum,bytes)=>sum+bytes.byteLength,0),merged=new Uint8Array(total);let offset=0;
        for(const bytes of ordered){merged.set(bytes,offset);offset+=bytes.byteLength;}
        const object={key:state.key,size:total,etag:"complete-etag",httpEtag:'"complete-etag"',httpMetadata:state.options.httpMetadata||{},customMetadata:state.options.customMetadata||{},bytes:merged};
        bucket.objects.set(state.key,object);bucket.uploads.delete(state.uploadId);return object;
      },
      async abort(){bucket.uploads.delete(state.uploadId);}
    };
  }
}

assert.equal(LIBRARY_R2_UPLOAD_PART_BYTES,8*MIB);
assert.equal(LIBRARY_R2_UPLOAD_MAX_BYTES,GIB);

{
  const env={ACMS_USER_ASSETS:new FakeR2()};
  const started=await startR2LibraryUpload(env,{actorUserId:actor,totalBytes:GIB,bookId,fileFingerprint:fingerprint});
  assert.equal(started.total_bytes,GIB);
  assert.equal(started.part_size,8*MIB);
  assert.equal(started.part_count,128);
  await assert.rejects(
    startR2LibraryUpload(env,{actorUserId:actor,totalBytes:GIB+1,bookId:"33333333-3333-4333-8333-333333333333",fileFingerprint:fingerprint}),
    error=>error?.code==="LIBRARY_SOURCE_TOO_LARGE"&&error?.status===413
  );
}
console.log("PASS ARCH-LB06 exact 1 GiB contract uses 8 MiB multipart chunks and rejects >1 GiB");

const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket};
const total=13*MIB;
const start=await startR2LibraryUpload(env,{actorUserId:actor,totalBytes:total,bookId,fileFingerprint:fingerprint});
assert.equal(start.part_count,2);
const firstBytes=new Uint8Array(8*MIB);firstBytes.fill(32);firstBytes.set(new TextEncoder().encode("%PDF-1.7\n"),0);
const secondBytes=new Uint8Array(5*MIB);secondBytes.fill(32);
const p1=await uploadR2LibraryPart(env,{bookId,actorUserId:actor,partNumber:1,body:new Blob([firstBytes]).stream(),declaredBytes:firstBytes.byteLength});
const p2=await uploadR2LibraryPart(env,{bookId,actorUserId:actor,partNumber:2,body:new Blob([secondBytes]).stream(),declaredBytes:secondBytes.byteLength});
assert.equal(p1.partNumber,1);assert.equal(p2.partNumber,2);
const completed=await completeR2LibraryUpload(env,{bookId,actorUserId:actor});
assert.equal(completed.ready,true);assert.equal(completed.total_bytes,total);
const ready=await takeReadyR2LibraryUpload(env,{bookId,actorUserId:actor});
assert.equal(ready.total_bytes,total);
assert.match(ready.object_key,/__learning\/library\/books\/.*\/v1\.pdf$/);
console.log("PASS ARCH-LB06 streams multipart parts into a private R2 object and validates PDF magic after completion");

const source=await writeR2LibrarySource(env,{bookId,objectKey:ready.object_key,totalBytes:ready.total_bytes,etag:ready.etag,actorUserId:actor});
assert.equal(source.provider,"r2_object");
const stored=await readLibrarySource(env,bookId);
assert.equal(stored.provider,"r2_object");
assert.equal(stored.total_bytes,total);
const status=await librarySourceStatus(env,bookId);
assert.deepEqual(status,{configured:true,provider:"r2_object",updated_at:status.updated_at,total_bytes:total});
assert.equal(Object.hasOwn(status,"locator"),false);
console.log("PASS ARCH-LB06 source metadata can point privately to R2 without exposing its object key in public status");

const response=await proxyLibraryPdf(
  new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=0-65535"}}),
  stored,env
);
assert.equal(response.status,206);
assert.equal(response.headers.get("Content-Range"),`bytes 0-65535/${total}`);
assert.equal(response.headers.get("Content-Length"),"65536");
assert.equal(response.headers.get("Accept-Ranges"),"bytes");
assert.equal(response.headers.get("Cache-Control"),"private, no-store, max-age=0");
assert.equal([...response.headers.values()].join(" ").includes(ready.object_key),false);
const first=new Uint8Array(await response.arrayBuffer());
assert.equal(new TextDecoder().decode(first.subarray(0,5)),"%PDF-");
console.log("PASS ARCH-LB06 protected Reader delivery preserves Range/206 directly from private R2");

await releaseReadyR2LibraryUploadSession(env,{bookId,actorUserId:actor});
assert.equal(await bucket.get(`__learning/library/uploads/${bookId}.json`),null);
assert.ok(await bucket.head(ready.object_key));
await deleteR2LibraryObjectForRollback(env,{bookId});
assert.equal(await bucket.head(ready.object_key),null);
console.log("PASS ARCH-LB06 release and rollback remove upload-session/object state without touching unrelated data");

const uploadSource=readFileSync(new URL("../worker/learning-library-r2-upload.js",import.meta.url),"utf8");
const partBlock=uploadSource.slice(uploadSource.indexOf("export async function uploadR2LibraryPart"),uploadSource.indexOf("export async function completeR2LibraryUpload"));
assert.match(partBlock,/uploadPart\(number,counted\.stream\)/);
assert.doesNotMatch(partBlock,/arrayBuffer\(|new Uint8Array\(await|Blob\(chunks/);
const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const uiBlock=app.slice(app.indexOf("async function uploadEncephalonPdfToR2"),app.indexOf("async function submitEncephalonAdminBook"));
assert.match(uiBlock,/file\.slice\(/);
assert.doesNotMatch(uiBlock,/file\.arrayBuffer\(/);
assert.match(app,/admin-upload\/start/);
assert.match(app,/admin-upload\/part/);
assert.match(app,/admin-upload\/complete/);
console.log("PASS ARCH-LB06 large PDF ingress is chunked/streamed and never whole-file buffered in browser or Worker part handler");

const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
assert.match(worker,/handleLearningLibraryR2Upload/);
assert.match(worker,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
assert.match(worker,/sameOriginAllowed\(request\)/);
assert.match(worker,/admin-upload\/start/);
assert.match(worker,/admin-upload\/part/);
assert.match(worker,/admin-upload\/complete/);
assert.match(worker,/admin-upload\/abort/);
assert.doesNotMatch(uploadSource,/R2_ACCESS_KEY|R2_SECRET|presigned|cloudflarestorage\.com/i);
console.log("PASS ARCH-LB06 reuses the bound private R2 bucket with application auth and introduces no R2 API credential");

console.log("\nARCH_LB06_R2_MULTIPART_PASS");
