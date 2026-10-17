import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {handleConnector} from '../worker/connector/index.js';
import {acceptLearningConsent,learningConsentDocument} from '../worker/learning-consent.js';
import {cleanThalamusCatalog,defaultThalamusCatalog,readThalamusCatalog,saveThalamusCatalog,readThalamusFavorites,setThalamusFavorite,THALAMUS_CATALOG_KEY} from '../worker/thalamus.js';
import {fixture,grant,ADMIN} from './AI_CONNECTOR_001_helpers.mjs';

test('Real Thalamus handlers: initial revision, large save receipt, 17 additions, replay and stale-write protection',async t=>{
  const f=fixture(),writes=[];
  Object.assign(f.env,{ACMS_SUPABASE_URL:'https://auth-fixture.supabase.co',ACMS_SUPABASE_PUBLISHABLE_KEY:'fixture'});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.ok(String(url).endsWith('/auth/v1/user'),'only fixture authentication may call upstream');
    const auth=await f.authenticate(new Request(url,options));
    return auth.error||Response.json({...auth.user,created_at:'2020-01-01T00:00:00Z'});
  });
  const consent=await learningConsentDocument();
  await acceptLearningConsent(f.env.ACMS_USER_ASSETS,ADMIN,{version:consent.version,content_hash:consent.content_hash,entry_point:'thalamus',affirmations:{C1:true,C2:true,C3:true,C4:true}});
  const handler=request=>handleConnector(request,f.env,{authenticate:f.authenticate,dispatch:async request=>{
    if(request.method==='POST'&&new URL(request.url).pathname==='/api/learning/thalamus/catalog')writes.push(await request.clone().json());
    return worker.fetch(request,f.env,{});
  }});
  const g=await grant(handler,ADMIN,'learning:read learning:admin');
  const call=async(name,args={})=>{
    const response=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+g.tokens.access_token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));
    const reply=await response.json();assert.equal(response.status,200,JSON.stringify(reply));return reply.result;
  };
  const before=(await call('arbor_list_thalamus')).structuredContent.data.catalog;
  assert.equal(before.revision,'');assert.equal(before.resources.length,117);
  assert.ok(Buffer.byteLength(JSON.stringify(before))>32768,'actual catalog exceeds former response limit');
  const resource={id:'fixture-question-bank-0',name:'Fixture Question Bank',organization:'Fixture',specialty:'Pathology',type:'Question bank',description:'Fixture-only source for native contract regression.',access:'unverified',url:'https://fixture-bank.org/questions/0',category_id:'pathology',published:true,verification_status:'pending'};
  const args={resource,expected_revision:before.revision,request_id:'thalamus_initial_revision_fixture_01'};
  const first=await call('arbor_admin_save_thalamus_resource',args);
  assert.equal(first.structuredContent.data.state,'complete',JSON.stringify(first));
  assert.equal(first.structuredContent.data.result.resource.id,resource.id);
  assert.ok(first.structuredContent.data.result.catalog_revision);
  assert.ok(Buffer.byteLength(JSON.stringify(first))<10000,'receipt contains saved resource rather than full catalog');
  assert.deepEqual(await call('arbor_admin_save_thalamus_resource',args),first);assert.equal(writes.length,1);
  const stale=await call('arbor_admin_save_thalamus_resource',{...args,resource:{...resource,id:'stale-resource'},request_id:'thalamus_stale_revision_fixture_02'});
  assert.equal(stale.structuredContent.data.state,'failed');assert.equal(stale.structuredContent.data.result.code,'native_revision_changed');assert.equal(writes.length,1);
  for(let i=1;i<17;i++){
    const saved=await call('arbor_add_thalamus_link',{url:'https://fixture-bank.org/questions/'+i,name:'Fixture Question Bank '+i,category_id:'pathology',request_id:'thalamus_bulk_fixture_'+String(i).padStart(3,'0')});
    assert.equal(saved.structuredContent.data.state,'complete',JSON.stringify(saved));
  }
  const after=(await call('arbor_list_thalamus')).structuredContent.data.catalog;
  assert.equal(after.resources.length,134);assert.equal(writes.length,17);
  for(const original of before.resources)assert.deepEqual(after.resources.find(item=>item.id===original.id),original);
  assert.deepEqual(after.categories,before.categories);
  assert.equal(after.resources.filter(item=>item.url.startsWith('https://fixture-bank.org/')).length,17);
  const id=after.resources.find(item=>item.url==='https://fixture-bank.org/questions/16').id;
  const edited=await call('arbor_admin_save_thalamus_resource',{resource:{...resource,id,name:'Updated fixture',url:'https://fixture-bank.org/questions/16'},expected_revision:after.revision,request_id:'thalamus_edit_revision_fixture_03'});
  assert.equal(edited.structuredContent.data.state,'complete');assert.equal(edited.structuredContent.data.result.resource.name,'Updated fixture');
  const stored=JSON.parse(f.records.get(THALAMUS_CATALOG_KEY));assert.equal(stored.resources.length,134);
});

test('Legacy null revision normalizes without writing; source and favorite counts have no fixed ceiling',async()=>{
  const base=defaultThalamusCatalog();
  assert.equal(cleanThalamusCatalog({...base,revision:null}).revision,'');
  const resources=[...base.resources,...Array.from({length:2305-base.resources.length},(_,i)=>({...base.resources[0],id:'capacity-fixture-'+i,url:'https://fixture-bank.org/'+i}))];
  const f=fixture(),catalog=await saveThalamusCatalog(f.env.ACMS_USER_ASSETS,{...base,resources},'');
  assert.equal(catalog.resources.length,2305);assert.equal((await readThalamusCatalog(f.env.ACMS_USER_ASSETS)).resources.length,2305);
  const favoriteKey='__learning/thalamus/favorites/'+ADMIN+'.json';
  f.records.set(favoriteKey,JSON.stringify({ids:resources.map(item=>item.id)}));
  assert.equal((await readThalamusFavorites(f.env.ACMS_USER_ASSETS,ADMIN)).ids.length,2305);
  await setThalamusFavorite(f.env.ACMS_USER_ASSETS,ADMIN,'one-more-favorite',true);
  assert.equal((await readThalamusFavorites(f.env.ACMS_USER_ASSETS,ADMIN)).ids.length,2306);
});
