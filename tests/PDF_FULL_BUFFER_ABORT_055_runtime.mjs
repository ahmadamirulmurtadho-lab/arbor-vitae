import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const app=readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const start=app.indexOf('  async function requestLearningLibraryPdfBytes(');
const end=app.indexOf('  window.ACMS_APP_BRIDGE',start);
assert.ok(start>=0&&end>start);
let fetchCalls=0,bridgeCalls=0,aborted=false,started;
const fetchStarted=new Promise(resolve=>{started=resolve;});
const context=vm.createContext({AbortController,Promise,Object,Error,Uint8Array,String,Math,setTimeout,clearTimeout,
  LEARNING_LIBRARY_FULL_FETCH_TIMEOUT_MS:60000,LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES:100*1024*1024,
  requestLearningLibraryContentInfo:()=>assert.fail('known eligible size must be reused'),
  requestLearningLibraryDocument:async(_id,load)=>{bridgeCalls++;return load({url:'/fixture.pdf',httpHeaders:{}});},
  readLearningLibraryPdfBytesBounded:()=>assert.fail('aborted request must not reach PDF parsing'),
  fetch:async(_url,{signal})=>{fetchCalls++;started();return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(Object.assign(Error('aborted'),{name:'AbortError'}));},{once:true}));}
});
vm.runInContext(app.slice(start,end),context);
const controller=new AbortController();
const opening=context.requestLearningLibraryPdfBytes('fixture',{contentInfo:{totalBytes:1024,fullBufferAllowed:true},signal:controller.signal});
await fetchStarted;
controller.abort();
await assert.rejects(opening,error=>error.code==='LIBRARY_LOAD_CANCELLED');
assert.equal(aborted,true);
assert.equal(fetchCalls,1);
const stopped=new AbortController();stopped.abort();
await assert.rejects(context.requestLearningLibraryPdfBytes('fixture',{signal:stopped.signal}),error=>error.code==='LIBRARY_LOAD_CANCELLED');
assert.equal(fetchCalls,1);
assert.equal(bridgeCalls,1);
console.log('PASS full-buffer bridge aborts fetch and rejects pre-cancelled recovery before session/document lookup');
