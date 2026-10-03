import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {proxyLibraryPdf,readLibrarySource} from "../worker/learning-library-source.js";
import {
  readEphemeralLibraryChunk,LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES,
  LIBRARY_EPHEMERAL_BUFFER_TTL_MS,LEARNING_LIBRARY_EPHEMERAL_BUFFER_WORK_PACKAGE
} from "../worker/learning-library-buffer.js";

const MIB=1024*1024;
const bookId="11111111-1111-4111-8111-111111111111";
const actorA="22222222-2222-4222-8222-222222222222";
const actorB="33333333-3333-4333-8333-333333333333";
const driveId="1AbCdEfGhIjKlMnOpQrStUvWxYz";
const totalBytes=200*MIB;
const source={
  version:"arbor-vitae.library-source.v2",book_id:bookId,provider:"google_drive",locator:driveId,
  total_bytes:totalBytes,updated_at:"2026-10-02T00:00:00.000Z"
};

class FakeR2{
  constructor(){this.objects=new Map();}
  async put(key,value,options={}){
    const bytes=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):new TextEncoder().encode(String(value));
    const stored=bytes.slice();
    this.objects.set(key,{key,size:stored.byteLength,bytes:stored,httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}});
  }
  async get(key,options){
    const object=this.objects.get(key);if(!object)return null;
    let bytes=object.bytes;
    if(options?.range){const offset=Number(options.range.offset||0),length=Number(options.range.length||bytes.length-offset);bytes=bytes.subarray(offset,offset+length);}
    return {...object,size:bytes.byteLength,body:new Blob([bytes]).stream(),text:async()=>new TextDecoder().decode(bytes)};
  }
  async head(key){const object=this.objects.get(key);return object?{...object}:null;}
  async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])this.objects.delete(key);}
  async list({prefix=""}={}){return {objects:[...this.objects.values()].filter(object=>object.key.startsWith(prefix)).map(({key,size,customMetadata})=>({key,size,customMetadata})),truncated:false};}
}

const originalFetch=globalThis.fetch;
let fetchCount=0;
const mockedDriveFetch=async(_url,options={})=>{
  fetchCount+=1;
  const range=String(options?.headers?.Range||"");
  if(!range)return new Response(new Uint8Array(32),{status:200,headers:{"Content-Type":"application/pdf","Content-Length":String(totalBytes),"Accept-Ranges":"bytes"}});
  const match=range.match(/^bytes=(\d+)-(\d+)$/),start=Number(match?.[1]||0),end=Number(match?.[2]||0);
  const bytes=new Uint8Array(Math.max(1,end-start+1));bytes.fill(fetchCount);
  return new Response(bytes,{status:206,headers:{
    "Content-Type":"application/pdf","Content-Length":String(bytes.length),"Content-Range":`bytes ${start}-${end}/${totalBytes}`,
    "Accept-Ranges":"bytes","ETag":`drive-etag-${fetchCount}`
  }});
};
globalThis.fetch=mockedDriveFetch;

try{
  assert.equal(LEARNING_LIBRARY_EPHEMERAL_BUFFER_WORK_PACKAGE,"ARCH-LB08");
  assert.equal(LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES,16*MIB);
  assert.equal(LIBRARY_EPHEMERAL_BUFFER_TTL_MS,60*60*1000);

  for(const size of [50*MIB,50*MIB+1,75*MIB]){
    const testBucket=new FakeR2(),testEnv={ACMS_USER_ASSETS:testBucket},tasks=[];
    const candidate={...source,total_bytes:size};
    globalThis.fetch=async(url,options)=>{const response=await mockedDriveFetch(url,options);response.headers.set("Content-Range",`bytes 0-65535/${size}`);return response;};
    const response=await proxyLibraryPdf(new Request("https://arbor.test/content",{headers:{Range:"bytes=0-65535"}}),candidate,testEnv,{actorUserId:actorA,waitUntil:p=>tasks.push(p)});
    await response.arrayBuffer();await Promise.all(tasks);
    const cached=await readEphemeralLibraryChunk(testEnv,{source:candidate,actorUserId:actorA,rangeHeader:"bytes=0-65535"});
    assert.equal(Boolean(cached),size>50*MIB);
  }
  globalThis.fetch=mockedDriveFetch;fetchCount=0;
  const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket},pending=[];
  const request=()=>new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=0-65535"}});
  const context={actorUserId:actorA,waitUntil:promise=>pending.push(promise)};
  const miss=await proxyLibraryPdf(request(),source,env,context);
  assert.equal(miss.status,206);
  assert.equal((await miss.arrayBuffer()).byteLength,65536);
  await Promise.all(pending.splice(0));
  assert.equal(fetchCount,1);
  const keys=[...bucket.objects.keys()];
  assert.equal(keys.length,1);
  assert.match(keys[0],/^__learning\/library\/ephemeral-buffer\/v1\/users\/[0-9a-f-]{36}\/books\/[0-9a-f-]{36}\/sources\/[0-9a-f]{64}\/ranges\/0-65535\.bin$/);
  assert.equal(keys[0].includes(driveId),false);

  const hit=await proxyLibraryPdf(request(),source,env,context);
  assert.equal(hit.status,206);
  assert.equal(hit.headers.get("Content-Range"),`bytes 0-65535/${totalBytes}`);
  assert.equal((await hit.arrayBuffer()).byteLength,65536);
  assert.equal(fetchCount,1);
  console.log("PASS ARCH-LB08 repeated authorized range reads use the private ephemeral R2 chunk");

  const otherUserPending=[];
  await proxyLibraryPdf(request(),source,env,{actorUserId:actorB,waitUntil:promise=>otherUserPending.push(promise)});
  await Promise.all(otherUserPending);
  assert.equal(fetchCount,2);
  assert.equal(bucket.objects.size,2);
  assert.equal([...bucket.objects.values()].some(object=>object.customMetadata.actor_id===actorA),true);
  assert.equal([...bucket.objects.values()].some(object=>object.customMetadata.actor_id===actorB),true);
  console.log("PASS ARCH-LB08 core cache remains user-scoped before the later shared-cache security stages");

  const beforeBypass=bucket.objects.size;
  const full=await proxyLibraryPdf(new Request(`https://arbor.test/content`),source,env,context);
  assert.equal(full.status,200);
  await full.body.cancel();
  const large=await proxyLibraryPdf(new Request(`https://arbor.test/content`,{headers:{Range:`bytes=0-${17*MIB-1}`}}),source,env,context);
  assert.equal(large.status,206);
  await large.body.cancel();
  assert.equal(bucket.objects.size,beforeBypass);
  console.log("PASS ARCH-LB08 full-file and oversized ranges stream from the canonical source without Worker buffering");

  globalThis.fetch=async()=>new Response(new Uint8Array(LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES+1),{status:206,headers:{
    "Content-Type":"application/pdf","Content-Range":`bytes 0-65535/${totalBytes}`,"Accept-Ranges":"bytes"
  }});
  const uncachedRequest=new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=65536-131071"}});
  await assert.rejects(proxyLibraryPdf(uncachedRequest,source,env,{actorUserId:actorA}),error=>error?.code==="LIBRARY_RANGE_INVALID"&&error?.status===502);
  globalThis.fetch=mockedDriveFetch;
  console.log("PASS ARCH-LB08 malformed origin ranges fail before an oversized body can enter the Worker buffer");

  const firstKey=keys[0],firstObject=bucket.objects.get(firstKey);
  firstObject.customMetadata.expires_at=new Date(Date.now()-1000).toISOString();
  const expired=await readEphemeralLibraryChunk(env,{source,actorUserId:actorA,rangeHeader:"bytes=0-65535"});
  assert.equal(expired,null);
  assert.equal(bucket.objects.has(firstKey),false);
  console.log("PASS ARCH-LB08 expired or invalid chunks are rejected and removed on access");

  const failingEnv={ACMS_USER_ASSETS:{get:async()=>null,put:async()=>{throw new Error("R2 unavailable");}}};
  const failingWrites=[];
  const fallback=await proxyLibraryPdf(request(),source,failingEnv,{actorUserId:actorA,waitUntil:promise=>failingWrites.push(promise)});
  assert.equal(fallback.status,206);
  assert.equal((await fallback.arrayBuffer()).byteLength,65536);
  await Promise.all(failingWrites);
  console.log("PASS ARCH-LB08 cache write failure is fail-open and does not replace the canonical source response");

  const r2BookKey=`__learning/library/books/${bookId}/v1.pdf`,r2Bytes=new Uint8Array(MIB);
  await bucket.put(r2BookKey,r2Bytes,{customMetadata:{record_type:"learning_library_pdf",book_id:bookId}});
  const bufferCount=[...bucket.objects.keys()].filter(key=>key.startsWith("__learning/library/ephemeral-buffer/")).length;
  const r2Response=await proxyLibraryPdf(new Request("https://arbor.test/content",{headers:{Range:"bytes=0-65535"}}),{
    version:"arbor-vitae.library-source.v2",book_id:bookId,provider:"r2_object",locator:r2BookKey,total_bytes:MIB
  },env,{actorUserId:actorA});
  assert.equal(r2Response.status,206);
  assert.equal([...bucket.objects.keys()].filter(key=>key.startsWith("__learning/library/ephemeral-buffer/")).length,bufferCount);

  const badSourceKey=`__learning/library/sources/${bookId}.json`;
  await bucket.put(badSourceKey,JSON.stringify({version:"arbor-vitae.library-source.v2",book_id:bookId,provider:"ephemeral_buffer",locator:firstKey,total_bytes:65536}));
  assert.equal(await readLibrarySource(env,bookId),null);
  console.log("PASS ARCH-LB08 buffer objects cannot become a Library source provider");

  const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
  const workflow=readFileSync(new URL("../.github/workflows/arbor-vitae-ci-cd.yml",import.meta.url),"utf8");
  const bufferCode=readFileSync(new URL("../worker/learning-library-buffer.js",import.meta.url),"utf8");
  assert.match(worker,/actorUserId:visible\.user\.id/);
  assert.match(worker,/waitUntil:promise=>ctx\.waitUntil\(promise\)/);
  assert.match(workflow,/ENCEPHALON_LARGE_BOOK_ARCH_LB08_BUFFER_runtime\.mjs/);
  assert.doesNotMatch(bufferCode,/publicUrl|Response\.redirect|provider:\s*["']ephemeral_buffer/);
  console.log("PASS ARCH-LB08 Worker integration preserves authorization and CI covers the focused runtime contract");
}finally{
  globalThis.fetch=originalFetch;
}

console.log("\nARCH_LB08_EPHEMERAL_BUFFER_PASS");
