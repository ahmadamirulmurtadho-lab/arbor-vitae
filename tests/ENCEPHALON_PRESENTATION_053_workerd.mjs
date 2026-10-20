import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

test('real R2 CAS protects global text and classes added to the canonical catalog remain isolated in workerd',async()=>{
 const built=await build({stdin:{resolveDir:process.cwd(),contents:`
 import {handleLessonRequest,lessonRoute} from './worker/learning-lessons.js';
 import {handleLibraryPresentation} from './worker/learning-library-presentation.js';
 const deps={authenticate:async()=>({user:{id:'10000000-0000-4000-8000-000000000001'}}),authorizeAdmin:async()=>true,access:async()=>({allowed:true}),
 readCatalog:async env=>JSON.parse(await(await env.ACMS_USER_ASSETS.get('__learning/catalog/catalog.json')).text()),sameOrigin:r=>r.headers.get('Origin')==='https://fixture.test',readJson:async r=>r.json(),json:(data,status,headers)=>Response.json(data,{status,headers}),fail:(code,message,status)=>Response.json({ok:false,error:{code,message}},{status})};
 export default{async fetch(request,env){const path=new URL(request.url).pathname;if(path==='/fixture/catalog'){await env.ACMS_USER_ASSETS.put('__learning/catalog/catalog.json',await request.text());return Response.json({ok:true});}if(path==='/api/learning/library/presentation')return handleLibraryPresentation(request,env,deps);const route=lessonRoute(path);return route?handleLessonRequest(request,env,route,deps):new Response(null,{status:404});}};
 `},bundle:true,format:'esm',platform:'browser',write:false});
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',r2Buckets:['ACMS_USER_ASSETS']}));
 const call=async(path,body)=>{const response=await mf.dispatchFetch('https://fixture.test'+path,{method:body?'POST':'GET',headers:{Origin:'https://fixture.test'},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,data:await response.json()};};
 const a='/api/learning/lessons/foundation-medicine-1/bismillah',b='/api/learning/lessons/foundation-medicine-1/kelas-b';
 const accept=async base=>{const {data}=await call(base+'/consent');return call(base+'/consent',{version:data.document.version,content_hash:data.document.content_hash,agreed:true});};
 try{
  const competing=await Promise.all(['A','B'].map(title=>call('/api/learning/library/presentation',{expected_revision:'',fields:{title}})));assert.deepEqual(competing.map(x=>x.status).sort(),[200,409]);
  await call('/fixture/catalog',{blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'}]}]});await accept(a);
  const material={id:randomUUID(),title:'Materi kelas A',kind:'html',html:'<html><body>A</body></html>',expected_revision:''};assert.equal((await call(a+'/materials',material)).status,201);
  await call('/fixture/catalog',{blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'},{id:'kelas-b'}]}]});
  assert.equal((await call(b+'/catalog')).data.materials.length,0);assert.equal((await call(b+'/consent')).data.accepted,false);await accept(b);
  assert.equal((await call(b+'/materials',{...material,title:'Materi kelas B',html:'<html><body>B</body></html>'})).status,201);
  assert.equal((await call(a+'/catalog')).data.materials[0].title,'Materi kelas A');assert.equal((await call(b+'/catalog')).data.materials[0].title,'Materi kelas B');
 }finally{await mf.dispose();}
});
