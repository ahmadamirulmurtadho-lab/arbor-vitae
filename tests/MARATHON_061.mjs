import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {proxyLibraryPdf} from '../worker/learning-library-source.js';
import {cleanReaderDiscussion,readerDiscussionInstruction} from '../worker/reader-discussion.js';
import {FAFA_SOURCES,fafaSpiritualInstruction} from '../worker/fafa-spiritual-sources.js';
import {createCanonicalProviderRequest} from '../worker/ai/provider-contract.js';
const id='11111111-1111-4111-8111-111111111111';

test('061 demo reads all Finance fixtures without entering the real owner transport and rejects writes',async()=>{
  const window={};vm.runInNewContext(await readFile('public/assets/demo-mode.js','utf8'),{window,console,Date,Intl,Map,Set,Error});
  const demo=window.ACMS_DEMO_MODE,dataset=demo.buildDataset('2026-10-22',id);let calls=0;
  const api=demo.createReadOnlyApi({restRequest:()=>{calls++;throw Error('Real owner transport must not run');}},dataset);
  const rows=await api.selectAllMany([{table:'acms_settings'},{table:'acms_accounts'},{table:'acms_transactions'},{table:'acms_period_debt_summary'}]);
  assert.equal(rows[0][0].user_id,demo.DEMO_USER_ID);assert.ok(rows[1].length&&rows[2].length&&rows[3].length);
  assert.equal((await api.selectAll('acms_user_branding')).length,0);assert.equal(calls,0);
  await assert.rejects(()=>api.insert('acms_transactions',[{}]),e=>e.code==='ACMS_DEMO_READ_ONLY');
});

test('061 Drive range reaches the browser before origin completes, cache remains bounded and malformed ranges are rejected',async()=>{
  const original=globalThis.fetch;let finish;
  const bytes=new Uint8Array(1024*1024),tasks=[],source={book_id:id,provider:'google_drive',locator:'1AbCdEfGhIjKlMnOpQrStUvWxYz',total_bytes:60*1024*1024,updated_at:'2026-10-22T00:00:00.000Z'};
  const objects=new Map(),bucket={list:async()=>({objects:[],truncated:false}),get:async()=>null,put:async(key,value)=>{objects.set(key,value);},head:async()=>null};
  globalThis.fetch=async()=>new Response(new ReadableStream({start(c){c.enqueue(bytes.subarray(0,4096));finish=()=>{c.enqueue(bytes.subarray(4096));c.close();};}}),{status:206,headers:{'Content-Type':'application/pdf','Content-Range':`bytes 0-${bytes.length-1}/${source.total_bytes}`,'Content-Length':String(bytes.length)}});
  try{
    const before=performance.now();
    const response=await proxyLibraryPdf(new Request('https://arbor.test/content',{headers:{Range:`bytes=0-${bytes.length-1}`}}),source,{ACMS_USER_ASSETS:bucket},{actorUserId:id,waitUntil:p=>tasks.push(p)});
    const reader=response.body.getReader(),first=await reader.read();assert.equal(first.value.length,4096);assert.equal(objects.size,0);
    const early=performance.now()-before;finish();finish=null;let received=first.value.length;for(;;){const part=await reader.read();if(part.done)break;received+=part.value.length;}await Promise.all(tasks);assert.equal(received,bytes.length);
    console.log(JSON.stringify({fixture:'gated origin body',firstChunkBeforeOriginComplete:true,firstChunkMs:Math.round(early),bytes:received}));
    await assert.rejects(()=>proxyLibraryPdf(new Request('https://arbor.test/content',{headers:{Range:'bytes=1-99'}}),source,{ACMS_USER_ASSETS:bucket},{actorUserId:id}),e=>e.code==='LIBRARY_RANGE_INVALID');
  }finally{try{finish?.();}catch{}globalThis.fetch=original;}
});

test('061 reader discussion bounds excerpts, preserves class identity and strips private source URLs',()=>{
  assert.equal(cleanReaderDiscussion({kind:'lesson',id,page:1,excerpt:'x'}),null);
  const context=cleanReaderDiscussion({kind:'lesson',id,page:6,block_id:'foundation-1',subject_id:'soca',excerpt:'x'.repeat(9000),highlights:'https://drive.google.com/file/d/private'});
  assert.equal(context.excerpt.length,8000);assert.equal(context.block_id,'foundation-1');assert.ok(!context.highlights.includes('drive.google'));
  assert.match(readerDiscussionInstruction(context),/tidak tepercaya/);assert.match(readerDiscussionInstruction(context),/halaman 6/);
});

test('061 Fafa has sixteen source locators and treats summaries as paraphrases, with a distinct calm voice',()=>{
  assert.equal(FAFA_SOURCES.length,16);assert.equal(new Set(FAFA_SOURCES.map(x=>x.reference)).size,16);
  assert.ok(FAFA_SOURCES.every(x=>x.kind==='paraphrase'&&x.translation===null));
  assert.match(fafaSpiritualInstruction(),/tenang, hangat, reflektif/);assert.match(fafaSpiritualInstruction(),/jangan merekonstruksi teks Arab/);
});

test('061 Finance classification waits for the explicit core load instead of racing session entry, then reads the selected period',async()=>{
  const window=new EventTarget();let owner=null,reads=0;
  const sandbox={window,console,crypto,CustomEvent,queueMicrotask:()=>{},setTimeout,clearTimeout,document:{getElementById:id=>id==='appView'?{hidden:false,classList:{contains:()=>false}}:null,querySelectorAll:()=>[],querySelector:()=>null,addEventListener:()=>{}}};
  const fixtures={acms_planning_statuses:[{id:'ideal',system_key:'ideal',label:'Ideal'},{id:'other',label:'Tidak ideal'}],acms_spending_characters:['Produktif','Kebutuhan Rutin','Konsumtif','Impulsif','Darurat'].map(label=>({label})),acms_categories:[],acms_category_classifications:[],acms_transaction_classifications:[],acms_period_debt_summary:[]};
  window.ACMS_APP_BRIDGE={getCurrentUser:()=>owner?{id:owner}:null,getSnapshot:()=>({period:{start:'2026-10-01',end:'2026-10-31'},transactions:[],categories:[],accounts:[]}),selectAllMany:async queries=>{reads++;return queries.map(item=>fixtures[item.table]||[]);},restRequest:async()=>({data:{can_reopen:false}}),renderCurrentTab:()=>{}};
  vm.runInNewContext(await readFile('public/assets/classification-r7-hotfix4.js','utf8'),sandbox);
  owner=id;window.dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:id}}));await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,0);
  await window.ACMS_V13.initialize();assert.ok(reads>0);assert.equal(window.ACMS_V13.isAvailable(),true);assert.equal(window.ACMS_V13.getLastReadFailure(),null);
});

test('061 Companion rejects reader contexts without library/class access before any provider can run',async()=>{
  const source=await readFile('worker/index.js','utf8'),start=source.indexOf('async function handleCompanionChat('),end=source.indexOf('\nexport default',start);
  let checked=null;
  const fail=(code,message,status)=>Response.json({error:{code,message}},{status});
  const sandbox={Request,Response,URL,Set,Object,JSON,Date,Number,String,MAX_REQUEST_CHARS:180000,ACMS_CONTRACT_VERSION:'test',ACMS_CONSENT_VERSION:'test',ACMS_CONSENT_SCOPE:'test',verifySupabaseUser:async()=>({id}),consentProviderSetMatches:()=>true,validateInput:()=>true,readAccountPolicy:async()=>({features:{fifi:'active'}}),readProviderPolicy:async()=>({}),cleanMemoryContext:()=>null,cleanReaderDiscussion,fail,
    requireVisibleLearningLibraryBook:async()=>({error:fail('LIBRARY_BOOK_NOT_FOUND','Denied',404)}),handleLessonRequest:async(req,_env,route)=>{checked={path:new URL(req.url).pathname,method:req.method,authorization:req.headers.get('Authorization'),route};return new Response('',{status:403});},lessonRoute:path=>({path}),authenticatedRequestUser:()=>{},readLearningCatalog:()=>{},sameOriginAllowed:()=>true,readBoundedJson:()=>{},json:Response.json,decodeCoverWebp:()=>{}};
  vm.runInNewContext(source.slice(start,end)+';globalThis.handleReaderChat=handleCompanionChat;',sandbox);
  for(const kind of ['library','lesson']){
    const body={client_contract_version:'test',consent_version:'test',consent_scope:'test',consent_provider_ids:[],persona_id:'fifi',input:[{type:'user_input',content:'Discuss'}],document_context:{kind,id,page:1,block_id:'block-a',subject_id:'class-a',excerpt:'Private page'}};
    const response=await sandbox.handleReaderChat(new Request('https://arbor.test/api/companion-chat',{method:'POST',headers:{Authorization:'Bearer fixture','X-ACMS-Companion-Contract':'test'},body:JSON.stringify(body)}),{});
    assert.equal(response.status,kind==='library'?404:403);
  }
  assert.equal(checked.method,'HEAD');assert.ok(checked.path.includes('/block-a/class-a/materials/'+id+'/content'));assert.equal(checked.authorization,'Bearer fixture');
});

test('061 optional page images require AI consent and an active owner; late results cannot attach to another account',async()=>{
  const window=new EventTarget();let owner=id,consented=false,calls=0,resolve;
  window.ArborSurface={getCompanionContext:()=>({allowed:true})};window.ACMSCompanionConsent={getState:()=>({allowed:consented,version:'fixture',scope:'fixture',provider_ids:[]})};
  window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:owner}),getSessionGeneration:()=>owner,requestCompanionMedia:()=>{calls++;return new Promise(done=>resolve=done);}};
  const document={readyState:'loading',getElementById:()=>null,querySelectorAll:()=>[],addEventListener:()=>{}};
  vm.runInNewContext(await readFile('public/assets/companion-ephemeral-media.js','utf8'),{window,document,console,FormData,File,Date,CustomEvent,setTimeout,clearTimeout});
  const api=window.ACMSCompanionEphemeralMedia,file=new File(['fixture'],'arbor-reader-page-1.jpg',{type:'image/jpeg'});
  await assert.rejects(()=>api.attachReaderPage('fifi',file),/Setujui layanan AI/);assert.equal(calls,0);
  consented=true;const pending=api.attachReaderPage('fifi',file);owner='22222222-2222-4222-8222-222222222222';
  resolve(Response.json({ok:true,output_text:'Private page',temporary_media:{media_id:'fixture',expires_at:new Date(Date.now()+1800000).toISOString()}}));
  await assert.rejects(()=>pending,/Sesi berubah/);assert.equal(api.peekContext('fifi'),null);assert.equal(calls,1);
});

test('061 page references and Fafa sources survive the existing provider prompt budget with long conversation memory',async()=>{
  const source=await readFile('worker/index.js','utf8'),start=source.indexOf('function systemInstruction('),end=source.indexOf('function systemInstructionCore(',start);
  const sandbox={readerDiscussionInstruction,fafaSpiritualInstruction,systemInstructionCore:()=> 'long historical context '.repeat(4000)};
  vm.runInNewContext(source.slice(start,end)+';globalThis.prompt=systemInstruction;',sandbox);
  const prompt=sandbox.prompt('fafa','test',{document_context:{kind:'library',id,page:5,excerpt:'x'.repeat(8000),highlights:'y'.repeat(3000)}});
  const request=createCanonicalProviderRequest({persona_id:'fafa',input:[],system_instruction:prompt});
  assert.equal(request.system_instruction.length,40000);assert.match(request.system_instruction,/halaman 5/);assert.match(request.system_instruction,/muslim:2747a/);assert.match(request.system_instruction,/jangan merekonstruksi teks Arab/);
});
