import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source=fs.readFileSync("public/assets/arbor-library-offline.js","utf8");
const app=fs.readFileSync("public/assets/app.js","utf8");
const reader=fs.readFileSync("public/assets/arbor-document-reader.js","utf8");
const html=fs.readFileSync("public/index.html","utf8");

const MIB=1024*1024;
const userId="00000000-0000-4000-8000-000000000101";
let activeOwner=userId;
const bookId="11111111-1111-4111-8111-111111111111";

class MemoryStorage{
  constructor(){this.map=new Map();}
  getItem(key){return this.map.has(key)?this.map.get(key):null;}
  setItem(key,value){this.map.set(String(key),String(value));}
  removeItem(key){this.map.delete(String(key));}
}
class FakeWritable{
  constructor(entry,{keepExistingData=false}={}){
    this.entry=entry;
    this.buffer=keepExistingData?entry.bytes.slice():new Uint8Array();
  }
  ensure(size){
    if(this.buffer.length>=size)return;
    const next=new Uint8Array(size);next.set(this.buffer);this.buffer=next;
  }
  async write(op){
    assert.equal(op.type,"write");
    const bytes=op.data instanceof Uint8Array?op.data:new Uint8Array(op.data);
    this.ensure(op.position+bytes.length);
    this.buffer.set(bytes,op.position);
  }
  async truncate(size){
    const next=new Uint8Array(size);next.set(this.buffer.subarray(0,size));this.buffer=next;
  }
  async close(){this.entry.bytes=this.buffer.slice();}
}
class FakeFileHandle{
  constructor(entry){this.entry=entry;}
  async createWritable(options={}){return new FakeWritable(this.entry,options);}
  async getFile(){
    const snapshot=this.entry.bytes.slice();
    return {
      size:snapshot.length,
      slice:(start=0,end=snapshot.length)=>new Blob([snapshot.subarray(start,end)])
    };
  }
}
class FakeDir{
  constructor(){this.dirs=new Map();this.files=new Map();}
  async getDirectoryHandle(name,{create=false}={}){
    if(!this.dirs.has(name)){if(!create)throw Object.assign(Error("missing"),{name:"NotFoundError"});this.dirs.set(name,new FakeDir());}
    return this.dirs.get(name);
  }
  async getFileHandle(name,{create=false}={}){
    if(!this.files.has(name)){if(!create)throw Object.assign(Error("missing"),{name:"NotFoundError"});this.files.set(name,{bytes:new Uint8Array()});}
    return new FakeFileHandle(this.files.get(name));
  }
  async removeEntry(name){
    if(!this.files.delete(name))throw Object.assign(Error("missing"),{name:"NotFoundError"});
  }
}

const root=new FakeDir(),localStorage=new MemoryStorage();
let rangeCalls=[],mode="normal",secondStartedResolve=null;
let secondStarted=new Promise(resolve=>{secondStartedResolve=resolve;});
const bridge={
  getCurrentUser:()=>({id:activeOwner}),
  requestLearningLibraryOfflineRange:async(_bookId,{start,end,signal})=>{
    rangeCalls.push([start,end]);
    if(mode==="pause-second"&&start===2*MIB){
      secondStartedResolve?.();
      return new Promise((resolve,reject)=>{
        const abort=()=>reject(Object.assign(Error("aborted"),{name:"AbortError"}));
        if(signal?.aborted)return abort();
        signal?.addEventListener?.("abort",abort,{once:true});
      });
    }
    const bytes=new Uint8Array(end-start+1);
    if(start===0)bytes.set([37,80,68,70,45],0);
    if(end===3*MIB-1)bytes.set(new TextEncoder().encode('%%EOF\n'),bytes.length-6);
    return {bytes,totalBytes:3*MIB};
  }
};
class FakeTransport{
  constructor(length,initialData){this.length=length;this.initialData=initialData;this.ready=false;this.ranges=[];}
  transportReady(){this.ready=true;}
  onDataRange(begin,data){this.ranges.push([begin,data]);}
}
let documentArgs=null;
const pdfjsModule={
  PDFDataRangeTransport:FakeTransport,
  getDocument:args=>{
    documentArgs=args;
    return {promise:Promise.resolve({destroy:async()=>{}})};
  }
};
const windowObject={
  ACMS_APP_BRIDGE:bridge,
  FileSystemFileHandle:function(){},
  FileSystemWritableFileStream:function(){},
  dispatchEvent:()=>{}
};
const context={
  window:windowObject,
  navigator:{storage:{
    getDirectory:async()=>root,
    persisted:async()=>true,
    persist:async()=>true,
    estimate:async()=>({quota:2*1024*MIB,usage:0})
  }},
  localStorage,
  CustomEvent:class{constructor(type,{detail}={}){this.type=type;this.detail=detail;}},
  Blob,Uint8Array,ArrayBuffer,TextEncoder,TextDecoder,AbortController,Math,Number,String,Boolean,Object,JSON,Map,Set,Promise,Error,Date,
  setTimeout,clearTimeout,console
};
vm.runInNewContext(source,context,{filename:"arbor-library-offline.js"});
const offline=windowObject.ArborLibraryOffline;

assert.equal(offline.version,"arbor-library-offline-001");
assert.equal(offline.chunkBytes,2*MIB);
assert.equal(offline.supported(),true);
console.log("PASS offline store exposes 2 MiB OPFS contract");

mode="pause-second";rangeCalls=[];secondStarted=new Promise(resolve=>{secondStartedResolve=resolve;});
const first=offline.start(bookId,{totalBytes:3*MIB});
await secondStarted;
await offline.pause(bookId);
await first;
let state=await offline.getStatus(bookId);
assert.equal(state.state,"paused");
assert.equal(state.downloadedBytes,2*MIB);
assert.deepEqual(rangeCalls[0],[0,2*MIB-1]);
assert.deepEqual(rangeCalls[1],[2*MIB,3*MIB-1]);
console.log("PASS interrupted download commits first 2 MiB and pauses without restart");

mode="normal";rangeCalls=[];
state=await offline.start(bookId,{totalBytes:3*MIB});
assert.equal(state.completed,true);
assert.equal(state.downloadedBytes,3*MIB);
assert.deepEqual(rangeCalls,[[2*MIB,3*MIB-1]]);
console.log("PASS resume starts from last durable chunk and completes only remaining 1 MiB");

const opened=await offline.openDocument(bookId,pdfjsModule);
assert.ok(opened);
assert.equal(opened.totalBytes,3*MIB);
assert.equal(documentArgs.range.length,3*MIB);
assert.equal(documentArgs.range.initialData.length,65536);
assert.equal(documentArgs.range.ready,true);
documentArgs.range.requestDataRange(1024,2048);
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(documentArgs.range.ranges.length,1);
assert.equal(documentArgs.range.ranges[0][0],1024);
assert.equal(documentArgs.range.ranges[0][1].length,1024);
console.log("PASS completed OPFS copy reopens through PDF.js local range transport without full-file RAM load");

await offline.remove(bookId);
state=await offline.getStatus(bookId);
assert.equal(state.state,"none");
assert.equal(state.completed,false);
console.log("PASS user removal deletes internal offline copy and manifest");

const nativeRange=bridge.requestLearningLibraryOfflineRange;
let attempts=0;
bridge.requestLearningLibraryOfflineRange=async(...args)=>{attempts++;if(attempts===1)throw Object.assign(Error('Temporary failure'),{status:503});return nativeRange(...args);};
state=await offline.start(bookId,{totalBytes:3*MIB});assert.equal(state.completed,true);assert.equal(attempts,3);
await offline.remove(bookId);
attempts=0;bridge.requestLearningLibraryOfflineRange=async()=>{attempts++;throw Object.assign(Error('Denied'),{status:403});};
await offline.start(bookId,{totalBytes:3*MIB}).catch(()=>{});assert.equal(attempts,1);await offline.remove(bookId);
attempts=0;bridge.requestLearningLibraryOfflineRange=async()=>{attempts++;throw Object.assign(Error('Invalid range'),{status:502,code:'OFFLINE_RANGE_INVALID'});};
await offline.start(bookId,{totalBytes:3*MIB}).catch(()=>{});assert.equal(attempts,1);await offline.remove(bookId);
bridge.requestLearningLibraryOfflineRange=nativeRange;
console.log('PASS 061 transient ranges retry at the same offset; access denial and invalid bytes are never retried');

attempts=0;bridge.requestLearningLibraryOfflineRange=async(...args)=>{attempts++;if(attempts===1)return nativeRange(...args);setTimeout(()=>{activeOwner='00000000-0000-4000-8000-000000000202';},0);throw Object.assign(Error('Temporary failure'),{status:503});};
await offline.start(bookId,{totalBytes:3*MIB});assert.equal(attempts,2,'an account change during backoff must not make another request');assert.equal((await offline.getStatus(bookId)).state,'none','the next account cannot see the previous partial copy');
activeOwner=userId;state=await offline.getStatus(bookId);assert.equal(state.state,'paused');assert.equal(state.downloadedBytes,2*MIB);await offline.remove(bookId);
attempts=0;bridge.requestLearningLibraryOfflineRange=async(...args)=>{attempts++;if(attempts===1)return nativeRange(...args);setTimeout(()=>void offline.pause(bookId),0);throw Object.assign(Error('Temporary failure'),{status:503});};
state=await offline.start(bookId,{totalBytes:3*MIB});assert.equal(state.state,'paused');assert.equal(state.downloadedBytes,2*MIB);assert.equal(attempts,2,'pause during backoff must stop the next request');await offline.remove(bookId);
bridge.requestLearningLibraryOfflineRange=nativeRange;
console.log('PASS 061 retry backoff does not dispatch after account changes or pause');

assert.match(app,/async function requestLearningLibraryOfflineRange/);
assert.match(app,/Range:\`bytes=\$\{first\}-\$\{last\}\`/);
assert.match(app,/requestLearningLibraryOfflineRange,/);
assert.match(reader,/sourceMode="library-offline"/);
assert.match(reader,/Simpan Offline/);
assert.match(reader,/Lanjutkan/);
assert.match(reader,/Hapus Offline/);
assert.doesNotMatch(reader,/sourceMode==="library-pdfjs"&&pdfDoc\)\{[\s\S]{0,260}getData\(\)/);
assert.match(html,/arbor-library-offline\.js\?v=stabilization-060/);
assert.match(html,/learningDocumentOfflineCancel/);
assert.match(html,/learningDocumentOfflineProgress/);
console.log("PASS Reader integration uses internal offline storage instead of library getData download");

console.log("\nENCEPHALON_OFFLINE_BOOKS_001_PASS");
