import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {handleFocusNotes} from '../worker/focus-notes.js';
import {issueRecoveryKey,claimRecoveryKey} from '../worker/recovery-key.js';
import {transactionEffect,adminFeeRows} from '../public/assets/finance-server-domain.js';

const A='10000000-0000-4000-8000-000000000001',B='20000000-0000-4000-8000-000000000002',N='30000000-0000-4000-8000-000000000003';
function bucket(){const objects=new Map();return {objects,async get(key){const value=objects.get(key);return value?{json:async()=>JSON.parse(value.body),etag:value.etag}:null;},async put(key,body,options={}){const prior=objects.get(key);if(options.onlyIf?.etagDoesNotMatch==='*'&&prior||options.onlyIf?.etagMatches&&options.onlyIf.etagMatches!==prior?.etag)return null;const etag=crypto.randomUUID();objects.set(key,{body,etag});return {etag};}};}
async function hybrid(){
 const source=await readFile('public/assets/app.js','utf8'),start=source.indexOf('  class AcmsHybridDataClient'),end=source.indexOf('  let memorySession',start);
 const state={session:{user:{id:A},refresh_token:'fixture-A',access_token:'fixture-A',expires_at:1},user:{id:A}},saved=[];
 const context={state,authSessionEpoch:0,saveSession:s=>saved.push(s),window:{dispatchEvent:()=>{}},CustomEvent:class{}};
 runInNewContext(source.slice(start,end)+';globalThis.Client=AcmsHybridDataClient;',context);
 return {state,context,saved,client:new context.Client('https://fixture.supabase.co','fixture','https://fixture/rest/v1')};
}
test('060 refresh and retry remain bound to their original identity across account changes and logout',async()=>{
 const {state,context,client,saved}=await hybrid();let finish;
 client.refreshSession=()=>new Promise(resolve=>finish=resolve);
 const old=client.forceRefreshSession();state.session={user:{id:B},refresh_token:'fixture-B'};state.user={id:B};context.authSessionEpoch++;
 finish({user:{id:A},refresh_token:'fixture-A-new'});await assert.rejects(old,e=>e.code==='ACMS_AUTH_SESSION_CHANGED');assert.equal(state.user.id,B);assert.equal(saved.length,0);
 state.session={user:{id:A},refresh_token:'fixture-A'};state.user={id:A};
 const loggedOut=client.forceRefreshSession();state.session=null;state.user=null;context.authSessionEpoch++;finish({user:{id:A}});
 await assert.rejects(loggedOut,e=>e.code==='ACMS_AUTH_SESSION_CHANGED');assert.equal(state.session,null);
 state.session={user:{id:A},access_token:'fixture'};state.user={id:A};client.ensureFreshSession=async()=>state.session;
 let calls=0;await assert.rejects(client.withSessionRetry(async()=>{calls++;state.session={user:{id:B}};state.user={id:B};throw Object.assign(Error('expired'),{status:401});}),e=>e.code==='ACMS_AUTH_SESSION_CHANGED');assert.equal(calls,1);
});
test('060 current-account refresh remains single flight and a stale flight cannot clear its successor',async()=>{
 const {state,client,saved}=await hybrid();let resolveA,resolveB,count=0;
 client.refreshSession=()=>{count++;return new Promise(resolve=>{if(count===1)resolveA=resolve;else resolveB=resolve;});};
 const first=client.forceRefreshSession(),same=client.forceRefreshSession();assert.equal(count,1);
 state.session={user:{id:B},refresh_token:'B'};state.user={id:B};const second=client.forceRefreshSession();assert.equal(count,2);
 resolveA({user:{id:A}});await assert.rejects(first);await assert.rejects(same);assert.ok(client.refreshFlight);
 resolveB({user:{id:B},refresh_token:'B2'});await second;assert.equal(state.user.id,B);assert.equal(saved.length,1);assert.equal(client.refreshFlight,null);
});
test('060 Companion discards private previews and late receipts when the account or session changes',async()=>{
 let owner=A,generation=0,finish;const listeners=new Map(),journal=[];
 const window={ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:owner}),getSessionGeneration:()=>generation,isDemoMode:()=>false,createTransactionCanonical:()=>new Promise(resolve=>finish=resolve)},ACMSCompanionContext:{getRuntimeStatus:()=>({authenticated:true})},ACMSCompanionUndoJournal:{record:value=>journal.push(value)},addEventListener:(name,fn)=>listeners.set(name,fn)};
 for(const file of ['companion-capability-registry.js','companion-chat-actions.js'])runInNewContext(await readFile('public/assets/'+file,'utf8'),{window,crypto,Intl});
 const actions=window.ACMSCompanionActions;
 await actions.executeTool({tool:'transaction_delete',call_id:'preview',args:{transaction_id:N,amount:1000},persona_id:'fifi'});
 owner=B;generation++;assert.equal(actions.getPendingAction('fifi'),null);const denied=await actions.continuePendingAction('fifi','KONFIRMASI');assert.equal(denied.ok,false);
 owner=A;generation++;const pending=actions.executeTool({tool:'transaction_create',call_id:'late',args:{},persona_id:'fifi'});
 owner=B;generation++;listeners.get('acms:session-change')();finish({transaction:{id:N,user_id:A}});
 const result=await pending;assert.equal(result.ok,false);assert.equal(result.error.code,'SESSION_CHANGED');assert.equal(journal.length,0);
});
function notesFixture(){
 const objects=bucket(),rows=new Map(),env={ACMS_USER_ASSETS:objects,AV_CONNECTOR_SESSION_KEY:'ab'.repeat(32),AV_CONNECTOR_ORIGIN:'https://app.test',ACMS_NEON_DATA_API_URL:'https://db.test/rest/v1'};
 let allowed=true,revision=0;const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options={})=>{
  const u=new URL(url),owner=String(options.headers.Authorization).replace('Bearer ',''),method=options.method||'GET';
  let found=[...rows.values()].filter(r=>r.user_id===owner);
  for(const field of ['id','updated_at'])if(u.searchParams.has(field))found=found.filter(r=>r[field]===u.searchParams.get(field).slice(3));
  if(u.searchParams.get('content_cipher')==='like.sv2.%')found=found.filter(r=>r.content_cipher?.startsWith('sv2.'));
  if(method==='GET')return Response.json(found.slice(Number(u.searchParams.get('offset')||0),Number(u.searchParams.get('offset')||0)+Number(u.searchParams.get('limit')||500)));
  if(method==='POST'){
   const input=JSON.parse(options.body);if(input.some(row=>rows.has(row.id)))return Response.json({}, {status:409});
   const saved=input.map(row=>({...row,updated_at:'revision-'+(++revision)}));for(const row of saved)rows.set(row.id,row);return Response.json(saved);
  }
  if(method==='PATCH'){const patch=JSON.parse(options.body),saved=found.map(row=>({...row,...patch,updated_at:'revision-'+(++revision)}));for(const row of saved)rows.set(row.id,row);return Response.json(saved);}
  if(method==='DELETE'){for(const row of found)rows.delete(row.id);return Response.json(found);}
  assert.fail('Unexpected fixture method');
 };
 const call=async(input,owner=A)=>{const response=await handleFocusNotes(new Request('https://app.test/api/focus-notes',{method:'POST',headers:{Authorization:'Bearer '+owner,Origin:'https://app.test','Content-Type':'application/json'},body:JSON.stringify(input)}),env,{authenticate:async()=>({user:{id:owner}}),dispatch:async()=>Response.json({access:{allowed}})});return {status:response.status,body:await response.json()};};
 return {env,objects,rows,call,setAllowed:value=>allowed=value,restore:()=>globalThis.fetch=originalFetch};
}
test('060 Notes retains the canonical table, encrypts each owner separately without PIN and reads back edits/deletes',async()=>{
 const f=notesFixture();try{
  assert.deepEqual((await f.call({method:'GET'})).body.data,[]);assert.equal(f.objects.objects.size,0);
  const made=await f.call({method:'POST',body:{id:N,user_id:A,title:'Secret title',content:'Secret content',color:'blue'}});assert.equal(made.status,200);assert.equal(made.body.data[0].content,'Secret content');
  const stored=f.rows.get(N);assert.equal(stored.title,'');assert.equal(stored.content,'••••••');assert.ok(stored.content_cipher.startsWith('sv2.'));assert.ok(!JSON.stringify([...f.objects.objects.values()]).includes('Secret content'));
  assert.deepEqual((await f.call({method:'GET'},B)).body.data,[]);
  assert.equal((await f.call({method:'GET',query:{user_id:'eq.'+B}})).status,403);
  assert.equal((await f.call({method:'POST',body:{id:crypto.randomUUID(),user_id:B,content:'Spoof'}})).status,403);
  const changed=await f.call({method:'PATCH',query:{id:'eq.'+N},body:{content:'Changed'}});assert.equal(changed.body.data[0].content,'Changed');
  f.setAllowed(false);assert.equal((await f.call({method:'GET'})).status,403);f.setAllowed(true);
  const deleted=await f.call({method:'DELETE',query:{id:'eq.'+N}});assert.equal(deleted.status,200);assert.equal(f.rows.size,0);
 }finally{f.restore();}
});
test('060 legacy note migration retains original ciphertext, requires exact revision and never replaces a missing server key',async()=>{
 const f=notesFixture();try{
  const old={id:N,user_id:A,title:'',content:'••••••',title_cipher:'v1.fixture.old-title',content_cipher:'v1.fixture.old-body',color:'blue',updated_at:'legacy-revision'};f.rows.set(N,old);
  assert.equal((await f.call({method:'GET'})).body.data[0].legacy_locked,true);assert.equal(f.objects.objects.size,0);
  assert.equal((await f.call({method:'PATCH',query:{id:'eq.'+N},body:{content:'Wrong replacement'}})).status,409);
  assert.equal((await f.call({method:'MIGRATE',query:{id:'eq.'+N},expected_updated_at:'wrong',body:{title:'Recovered',content:'Recovered text'}})).status,409);
  const result=await f.call({method:'MIGRATE',query:{id:'eq.'+N},expected_updated_at:old.updated_at,body:{title:'Recovered',content:'Recovered text'}});assert.equal(result.status,200);assert.equal(result.body.data[0].content,'Recovered text');
  const backup=[...f.objects.objects.entries()].find(([key])=>key.includes('/legacy/'));assert.deepEqual(JSON.parse(backup[1].body),old);
  f.objects.objects.delete('__private/focus-notes/keys/'+A+'.json');
  assert.equal((await f.call({method:'GET'})).status,503);assert.equal((await f.call({method:'POST',body:{id:crypto.randomUUID(),content:'New'}})).status,503);assert.ok(!f.objects.objects.has('__private/focus-notes/keys/'+A+'.json'));
 }finally{f.restore();}
});
test('060 account Recovery Key upgrade and rotation require reauthentication and do not affect private note keys',async()=>{
 const f=notesFixture(),user={id:A,app_metadata:{}};try{
  await f.call({method:'POST',body:{id:N,content:'Retain after rotation'}});
  const stored=f.objects.objects.get('__private/focus-notes/keys/'+A+'.json').body;
  await assert.rejects(issueRecoveryKey(f.env,user),e=>e.code==='RECOVERY_REAUTH_REQUIRED');
  const first=await issueRecoveryKey(f.env,user,{reauthenticated:true});assert.ok(first.recovery_key);
  const next=await issueRecoveryKey(f.env,user,{regenerate:true,expectedRevision:first.revision,reauthenticated:true});
  await assert.rejects(claimRecoveryKey(f.env,A,first.recovery_key));assert.ok(await claimRecoveryKey(f.env,A,next.recovery_key));
  assert.equal(f.objects.objects.get('__private/focus-notes/keys/'+A+'.json').body,stored);assert.equal((await f.call({method:'GET'})).body.data[0].content,'Retain after rotation');
 }finally{f.restore();}
});

test('060 typed native period and valuation writers reject stale previews and read back canonical persistence',async()=>{
 const source=await readFile('public/assets/app.js','utf8'),start=source.indexOf('  async function prepareFinanceMutation('),end=source.indexOf('  function canonicalWriteUserId()',start);
 const period={start:'2026-10-01',end:'2026-10-31',nextStart:'2026-11-01',status:'draft'},calls=[];
 let saved;
 const state={user:{id:A},demoMode:false,accounts:[{id:N,kind:'investment',active:true}],periods:[{period_start:period.start,status:'draft'}],api:{restRequest:async(path,options)=>{calls.push({path,options});if(path.includes('finalize'))state.periods[0].status='finalized';if(path.includes('reopen'))state.periods[0].status='draft';if(path==='acms_transactions')saved=options.body[0];return{data:{period_start:period.start}};},selectAll:async()=>saved?[saved]:[]}};
 const context={state,authSessionEpoch:0,financeSnapshotRevision:10,financeLoadedAt:'fixture-loaded',isFinanceDataReady:()=>true,loadAllData:async()=>{},selectedPeriod:()=>period,transactionWriteError:(code,message)=>Object.assign(Error(message),{code}),runCompanionMutation:(_,input,fn)=>fn(),summarizePeriod:()=>({metrics:[{account:{id:N},opening:1000,theoretical:1200,actual:null,actualDate:null}],finalized:false}),investmentValueBefore:()=>1000,uid:()=>N};
 runInNewContext(source.slice(start,end)+';globalThis.probe={prepareFinanceMutation,mutatePeriodCanonical,createInvestmentValuationCanonical};',context);
 const preview=await context.probe.prepareFinanceMutation();assert.equal(preview.expected_revision,10);
 await assert.rejects(context.probe.mutatePeriodCanonical({...preview,expected_revision:9}),e=>e.code==='REVISION_CONFLICT');assert.equal(calls.length,0);
 const closed=await context.probe.mutatePeriodCanonical({...preview,mutation_id:'native_period_fixture_01'});assert.equal(closed.readback,true);assert.equal(calls[0].options.body.expected_revision,10);assert.equal(calls[0].options.body.p_balances[0].theoretical_closing_balance,1200);
 await context.probe.mutatePeriodCanonical({...preview,mutation_id:'native_reopen_fixture_01'},true);assert.equal(state.periods[0].status,'draft');
 const valued=await context.probe.createInvestmentValuationCanonical({...preview,account_id:N,transaction_date:'2026-10-16',current_value:1200});assert.equal(valued.readback,true);assert.equal(calls.at(-1).options.expectedRevision,10);assert.equal(calls.at(-1).options.body[0].amount,200);
 context.financeSnapshotRevision=11;await assert.rejects(context.probe.mutatePeriodCanonical(preview),e=>e.code==='REVISION_CONFLICT');
 const classification=await readFile('public/assets/classification-r7-hotfix4.js','utf8');for(const name of ['finalizePeriodCanonical','reopenPeriodCanonical','createInvestmentValuationCanonical'])assert.ok(classification.includes(name+':input=>bridge().'+name+'(input)'));
});

test('060 Notes rejects malformed input, duplicate IDs and owner/key substitution without exposing plaintext',async()=>{
 const f=notesFixture();try{
  for(const input of [null,[],{query:null},{query:[]},{method:'NOPE'},{method:'GET',owner:A},{query:{id:15}},{query:{id:0}}]){const result=await f.call(input);assert.ok(result.status>=400,JSON.stringify(input));}
  assert.equal((await f.call({method:'POST',body:[{id:N,content:'One'},{id:N,content:'Two'}]})).status,409);
  assert.equal(f.objects.objects.size,0);f.env.AV_FINANCE_SERVER_READ_ONLY='true';assert.equal((await f.call({method:'POST',body:{id:N,content:'Paused'}})).status,503);assert.equal(f.rows.size,0);delete f.env.AV_FINANCE_SERVER_READ_ONLY;
  await f.call({method:'POST',body:{id:N,content:'Secret that must not escape'}});
  const row=f.rows.get(N),copy={...row,id:crypto.randomUUID()};f.rows.delete(N);f.rows.set(copy.id,copy);
  const corrupted=await f.call({method:'GET'});assert.equal(corrupted.status,503);assert.ok(!JSON.stringify(corrupted).includes('Secret that must not escape'));
 }finally{f.restore();}
});

test('060 queued native mutations cannot cross identities and the same request ID cannot replay a different payload',async()=>{
 const source=await readFile('public/assets/app.js','utf8'),start=source.indexOf('  function companionReceiptKey('),end=source.indexOf('  async function updateCanonicalTransaction(',start);
 assert.ok(end>start);let owner=A;const context={canonicalWriteUserId:()=>owner,authSessionEpoch:0,companionMutationReceipts:new Map(),trimCompanionMutationReceipts:()=>{},transactionWriteError:(code,message)=>Object.assign(Error(message),{code})};
 runInNewContext(source.slice(start,end)+';globalThis.mutate=runCompanionMutation;',context);let writes=0;
 const queued=context.mutate('fixture',{mutation_id:'stable',content:'Owned A'},()=>{writes++;return{ok:true};});owner=B;context.authSessionEpoch++;
 await assert.rejects(queued,e=>e.code==='SESSION_CHANGED');assert.equal(writes,0);
 const input={mutation_id:'stable',content:'Owned B'};assert.equal((await context.mutate('fixture',input,()=>{writes++;return{ok:true};})).ok,true);
 assert.equal((await context.mutate('fixture',input,()=>assert.fail('Duplicate writer'))).duplicate,true);
 await assert.rejects(context.mutate('fixture',{...input,content:'Changed'},()=>assert.fail('Changed payload writer')),e=>e.code==='IDEMPOTENCY_CONFLICT');assert.equal(writes,1);
});

test('060 browser/server agree on money directions and fee parent/child rows including fee removal',async()=>{
 const source=await readFile('public/assets/app.js','utf8'),start=source.indexOf('  function transactionEffect('),end=source.indexOf('  function effectsBetween(',start),context={num:value=>Number(value||0)};
 runInNewContext(source.slice(start,end)+';globalThis.effect=transactionEffect;',context);
 for(const type of ['income','expense','transfer','valuation','debt_increase','debt_payment','loan_given','receivable_payment','dividend_income'])for(const direction of [1,-1])for(const id of [A,B]){
  const row={transaction_type:type,amount:123.45,from_account_id:A,to_account_id:B,valuation_direction:direction};assert.equal(context.effect(row,id),transactionEffect(row,id),type+' '+id);
 }
 const window={};runInNewContext(await readFile('public/assets/transaction-admin-fees.js','utf8'),{window,crypto,TextEncoder});
 const plain=value=>JSON.parse(JSON.stringify(value));
 for(const type of ['income','expense','transfer','debt_payment','loan_given']){
  const input={id:N,user_id:A,transaction_date:'2026-10-16',transaction_type:type,amount:10000,from_account_id:A,to_account_id:B,admin_fee:2500};
  const browser=plain(await window.ACMSAdminFees.buildRows(input,null,[])),server=await adminFeeRows(input,null,[]);assert.deepEqual(browser,server);assert.equal(server[1].amount,2500);assert.equal(server[1].admin_parent_id,N);
  const updated={...server[0],admin_fee:0};assert.deepEqual(plain(await window.ACMSAdminFees.buildRows(updated,server[0],server)),await adminFeeRows(updated,server[0],server));
 }
 await assert.rejects(adminFeeRows({id:N,transaction_type:'valuation',admin_fee:1},null,[]));await assert.rejects(window.ACMSAdminFees.buildRows({id:N,transaction_type:'valuation',admin_fee:1},null,[]));
});

test('060 permits WASM only on the pinned PDF worker route while the application CSP remains strict',async()=>{
 const {default:worker}=await import('../worker/index.js');let upstream;
 const env={ASSETS:{fetch:async request=>{upstream=request;return new Response('fixture public worker',{headers:{'Content-Type':'text/javascript'}});}}};
 const response=await worker.fetch(new Request('https://fixture.test/assets/vendor/pdfjs/pdf.worker.min.mjs?build=060',{headers:{Authorization:'Bearer fixture-private',Cookie:'fixture=private'}}),env,{});
 assert.equal(response.status,200);assert.equal(response.headers.get('Content-Security-Policy'),"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");assert.equal(upstream.headers.has('Authorization'),false);assert.equal(upstream.headers.has('Cookie'),false);
 const headers=await readFile('public/_headers','utf8');assert.match(headers,/script-src 'self';/);assert.ok(!headers.includes('unsafe-eval'));
 for(const file of ['wrangler.jsonc','wrangler.mahasiswa.jsonc','wrangler.connector.jsonc'])assert.ok((await readFile(file,'utf8')).includes('/assets/vendor/pdfjs/pdf.worker.min.mjs'));
 assert.equal((await worker.fetch(new Request('https://fixture.test/assets/vendor/pdfjs/pdf.worker.min.mjs',{method:'POST'}),env,{})).status,405);
});

test('060 native Notes pagination reads beyond the first bounded API page',async()=>{
 const {client}=await hybrid(),ranges=[];
 client.focusNotesRequest=async options=>{ranges.push(options.headers.Range);const start=Number(options.headers.Range.split('-')[0]);return{data:Array.from({length:start===0?500:3},(_,i)=>({id:start+i}))};};
 const rows=await client.selectAll('acms_focus_notes',{});assert.equal(rows.length,503);assert.deepEqual(ranges,['0-499','500-999']);assert.equal(rows.at(-1).id,502);
});
