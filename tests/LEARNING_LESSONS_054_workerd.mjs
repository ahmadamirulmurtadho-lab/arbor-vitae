import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
test('real workerd/R2 accepts exactly 200 MiB through bounded chunks, publishes via a stream and serves byte-identical HTML', {timeout:180000},async()=>{
 const built=await build({stdin:{resolveDir:process.cwd(),contents:`import {handleLessonRequest,lessonRoute} from './worker/learning-lessons.js';export default {fetch(request,env){return handleLessonRequest(request,env,lessonRoute(new URL(request.url).pathname),{authenticate:async()=>({user:{id:'10000000-0000-4000-8000-000000000001'}}),authorizeAdmin:async()=>true,access:async()=>({allowed:false}),readCatalog:async()=>({blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'}]}]}),sameOrigin:()=>true,readJson:async r=>r.json(),json:(d,s,h)=>Response.json(d,{status:s,headers:h}),fail:(code,message,status)=>Response.json({error:{code,message}},{status})});}};`},bundle:true,format:'esm',platform:'browser',write:false});
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',r2Buckets:['ACMS_USER_ASSETS']}));
 const base='https://fixture.test/api/learning/lessons/foundation-medicine-1/bismillah';
 const call=async(path,body)=>{const r=await mf.dispatchFetch(base+path,{method:'POST',body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
 try{
  const doc=await mf.dispatchFetch(base+'/consent').then(r=>r.json());await call('/consent',{version:doc.document.version,content_hash:doc.document.content_hash,agreed:true});
  const id=randomUUID(),size=200*1024*1024,partSize=8*1024*1024;
  assert.equal((await call('/materials/'+id+'/upload',{action:'start',total_bytes:size+1,fingerprint:'0'.repeat(64)})).status,413);
  const first=Buffer.alloc(partSize,32);first.set(Buffer.from('<!doctype html><html><body><button id="test">Interact</button><!--'));const rest=Buffer.alloc(partSize,32),last=Buffer.alloc(partSize,32);last.set(Buffer.from('--></body></html>'),last.length-17);
  const expected=createHash('sha256');
  assert.equal((await call('/materials/'+id+'/upload',{action:'start',total_bytes:size,fingerprint:'1'.repeat(64)})).status,200);
  for(let i=0;i<25;i++){
   const bytes=i===0?first:i===24?last:rest;expected.update(bytes);
   const r=await mf.dispatchFetch(base+'/materials/'+id+'/upload?part='+i,{method:'POST',headers:{'X-Arbor-Content-SHA256':sha(bytes)},body:bytes});assert.equal(r.status,200,await r.text());
  }
  const saved=await call('/materials',{id,title:'Controlled 200 MiB HTML fixture',kind:'html',upload_id:id,expected_revision:''});assert.equal(saved.status,201,JSON.stringify(saved.data));assert.equal(saved.data.material.total_bytes,size);
  const head=await mf.dispatchFetch(base+'/materials/'+id+'/content',{method:'HEAD'});assert.equal(head.headers.get('Content-Length'),String(size));
  const response=await mf.dispatchFetch(base+'/materials/'+id+'/content');assert.equal(response.status,200);assert.match(response.headers.get('Content-Security-Policy'),/sandbox allow-scripts allow-modals/);
  const actual=createHash('sha256');let length=0;for await(const bytes of response.body){actual.update(bytes);length+=bytes.length;}assert.equal(length,size);assert.equal(actual.digest('hex'),expected.digest('hex'));
 }finally{await mf.dispose();}
});
