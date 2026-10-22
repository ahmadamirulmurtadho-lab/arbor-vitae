import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,rm,statfs} from 'node:fs/promises';
import {tmpdir,freemem} from 'node:os';
import {join} from 'node:path';
import {request as httpRequest} from 'node:http';
import {Readable} from 'node:stream';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// Fresh loopback connections avoid Miniflare's internal dispatch pool for this long stream.
function localRequest(url,{method='GET',headers={},body}={}){
 assert.equal(url.protocol,'http:');assert.equal(url.hostname,'127.0.0.1');
 return new Promise((resolve,reject)=>{
  const request=httpRequest(url,{method,headers,agent:false},incoming=>{
   const responseHeaders=new Headers();for(const [name,value] of Object.entries(incoming.headers))if(value!==undefined)responseHeaders.set(name,Array.isArray(value)?value.join(', '):value);
   if(method==='HEAD'){incoming.resume();resolve(new Response(null,{status:incoming.statusCode,headers:responseHeaders}));}
   else resolve(new Response(Readable.toWeb(incoming),{status:incoming.statusCode,headers:responseHeaders}));
  });
  request.on('error',reject);request.setTimeout(120000,()=>request.destroy(Object.assign(Error('Local workerd request timed out'),{code:'LOCAL_WORKER_TIMEOUT'})));request.end(body);
 });
}
test('real workerd/R2 accepts exactly 200 MiB through bounded chunks, publishes via a stream and serves byte-identical HTML', {timeout:180000},async()=>{
 const temporaryRoot=await mkdtemp(join(tmpdir(),'arbor-html-200m-'));
 let mf,stage='storage preflight';
 const phase=value=>{stage=value;console.log('HTML_200MIB_STAGE '+value);};
 try{
 const disk=await statfs(temporaryRoot),freeBytes=disk.bavail*disk.bsize;
 console.log(JSON.stringify({fixture:'HTML_200MIB_LOCAL',platform:process.platform,node:process.version,temp_directory:temporaryRoot,free_disk_bytes:freeBytes,free_memory_bytes:freemem()}));
 assert.ok(freeBytes>=1024*1024*1024,'The 200 MiB fixture requires at least 1 GiB free on the temporary drive. Set TEMP and TMP to the development cache on D:.');
 phase('start local workerd');
 const built=await build({stdin:{resolveDir:process.cwd(),contents:`import {handleLessonRequest,lessonRoute} from './worker/learning-lessons.js';export default {fetch(request,env){return handleLessonRequest(request,env,lessonRoute(new URL(request.url).pathname),{authenticate:async()=>({user:{id:'10000000-0000-4000-8000-000000000001'}}),authorizeAdmin:async()=>true,access:async()=>({allowed:false}),readCatalog:async()=>({blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'}]}]}),sameOrigin:()=>true,readJson:async r=>r.json(),json:(d,s,h)=>Response.json(d,{status:s,headers:h}),fail:(code,message,status)=>Response.json({error:{code,message}},{status})});}};`},bundle:true,format:'esm',platform:'browser',write:false});
 mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',resourcePersistencePath:join(temporaryRoot,'state'),resourceTmpPath:join(temporaryRoot,'runtime'),modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',r2Buckets:['ACMS_USER_ASSETS']}));
 const origin=await mf.ready;
 const base=new URL('/api/learning/lessons/foundation-medicine-1/bismillah',origin).href;
 const request=(path,options)=>localRequest(new URL(base+path),options);
 const call=async(path,body)=>{const r=await request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
  phase('consent and upload session');
  const doc=await request('/consent').then(r=>r.json());await call('/consent',{version:doc.document.version,content_hash:doc.document.content_hash,agreed:true});
  const id=randomUUID(),size=200*1024*1024,partSize=8*1024*1024;
  assert.equal((await call('/materials/'+id+'/upload',{action:'start',total_bytes:size+1,fingerprint:'0'.repeat(64)})).status,413);
  const first=Buffer.alloc(partSize,32);first.set(Buffer.from('<!doctype html><html><body><button id="test">Interact</button><!--'));const rest=Buffer.alloc(partSize,32),last=Buffer.alloc(partSize,32);last.set(Buffer.from('--></body></html>'),last.length-17);
  const expected=createHash('sha256');
  assert.equal((await call('/materials/'+id+'/upload',{action:'start',total_bytes:size,fingerprint:'1'.repeat(64)})).status,200);
  for(let i=0;i<25;i++){
   stage='upload part '+(i+1)+'/25';
   const bytes=i===0?first:i===24?last:rest;expected.update(bytes);
   const r=await request('/materials/'+id+'/upload?part='+i,{method:'POST',headers:{'Content-Length':String(bytes.length),'X-Arbor-Content-SHA256':sha(bytes)},body:bytes});assert.equal(r.status,200,await r.text());
   if((i+1)%5===0)phase('uploaded '+(i+1)+'/25 parts');
  }
  phase('publish 200 MiB');
  const saved=await call('/materials',{id,title:'Controlled 200 MiB HTML fixture',kind:'html',upload_id:id,expected_revision:''});assert.equal(saved.status,201,JSON.stringify(saved.data));assert.equal(saved.data.material.total_bytes,size);
  phase('read back 200 MiB');
  const head=await request('/materials/'+id+'/content',{method:'HEAD'});assert.equal(head.headers.get('Content-Length'),String(size));
  const response=await request('/materials/'+id+'/content');assert.equal(response.status,200);assert.match(response.headers.get('Content-Security-Policy'),/sandbox allow-scripts allow-modals/);
  const actual=createHash('sha256');let length=0;for await(const bytes of response.body){actual.update(bytes);length+=bytes.length;}assert.equal(length,size);assert.equal(actual.digest('hex'),expected.digest('hex'));
  phase('byte-identical SHA256 verified');
 }catch(error){throw new Error('HTML 200 MiB local test failed at '+stage+' ('+(error.cause?.code||error.code||error.name)+'). Deployment remains blocked.',{cause:error});}
 finally{try{await mf?.dispose();}finally{await rm(temporaryRoot,{recursive:true,force:true,maxRetries:5,retryDelay:200});}}
});
