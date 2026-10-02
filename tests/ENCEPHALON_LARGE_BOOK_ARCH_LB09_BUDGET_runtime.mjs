import assert from "node:assert/strict";
import {
  writeEphemeralLibraryChunk,inspectEphemeralLibraryBudget,
  LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES,LEARNING_LIBRARY_EPHEMERAL_BUDGET_WORK_PACKAGE
} from "../worker/learning-library-buffer.js";

const MIB=1024*1024;
const GIB=1024*MIB;
const prefix="__learning/library/ephemeral-buffer/v1/";
const source={
  version:"arbor-vitae.library-source.v2",
  book_id:"11111111-1111-4111-8111-111111111111",
  provider:"google_drive",
  locator:"drive-file",
  total_bytes:200*MIB,
  updated_at:"2026-10-02T00:00:00.000Z"
};
const actor="22222222-2222-4222-8222-222222222222";
const rangeHeader="bytes=0-65535";
const body=new Uint8Array(65536);
const responseHeaders=new Headers({
  "Content-Type":"application/pdf",
  "Content-Range":`bytes 0-65535/${200*MIB}`
});

class FakeR2{
  constructor({pageSize=2}={}){
    this.objects=new Map();
    this.pageSize=pageSize;
    this.putCount=0;
    this.deleteCount=0;
    this.failList=false;
  }
  seed(key,size){this.objects.set(key,{key,size,bytes:null,customMetadata:{}});}
  async put(key,value,options={}){
    this.putCount+=1;
    const bytes=value instanceof Uint8Array?value:new Uint8Array(value);
    this.objects.set(key,{key,size:bytes.byteLength,bytes:bytes.slice(),customMetadata:options.customMetadata||{}});
  }
  async head(key){return this.objects.get(key)||null;}
  async delete(key){this.deleteCount+=1;this.objects.delete(key);}
  async list({prefix:listedPrefix="",cursor=""}={}){
    if(this.failList)throw new Error("list failed");
    const all=[...this.objects.values()]
      .filter(object=>object.key.startsWith(listedPrefix))
      .sort((a,b)=>a.key.localeCompare(b.key));
    const start=cursor?Number(cursor):0;
    const slice=all.slice(start,start+this.pageSize);
    const next=start+slice.length;
    return {
      objects:slice.map(object=>({key:object.key,size:object.size,customMetadata:object.customMetadata})),
      truncated:next<all.length,
      cursor:next<all.length?String(next):undefined
    };
  }
}

assert.equal(LEARNING_LIBRARY_EPHEMERAL_BUDGET_WORK_PACKAGE,"ARCH-LB09");
assert.equal(LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES,5*GIB);

const globalBucket=new FakeR2();
globalBucket.seed(`${prefix}users/a/a.bin`,2*GIB);
globalBucket.seed(`${prefix}users/b/b.bin`,3*GIB-65536);
const before=await inspectEphemeralLibraryBudget({ACMS_USER_ASSETS:globalBucket});
assert.equal(before.bytes,5*GIB-65536);
assert.equal(before.objects,2);
assert.equal(await writeEphemeralLibraryChunk(
  {ACMS_USER_ASSETS:globalBucket},
  {source,actorUserId:actor,rangeHeader,body,responseHeaders}
),true);
const exact=await inspectEphemeralLibraryBudget({ACMS_USER_ASSETS:globalBucket});
assert.equal(exact.bytes,5*GIB);
console.log("PASS ARCH-LB09 exact-fit admission enforces one global 5 GiB budget across users");

const overBucket=new FakeR2();
overBucket.seed(`${prefix}users/a/a.bin`,5*GIB-65535);
const keysBefore=[...overBucket.objects.keys()];
assert.equal(await writeEphemeralLibraryChunk(
  {ACMS_USER_ASSETS:overBucket},
  {source,actorUserId:actor,rangeHeader,body,responseHeaders}
),false);
assert.deepEqual([...overBucket.objects.keys()],keysBefore);
assert.equal(overBucket.putCount,0);
assert.equal(overBucket.deleteCount,0);
console.log("PASS ARCH-LB09 over-budget admission is rejected without implementing LB10 eviction");

const overwriteBucket=new FakeR2();
assert.equal(await writeEphemeralLibraryChunk(
  {ACMS_USER_ASSETS:overwriteBucket},
  {source,actorUserId:actor,rangeHeader,body,responseHeaders}
),true);
const cacheKey=[...overwriteBucket.objects.keys()].find(key=>key.startsWith(prefix));
overwriteBucket.seed(`${prefix}zz-filler.bin`,5*GIB-65536);
assert.equal((await inspectEphemeralLibraryBudget({ACMS_USER_ASSETS:overwriteBucket})).bytes,5*GIB);
const puts=overwriteBucket.putCount;
assert.equal(await writeEphemeralLibraryChunk(
  {ACMS_USER_ASSETS:overwriteBucket},
  {source,actorUserId:actor,rangeHeader,body,responseHeaders}
),true);
assert.equal(overwriteBucket.putCount,puts+1);
assert.equal((await inspectEphemeralLibraryBudget({ACMS_USER_ASSETS:overwriteBucket})).bytes,5*GIB);
assert.ok(overwriteBucket.objects.has(cacheKey));
console.log("PASS ARCH-LB09 overwrite accounting subtracts the existing key instead of double-counting it");

const failBucket=new FakeR2();
failBucket.failList=true;
assert.equal(await writeEphemeralLibraryChunk(
  {ACMS_USER_ASSETS:failBucket},
  {source,actorUserId:actor,rangeHeader,body,responseHeaders}
),false);
assert.equal(failBucket.putCount,0);
console.log("PASS ARCH-LB09 accounting failure fails closed for cache admission while Reader remains fail-open to source");

class RaceR2 extends FakeR2{
  constructor(){super();this.inject=true;}
  async put(key,value,options={}){
    await super.put(key,value,options);
    if(this.inject&&key.startsWith(prefix)){
      this.inject=false;
      this.seed(`${prefix}race.bin`,65536);
    }
  }
}
const race=new RaceR2();
race.seed(`${prefix}filler.bin`,5*GIB-65536);
assert.equal(await writeEphemeralLibraryChunk(
  {ACMS_USER_ASSETS:race},
  {source,actorUserId:actor,rangeHeader,body,responseHeaders}
),false);
assert.equal((await inspectEphemeralLibraryBudget({ACMS_USER_ASSETS:race})).bytes,5*GIB);
assert.equal([...race.objects.keys()].some(key=>key.includes("/ranges/0-65535.bin")),false);
console.log("PASS ARCH-LB09 post-write verification removes the current chunk when a concurrent write would exceed budget");

const paged=new FakeR2({pageSize:1});
paged.seed(`${prefix}a.bin`,11);
paged.seed(`${prefix}b.bin`,22);
paged.seed(`${prefix}c.bin`,33);
const pagedUsage=await inspectEphemeralLibraryBudget({ACMS_USER_ASSETS:paged});
assert.equal(pagedUsage.bytes,66);
assert.equal(pagedUsage.objects,3);
assert.equal(pagedUsage.remaining_bytes,5*GIB-66);
console.log("PASS ARCH-LB09 usage accounting follows paginated R2 listing for the full private namespace");

console.log("\nARCH_LB09_GLOBAL_BUDGET_PASS");
