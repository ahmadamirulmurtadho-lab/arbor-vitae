import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {runInNewContext,constants} from 'node:vm';
import {execFileSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import {webcrypto} from 'node:crypto';
import {encode} from 'fast-png';
import {curationDecision,curationPolicy,contextLossMessage} from '../worker/connector/curation.js';
import {lessonFixture} from './helpers/lesson-fixture.mjs';
import {fixture,grant,USER_A,USER_B,jwt} from './AI_CONNECTOR_001_helpers.mjs';
import {handleConnector} from '../worker/connector/index.js';
import {registry,permits} from '../worker/connector/registry.js';
import {executeProductivityOperation,productivityCapabilities} from '../public/assets/ai-connector-productivity-contract.js';
import {hash} from '../worker/connector/security.js';
import {store} from '../worker/connector/store.js';
import {memoryBucket} from './AI_CONNECTOR_014_storage.mjs';
import {repairLibraryCover} from '../worker/learning-library-cover-manager.js';
import {librarySourceRevision} from '../worker/learning-library-source.js';

test('Focus Notes retain the native encrypted-column contract and existing local key; missing keys never fall back to plaintext',async()=>{
 const source=await readFile('public/assets/privacy-vault.js','utf8'),raw=webcrypto.getRandomValues(new Uint8Array(32)),enc=new TextEncoder(),iv=webcrypto.getRandomValues(new Uint8Array(12)),key=await webcrypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
 const packed=await webcrypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('ACMS|VAULT-VERIFY|v1|'+USER_A)},key,enc.encode('ACMS-VAULT-OK:'+USER_A));
 const record={verification_iv:Buffer.from(iv).toString('base64'),verification_ciphertext:Buffer.from(packed).toString('base64')};
 let current=USER_A;const window={ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:current})}},sessionStorage={getItem:name=>name==='acms_owner_blind_dek_v1:'+USER_A?Buffer.from(raw).toString('base64'):null},localStorage={getItem:()=>null};
 runInNewContext(source,{window,sessionStorage,localStorage,indexedDB:{databases:async()=>[]},crypto:webcrypto,TextEncoder,TextDecoder,atob,btoa,Uint8Array});
 const vault=window.ACMS_PRIVACY;assert.equal(vault.requiresVault('acms_focus_notes'),true);
 await vault.unlock({rawRestRequest:async()=>({data:[record]})},{id:USER_A});assert.equal(vault.isUnlocked(),true);
 const prepared=await vault.prepareRequest('acms_focus_notes',{method:'POST',body:{title:'Private note fixture',content:'Encrypted readback fixture',user_id:USER_A}});
 assert.equal(prepared.body.title,'');assert.equal(prepared.body.content,'••••••');assert.ok(prepared.body.title_cipher.startsWith('v1.'));assert.ok(!JSON.stringify(prepared).includes('Encrypted readback fixture'));
 const decoded=await vault.processResponse('acms_focus_notes',prepared.body);assert.equal(decoded.title,'Private note fixture');assert.equal(decoded.content,'Encrypted readback fixture');
 current=USER_B;assert.equal(vault.isUnlocked(USER_B),false);await assert.rejects(()=>vault.prepareRequest('acms_focus_notes',{body:{content:'Other account'}}),error=>error.code==='LEGACY_KEY_UNAVAILABLE');
 vault.lock();await assert.rejects(()=>vault.prepareRequest('acms_focus_notes',{body:{content:'Must not leak'}}),error=>error.code==='LEGACY_KEY_UNAVAILABLE');
});

test('already-migrated Finance avoids an unnecessary historical Vault read; controlled baseline and after timings are recorded',async()=>{
 const baseline=execFileSync('git',['show','71d76de:public/assets/finance-sync.js'],{encoding:'utf8'}),patched=await readFile('public/assets/finance-sync.js','utf8');
 async function measure(source){
  let unlocks=0,requests=0;const window={ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:USER_A})},ACMS_PRIVACY:{unlock:async()=>{unlocks++;await new Promise(resolve=>setTimeout(resolve,60));}},addEventListener(){}};
  const document={addEventListener(){},getElementById:()=>null};
  runInNewContext(source,{window,document,indexedDB:{databases:async()=>[]},fetch:async()=>{requests++;await new Promise(resolve=>setTimeout(resolve,5));return Response.json({enabled:true});},AbortSignal,console,setTimeout,crypto:webcrypto},{filename:process.cwd()+'/public/assets/finance-sync.js',importModuleDynamically:constants.USE_MAIN_CONTEXT_DEFAULT_LOADER});
  const start=performance.now();await window.ACMS_FINANCE_SYNC.activate({withSessionRetry:fn=>fn({access_token:'fixture',user:{id:USER_A}})},{id:USER_A});return {milliseconds:Math.round((performance.now()-start)*100)/100,historical_vault_reads:unlocks,status_requests:requests};
 }
 const before=await measure(baseline),after=await measure(patched);assert.equal(before.historical_vault_reads,1);assert.equal(after.historical_vault_reads,0);assert.equal(after.status_requests,1);
 const report={scope:'controlled local activation fixture, not production Core Web Vitals',before,after};await writeFile(path.join(process.env.ARBOR_EVIDENCE_DIR||os.tmpdir(),'marathon057-finance-performance.json'),JSON.stringify(report,null,2)+'\n');console.log('Finance fixture performance:',JSON.stringify(report));
});

test('conversation-only curation covers 30 books in 3 sessions, uploads in 6 and stops safely on lost context or uncertain imports',()=>{
 const source=Array.from({length:30},(_,i)=>({source_file_id:'file-'+i,source_url:'https://drive.google.com/file/d/fixture_'+i+'/view',title:'Fixture '+i,duplicate_status:'NEW',upload_status:'PENDING'}));
 let curated=[];for(let i=0;i<3;i++){const next=curationDecision(source.slice(curated.length));assert.equal(next.items.length,10);curated.push(...next.items);}
 for(let i=0;i<6;i++){const next=curationDecision(curated,{phase:'upload'});assert.equal(next.items.length,5);assert.equal(next.repeat_full_curation,false);for(const item of next.items)item.upload_status='COMPLETE';}
 assert.equal(new Set(curated.map(item=>item.source_file_id)).size,30);assert.ok(curated.every(item=>item.upload_status==='COMPLETE'));
 assert.deepEqual(curationDecision([],{completeContext:false}),{action:'ASK_PERMISSION',message:contextLossMessage,options:['Ya, kurasi ulang','Tidak, batalkan']});
 assert.equal(curationDecision([],{completeContext:false,permission:false}).action,'STOP');assert.equal(curationDecision([],{completeContext:false,permission:true}).check_current_catalog,true);
 assert.equal(curationDecision([],{completeContext:false,permission:true,folderAvailable:false}).action,'ASK_FOLDER');
 assert.equal(curationDecision([{upload_status:'UNCERTAIN'}],{phase:'upload'}).action,'RECONCILE');
 assert.equal(curationDecision([{duplicate_status:'UNRESOLVED'}],{phase:'upload'}).action,'STOP');
 assert.equal(curationPolicy.backend_manifest_persistence,false);assert.equal(registry.get('arbor_import_library_batch').inputSchema.properties.files.maxItems,5);
});

test('HTML manual covers use canonical validated storage, retain the HTML and previous cover; users and PDF-page forgery are denied',async()=>{
 const f=lessonFixture();await f.agree();await f.agree('user');const draft=f.html('Interactive cover fixture'),saved=await f.call('/materials',draft),png=encode({width:120,height:180,channels:4,data:Uint8Array.from({length:120*180*4},(_,i)=>i%4===3?255:i%251)});
 const before=await f.call('/materials/'+draft.id+'/content'),body={expected_revision:saved.data.revision,fields:{},cover:{source:'manual_upload',content_type:'image/png',base64:Buffer.from(png).toString('base64')}};
 assert.equal((await f.call('/materials/'+draft.id+'/metadata',body,{role:'user'})).status,403);
 const applied=await f.call('/materials/'+draft.id+'/metadata',body);assert.equal(applied.status,200,JSON.stringify(applied.data));assert.equal(applied.data.material.cover_status,'COVER_READY');
 assert.deepEqual(new Uint8Array((await f.call('/materials/'+draft.id+'/content')).data),new Uint8Array(before.data));
 assert.deepEqual(new Uint8Array((await f.call('/materials/'+draft.id+'/cover')).data),new Uint8Array(png));
 const keys=[...f.bucket.records.keys()].filter(key=>key.includes('/covers/'));
 for(const cover of [{...body.cover,content_type:'text/html'},{...body.cover,source:'pdf_page',page:7},{...body.cover,base64:Buffer.alloc(2*1024*1024+1).toString('base64')}]){
  assert.ok((await f.call('/materials/'+draft.id+'/metadata',{...body,expected_revision:applied.data.revision,cover})).status>=400);
 }
 assert.ok(keys.every(key=>f.bucket.records.has(key)));assert.equal((await f.call('/catalog')).data.materials[0].cover_revision,applied.data.material.cover_revision);
});

test('native Notes checks actual readback, retries a lost create response without duplicates and isolates receipt identities',async()=>{
 const source=await readFile('public/assets/focus-board.js','utf8'),rows=new Map();let owner=USER_A,loseResponse=false,emptyPatch=false,emptyDelete=false;
 const api={getCurrentUser:()=>({id:owner}),restRequest:async(_path,options={})=>{
  const method=options.method||'GET';
  if(method==='GET'){const id=String(options.query?.id||'').replace(/^eq\./,'');return {data:[...rows.values()].filter(row=>row.user_id===owner&&(!id||row.id===id))};}
  if(method==='POST'){const row={...options.body[0],created_at:'fixture',updated_at:'fixture'};if(rows.has(row.id))throw Object.assign(Error('duplicate'),{status:409});rows.set(row.id,row);if(loseResponse){loseResponse=false;throw Error('network response lost');}return {data:[row]};}
  if(method==='PATCH'){if(emptyPatch)return {data:[]};const id=options.query.id.slice(3),row=rows.get(id);if(row?.user_id!==owner)return {data:[]};Object.assign(row,options.body);return {data:[row]};}
  if(method==='DELETE'){const id=options.query.id.slice(3);if(!emptyDelete&&rows.get(id)?.user_id===owner)rows.delete(id);return {data:null};}
  throw Error('Unexpected fixture method');
 }};
 const window={ACMS_APP_BRIDGE:api,addEventListener(){}},document={getElementById:()=>null};
 runInNewContext(source,{window,document,crypto:webcrypto,TextEncoder,console,setTimeout,clearTimeout,Date,Intl});
 const board=window.ACMSFocusBoard,input={title:'Readback',content:'Native persistence fixture',mutation_id:'same_create_057'};
 loseResponse=true;await assert.rejects(()=>board.createNoteCanonical(input),/network/);assert.equal(rows.size,1);
 const created=await board.createNoteCanonical(input);assert.equal(rows.size,1);assert.equal(created.note.content,input.content);
 assert.equal((await board.createNoteCanonical(input)).duplicate,true);
 await assert.rejects(()=>board.createNoteCanonical({...input,content:'Changed payload'}),error=>error.code==='IDEMPOTENCY_CONFLICT');
 emptyPatch=true;await assert.rejects(()=>board.updateNoteCanonical({note_id:created.note.id,content:'Not persisted',mutation_id:'empty_patch_057'}),error=>error.code==='WRITE_FAILED');
 owner=USER_B;const other=await board.createNoteCanonical(input);assert.notEqual(other.note.id,created.note.id);assert.equal(rows.size,2);
 emptyDelete=true;const removal={note_id:other.note.id,mutation_id:'delete_readback_057'};await assert.rejects(()=>board.deleteNoteCanonical(removal),error=>error.code==='WRITE_UNCONFIRMED');assert.equal(rows.size,2);
 emptyDelete=false;assert.equal((await board.deleteNoteCanonical(removal)).deleted,true);assert.equal(rows.size,1);
});

test('productivity registry derives each adapter from the native contract and requires its own OAuth scopes',async()=>{
 for(const cap of productivityCapabilities){const tool=registry.get('arbor_'+cap.id);assert.ok(tool);assert.equal(tool.capability,cap.id);assert.equal(tool.scope,cap.write?'productivity:write':'productivity:read');assert.equal(permits(tool,{scopes:['finance:read','finance:write']},{authorized:true,is_founder:true}),false);}
 let calls=0,owner=USER_A;const runtime={ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:owner})},ACMSFocusBoard:{listNotes:async()=>[{id:'one',title:'A',content:'B'},{id:'two',title:'C',content:'D'}],updateNoteCanonical:async input=>{calls++;return input;}}};
 const first=await executeProductivityOperation('notes_list',{},runtime);assert.equal(first.records.length,1);assert.equal(first.next_offset,1);
 assert.equal((await executeProductivityOperation('notes_append',{note_id:'one',content:'append'},runtime)).content,'B\nappend');assert.equal(calls,1);
 runtime.ACMSFocusBoard.listNotes=async()=>{owner=USER_B;return [];};await assert.rejects(()=>executeProductivityOperation('notes_list',{},runtime),/Akun berubah/);
});

test('productivity device operations enforce family, scope, readback handoff, idempotency, sharing and revocation',async()=>{
 const f=fixture(),handler=request=>handleConnector(request,f.env,{authenticate:f.authenticate,dispatch:async()=>Response.json({ok:true,access:{allowed:true}})});
 const g=await grant(handler,USER_A,'arbor:read productivity:read productivity:write');
 const tool=async(name,args)=>{const r=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+g.tokens.access_token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));return {status:r.status,body:await r.json()};};
 const call=async(action,body,user=USER_A)=>{const r=await handler(new Request('https://arbor.test/oauth/device/'+action,{method:'POST',headers:{Origin:'https://arbor.test',Authorization:'Bearer '+jwt(user),'Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()};};
 const prepared=await tool('arbor_pair_productivity_device',{allow_write:true,request_id:'pair_productivity_057'}),pairId=prepared.body.result.structuredContent.data.device_id;
 assert.ok(prepared.body.result.structuredContent.data.handoff_url.includes('#ai-study-device='));
 assert.equal((await call('pair-load',{id:pairId},USER_B)).status,404);
 const paired=await call('pair-approve',{id:pairId,read:true,write:true});assert.equal(paired.status,200);const token=paired.data.device_token;
 const args={device_id:pairId,input:{limit:1},request_id:'productivity_read_057'},op=await tool('arbor_notes_list',args),data=op.body.result.structuredContent.data;
 assert.equal(data.state,'pending');assert.ok(data.handoff_url.includes('#ai-study-operation='));assert.equal((await tool('arbor_notes_list',args)).body.result.structuredContent.data.operation_id,data.operation_id);
 assert.equal((await tool('arbor_notes_list',{...args,input:{limit:2}})).status,409);
 const id=data.operation_id,snapshot='a'.repeat(43),review=await call('review',{id,device_token:token,snapshot});assert.equal(review.status,200);
 assert.equal((await call('begin',{id,device_token:token,snapshot:'b'.repeat(43),nonce:review.data.nonce})).status,409);
 const began=await call('begin',{id,device_token:token,snapshot,nonce:review.data.nonce});assert.equal(began.status,200);
 assert.equal((await call('finish',{id,device_token:token,receipt:began.data.receipt,state:'complete'})).status,200);
 assert.equal((await call('share',{id,device_token:token,summary:'Only the explicitly selected fixture note.'})).status,200);
 assert.equal((await tool('arbor_notes_list',args)).body.result.structuredContent.data.summary,'Only the explicitly selected fixture note.');
 const pending=await tool('arbor_notes_create',{device_id:pairId,input:{content:'Uncertain fixture'},request_id:'productivity_uncertain_057'}),writeId=pending.body.result.structuredContent.data.operation_id;
 const writeReview=await call('review',{id:writeId,device_token:token,snapshot}),writeStart=await call('begin',{id:writeId,device_token:token,snapshot,nonce:writeReview.data.nonce});
 const proof={id:writeId,device_token:token,receipt:writeStart.data.receipt,state:'complete',snapshot,confirmed:true};
 assert.equal((await call('reconcile',proof)).status,409);
 assert.equal((await call('finish',{id:writeId,device_token:token,receipt:proof.receipt,state:'uncertain'})).status,200);
 assert.equal((await call('reconcile',{...proof,confirmed:false})).status,409);
 assert.equal((await call('reconcile',proof,USER_B)).status,404);
 const lock='device-write-lock:productivity:'+await hash(USER_A),held=await f.db.get(lock);
 await f.db.put(lock,{...held,id:'new-owner'});assert.equal((await call('reconcile',proof)).status,409);assert.equal((await f.db.get(lock)).id,'new-owner');
 await f.db.put(lock,held);assert.equal((await call('reconcile',proof)).status,200);assert.equal(await f.db.get(lock),undefined);
 assert.equal((await call('reconcile',proof)).status,200);assert.equal((await call('reconcile',{...proof,state:'failed'})).status,409);
 await call('pair-revoke',{id:pairId});assert.equal((await tool('arbor_notes_list',args)).status,403);
});

test('calendar rejects malformed dates and DST gaps, bounds expansion and uses Jakarta instants',async()=>{
 const window={};runInNewContext(await readFile('public/assets/arbor-calendar-schedule.js','utf8'),{window,Date,Intl});const schedule=window.ArborCalendarSchedule;
 assert.throws(()=>schedule.zonedInstant('2026-02-30','09:00','Asia/Jakarta'),error=>error.code==='INVALID_ARGUMENT');
 assert.equal(schedule.zonedInstant('2030-10-21','09:00','Asia/Jakarta'),Date.parse('2030-10-21T02:00:00Z'));
 assert.throws(()=>schedule.zonedInstant('2026-03-08','02:30','America/New_York'),error=>error.code==='INVALID_ARGUMENT');
 assert.throws(()=>schedule.expand([],'2030-01-01','2032-01-01'),error=>error.code==='INVALID_ARGUMENT');
 assert.throws(()=>schedule.recurrence({frequency:'daily',interval:0}),error=>error.code==='INVALID_ARGUMENT');
});

test('native Finance device pairing retains the historical index and does not create a second grant on retry',async()=>{
 const f=fixture(),connection='legacy-finance-connection',request_id='existing_finance_pair_057',id='d'.repeat(43),expires=Date.now()+3600000;
 await f.db.put('connection:'+connection,{id:connection,user_id:USER_A,scopes:['finance:read','finance:write'],audience:'https://arbor.test/mcp',expires});
 await f.db.put('device:'+id,{id,connection,user_id:USER_A,requested_write:true,revoked:false,token:'historical-hash',expires,until:Date.now()+600000});
 await f.db.put('device-index:'+connection+':'+request_id,{id,expires});
 const result=await store(f.env,'/device/prepare-pair',{connection,user_id:USER_A,allow_write:true,request_id});assert.equal(result.device_id,id);assert.equal(result.state,'paired');
 assert.equal((await f.db.list({prefix:'device:'})).size,1);
 await assert.rejects(()=>store(f.env,'/device/prepare-pair',{connection,user_id:USER_A,allow_write:false,request_id}),error=>error.status===409);
});

test('a failed manual page replacement retains the verified original cover and automatic repair keeps it',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},book={id:USER_A,title:'Preserved cover fixture',status:'published',cover_version:1,updated_at:'fixture'},locator='__learning/library/books/'+USER_A+'/v1.pdf',pdf=new TextEncoder().encode('%PDF-fixture-cover');
 await bucket.put(locator,pdf,{customMetadata:{record_type:'learning_library_pdf',book_id:USER_A}});
 const source={provider:'r2_object',book_id:USER_A,locator,total_bytes:pdf.length},key='__learning/library/covers/'+USER_A+'/v1.png',image=encode({width:120,height:180,channels:3,data:Uint8Array.from({length:120*180*3},(_,i)=>i%255)});let writes=0;
 await bucket.put(key,image,{httpMetadata:{contentType:'image/png'},customMetadata:{record_type:'learning_library_cover',book_id:USER_A,cover_version:'1',content_type:'image/png',origin:'AUTO',source_revision:await librarySourceRevision(source)}});
 const context={actorUserId:USER_A,isAdmin:true,source,sourceRevision:null,readBook:async()=>book,readSourceRevision:async()=>null,mutate:async()=>{writes++;},renderPdf:async(_bytes,options)=>{assert.equal(options.page,7);throw Object.assign(Error('fixture page failure'),{code:'COVER_PAGE_INVALID',status:422});}};
 assert.equal((await repairLibraryCover(env,book,context)).kept,true);
 await assert.rejects(()=>repairLibraryCover(env,book,{...context,isAdmin:false,page:7}),error=>error.code==='COVER_PAGE_INVALID');
 const result=await repairLibraryCover(env,book,{...context,page:7});assert.equal(result.phase,'FAILED');assert.equal(writes,0);assert.equal(book.cover_version,1);assert.deepEqual(new Uint8Array(await(await bucket.get(key)).arrayBuffer()),image);
});
