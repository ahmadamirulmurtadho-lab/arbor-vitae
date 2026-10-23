import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleConnector} from '../worker/connector/index.js';
import {fixture,grant,ADMIN,USER_A} from './AI_CONNECTOR_001_helpers.mjs';
function setup(){
 const f=fixture(),writes=[];const revision='2026-10-23T21:00:00.000Z';
 const handler=request=>handleConnector(request,f.env,{authenticate:f.authenticate,dispatch:async request=>{
  const path=new URL(request.url).pathname;
  if(request.method==='GET'){
   if(path==='/api/maintainer-library-labels')return Response.json({ok:true,labels:[{id:USER_A,name:'Neurologi',updated_at:revision}]});
   if(path==='/api/maintainer-learning')return Response.json({ok:true,catalog:{updated_at:revision,blocks:[{id:'cnd',name:'CnD',subjects:[{id:'neuro',name:'Neurologi'}]}]}});
   if(path.endsWith('/catalog'))return Response.json({ok:true,revision:'r1',materials:[{id:USER_A,title:'Materi'}]});
  }
  const body=await request.json();writes.push({path,body});
  if(path==='/api/maintainer-library-labels')return Response.json({ok:true,label:{id:body.label_id||USER_A,...body.changes}});
  if(path==='/api/maintainer-learning')return Response.json({ok:true,catalog:body.catalog});
  return Response.json({ok:true,material:{id:USER_A,...body.fields},revision:'r2'});
 }});
 const call=async(g,name,args)=>{const response=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+g.tokens.access_token,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));return response.json();};
 return {handler,call,writes,revision};
}
test('category and class tools require administrator role, preserve subjects and reject stale revisions',async()=>{
 const f=setup(),admin=await grant(f.handler,ADMIN,'learning:admin'),user=await grant(f.handler,USER_A,'learning:admin');
 const denied=await f.call(user,'arbor_admin_add_library_category',{changes:{name:'Privileged'},request_id:'category_denied_063'});assert.ok(denied.error);assert.equal(f.writes.length,0);
 const changed=await f.call(admin,'arbor_admin_update_library_category',{label_id:USER_A,expected_updated_at:f.revision,changes:{name:'Neurology'},request_id:'category_update_063'});assert.equal(changed.result.structuredContent.data.state,'complete');
 const stale=await f.call(admin,'arbor_admin_update_library_category',{label_id:USER_A,expected_updated_at:'stale',changes:{name:'Oops'},request_id:'category_stale_063'});assert.equal(stale.result.structuredContent.data.state,'failed');assert.equal(f.writes.length,1);
 const saved=await f.call(admin,'arbor_admin_save_learning_class',{class_id:'cnd',name:'CnD updated',active:true,expected_updated_at:f.revision,request_id:'learning_class_063'});assert.equal(saved.result.structuredContent.data.state,'complete');assert.deepEqual(f.writes[1].body.catalog.blocks[0].subjects,[{id:'neuro',name:'Neurologi'}]);
});
test('lesson metadata uses exact native path and revision, preserving content',async()=>{
 const f=setup(),admin=await grant(f.handler,ADMIN,'learning:admin');
 const result=await f.call(admin,'arbor_admin_update_lesson_metadata',{block_id:'cnd',subject_id:'neuro',material_id:USER_A,expected_revision:'r1',fields:{title:'Materi baru'},request_id:'lesson_metadata_063'});
 assert.equal(result.result.structuredContent.data.state,'complete');assert.equal(f.writes[0].path,`/api/learning/lessons/cnd/neuro/materials/${USER_A}/metadata`);assert.deepEqual(f.writes[0].body,{expected_revision:'r1',fields:{title:'Materi baru'}});
});
