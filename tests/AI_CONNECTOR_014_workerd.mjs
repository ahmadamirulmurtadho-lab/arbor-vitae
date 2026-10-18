import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

test('SQLite Durable Object persists fenced operations across runtime restart and isolates independent resources',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'arbor-operations-049-'));
 const built=await build({stdin:{contents:`export {ArborConnectorStore} from './worker/connector/store.js';import {store} from './worker/connector/store.js';export default{async fetch(r,e){try{return Response.json(await store(e,new URL(r.url).pathname,await r.json()))}catch(error){return Response.json({code:error.message},{status:error.status||500})}}}`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
 const start=()=>new Miniflare({...convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',durableObjects:{AV_CONNECTOR_STORE:{className:'ArborConnectorStore',useSQLite:true}},bindings:{AV_CONNECTOR_SESSION_KEY:'ef'.repeat(32)}}),resourcePersistencePath:root,isolatedResourcePersistencePath:root});
 let mf=start();
 const call=async(route,body)=>{const r=await mf.dispatchFetch('https://fixture.test'+route,{method:'POST',body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
 const identity={protocol:2,connection:'fixture-connection',user_id:'fixture-account',tool:'arbor_add_book_from_drive',id:'fixture_request_001',digest:'fixture-digest',resource:'library:source:one'};
 try{
  const begun=await call('/idempotency/begin',identity);assert.equal(begun.status,200);assert.equal(begun.data.phase,'VALIDATING');
  const owner={...identity,token:begun.data.token,fence:begun.data.fence};
  const unrelated=await Promise.all(Array.from({length:20},(_,i)=>call('/idempotency/begin',{...identity,id:'other_'+i,digest:'digest_'+i,resource:'library:source:'+i})));assert.equal(unrelated.filter(item=>item.data.state==='new').length,20);
  const queued=await call('/idempotency/begin',{...identity,id:'contender_request_001',digest:'contender'});assert.equal(queued.data.phase,'QUEUED');
  assert.equal((await call('/idempotency/phase',{...owner,phase:'EXECUTING'})).status,200);
  assert.equal((await call('/idempotency/finish',{...owner,phase:'COMPLETE',result:{book_id:'fixture-book',readback:true}})).status,200);
  await mf.dispose();mf=start();
  const replay=await call('/idempotency/begin',identity);assert.equal(replay.data.phase,'COMPLETE');assert.equal(replay.data.result.readback,true);
  assert.equal((await call('/idempotency/begin',{...identity,digest:'changed'})).status,409);
  assert.equal((await call('/idempotency/finish',{...owner,phase:'FAILED',result:{}})).status,409);
  const resumed=await call('/idempotency/begin',{...identity,id:'contender_request_001',digest:'contender'});assert.equal(resumed.data.state,'new');assert.ok(resumed.data.fence>owner.fence);
 }finally{await mf.dispose();await rm(root,{recursive:true,force:true});}
});
