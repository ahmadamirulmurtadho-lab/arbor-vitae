import test from 'node:test';
import assert from 'node:assert/strict';
import { neonConfig } from '@neondatabase/serverless';
import { enqueueCoverRun,readCoverRun,pumpCoverRun,pauseCoverRun,writeCoverRunReceipt,readCoverRunReceipt } from '../worker/learning-library-cover-queue.js';
import { coverProviderJson } from '../worker/learning-library-cover-provider.js';
import { auditCoverPage } from '../worker/learning-library-cover-audit.js';
import { reconcileLibraryCoverJob,retryFailedCoverJob } from '../worker/learning-library-cover-manager.js';
import { memoryBucket } from './AI_CONNECTOR_014_storage.mjs';
import { fixture,ADMIN,USER_A,jwt } from './AI_CONNECTOR_001_helpers.mjs';
import { seal } from '../worker/connector/security.js';
import { searchExternalCovers } from '../worker/learning-library-cover-external.js';
import { mutationResource } from '../worker/connector/operations.js';

const books=Array.from({length:12},(_,i)=>({id:`20000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,title:'Controlled fixture '+i,cover_version:0}));
const setup=()=>({ACMS_USER_ASSETS:memoryBucket()});
const enqueue=(env,extra={})=>enqueueCoverRun(env,{actorUserId:ADMIN,requestId:'recovery_fixture_001',books,...extra});
const report=async(env,id)=>(await readCoverRun(env,id,ADMIN)).run;

test('persistent all-catalog queue freezes its inventory, deduplicates identical requests and isolates actors',async()=>{
 const env=setup(),first=await enqueue(env),repeat=await enqueue(env,{books:[...books,{id:USER_A,title:'New fixture'}]});
 assert.equal(first.run_id,repeat.run_id);assert.equal(repeat.total,12);assert.equal(first.next_offset,10);
 await assert.rejects(enqueue(env,{bookIds:[books[0].id]}),/IDEMPOTENCY_CONFLICT/);
 await assert.rejects(enqueue(env,{requestId:'other_request_001',bookIds:books.map(book=>book.id)}),/BATCH_LIMIT/);
 await assert.rejects(readCoverRun(env,first.run_id,USER_A),/NOT_FOUND/);
 assert.equal((await report(env,first.run_id)).items.length,12);
});
test('cover batches never share an undefined global book lock',async()=>{
 const tool={name:'arbor_admin_batch_render_library_covers',group:'library-cover'};
 const first=await mutationResource(tool,{book_ids:[books[0].id]},ADMIN),other=await mutationResource(tool,{book_ids:[books[1].id]},ADMIN);assert.notEqual(first,other);assert.equal(first.includes('undefined'),false);
 assert.equal(await mutationResource(tool,{book_ids:[books[0].id,books[1].id]},ADMIN),await mutationResource(tool,{book_ids:[books[1].id,books[0].id]},ADMIN));
});
test('sequential queue continues after a failure, keeps valid results, and marks unretryable items as dead letters',async()=>{
 const env=setup(),first=await enqueue(env);let active=0,peak=0,calls=0;
 const process=async(id,heartbeat)=>{calls++;peak=Math.max(peak,++active);await heartbeat('RENDERING');await heartbeat('VERIFYING');active--;if(id===books[2].id)throw Object.assign(Error('removed fixture'),{code:'LIBRARY_BOOK_NOT_FOUND',status:404});return {phase:'COMPLETE',status:'COVER_READY',kept:true};};
 await pumpCoverRun(env,first.run_id,ADMIN,{maxItems:10,process});await pumpCoverRun(env,first.run_id,ADMIN,{maxItems:10,process});
 const done=await report(env,first.run_id);assert.equal(calls,12);assert.equal(peak,1);assert.equal(done.phase,'FAILED');assert.equal(done.items.filter(item=>item.phase==='COMPLETE').length,11);assert.equal(done.items[2].dead_letter,true);
 await pumpCoverRun(env,first.run_id,ADMIN,{process});assert.equal(calls,12);
});
test('concurrent drains share one owner, and a late expired owner cannot overwrite a successor run',async()=>{
 const env=setup(),first=await enqueue(env);let release,started;const waiting=new Promise(resolve=>started=resolve);
 const pending=pumpCoverRun(env,first.run_id,ADMIN,{process:async()=>{started();await new Promise(resolve=>release=resolve);return {status:'COVER_READY'};}});await waiting;
 await pumpCoverRun(env,first.run_id,ADMIN,{process:()=>{throw Error('must not execute');}});
 const key='__learning/library/cover-runs/'+first.run_id+'.json',current=await report(env,first.run_id);current.lease_token='successor';current.phase='UNCERTAIN';await env.ACMS_USER_ASSETS.put(key,JSON.stringify(current));
 release();await assert.rejects(pending,/OWNER_CHANGED/);assert.equal((await report(env,first.run_id)).lease_token,'successor');
});
test('pause survives concurrent heartbeat and prevents the next book; command receipts replay without another write',async()=>{
 const env=setup(),first=await enqueue(env);let release,started,calls=0;const waiting=new Promise(resolve=>started=resolve);
 const pending=pumpCoverRun(env,first.run_id,ADMIN,{maxItems:10,process:async(_id,heartbeat)=>{calls++;started();await new Promise(resolve=>release=resolve);await heartbeat('VERIFYING');return {status:'COVER_READY'};}});await waiting;
 await pauseCoverRun(env,first.run_id,ADMIN,true);release();await pending;assert.equal(calls,1);assert.equal((await report(env,first.run_id)).paused,true);
 await pumpCoverRun(env,first.run_id,ADMIN,{process:()=>{throw Error('paused');}});await pauseCoverRun(env,first.run_id,ADMIN,false);
 await pumpCoverRun(env,first.run_id,ADMIN,{process:async()=>{calls++;return {status:'COVER_READY'};}});assert.equal(calls,2);
 const context={user:{id:ADMIN},tool:'arbor_admin_continue_cover_repair',request_id:'receipt_fixture_001',operation:{digest:'known-digest'}};
 await writeCoverRunReceipt(env,context,{run_id:first.run_id,completed:true});const replay=await writeCoverRunReceipt(env,context,{must_not_replace:true});assert.equal(replay.completed,true);
 assert.equal((await readCoverRunReceipt(env,ADMIN,context.tool,context.request_id)).digest,'known-digest');assert.equal(await readCoverRunReceipt(env,USER_A,context.tool,context.request_id),null);
 await assert.rejects(writeCoverRunReceipt(env,{...context,operation:{digest:'changed'}},{}),/IDEMPOTENCY_CONFLICT/);
});
test('interrupted jobs reconcile before retry; browser-required books do not starve unrelated queued books',async()=>{
 const env=setup(),first=await enqueue(env);let calls=0;
 await pumpCoverRun(env,first.run_id,ADMIN,{process:async()=>{calls++;return {phase:'FAILED',code:'COVER_PDF_RENDER_SIZE_LIMIT',needs_browser:true};}});
 await pumpCoverRun(env,first.run_id,ADMIN,{process:async()=>{calls++;return {status:'COVER_READY'};},reconcile:async()=>({status:'COVER_MISSING'})});assert.equal(calls,2);
 const key='__learning/library/cover-runs/'+first.run_id+'.json',run=await report(env,first.run_id);run.items[2].phase='UNCERTAIN';run.cursor=2;await env.ACMS_USER_ASSETS.put(key,JSON.stringify(run));
 await pumpCoverRun(env,first.run_id,ADMIN,{process:()=>{throw Error('must reconcile first');},reconcile:async()=>({status:'COVER_READY',reconciled:true})});
 assert.equal((await report(env,first.run_id)).items[2].phase,'COMPLETE');
});
test('precommit cover crash can be fenced and retried, while an ambiguous catalog commit cannot be reset',async()=>{
 const env=setup(),book=books[0],key='__learning/library/cover-operations/'+book.id+'.json';
 await env.ACMS_USER_ASSETS.put(key,JSON.stringify({book_id:book.id,phase:'UPLOADING',token:'old',lease_until:Date.now()-1}));
 let job=await reconcileLibraryCoverJob(env,book);assert.equal(job.phase,'RETRYABLE');assert.notEqual(job.token,'old');
 await retryFailedCoverJob(env,book.id);job=JSON.parse(await(await env.ACMS_USER_ASSETS.get(key)).text());assert.equal(job.attempts,0);
 await env.ACMS_USER_ASSETS.put(key,JSON.stringify({book_id:book.id,phase:'EXECUTING',token:'old',lease_until:Date.now()-1,commit_stage:'catalog_pending'}));
 assert.equal((await reconcileLibraryCoverJob(env,book)).phase,'UNCERTAIN');await assert.rejects(retryFailedCoverJob(env,book.id),/RECONCILIATION_REQUIRED/);
});
test('external provider uses bounded retry/backoff, classifies timeout/HTTP errors and opens its persisted circuit',async()=>{
 const env=setup(),delays=[];let attempts=0;
 const data=await coverProviderJson(env,'https://www.googleapis.com/books/v1/volumes',{sleep:async value=>delays.push(value),fetchFn:async()=>{if(++attempts<3)return new Response('',{status:503});return Response.json({items:[]});}});
 assert.deepEqual(data.items,[]);assert.deepEqual(delays,[200,400]);
 for(let i=0;i<3;i++)await assert.rejects(coverProviderJson(env,'https://www.googleapis.com/books/v1/volumes',{sleep:async()=>{},fetchFn:async()=>{throw new DOMException('fixture timeout','TimeoutError');}}),error=>error.code==='PROVIDER_TIMEOUT');
 await assert.rejects(coverProviderJson(env,'https://www.googleapis.com/books/v1/volumes',{fetchFn:()=>{throw Error('circuit must skip');}}),error=>error.diagnostic==='circuit_open');
 const other=setup();let calls=0;await assert.rejects(coverProviderJson(other,'https://www.googleapis.com/books/v1/volumes',{fetchFn:async()=>{calls++;return new Response('',{status:403});}}),error=>error.provider_status===403);assert.equal(calls,1);
 await assert.rejects(coverProviderJson(setup(),'https://www.googleapis.com/books/v1/volumes',{fetchFn:async()=>new Response('not json',{headers:{'Content-Type':'application/json'}})}),error=>error.diagnostic==='invalid_json');
  await assert.rejects(coverProviderJson(setup(),'https://www.googleapis.com/books/v1/volumes',{sleep:async()=>{},fetchFn:async()=>{throw Object.assign(Error('fixture reset'),{code:'ECONNRESET'});}}),error=>error.code==='PROVIDER_UNAVAILABLE');
});
test('rate-limited Google Books falls back to Open Library without inventing edition or image rights',async()=>{
 const env=setup(),calls=[];
 const result=await searchExternalCovers(env,{...books[0],title:'Controlled title',author_text:'Controlled author',edition:'2'},ADMIN,{sleep:async()=>{},fetchFn:async url=>{calls.push(new URL(url).hostname);return new URL(url).hostname==='www.googleapis.com'?new Response('',{status:429,headers:{'Retry-After':'60'}}):Response.json({docs:[{key:'/works/OL123W',title:'Controlled title',author_name:['Controlled author'],cover_i:123,language:['eng'],first_publish_year:2000}]});}});
 assert.deepEqual(calls,['www.googleapis.com','openlibrary.org']);assert.equal(result.providers[0].http_status,429);assert.equal(result.candidates[0].metadata.edition,'');assert.equal(result.candidates[0].metadata.year,'');assert.equal(result.status,'IDENTITY_INSUFFICIENT');assert.equal(result.candidates[0].rights_status,'RIGHTS_UNVERIFIED');
 assert.equal([...env.ACMS_USER_ASSETS.records.keys()].some(key=>key.includes('/covers/')),false);
});
test('audit snapshot covers a changing catalog without duplication, isolates users and preserves unavailable entries',async()=>{
 const env={...setup(),ACMS_LIBRARY_DB_URL:'postgresql://acms_recovery_bridge_login:fixture@fixture.neon.tech/db'},old=neonConfig.fetchFunction;
 neonConfig.fetchFunction=async(_url,options)=>{const {params}=JSON.parse(options.body),ids=String(params[0]).match(/[0-9a-f-]{36}/g)||[];return Response.json({fields:[{name:'id',dataTypeID:2950},{name:'source_revision',dataTypeID:2950}],rows:ids.map(id=>[id,null])});};
 try{
  const first=await auditCoverPage(env,books,ADMIN,{limit:50});assert.equal(first.items.length,5);assert.equal(first.items[0].status,'COVER_SOURCE_UNAVAILABLE');const found=[...first.items];let offset=first.next_offset;
  const changed=[{id:USER_A,title:'Added'},...books.filter(book=>book.id!==books[6].id)];
  do{const page=await auditCoverPage(env,changed,ADMIN,{offset,limit:50,snapshot_id:first.snapshot_id});found.push(...page.items);offset=page.next_offset;}while(offset!==null);
  assert.equal(found.length,12);assert.equal(new Set(found.map(item=>item.book_id)).size,12);assert.equal(found.find(item=>item.book_id===books[6].id).code,'LIBRARY_BOOK_NO_LONGER_VISIBLE');
  await assert.rejects(auditCoverPage(env,books,USER_A,{snapshot_id:first.snapshot_id}),/EXPIRED/);
 }finally{neonConfig.fetchFunction=old;}
});
test('background queue resolution reuses native delegation but rejects revoked scopes, wrong actors and banned accounts',async()=>{
 const f=fixture(),resource='https://arbor.test/mcp',connection='cover-fixture';Object.assign(f.env,{ACMS_SUPABASE_URL:'https://fixture.supabase.co',ACMS_SUPABASE_SECRET_KEY:'fixture-server-key'});
 const row={id:connection,user_id:ADMIN,audience:resource,scopes:['learning:admin'],delegation:{persistent:true,admin:true},encrypted:await seal({token:jwt(ADMIN),user:{id:ADMIN}},f.env,resource)};await f.db.put('connection:'+connection,row);
 const old=globalThis.fetch;globalThis.fetch=async()=>Response.json({id:ADMIN,email:'fixture@example.test',email_confirmed_at:'2020-01-01',banned_until:'2999-01-01'});
 try{await assert.rejects(f.object.run('/cover/resolve',{connection,user_id:ADMIN,resource}),/delegated_account_unavailable/);await assert.rejects(f.object.run('/cover/resolve',{connection,user_id:USER_A,resource}),/authorization_revoked/);await f.db.put('connection:'+connection,{...row,scopes:['learning:read']});await assert.rejects(f.object.run('/cover/resolve',{connection,user_id:ADMIN,resource}),/authorization_revoked/);}finally{globalThis.fetch=old;}
});
