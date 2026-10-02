import assert from "node:assert/strict";
import {
  proxyLibraryPdf,
  warmLibraryPdfSegments,
  LEARNING_LIBRARY_CLOUDFLARE_WARM_MIN_BYTES
} from "../worker/learning-library-source.js";
import {
  LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES,
  LIBRARY_EPHEMERAL_BUFFER_MIN_SOURCE_BYTES,
  LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS,
  LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES,
  touchEphemeralLibrarySession,
  cleanupIdleEphemeralLibrarySessions,
  LEARNING_LIBRARY_PROGRESSIVE_WARMING_WORK_PACKAGE
} from "../worker/learning-library-buffer.js";

const MIB=1024*1024;
const bookId="11111111-1111-4111-8111-111111111111";
const actorId="22222222-2222-4222-8222-222222222222";
const driveId="1AbCdEfGhIjKlMnOpQrStUvWxYz";

class FakeR2{
  constructor(){this.objects=new Map();}
  async put(key,value,options={}){
    const bytes=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):new TextEncoder().encode(String(value));
    const stored=bytes.slice();
    this.objects.set(key,{key,size:stored.byteLength,bytes:stored,httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}});
    return {key};
  }
  async get(key,options){
    const object=this.objects.get(key);if(!object)return null;
    let bytes=object.bytes;
    if(options?.range){
      const offset=Number(options.range.offset||0),length=Number(options.range.length||Math.max(0,bytes.length-offset));
      bytes=bytes.subarray(offset,offset+length);
    }
    return {...object,body:new Blob([bytes]).stream(),text:async()=>new TextDecoder().decode(bytes)};
  }
  async head(key){
    const object=this.objects.get(key);return object?{...object,body:undefined}:null;
  }
  async delete(keys){
    for(const key of Array.isArray(keys)?keys:[keys])this.objects.delete(key);
  }
  async list({prefix=""}={}){
    return {
      objects:[...this.objects.values()].filter(object=>object.key.startsWith(prefix)).map(({key,size,customMetadata})=>({key,size,customMetadata})),
      truncated:false
    };
  }
}

function source(totalBytes){
  return {
    version:"arbor-vitae.library-source.v2",
    book_id:bookId,
    provider:"google_drive",
    locator:driveId,
    total_bytes:totalBytes,
    updated_at:"2026-10-02T00:00:00.000Z"
  };
}

const originalFetch=globalThis.fetch;
let driveFetches=[];
globalThis.fetch=async(_url,options={})=>{
  const range=String(options?.headers?.Range||"");
  driveFetches.push(range||"FULL");
  if(!range)return new Response(new Uint8Array([37,80,68,70,45]),{status:200,headers:{"Content-Type":"application/pdf","Content-Length":String(globalThis.__fixtureTotalBytes||600*MIB),"Accept-Ranges":"bytes"}});
  const match=range.match(/^bytes=(\d+)-(\d+)$/);
  const start=Number(match?.[1]||0),end=Number(match?.[2]||0);
  const total=globalThis.__fixtureTotalBytes||600*MIB;
  const bytes=new Uint8Array(end-start+1);
  bytes.fill((Math.floor(start/MIB)%251)+1);
  return new Response(bytes,{status:206,headers:{
    "Content-Type":"application/pdf",
    "Content-Length":String(bytes.byteLength),
    "Content-Range":`bytes ${start}-${end}/${total}`,
    "Accept-Ranges":"bytes",
    "ETag":"fixture-etag"
  }});
};

try{
  assert.equal(LEARNING_LIBRARY_PROGRESSIVE_WARMING_WORK_PACKAGE,"ARCH-LB13");
  assert.equal(LIBRARY_EPHEMERAL_BUFFER_MAX_CHUNK_BYTES,16*MIB);
  assert.equal(LIBRARY_EPHEMERAL_BUFFER_MIN_SOURCE_BYTES,100*MIB);
  assert.equal(LEARNING_LIBRARY_CLOUDFLARE_WARM_MIN_BYTES,500*MIB);
  assert.equal(LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS,5*60*1000);
  console.log("PASS progressive thresholds and 16 MiB warming segment contract");

  {
    const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket};
    globalThis.__fixtureTotalBytes=99*MIB;driveFetches=[];
    const response=await proxyLibraryPdf(
      new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:"bytes=0-65535"}}),
      source(99*MIB),env,{actorUserId}
    );
    assert.equal(response.status,206);
    assert.equal((await response.arrayBuffer()).byteLength,65536);
    assert.equal([...bucket.objects.keys()].some(key=>key.startsWith("__learning/library/ephemeral-buffer/v1/")),false);
    console.log("PASS PDFs below 100 MiB bypass Cloudflare ephemeral book cache");
  }

  {
    const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket},pending=[];
    globalThis.__fixtureTotalBytes=600*MIB;driveFetches=[];
    const jumpStart=321*MIB+12345;
    const jumpEnd=jumpStart+65535;
    const response=await proxyLibraryPdf(
      new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:`bytes=${jumpStart}-${jumpEnd}`}}),
      source(600*MIB),env,{actorUserId,waitUntil:promise=>pending.push(promise)}
    );
    assert.equal(response.status,206);
    await response.arrayBuffer();
    await Promise.all(pending);
    const segmentStart=Math.floor(jumpStart/(16*MIB))*(16*MIB);
    const segmentEnd=segmentStart+16*MIB-1;
    const segmentSuffix=`/ranges/${segmentStart}-${segmentEnd}.bin`;
    assert.equal([...bucket.objects.keys()].some(key=>key.endsWith(segmentSuffix)),true);
    assert.ok(driveFetches.includes(`bytes=${segmentStart}-${segmentEnd}`));
    console.log("PASS random large-book Range miss warms the containing 16 MiB hot segment");

    const before=driveFetches.length;
    const insideStart=segmentStart+2*MIB;
    const insideEnd=insideStart+65535;
    const hit=await proxyLibraryPdf(
      new Request(`https://arbor.test/api/learning/library/books/${bookId}/content`,{headers:{Range:`bytes=${insideStart}-${insideEnd}`}}),
      source(600*MIB),env,{actorUserId}
    );
    assert.equal(hit.status,206);
    assert.equal((await hit.arrayBuffer()).byteLength,65536);
    assert.equal(driveFetches.length,before);
    console.log("PASS 64 KiB PDF.js request is served from an already warmed 16 MiB R2 segment");
  }

  {
    const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket};
    globalThis.__fixtureTotalBytes=600*MIB;driveFetches=[];
    bucket.objects.set("__learning/library/ephemeral-buffer/v1/virtual-full.bin",{
      key:"__learning/library/ephemeral-buffer/v1/virtual-full.bin",
      size:LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES,
      bytes:new Uint8Array(),
      customMetadata:{}
    });
    const result=await warmLibraryPdfSegments(env,{source:source(600*MIB),actorUserId,offset:0,maxSegments:1});
    assert.equal(result.budget_full,true);
    assert.equal(driveFetches.length,0);
    console.log("PASS full 5 GiB budget pauses warming before origin transfer; Reader fallback remains independent");
  }

  {
    const bucket=new FakeR2(),env={ACMS_USER_ASSETS:bucket};
    const now=Date.parse("2026-10-02T12:00:00.000Z");
    const cachedKey=`__learning/library/ephemeral-buffer/v1/users/${actorId}/books/${bookId}/sources/revision/ranges/0-16777215.bin`;
    bucket.objects.set(cachedKey,{key:cachedKey,size:16*MIB,bytes:new Uint8Array(1),customMetadata:{}});
    await touchEphemeralLibrarySession(env,{actorUserId,bookId,now,state:"closed"});
    const early=await cleanupIdleEphemeralLibrarySessions(env,{now:now+LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS-1});
    assert.equal(early.sessions,0);
    assert.equal(bucket.objects.has(cachedKey),true);
    const expired=await cleanupIdleEphemeralLibrarySessions(env,{now:now+LIBRARY_EPHEMERAL_BUFFER_IDLE_DELETE_MS+1});
    assert.equal(expired.sessions,1);
    assert.equal(bucket.objects.has(cachedKey),false);
    console.log("PASS temporary book cache survives short reopen window and is purged after five minutes idle");
  }
}finally{
  globalThis.fetch=originalFetch;
  delete globalThis.__fixtureTotalBytes;
}

console.log("\nARCH_LB13_PROGRESSIVE_WARMING_PASS");
