import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {cleanReaderDiscussion,readerDiscussionInstruction} from '../worker/reader-discussion.js';
const A='10000000-0000-4000-8000-000000000001',B='20000000-0000-4000-8000-000000000002';
const source=await readFile('public/assets/app.js','utf8');
function auth(){
 const state={user:{id:A},session:{user:{id:A},access_token:'fixture',refresh_token:'fixture-refresh',expires_at:1}},saved=[];
 const context={state,authSessionEpoch:0,navigator:{onLine:true},saveSession:s=>saved.push(s),window:{dispatchEvent:()=>{}},CustomEvent:class{}};
 vm.runInNewContext(source.slice(source.indexOf('  class AcmsHybridDataClient'),source.indexOf('  let memorySession'))+';globalThis.Client=AcmsHybridDataClient;',context);
 return {state,context,saved,client:new context.Client('https://auth.fixture','fixture','https://data.fixture')};
}
test('062 offline refresh never contacts Auth, transient focus storms back off, and reconnect may refresh without replacing the session',async()=>{
 const {client,state,context,saved}=auth();let calls=0;
 client.refreshSession=async()=>{calls++;throw new TypeError('Network unavailable');};context.navigator.onLine=false;
 await assert.rejects(client.ensureFreshSession(),e=>e.code==='ACMS_AUTH_OFFLINE');assert.equal(calls,0);assert.equal(state.user.id,A);
 context.navigator.onLine=true;for(let i=0;i<5;i++)await assert.rejects(client.ensureFreshSession());assert.equal(calls,1);assert.equal(saved.length,0);assert.equal(state.session.refresh_token,'fixture-refresh');
 client.refreshBackoff=null;client.refreshSession=async()=>{calls++;return {...state.session,expires_at:9999999999,refresh_token:'rotated'};};await client.ensureFreshSession();assert.equal(calls,2);assert.equal(saved.length,1);await client.ensureFreshSession();assert.equal(calls,2);
});
test('062 expired/revoked sessions are not granted a new expiry, and a late rejection cannot target a new owner',async()=>{
 const {client,state,context,saved}=auth();client.refreshSession=async()=>{throw Object.assign(Error('Rejected'),{status:401});};await assert.rejects(client.ensureFreshSession(),e=>e.status===401);assert.equal(client.refreshBackoff,undefined);assert.equal(saved.length,0);
 let reject;client.refreshSession=()=>new Promise((_ok,no)=>reject=no);const old=client.forceRefreshSession();state.user={id:B};state.session={user:{id:B},refresh_token:'B'};context.authSessionEpoch++;reject(Object.assign(Error('A rejected'),{status:401}));await assert.rejects(old,e=>e.code==='ACMS_AUTH_SESSION_CHANGED');assert.equal(state.user.id,B);
});
test('062 active owner retains only its already verified workspace on a transient outage; explicit denials do not use that fallback',async()=>{
 const start=source.indexOf('  async function enforceAccessGate()'),end=source.indexOf('\n  async function refreshPaymentGateAccess',start);
 let calls=0,gated=0;const state={user:{id:A},access:{allowed:true},session:{user:{id:A}}};
 const context={state,authSessionEpoch:0,navigator:{onLine:false},el:id=>['learningWorkspaceView'].includes(id)?{hidden:false,classList:{contains:()=>false}}:null,window:{},reportError:()=>{},showPaymentGate:()=>gated++,clearPaymentAccessRefreshTimer:()=>{},fetchAccessStatus:async()=>{calls++;throw Object.assign(Error('Unavailable'),{status:503});},isExplicitSessionRejection:e=>[401,403].includes(e.status),accessRequestIsTransient:e=>e.status===503,safeErrorText:()=>''};
 vm.runInNewContext(source.slice(start,end)+';globalThis.gate=enforceAccessGate;',context);
 assert.equal((await context.gate()).offline,true);assert.equal(calls,0);assert.equal(gated,0);
 context.navigator.onLine=true;assert.equal((await context.gate()).offline,true);assert.equal(calls,1);assert.equal(gated,0);
 context.fetchAccessStatus=async()=>{throw Object.assign(Error('Rejected'),{status:401});};assert.equal((await context.gate()).allowed,false);assert.equal(gated,1);
});
test('062 visible page context remains bounded and scoped, strips source links and cites only provided pages',()=>{
 const value=cleanReaderDiscussion({kind:'lesson',id:A,page:2,block_id:'block-a',subject_id:'subject-a',excerpt:'Hidden whole-page content',visible_pages:[{page:2,excerpt:'VISIBLE https://drive.google.com/private',highlights:'MARK'},{page:3,excerpt:'x'.repeat(20000),highlights:'y'.repeat(9000)},{page:4,excerpt:'more'},{page:5,excerpt:'ignore'}]});
 assert.equal(value.visible_pages.length,3);assert.ok(value.visible_pages.reduce((n,p)=>n+p.excerpt.length,0)<=8000);assert.ok(value.visible_pages.reduce((n,p)=>n+p.highlights.length,0)<=3000);assert.equal(JSON.stringify(value).includes('drive.google.com'),false);assert.equal(JSON.stringify(value).includes('Hidden whole-page'),false);assert.match(readerDiscussionInstruction(value),/di luar layar/);assert.equal(value.scope,'visible_viewport');
 assert.equal(cleanReaderDiscussion({...value,visible_pages:[]}).scanned,true);assert.equal(cleanReaderDiscussion({...value,subject_id:'../other'}),null);
});

test('062 an explicitly attached viewport image cannot land on a different book/page after provider processing',async()=>{
 const media=await readFile('public/assets/companion-ephemeral-media.js','utf8'),start=media.indexOf('  async function attachReaderPage('),end=media.indexOf('  window.ACMSCompanionEphemeralMedia=',start);
 let current={kind:'library',id:A,page:1,viewport_key:'top'},complete,calls=0;
 const context={window:{ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:A}),getSessionGeneration:()=>1},ArborSurface:{getCompanionContext:()=>({allowed:true})},ACMSCompanionConsent:{getState:()=>({allowed:true})},ArborDocumentReader:{getDiscussionContext:()=>current}},rawMediaRequest:async()=>{calls++;return new Promise(resolve=>complete=resolve);},contexts:{},normalizeContext:()=>({ready:true}),renderPending:()=>{},setStatus:()=>{}};
 const helper=media.slice(media.indexOf('  function sameReaderViewport('),media.indexOf('  function peekContext('));
 vm.runInNewContext(helper+media.slice(start,end)+';globalThis.attach=attachReaderPage;',context);
 const file={type:'image/jpeg',size:100,name:'viewport.jpg'},pending=context.attach('fifi',file,current);assert.equal(calls,1);current={...current,viewport_key:'bottom'};complete({});await assert.rejects(pending,/halaman berubah/);assert.equal(context.contexts.fifi,undefined);
 const accepted=context.attach('fifi',file,current);complete({});await accepted;assert.equal(context.contexts.fifi.ready,true);
 const peek=media.slice(media.indexOf('  function peekContext('),media.indexOf('  async function deleteRemote('));context.isExpired=()=>false;vm.runInNewContext(peek+';globalThis.peek=peekContext;',context);assert.equal(context.peek('fifi').reader_source,undefined);current={...current,page:2};assert.equal(context.peek('fifi'),null);
});

test('062 an offline catalog uses only its current owner and late responses cannot repopulate it after an account switch',async()=>{
 const state={user:{id:A},libraryBooks:[]},context={state,authSessionEpoch:0,navigator:{onLine:true},renderEncephalonLibraryShell:()=>{},syncEncephalonAdminPanel:()=>{},window:{},reportError:()=>{},isExplicitSessionRejection:e=>e.status===401,accessRequestIsTransient:e=>e.status===503};let reads=0;
 context.accessControlRequest=async()=>{reads++;return {books:[{id:'saved-a'}]};};
 const start=source.indexOf('  let libraryLoadSerial=0'),end=source.indexOf('  async function openEncephalonBook(',start);
 vm.runInNewContext(source.slice(start,end)+';globalThis.load=loadEncephalonBooks;',context);
 await context.load();context.navigator.onLine=false;assert.equal(await context.load('saved-a'),true);assert.equal(reads,1);
 context.navigator.onLine=true;context.accessControlRequest=async()=>{throw Object.assign(Error('Network'),{status:503});};assert.equal(await context.load('saved-a'),true);
 let resolve;context.accessControlRequest=()=>new Promise(done=>resolve=done);const pending=context.load();state.user={id:B};context.authSessionEpoch++;state.libraryBooks=null;resolve({books:[{id:'late-private-a'}]});assert.equal(await pending,false);assert.equal(state.libraryBooks,null);
 context.navigator.onLine=false;context.accessControlRequest=async()=>{throw Object.assign(Error('Rejected'),{status:401});};await context.load();assert.equal(state.libraryBooks.length,0);
});
