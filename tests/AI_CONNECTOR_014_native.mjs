import test from 'node:test';
import assert from 'node:assert/strict';
import { neonConfig } from '@neondatabase/serverless';
import { encode } from 'fast-png';
import {readFile} from 'node:fs/promises';
import worker from '../worker/index.js';
import {fixture,grant,ADMIN,USER_A,jwt} from './AI_CONNECTOR_001_helpers.mjs';
import {memoryBucket} from './AI_CONNECTOR_014_storage.mjs';
import {acceptLearningConsent,learningConsentDocument} from '../worker/learning-consent.js';

const result=(name,type,rows)=>Response.json({fields:[{name,dataTypeID:type}],rows:rows.map(value=>[type===3802?JSON.stringify(value):value])});
test('MCP to native import preserves source identity and labels, readbacks each entry, survives cover failure and enforces founder/scoped access',async()=>{
 const f=fixture(),bucket=memoryBucket();Object.assign(f.env,{ACMS_USER_ASSETS:bucket,ACMS_SUPABASE_URL:'https://fixture.supabase.co',ACMS_SUPABASE_SECRET_KEY:'fixture-server-key',ACMS_SUPABASE_PUBLISHABLE_KEY:'fixture-key',ACMS_NEON_DATA_API_URL:'https://fixture.neon.tech/neondb/rest/v1',ACMS_LIBRARY_DB_URL:'postgresql://acms_recovery_bridge_login:fixture@fixture.neon.tech/neondb'});
 const doc=await learningConsentDocument();await acceptLearningConsent(bucket,ADMIN,{version:doc.version,content_hash:doc.content_hash,entry_point:'encephalon',affirmations:{C1:true,C2:true,C3:true,C4:true}});
 const catalog=new Map(),revisions=new Map();let creates=0;
 const original=globalThis.fetch,oldNeon=neonConfig.fetchFunction;
 const png=encode({width:120,height:180,channels:3,depth:8,data:Uint8Array.from({length:120*180*3},(_,i)=>i%255)});
 neonConfig.fetchFunction=async(_url,options)=>{
  const {query,params:p}=JSON.parse(options.body);
  if(query.includes('library_book_permissions_v3'))return Response.json({fields:[{name:'id',dataTypeID:2950},{name:'can_edit',dataTypeID:16},{name:'can_delete',dataTypeID:16},{name:'can_change_source',dataTypeID:16}],rows:[...catalog.keys()].map(id=>[id,'t','t','t'])});
  if(query.includes('unnest('))return Response.json({fields:[{name:'id',dataTypeID:2950},{name:'source_revision',dataTypeID:2950}],rows:[...catalog.keys()].map(id=>[id,revisions.get(id)])});
  if(query.includes('library_source_revision_v3'))return result('source_revision',2950,[revisions.get(p[0])||null]);
  if(query.includes('library_mutate_book_v3')){
   const [id,actor,isAdmin,action,metadata,coverVersion,,,sourceRevision]=p;
   assert.equal(actor,ADMIN);assert.equal(isAdmin,'true');
   if(action==='create'){
    if(catalog.has(id))return Response.json({message:'duplicate',code:'23505'},{status:400});
    creates++;const meta=JSON.parse(metadata);catalog.set(id,{...meta,id,status:'published',cover_version:Number(coverVersion)||0,updated_at:new Date().toISOString(),published_at:new Date().toISOString()});revisions.set(id,sourceRevision);
   }else{const book=catalog.get(id);book.cover_version=Number(coverVersion);book.updated_at=new Date().toISOString();}
   return result('book',3802,[catalog.get(id)]);
  }
  throw Error('Unexpected fixture SQL');
 };
 globalThis.fetch=async(url,options={})=>{
  const target=new URL(url);
  if(target.pathname==='/auth/v1/admin/users/'+ADMIN)return Response.json({id:ADMIN,email:'fixture@example.test',created_at:'2020-01-01',email_confirmed_at:'2020-01-01'});
  if(target.pathname==='/auth/v1/user'){const claims=JSON.parse(Buffer.from(options.headers.Authorization.split('.')[1],'base64url'));return Response.json({id:claims.sub,email:'fixture@example.test',created_at:'2020-01-01T00:00:00Z',email_confirmed_at:'2020-01-01T00:00:00Z'});}
  if(target.pathname.endsWith('/av_library_books')){let rows=[...catalog.values()];if(target.searchParams.has('id'))rows=rows.filter(book=>book.id===target.searchParams.get('id').slice(3));return Response.json(rows.map(book=>({...book,av_library_book_labels:(book.labels||[]).map((name,i)=>({av_library_labels:{id:USER_A,name,active:true}}))})));}
  if(target.pathname.endsWith('/av_library_labels'))return Response.json([{id:USER_A,name:'Latihan Soal'}]);
  if(target.hostname==='drive.google.com'&&target.pathname==='/thumbnail')return target.searchParams.get('id').includes('no_cover')?new Response('',{status:404}):new Response(png,{headers:{'Content-Type':'image/png'}});
  if(target.hostname==='drive.usercontent.google.com')return new Response('%PDF-1.7\nfixture',{status:206,headers:{'Content-Type':'application/pdf','Content-Range':'bytes 0-15/20000000'}});
  throw Error('Unexpected fixture upstream');
 };
 const handler=request=>worker.fetch(request,f.env,{waitUntil(){}});
 const call=async(g,name,args)=>{const response=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+g.tokens.access_token,Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));return response.json();};
 try{
  const g=await grant(handler,ADMIN,'arbor:read learning:read learning:write learning:admin');
  let data=await call(g,'arbor_add_book_from_drive',{source:'https://drive.google.com/file/d/source_fixture_12345/view',metadata:{title:'SOAL 1',labels:['Latihan Soal']},request_id:'native_import_fixture_001'});
  assert.equal(data.result?.isError,undefined,JSON.stringify(data));const first=data.result.structuredContent.data.book;assert.equal(creates,1);assert.equal(first.title,'SOAL 1');
  const nativeSource=await call(g,'arbor_admin_get_library_source',{book_id:first.id});assert.equal(nativeSource.result.structuredContent.data.source.private_source_url,'https://drive.google.com/file/d/source_fixture_12345/view');
  data=await call(g,'arbor_add_book_from_drive',{source:'https://drive.google.com/open?id=source_fixture_12345',metadata:{title:'Different title must not replace original'},request_id:'native_import_fixture_002'});
  assert.equal(data.result.structuredContent.data.book.id,first.id);assert.equal(data.result.structuredContent.data.book.title,'SOAL 1');assert.equal(creates,1);
  data=await call(g,'arbor_import_library_batch',{files:[{source:'https://drive.google.com/file/d/source_no_cover_12345/view',metadata:{title:'PEMBAHASAN 1',labels:['Latihan Soal']}},{source:'https://drive.google.com/drive/folders/not_a_file',metadata:{title:'Invalid'}},{source:'https://drive.google.com/file/d/source_second_12345/view',metadata:{title:'SOAL 1'}}],request_id:'native_import_batch_001'});
  assert.equal(data.result?.isError,undefined,JSON.stringify(data));const items=data.result.structuredContent.data.items;
  assert.deepEqual(items.map(item=>item.phase),['COMPLETE','FAILED','COMPLETE']);assert.equal(creates,3);assert.equal(items[0].cover.status,'COVER_RENDER_FAILED');
  data=await call(g,'arbor_list_library_cover_status',{limit:20});assert.equal(data.result?.isError,undefined,JSON.stringify(data));assert.equal(data.result.structuredContent.data.result.items.length,3);
  data=await call(g,'arbor_admin_batch_render_library_covers',{book_ids:[first.id],request_id:'native_cover_batch_001'});assert.equal(data.result?.isError,undefined,JSON.stringify(data));assert.equal(data.result.structuredContent.data.state,'complete');
  const runId=data.result.structuredContent.data.result.result.run_id;
  const registeredOperationId=data.result.structuredContent.data.operation_id;
  assert.ok(runId);assert.equal(data.result.structuredContent.data.result.result.counts.QUEUED,1);
  const background=[];await worker.scheduled({cron:'* * * * *'},f.env,{waitUntil(promise){background.push(promise);}});await Promise.all(background);
  data=await call(g,'arbor_admin_get_cover_repair_report',{run_id:runId});assert.equal(data.result.structuredContent.data.result.phase,'COMPLETE');assert.equal(data.result.structuredContent.data.result.items[0].result.kept,true);assert.equal(creates,3);
  const entry=[...(await f.db.list({prefix:'operation-v2:'}))].find(([key])=>key.endsWith(':arbor_admin_batch_render_library_covers:native_cover_batch_001'));
  await f.db.put(entry[0],{...entry[1],phase:'UNCERTAIN'});
  data=await call(g,'arbor_admin_batch_render_library_covers',{book_ids:[first.id],request_id:'native_cover_batch_001'});
  assert.equal(data.result.structuredContent.data.operation_id,registeredOperationId);assert.equal(data.result.structuredContent.data.result.result.phase,'QUEUED');assert.equal((await f.db.get(entry[0])).phase,'COMPLETE');assert.equal(creates,3);
  const nonAdmin=await grant(handler,USER_A,'learning:admin learning:read');data=await call(nonAdmin,'arbor_admin_render_library_cover',{book_id:first.id,request_id:'native_no_admin_001'});assert.ok(data.error||data.result?.isError);
  await acceptLearningConsent(bucket,USER_A,{version:doc.version,content_hash:doc.content_hash,entry_point:'encephalon',affirmations:{C1:true,C2:true,C3:true,C4:true}});
  const deniedSource=await handler(new Request('https://arbor.test/api/learning/library/admin-source?book_id='+first.id,{headers:{Authorization:'Bearer '+jwt(USER_A)}}));assert.equal(deniedSource.status,403);
  const deniedHealth=await handler(new Request('https://arbor.test/api/learning/library/health?book_id='+first.id,{headers:{Authorization:'Bearer '+jwt(USER_A)}}));assert.equal(deniedHealth.status,403);
  const normalCover=await handler(new Request('https://arbor.test/api/learning/library/books/'+first.id+'/cover',{headers:{Authorization:'Bearer '+jwt(USER_A)}}));assert.equal(normalCover.status,200);
  const oldCover=await handler(new Request('https://arbor.test/api/learning/library/books/'+first.id+'/cover?version=1',{headers:{Authorization:'Bearer '+jwt(USER_A)}}));assert.equal(oldCover.status,403);
  const fixtures=JSON.parse(await readFile(new URL('./fixtures/library-cover-images.json',import.meta.url),'utf8')),coverBytes=Buffer.from(fixtures.webp,'base64'),form=new FormData();
  form.set('metadata',JSON.stringify({title:'Manual cover retained',source:'https://drive.google.com/file/d/source_manual_12345/view'}));form.set('cover',new Blob([coverBytes],{type:'image/webp'}),'cover.webp');
  const manual=await handler(new Request('https://arbor.test/api/learning/library/admin-books',{method:'POST',headers:{Authorization:'Bearer '+jwt(ADMIN),Origin:'https://arbor.test'},body:form}));
  assert.equal(manual.status,201,await manual.clone().text());const published=await manual.json();assert.equal(published.cover.provider,'manual');
  const stored=await bucket.get(`__learning/library/covers/${published.book.id}/v${published.book.cover_version}.webp`);assert.deepEqual(new Uint8Array(await stored.arrayBuffer()),new Uint8Array(coverBytes));
  const denied=await handler(new Request('https://arbor.test/api/learning/library/cover-management',{method:'POST',headers:{Authorization:'Bearer '+jwt(USER_A),Origin:'https://arbor.test','Content-Type':'application/json'},body:JSON.stringify({action:'repair',book_id:first.id,is_admin:true})}));assert.equal(denied.status,403);
  assert.ok([...bucket.records.keys()].some(key=>key.includes('/audit/learning-library/')));
 }finally{globalThis.fetch=original;neonConfig.fetchFunction=oldNeon;}
});
