import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {encode} from 'fast-png';
import {lessonFixture,lessonBase} from './helpers/lesson-fixture.mjs';
import {lessonRoute,LESSON_HTML_LIMIT} from '../worker/learning-lessons.js';

test('lesson scope, authentication, subscription and server-side admin authorization reject unauthorized access',async()=>{
  const f=lessonFixture();
  assert.equal((await f.call('/catalog',null,{role:''})).status,401);
  assert.equal((await f.call('/catalog',null,{role:'inactive'})).status,403);
  assert.equal((await f.call('/catalog',null,{role:'admin'})).data.can_manage,true,'Active native admin is independent of regular Learning entitlement');
  assert.equal((await f.call('/catalog',null,{role:'user'})).data.can_manage,false);
  assert.equal((await f.call('/catalog',null,{role:'basic'})).status,200,'Published subjects follow the canonical catalog access gate, not exclusive Ruang Sinaps subscription');
  await f.agree('user');
  assert.equal((await f.call('/materials',f.html(),{role:'user'})).status,403);
  assert.equal((await f.call('/consent',{action:'edit',text:'No',expected_revision:''},{role:'user'})).status,403);
  assert.equal((await f.call('/consent',{},{origin:'https://evil.test'})).status,403);
  assert.equal((await f.dispatch(new Request('https://fixture.test'+lessonBase.replace('bismillah','missing')+'/catalog',{headers:{Authorization:'Bearer admin'}}))).status,404);
  assert.equal(lessonRoute(lessonBase+'/materials/../../catalog'),null);
});
test('HTML publication is read back, private, scoped and idempotent; the source is never a public asset',async()=>{
  const f=lessonFixture(),body=f.html();
  assert.equal((await f.call('/materials',body)).data.error.code,'LESSON_CONSENT_REQUIRED');
  await f.agree();const saved=await f.call('/materials',body);assert.equal(saved.status,201);assert.equal(saved.data.readback,true);
  assert.equal((await f.call('/materials',body)).data.replayed,true);
  assert.equal((await f.call('/materials',{...body,title:'Changed'})).data.error.code,'IDEMPOTENCY_CONFLICT');
  const catalog=await f.call('/catalog');assert.equal(catalog.data.materials.length,1);
  assert.ok(!/storage_key|source_identity|drive.google/.test(JSON.stringify(catalog.data)));
  await f.agree('user');const html=await f.call('/materials/'+body.id+'/content',null,{role:'user'});
  assert.equal(html.status,200);assert.match(new TextDecoder().decode(html.data),/window.interactive=true/);
  assert.match(html.response.headers.get('Content-Security-Policy'),/sandbox allow-scripts allow-modals/);
  assert.match(html.response.headers.get('Cache-Control'),/private, no-store/);
  assert.equal((await f.call('/materials',{...f.html(),html:'<html>'+ 'a'.repeat(LESSON_HTML_LIMIT)+'</html>',expected_revision:catalog.data.revision})).data.error.code,'LESSON_HTML_INVALID');
});
test('concurrent additions use conditional writes; a safe retry preserves both materials',async()=>{
  const f=lessonFixture();await f.agree();const a=f.html('A'),b=f.html('B');
  const results=await Promise.all([f.call('/materials',a),f.call('/materials',b)]);
  assert.deepEqual(results.map(x=>x.status).sort(),[201,409]);
  const loser=results[0].status===409?a:b,catalog=await f.call('/catalog');
  const retry=await f.call('/materials',{...loser,expected_revision:catalog.data.revision});assert.equal(retry.status,201);
  const final=await f.call('/catalog');assert.equal(final.data.materials.length,2);assert.deepEqual(new Set(final.data.materials.map(x=>x.title)),new Set(['A','B']));
});
test('every consent text edit creates a dated version and history; previous acceptances cannot open material',async()=>{
  const f=lessonFixture();await f.agree();await f.agree('user');const body=f.html();await f.call('/materials',body);
  const old=await f.call('/consent'),catalog=await f.call('/catalog');
  const updated=await f.call('/consent',{action:'edit',text:old.data.document.text+'!',expected_revision:catalog.data.revision});
  assert.equal(updated.status,200);assert.notEqual(updated.data.document.version,old.data.document.version);assert.ok(Date.parse(updated.data.document.updated_at));
  for(const role of ['user','admin'])assert.equal((await f.call('/materials/'+body.id+'/content',null,{role})).data.error.code,'LESSON_CONSENT_REQUIRED');
  assert.equal((await f.call('/consent',{agreed:true,version:old.data.document.version,content_hash:old.data.document.content_hash})).status,409);
  assert.equal([...f.bucket.records.keys()].filter(key=>key.includes('/consent-versions/')).length,1);
  assert.equal([...f.bucket.records.keys()].filter(key=>key.includes('/consents/')).length,2,'Old personal acceptances remain stored');
  await f.agree('user');assert.equal((await f.call('/materials/'+body.id+'/content',null,{role:'user'})).status,200);
  assert.equal((await f.call('/consent',{action:'edit',text:updated.data.document.text,expected_revision:updated.data.revision})).data.unchanged,true);
});
test('content and cover access require the active subject, matching material, and current consent',async()=>{
  const f=lessonFixture();await f.agree();const body=f.html();await f.call('/materials',body);
  assert.equal((await f.call('/materials/'+body.id+'/content',null,{role:'user'})).status,403);
  assert.equal((await f.call('/materials/'+randomUUID()+'/content')).status,404);
  assert.equal((await f.call('/materials/'+body.id+'/cover')).status,404);
  const item=[...f.bucket.records].find(([key])=>key.endsWith('/catalog.json'));const manifest=JSON.parse(new TextDecoder().decode(item[1].bytes));
  f.bucket.records.delete(manifest.materials[0].storage_key);
  assert.equal((await f.call('/materials/'+body.id+'/content')).data.error.code,'LESSON_FILE_NOT_FOUND');
});
test('HTML iframe tickets are short-lived, single-use, scoped to the material and recheck consent',async()=>{
  const f=lessonFixture();await f.agree();const body=f.html();await f.call('/materials',body);
  const ticket=await f.call('/materials/'+body.id+'/view-ticket',{});assert.equal(ticket.status,200);
  assert.ok(!JSON.stringify([...f.bucket.records.values()].map(x=>new TextDecoder().decode(x.bytes))).includes('Bearer'));
  assert.equal((await f.dispatch(new Request('https://fixture.test'+ticket.data.view_path))).status,403,'A copied ticket URL without its browser cookie grants no access');
  const cookie=ticket.response.headers.get('Set-Cookie').split(';')[0];
  const view=()=>f.dispatch(new Request('https://fixture.test'+ticket.data.view_path,{headers:{Cookie:cookie}}));
  assert.equal((await view()).status,200);assert.equal((await view()).status,403);
  const expired=await f.call('/materials/'+body.id+'/view-ticket',{});
  const record=[...f.bucket.records].find(([key,value])=>key.includes('/view-tickets/')&&JSON.parse(new TextDecoder().decode(value.bytes)).used===false);
  const payload=JSON.parse(new TextDecoder().decode(record[1].bytes));await f.bucket.put(record[0],JSON.stringify({...payload,expires_at:0}));
  assert.equal((await f.dispatch(new Request('https://fixture.test'+expired.data.view_path,{headers:{Cookie:expired.response.headers.get('Set-Cookie').split(';')[0]}}))).status,403);
  const another=await f.call('/materials/'+body.id+'/view-ticket',{});
  const doc=await f.call('/consent');await f.call('/consent',{action:'edit',text:doc.data.document.text+'!',expected_revision:doc.data.revision});
  assert.equal((await f.dispatch(new Request('https://fixture.test'+another.data.view_path,{headers:{Cookie:another.response.headers.get('Set-Cookie').split(';')[0]}}))).status,403);
  assert.equal((await f.call('/materials/'+body.id+'/view-ticket',{})).status,403);
});
test('PDF source adapter validates Drive and preserves actual ranges; cover validation rejects blank or forged images',async()=>{
  const f=lessonFixture();await f.agree();const oldFetch=globalThis.fetch,pdf=new TextEncoder().encode('%PDF-1.7\n'+ 'x'.repeat(5000)+'\n%%EOF');
  globalThis.fetch=async(url,options={})=>{
    assert.equal(new URL(url).hostname,'drive.usercontent.google.com');const range=String(options.headers?.Range||options.headers?.range||'').match(/bytes=(\d+)-(\d*)/),start=range?Number(range[1]):0,end=range&&range[2]?Math.min(Number(range[2]),pdf.length-1):pdf.length-1;
    return new Response(pdf.slice(start,end+1),{status:range?206:200,headers:{'Content-Type':'application/pdf','Content-Length':String(end-start+1),'Accept-Ranges':'bytes',...(range?{'Content-Range':`bytes ${start}-${end}/${pdf.length}`}:{})}});
  };
  try{
    const body={id:randomUUID(),title:'PDF fixture',kind:'pdf',source:'https://drive.google.com/file/d/abcdefghij1234567890/view',expected_revision:''};
    assert.equal((await f.call('/materials',{...body,source:'https://127.0.0.1/private'})).status,400);
    const saved=await f.call('/materials',body);assert.equal(saved.status,201);
    const partial=await f.call('/materials/'+body.id+'/content',null,{headers:{Range:'bytes=0-99'}});assert.equal(partial.status,206);assert.equal(partial.data.byteLength,100);
    const pixels=new Uint8Array(100*150*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=i%250;pixels[i+1]=100;pixels[i+2]=50;pixels[i+3]=255;}
    const image=encode({width:100,height:150,data:pixels});
    const cover={expected_revision:saved.data.revision,source_revision:body.id,source:'pdf_page_1',content_type:'image/png',base64:Buffer.from(image).toString('base64')};
    assert.equal((await f.call('/materials/'+body.id+'/cover',cover,{role:'user'})).status,403);
    assert.equal((await f.call('/materials/'+body.id+'/cover',{...cover,content_type:'text/html'})).status,422);
    const blank=encode({width:100,height:150,data:new Uint8Array(100*150*4).fill(255)});
    assert.equal((await f.call('/materials/'+body.id+'/cover',{...cover,base64:Buffer.from(blank).toString('base64')})).data.error.code,'COVER_IMAGE_BLANK');
    const repaired=await f.call('/materials/'+body.id+'/cover',cover);assert.equal(repaired.status,200);assert.equal(repaired.data.readback,true);
    assert.equal((await f.call('/materials/'+body.id+'/cover')).data.byteLength,image.length);
    assert.equal((await f.call('/materials/'+body.id+'/cover',cover)).status,409,'Old revision cannot overwrite the replacement');
  }finally{globalThis.fetch=oldFetch;}
});
