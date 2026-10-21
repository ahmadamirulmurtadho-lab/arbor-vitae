import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

const owner='10000000-0000-4000-8000-000000000001',other='20000000-0000-4000-8000-000000000002';
test('060 real workerd/R2 serializes owner key provisioning and retains encrypted Notes across a Worker restart',async()=>{
 const contents=`import {handleFocusNotes} from './worker/focus-notes.js';
 let environment;
 globalThis.fetch=async(input,options={})=>{
  const url=new URL(input);if(url.hostname!=='fixture.neon.test')throw Error('Unexpected upstream');
  const user=new Headers(options.headers).get('Authorization').slice(7),method=options.method||'GET',bucket=environment.ACMS_USER_ASSETS,prefix='fixture-db/'+user+'/',list=await bucket.list({prefix});
  let rows=await Promise.all(list.objects.map(async item=>({key:item.key,row:await (await bucket.get(item.key)).json()})));
  for(const field of ['id','updated_at'])if(url.searchParams.has(field))rows=rows.filter(item=>item.row[field]===url.searchParams.get(field).slice(3));
  if(url.searchParams.has('content_cipher'))rows=rows.filter(item=>item.row.content_cipher?.startsWith('sv2.'));
  if(method==='GET')return Response.json(rows.slice(Number(url.searchParams.get('offset')||0),Number(url.searchParams.get('offset')||0)+Number(url.searchParams.get('limit')||500)).map(item=>item.row));
  if(method==='POST'){
   const result=[];for(const row of JSON.parse(options.body)){const key=prefix+row.id;if(await bucket.get(key))return Response.json({}, {status:409});row.updated_at=crypto.randomUUID();await bucket.put(key,JSON.stringify(row));result.push(row);}return Response.json(result);
  }
  if(method==='PATCH'){const patch=JSON.parse(options.body);for(const item of rows){Object.assign(item.row,patch,{updated_at:crypto.randomUUID()});await bucket.put(item.key,JSON.stringify(item.row));}}
  if(method==='DELETE')for(const item of rows)await bucket.delete(item.key);
  return Response.json(rows.map(item=>item.row));
 };
 export default {async fetch(request,env){environment=env;return await handleFocusNotes(request,env,{authenticate:async r=>{const id=r.headers.get('Authorization')?.slice(7);return id?{user:{id}}:{error:Response.json({}, {status:401})};},dispatch:async()=>Response.json({access:{allowed:true}})})||new Response('',{status:404});}};`;
 const built=await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
 const config=(suffix='')=>convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text+suffix,compatibilityDate:'2026-08-15',r2Buckets:['ACMS_USER_ASSETS'],bindings:{AV_CONNECTOR_ORIGIN:'https://notes.test',AV_CONNECTOR_SESSION_KEY:'ab'.repeat(32),ACMS_NEON_DATA_API_URL:'https://fixture.neon.test/rest/v1'}});
 const mf=new Miniflare(config());
 const call=async(body,user=owner,origin='https://notes.test')=>{const response=await mf.dispatchFetch('https://notes.test/api/focus-notes',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+user,'Content-Type':'application/json'},body:JSON.stringify(body)});return{status:response.status,data:await response.json()};};
 try{
  const ids=Array.from({length:6},()=>crypto.randomUUID());
  const results=await Promise.all(ids.map((id,i)=>call({method:'POST',body:{id,content:'Private Note '+i}})));
  for(const result of results)assert.equal(result.status,200,JSON.stringify(result));
  const bucket=await mf.getR2Bucket('ACMS_USER_ASSETS'),keys=await bucket.list({prefix:'__private/focus-notes/keys/'});assert.equal(keys.objects.length,1);
  const raw=await (await bucket.get('fixture-db/'+owner+'/'+ids[0])).text();assert.ok(raw.includes('sv2.'));assert.ok(!raw.includes('Private Note'));
  await mf.setOptions(config('\n// restart fixture isolate'));
  const loaded=await call({method:'GET'});assert.equal(loaded.data.data.length,6);assert.ok(loaded.data.data.every(row=>row.content.startsWith('Private Note')));
  assert.equal((await call({method:'GET'},other)).data.data.length,0);
  assert.equal((await call({method:'PATCH',query:{id:'eq.'+ids[0]},body:{content:'Cross account'}},other)).status,404);
  assert.equal((await call({method:'GET'},owner,'https://evil.test')).status,403);
  const changed=await call({method:'PATCH',query:{id:'eq.'+ids[0]},body:{content:'Readback replacement'}});assert.equal(changed.data.data[0].content,'Readback replacement');
  assert.equal((await call({method:'DELETE',query:{id:'eq.'+ids[0]}})).status,200);
  assert.equal((await call({method:'GET'})).data.data.length,5);
 }finally{await mf.dispose();}
});
