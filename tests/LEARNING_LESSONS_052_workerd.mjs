import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {randomUUID} from 'node:crypto';

test('workerd and real R2 conditional writes publish private HTML and retain every concurrent committed item',async()=>{
 const built=await build({stdin:{resolveDir:process.cwd(),contents:`
 import {handleLessonRequest,lessonRoute} from './worker/learning-lessons.js';
 export default{fetch(request,env){const route=lessonRoute(new URL(request.url).pathname);if(!route)return new Response(null,{status:404});return handleLessonRequest(request,env,route,{
 authenticate:async r=>({user:{id:'10000000-0000-4000-8000-000000000001'}}),authorizeAdmin:async()=>true,access:async()=>({allowed:false}),
 readCatalog:async()=>({blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'}]}]}),sameOrigin:r=>r.headers.get('Origin')==='https://fixture.test',
 readJson:async r=>r.json(),json:(data,status,headers)=>Response.json(data,{status,headers}),fail:(code,message,status)=>Response.json({ok:false,error:{code,message}},{status})});}};
 `},bundle:true,format:'esm',platform:'browser',write:false});
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',r2Buckets:['ACMS_USER_ASSETS']}));
 const base='https://fixture.test/api/learning/lessons/foundation-medicine-1/bismillah';
 const call=async(route,body)=>{const response=await mf.dispatchFetch(base+route,{method:body?'POST':'GET',headers:{Origin:'https://fixture.test'},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,data:await response.json(),cookie:response.headers.get('Set-Cookie')?.split(';')[0]};};
 try{
  const consent=await call('/consent');await call('/consent',{version:consent.data.document.version,content_hash:consent.data.document.content_hash,agreed:true});
  const body=title=>({id:randomUUID(),title,kind:'html',html:'<!doctype html><html><body><button>Interaktif</button></body></html>',expected_revision:''});const a=body('A'),b=body('B');
  const concurrent=await Promise.all([call('/materials',a),call('/materials',b)]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[201,409]);
  const catalog=await call('/catalog');assert.equal(catalog.data.materials.length,1);
  const retry=await call('/materials',{...(concurrent[0].status===409?a:b),expected_revision:catalog.data.revision});assert.equal(retry.status,201);
  assert.equal((await call('/catalog')).data.materials.length,2);
  const issued=await call('/materials/'+a.id+'/view-ticket',{});const view=await mf.dispatchFetch('https://fixture.test'+issued.data.view_path,{headers:{Cookie:issued.cookie}});assert.equal(view.status,200);assert.match(await view.text(),/Interaktif/);
  assert.equal((await mf.dispatchFetch('https://fixture.test'+issued.data.view_path,{headers:{Cookie:issued.cookie}})).status,403);
 }finally{await mf.dispose();}
});
