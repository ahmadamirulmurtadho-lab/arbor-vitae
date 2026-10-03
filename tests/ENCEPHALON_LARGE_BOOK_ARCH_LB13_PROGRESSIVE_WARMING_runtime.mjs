import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  isEphemeralLibraryChunkRequest,readEphemeralLibraryChunk,
  cleanupIdleEphemeralLibrarySessions,LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES,LIBRARY_EPHEMERAL_BUFFER_MIN_SOURCE_BYTES,
  LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS,LEARNING_LIBRARY_PROGRESSIVE_WARMING_WORK_PACKAGE
} from "../worker/learning-library-buffer.js";
import {
  proxyLibraryPdf,warmLibraryPdfSegments,LEARNING_LIBRARY_CLOUDFLARE_WARM_MIN_BYTES
} from "../worker/learning-library-source.js";

const MIB=1024*1024;
const bookId="11111111-1111-4111-8111-111111111111";
const actor="22222222-2222-4222-8222-222222222222";
const now=Date.parse("2026-10-02T12:00:00.000Z");

class FakeR2{
  constructor(){this.objects=new Map();}
  async put(key,value,options={}){
    const bytes=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):new TextEncoder().encode(String(value));
    this.objects.set(key,{key,size:bytes.byteLength,bytes:bytes.slice(),httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}});
  }
  async head(key){
    const o=this.objects.get(key);
    return o?{key:o.key,size:o.size,httpMetadata:o.httpMetadata,customMetadata:o.customMetadata}:null;
  }
  async get(key,options){
    const o=this.objects.get(key);if(!o)return null;
    let bytes=o.bytes;
    if(options?.range){
      const offset=Number(options.range.offset||0),length=Number(options.range.length||0);
      bytes=bytes.subarray(offset,offset+length);
    }
    return {key:o.key,size:bytes.byteLength,body:new Blob([bytes]).stream(),customMetadata:o.customMetadata,httpMetadata:o.httpMetadata,text:async()=>new TextDecoder().decode(bytes)};
  }
  async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])this.objects.delete(key);}
  async list({prefix="",cursor="",limit=1000}={}){
    const all=[...this.objects.values()].filter(o=>o.key.startsWith(prefix)).sort((a,b)=>a.key.localeCompare(b.key));
    const start=cursor?Number(cursor):0,slice=all.slice(start,start+limit),next=start+slice.length;
    return {objects:slice.map(o=>({key:o.key,size:o.size,customMetadata:o.customMetadata})),truncated:next<all.length,cursor:next<all.length?String(next):undefined};
  }
}

assert.equal(LEARNING_LIBRARY_PROGRESSIVE_WARMING_WORK_PACKAGE,"ARCH-LB13");
assert.equal(LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES,16*MIB);
assert.equal(LIBRARY_EPHEMERAL_BUFFER_MIN_SOURCE_BYTES,50*MIB);
assert.equal(LEARNING_LIBRARY_CLOUDFLARE_WARM_MIN_BYTES,100*MIB);
assert.equal(LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS,5*60*1000);

const small={book_id:bookId,provider:"google_drive",locator:"drive-small-12345",total_bytes:50*MIB,updated_at:"2026-10-02T00:00:00.000Z"};
assert.equal(isEphemeralLibraryChunkRequest({source:small,actorUserId:actor,rangeHeader:"bytes=0-65535"}),false);
console.log("PASS ARCH-LB13 files at or below 50 MiB bypass the Cloudflare ephemeral cache");

const medium={...small,locator:"drive-medium-12345",total_bytes:400*MIB};
let originCalls=0;
const originalFetch=globalThis.fetch;
globalThis.fetch=async(_url,options={})=>{
  originCalls+=1;
  const match=String(options?.headers?.Range||"").match(/^bytes=(\d+)-(\d+)$/);
  assert.ok(match);
  const start=Number(match[1]),end=Number(match[2]),bytes=new Uint8Array(end-start+1);
  return new Response(bytes,{status:206,headers:{
    "Content-Type":"application/pdf","Content-Length":String(bytes.length),
    "Content-Range":`bytes ${start}-${end}/${medium.total_bytes}`,"Accept-Ranges":"bytes"
  }});
};
try{
  const mediumWarm=await warmLibraryPdfSegments({ACMS_USER_ASSETS:new FakeR2()},{source:medium,actorUserId:actor,offset:0,maxSegments:1,now});
  assert.equal(mediumWarm.eligible,true);
  assert.equal(mediumWarm.warmed_segments,1);
  assert.equal(originCalls,1);
}finally{globalThis.fetch=originalFetch;}
console.log("PASS ARCH-LB13 books above 100 MiB are eligible for explicit post-first-paint warming");

const large={...small,locator:"drive-large-12345",total_bytes:600*MIB};
const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket};
originCalls=0;
globalThis.fetch=async(_url,options={})=>{
  originCalls+=1;
  const match=String(options?.headers?.Range||"").match(/^bytes=(\d+)-(\d+)$/);
  assert.ok(match);
  const start=Number(match[1]),end=Number(match[2]),bytes=new Uint8Array(end-start+1);
  bytes.fill(originCalls);
  return new Response(bytes,{status:206,headers:{
    "Content-Type":"application/pdf","Content-Length":String(bytes.length),
    "Content-Range":`bytes ${start}-${end}/${large.total_bytes}`,"Accept-Ranges":"bytes","ETag":"warm-etag"
  }});
};
try{
  const warm=await warmLibraryPdfSegments(env,{source:large,actorUserId:actor,offset:0,maxSegments:1,now});
  assert.equal(warm.eligible,true);
  assert.equal(warm.warmed_segments,1);
  assert.equal(warm.next_offset,16*MIB);
  assert.equal(originCalls,1);

  const subrange=await readEphemeralLibraryChunk(env,{source:large,actorUserId:actor,rangeHeader:"bytes=65536-131071",now:now+1000});
  assert.ok(subrange);
  assert.equal(subrange.bytes,65536);
  assert.equal(subrange.content_range,`bytes 65536-131071/${large.total_bytes}`);
  const readBytes=new Uint8Array(await new Response(subrange.body).arrayBuffer());
  assert.equal(readBytes.byteLength,65536);
  assert.equal(readBytes[0],1);
  assert.equal(originCalls,1);
}finally{globalThis.fetch=originalFetch;}
console.log("PASS ARCH-LB13 a 16 MiB warmed segment serves later 64 KiB PDF.js subranges without Drive");

const hotBucket=new FakeR2(),hotEnv={ACMS_USER_ASSETS:hotBucket},pending=[];
originCalls=0;
globalThis.fetch=async(_url,options={})=>{
  originCalls+=1;
  const match=String(options?.headers?.Range||"").match(/^bytes=(\d+)-(\d+)$/);
  assert.ok(match);
  const start=Number(match[1]),end=Number(match[2]),bytes=new Uint8Array(end-start+1);
  bytes.fill(originCalls);
  return new Response(bytes,{status:206,headers:{
    "Content-Type":"application/pdf","Content-Length":String(bytes.length),
    "Content-Range":`bytes ${start}-${end}/${large.total_bytes}`,"Accept-Ranges":"bytes","ETag":"hot-etag"
  }});
};
try{
  const jumpStart=321*MIB+12345,jumpEnd=jumpStart+65535;
  const response=await proxyLibraryPdf(
    new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:`bytes=${jumpStart}-${jumpEnd}`}}),
    large,hotEnv,{actorUserId:actor,waitUntil:promise=>pending.push(promise)}
  );
  assert.equal(response.status,206);
  await response.arrayBuffer();
  await Promise.all(pending);
  const exactKeySuffix=`/ranges/${jumpStart}-${jumpEnd}.bin`;
  assert.equal([...hotBucket.objects.keys()].some(key=>key.endsWith(exactKeySuffix)),true);
  assert.equal(originCalls,1);
}finally{globalThis.fetch=originalFetch;}
console.log("PASS ARCH-LB13 foreground range fetch caches only requested bytes and does not start hidden warming");

const cacheKeys=()=>[...bucket.objects.keys()].filter(key=>key.startsWith("__learning/library/ephemeral-buffer/v1/"));
const sessionKeys=()=>[...bucket.objects.keys()].filter(key=>key.startsWith("__learning/library/ephemeral-buffer-control/v1/sessions/"));
assert.equal(cacheKeys().length,1);
assert.equal(sessionKeys().length,1);

let cleaned=await cleanupIdleEphemeralLibrarySessions(env,{now:now+LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS-1});
assert.equal(cleaned.sessions,0);
assert.equal(cacheKeys().length,1);

cleaned=await cleanupIdleEphemeralLibrarySessions(env,{now:now+LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS+1});
assert.equal(cleaned.sessions,1);
assert.equal(cacheKeys().length,0);
assert.equal(sessionKeys().length,0);
console.log("PASS ARCH-LB13 idle Reader cache is deleted after the 5-minute session window");

const reader=readFileSync(new URL("../public/assets/arbor-document-reader.js",import.meta.url),"utf8");
const app=readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
assert.match(reader,/LIBRARY_BROWSER_AUTOFETCH_MAX_BYTES=100\*1024\*1024/);
assert.match(reader,/LIBRARY_CLOUDFLARE_WARM_MIN_BYTES=100\*1024\*1024/);
assert.match(reader,/setTimeout\(resolve,900\)/);
assert.match(reader,/disableAutoFetch:!allowProgressiveAutoFetch/);
assert.match(reader,/scheduleLibraryReadAhead/);
assert.match(reader,/requestLearningLibraryWarm/);
assert.match(app,/requestLearningLibraryWarm/);
assert.match(worker,/\/warm\$\/i/);
assert.match(worker,/maxSegments:1/);
assert.match(worker,/cleanupIdleEphemeralLibrarySessions/);
console.log("PASS ARCH-LB13 browser progressive strategy, warm bridge, and minute cleanup are wired");

console.log("\nARCH_LB13_PROGRESSIVE_WARMING_PASS");
