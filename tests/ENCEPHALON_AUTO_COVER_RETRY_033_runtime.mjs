import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
let now=1000000,activity,requests=0,writes=0,fail=true,pauseDuringRender=false,renderCalls=0;
const storage=new Map(),events=[];
const context={console,Date:class extends Date{static now(){return now;}},setTimeout:()=>1,clearTimeout(){},sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},document:{hidden:false},FormData:class{append(){}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},window:{addEventListener:(name,fn)=>{if(name==='arbor-document-reader-activity')activity=fn;},dispatchEvent:event=>events.push(event)},__render:async()=>{renderCalls++;if(pauseDuringRender)activity({detail:{active:true}});if(fail)throw Error('network');return {blob:'fixture',width:600,height:900,bytes:1000,rangeCount:2,rangeBytes:1024,uniqueRangeBytes:1024,totalBytes:100000};}};
vm.createContext(context);
let source=fs.readFileSync(new URL('../public/assets/arbor-library-auto-cover.js',import.meta.url),'utf8');
source=source.replace('await renderFirstPage(book.id,current.contentInfo,current.range,activityToken)','await __render()').replace('window.ArborLibraryAutoCover=','window.__coverQA={drain,attempts:()=>attempts,addedUniqueBytes,insertInterval};window.ArborLibraryAutoCover=');
vm.runInContext(source,context);
const api=context.window.ArborLibraryAutoCover,qa=context.window.__coverQA;
const book={id:'own',can_edit:true,needs_auto_cover:true,updated_at:'1'};
const contentInfo=async()=>({totalBytes:100000});
const range=async()=>({bytes:new Uint8Array(1),totalBytes:100000});
const request=async(_url,options)=>{requests++;if(options){writes++;return {};}return {actionable:true,expected_updated_at:'1',cover_version:0,source_revision:'opaque'};};
const update=(books=[book],overrides={})=>api.update({userId:'fixture',books,request,contentInfo,range,...overrides});
let passed=0;const check=(actual,expected)=>{assert.equal(actual,expected);passed++;};
const intervals=[];check(qa.addedUniqueBytes(intervals,0,100),100);qa.insertInterval(intervals,0,100);check(qa.addedUniqueBytes(intervals,50,150),50);qa.insertInterval(intervals,50,150);check(qa.addedUniqueBytes(intervals,25,125),0);check(intervals.length,1);check(intervals[0][0],0);check(intervals[0][1],150);assert.match(source,/wireBytes\+expected>MAX_RANGE_BYTES/);passed++;assert.match(source,/PDFDataRangeTransport\(totalBytes,initialData,true\)/);passed++;assert.doesNotMatch(source,/transport\.transportReady\(\)/);passed++;assert.match(source,/const STALL_TIMEOUT_MS=135000/);passed++;assert.match(source,/const HARD_TIMEOUT_MS=10\*60\*1000/);passed++;assert.match(source,/timeoutMs:STALL_TIMEOUT_MS\+5000/);passed++;

update();
for(let i=0;i<3;i++){await qa.drain();now+=30000;}
check(qa.attempts().own.count,3);
const exhausted=requests;await qa.drain();check(requests,exhausted);
now+=6*60*60*1000;fail=false;await qa.drain();check(writes,1);check(qa.attempts().own.done,true);await qa.drain();check(writes,1);

update([{...book,updated_at:'2'}]);pauseDuringRender=true;await qa.drain();check(writes,1);check(qa.attempts().own,undefined);pauseDuringRender=false;activity({detail:{active:false}});await qa.drain();check(writes,2);

update([{...book,updated_at:'3'}]);fail=true;for(let i=0;i<3;i++){await qa.drain();now+=30000;}check(qa.attempts().own.count,3);const afterSecondExhaustion=requests;now+=60*60*1000;await qa.drain();check(requests,afterSecondExhaustion);now+=5*60*60*1000;fail=false;await qa.drain();check(writes,3);

api.update({userId:'fixture',books:[{...book,updated_at:'4'}],contentInfo,range,request:async()=>{throw {status:403};}});await qa.drain();check(qa.attempts().own.done,true);

const beforeManual=renderCalls;api.update({userId:'fixture',books:[{...book,updated_at:'5'}],contentInfo,range,request:async()=>({actionable:false})});await qa.drain();check(renderCalls,beforeManual);check(qa.attempts().own.done,true);

fail=false;const adminBook={...book,id:'admin-only',can_edit:false,updated_at:'6'};api.update({userId:'fixture-admin',admin:true,books:[adminBook],contentInfo,range,request});await qa.drain();check(writes,4);

const guarded=requests;api.update({userId:'fixture-user',admin:false,books:[{...book,id:'other',can_edit:false,updated_at:'7'}],contentInfo,range,request});await qa.drain();check(requests,guarded);

api.update({userId:'fixture-session',books:[{...book,id:'session',updated_at:'8'}],contentInfo,range,request});api.update({userId:'',books:[]});await qa.drain();check(qa.attempts().session,undefined);

console.log(JSON.stringify({passed,failed:0,scope:'Deterministic retry/priority/permission/manual-cover/session-change harness; renderer stub, real PDF range rendering browser suite separate.'}));
