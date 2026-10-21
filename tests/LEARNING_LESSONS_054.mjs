import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PDFJS_RUNTIME_HASHES} from '../scripts/verify-pdfjs-runtime.mjs';
import {runInNewContext} from 'node:vm';
import {randomUUID,createHash,webcrypto} from 'node:crypto';
import {encode} from 'fast-png';
import {lessonFixture,lessonBase} from './helpers/lesson-fixture.mjs';
import {LESSON_HTML_LIMIT,LESSON_HTML_PART_BYTES} from '../worker/learning-lesson-upload.js';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function part(f,id,index,bytes,{role='admin',digest=sha(bytes),base=lessonBase}={}){
 const response=await f.dispatch(new Request('https://fixture.test'+base+'/materials/'+id+'/upload?part='+index,{method:'POST',headers:{Authorization:'Bearer '+role,Origin:'https://fixture.test','X-Arbor-Content-SHA256':digest},body:bytes}));return {status:response.status,data:await response.json()};
}
test('HTML chunk upload resumes safely, verifies hashes, denies other actors/classes, rejects overflow and streams exact ranges',async()=>{
 const f=lessonFixture(),id=randomUUID(),bytes=Buffer.alloc(LESSON_HTML_PART_BYTES+27,32);bytes.set(Buffer.from('<!doctype html><html><body>'));bytes.set(Buffer.from('</body></html>'),bytes.length-14);await f.agree();
 const start={action:'start',total_bytes:bytes.length,fingerprint:sha(bytes)};
 assert.equal(LESSON_HTML_LIMIT,200*1024*1024);
 assert.equal((await f.call('/materials/'+id+'/upload',{...start,total_bytes:LESSON_HTML_LIMIT+1})).status,413);
 assert.equal((await f.call('/materials/'+id+'/upload',start)).status,200);
 assert.equal((await part(f,id,0,bytes.subarray(0,LESSON_HTML_PART_BYTES),{digest:'0'.repeat(64)})).status,415);
 assert.equal((await part(f,id,0,bytes.subarray(0,LESSON_HTML_PART_BYTES-1))).status,413);
 assert.equal((await part(f,id,0,bytes.subarray(0,LESSON_HTML_PART_BYTES))).status,200);
 assert.deepEqual((await f.call('/materials/'+id+'/upload',start)).data.uploaded_parts,[0]);
 const changed=Buffer.from(bytes.subarray(0,LESSON_HTML_PART_BYTES));changed[100]=1;
 assert.equal((await part(f,id,0,changed)).status,409);
 assert.equal((await part(f,id,1,bytes.subarray(LESSON_HTML_PART_BYTES),{role:'user'})).status,403);
 f.deps.readCatalog=async()=>({blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'},{id:'other'}]}]});
 const otherBase=lessonBase.replace('bismillah','other'),doc=await f.dispatch(new Request('https://fixture.test'+otherBase+'/consent',{headers:{Authorization:'Bearer admin'}})).then(r=>r.json());
 await f.dispatch(new Request('https://fixture.test'+otherBase+'/consent',{method:'POST',headers:{Authorization:'Bearer admin',Origin:'https://fixture.test'},body:JSON.stringify({version:doc.document.version,content_hash:doc.document.content_hash,agreed:true})}));
 assert.equal((await part(f,id,1,bytes.subarray(LESSON_HTML_PART_BYTES),{base:otherBase})).status,404);
 assert.equal((await f.call('/materials/'+id+'/upload',{action:'complete'})).status,409);
 assert.equal((await part(f,id,1,bytes.subarray(LESSON_HTML_PART_BYTES))).status,200);
 const publication={id,title:'HTML besar',kind:'html',upload_id:id,expected_revision:''};
 const saved=await f.call('/materials',publication);assert.equal(saved.status,201,JSON.stringify(saved.data));assert.equal(saved.data.material.total_bytes,bytes.length);
 assert.equal((await f.call('/materials',publication)).data.replayed,true);
 assert.equal((await f.call('/materials/'+id+'/content',null,{method:'HEAD'})).response.headers.get('Content-Length'),String(bytes.length));
 const ranged=await f.call('/materials/'+id+'/content',null,{headers:{Range:'bytes=5-48'}});assert.equal(ranged.status,206);assert.deepEqual(new Uint8Array(ranged.data),new Uint8Array(bytes.subarray(5,49)));
 assert.equal((await f.call('/materials/'+id+'/content',null,{headers:{Range:'bytes=99999999-'}})).status,416);
 assert.deepEqual(new Uint8Array((await f.call('/materials/'+id+'/content')).data),new Uint8Array(bytes));
});
test('material metadata and manual/page covers are native-admin-only, CAS guarded, validated and preserve prior objects',async()=>{
 const f=lessonFixture();await f.agree();await f.agree('user');const input=f.html('Materi awal'),created=await f.call('/materials',input);
 assert.equal((await f.call('/materials/'+input.id+'/metadata',null,{role:'user'})).status,403);
 assert.equal((await f.call('/materials/'+input.id+'/metadata',{expected_revision:created.data.revision,fields:{title:'Escalation'}},{role:'user'})).status,403);
 assert.equal((await f.call('/materials/'+input.id+'/metadata',{expected_revision:'',fields:{title:'Stale'}})).status,409);
 const fields={title:'Judul baru',subtitle:'Subjudul',author_text:'Penulis',edition:'Edisi 2',description:'Deskripsi',labels:['Ginjal','SOCA']};
 const saved=await f.call('/materials/'+input.id+'/metadata',{expected_revision:created.data.revision,fields});assert.equal(saved.status,200);assert.deepEqual(saved.data.material.labels,fields.labels);
 assert.equal((await f.call('/catalog',null,{role:'user'})).data.materials[0].author_text,'Penulis');
 assert.equal((await f.call('/materials/'+input.id+'/metadata',{expected_revision:saved.data.revision,fields:{labels:['x'.repeat(81)]}})).status,400);
 const root='__learning/lessons/foundation-medicine-1/bismillah/catalog.json',manifest=JSON.parse(await (await f.bucket.get(root)).text());manifest.materials[0].kind='pdf';await f.bucket.put(root,JSON.stringify(manifest));
 const png=encode({width:120,height:180,data:Uint8Array.from({length:120*180*4},(_,i)=>i%4===3?255:i%251)}),cover={source:'manual_upload',content_type:'image/png',base64:Buffer.from(png).toString('base64')};
 const applied=await f.call('/materials/'+input.id+'/metadata',{expected_revision:saved.data.revision,fields:{title:fields.title},cover});assert.equal(applied.status,200,JSON.stringify(applied.data));assert.equal(applied.data.material.cover_status,'COVER_READY');
 assert.deepEqual(new Uint8Array((await f.call('/materials/'+input.id+'/cover')).data),new Uint8Array(png));
 const oldKeys=[...f.bucket.records.keys()].filter(k=>k.includes('/covers/'));
 assert.equal((await f.call('/materials/'+input.id+'/metadata',{expected_revision:applied.data.revision,fields:{title:fields.title},cover:{...cover,content_type:'text/html'}})).status,422);
 const removed=await f.call('/materials/'+input.id+'/metadata',{expected_revision:applied.data.revision,fields:{title:fields.title},remove_cover:true});assert.equal(removed.status,200);assert.equal(removed.data.material.cover_status,'COVER_MISSING');assert.ok(oldKeys.every(key=>f.bucket.records.has(key)));
 const page=await f.call('/materials/'+input.id+'/cover',{expected_revision:removed.data.revision,source_revision:input.id,...cover,source:'pdf_page',page:2});assert.equal(page.status,200);
});

test('offline service worker checks pinned bytes and caches only public runtime assets, excluding private APIs and foreign URLs',async()=>{
 const source=await readFile(new URL('../public/service-worker.js',import.meta.url),'utf8'),handlers=new Map(),entries=new Map();let broken=false;
 const cache={match:async key=>entries.get(String(key))?.clone(),put:async(key,value)=>{entries.set(String(key),value.clone());}};
 const host='https://fixture.test';
 runInNewContext(source,{self:{location:{origin:host},addEventListener:(name,handler)=>handlers.set(name,handler)},URL,Request,Response,Headers,Uint8Array,crypto:webcrypto,btoa,caches:{open:async()=>cache},fetch:async request=>{
  const path=new URL(request.url).pathname.slice('/assets/vendor/pdfjs/'.length),bytes=broken?Buffer.from('invalid runtime'):await readFile(new URL('../public/assets/vendor/pdfjs/'+path,import.meta.url));
  return new Response(bytes,{headers:{'Content-Type':path.endsWith('.wasm')?'application/wasm':'text/javascript'}});
 }});
 const message=async()=>{let pending,result;handlers.get('message')({data:{type:'ARBOR_CACHE_PDF_RUNTIME_054'},ports:[{postMessage:value=>{result=value;}}],waitUntil:promise=>{pending=promise;}});await pending;return result;};
 assert.equal((await message()).ok,true);assert.equal(entries.size,Object.keys(PDFJS_RUNTIME_HASHES).length);
 entries.set('/assets/vendor/pdfjs/pdf.worker.min.mjs',new Response('stale cached worker',{headers:{'Content-Type':'text/javascript'}}));
 assert.equal((await message()).ok,true);
 for(const [file,hash] of Object.entries(PDFJS_RUNTIME_HASHES))assert.equal(createHash('sha256').update(Buffer.from(await entries.get('/assets/vendor/pdfjs/'+file).clone().arrayBuffer())).digest('base64'),hash);
 for(const url of [host+'/api/learning/lessons/a/b/materials/private/content','https://other.test/assets/vendor/pdfjs/pdf.min.mjs']){let intercepted=false;handlers.get('fetch')({request:new Request(url),respondWith:()=>{intercepted=true;}});assert.equal(intercepted,false);}
 entries.clear();broken=true;assert.equal((await message()).ok,false);assert.equal(entries.size,0);
});
