import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {randomUUID,createHash} from 'node:crypto';
import {lessonFixture,lessonBase} from './helpers/lesson-fixture.mjs';

const source=await readFile('public/assets/app.js','utf8');
const native=name=>{const match=source.match(new RegExp('  (?:async )?function '+name+'\\([^]*?\\n  \\}'));if(!match)throw Error(name);return match[0];};
function transport(){
 const calls=[],timers=[],user={id:'fixture-owner'};
 const state={user,session:{access_token:'fixture'},api:{withSessionRetry:fn=>fn({access_token:'fixture'})}};
 const context={window:{},state,REQUEST_TIMEOUT_MS:18000,ACCESS_NETWORK_RETRY_DELAY_MS:10,navigator:{onLine:true},AbortController,DOMException,Blob,FormData,Response,setTimeout:(_,delay)=>{timers.push(delay);return timers.length;},clearTimeout:()=>{},fetch:async(path,init)=>{calls.push({path,init});return Response.json({ok:true});}};
 runInNewContext(['accessRequestIsTransient','accessControlRequest','requestLesson','requestLessonUpload'].map(native).join('\n')+'\nwindow.transport={accessControlRequest,requestLesson,requestLessonUpload};',context);
 return {...context.window.transport,context,calls,timers,state};
}

test('058 large lesson publication gets a bounded six-minute deadline; ordinary access and chunk deadlines remain bounded',async()=>{
 const f=transport();await f.accessControlRequest('/api/access/status');await f.requestLesson(lessonBase+'/materials',{method:'POST',body:{id:randomUUID()}});await f.requestLesson(lessonBase+'/catalog');await f.requestLessonUpload(lessonBase+'/materials/'+randomUUID()+'/upload?part=0',{body:new Blob(['data']),digest:'a'.repeat(64)});
 assert.deepEqual(f.timers,[18000,360000,90000,90000]);assert.equal(f.calls.length,4);assert.ok(f.calls.every(call=>call.init.credentials==='same-origin'&&call.init.cache==='no-store'));
 assert.throws(()=>f.requestLesson('https://foreign.test/'+lessonBase+'/materials'),/LESSON_REQUEST_INVALID/);assert.equal(f.calls.length,4);
});

test('058 an account switch during session refresh or explicit cancellation cannot send lesson mutations under another account',async()=>{
 const f=transport();f.state.api.withSessionRetry=async fn=>{f.state.user={id:'other-account'};return fn({access_token:'other-account'});};
 await assert.rejects(()=>f.requestLesson(lessonBase+'/materials',{method:'POST',body:{id:randomUUID()}}),error=>error.name==='AbortError');assert.equal(f.calls.length,0);
 f.state.user={id:'fixture-owner'};await assert.rejects(()=>f.requestLessonUpload(lessonBase+'/materials/'+randomUUID()+'/upload?part=0',{body:new Blob(['data']),digest:'a'.repeat(64)}),error=>error.name==='AbortError');assert.equal(f.calls.length,0);
 const controller=new AbortController();controller.abort();await assert.rejects(()=>f.requestLesson(lessonBase+'/materials',{method:'POST',signal:controller.signal,body:{id:randomUUID()}}),error=>error.name==='AbortError');assert.equal(f.calls.length,0);
});

test('058 upload expiry and malformed HTML return actionable errors without weakening consent, authentication or class ownership',async()=>{
 const f=lessonFixture();await f.agree();const id=randomUUID(),path='/materials/'+id+'/upload',input={action:'start',total_bytes:64,fingerprint:'1'.repeat(64)};
 const started=await f.call(path,input);assert.equal(started.status,200);assert.ok(started.data.expires_at>Date.now());
 assert.equal((await f.call(path,input,{role:'user'})).status,403);
 const key='__learning/lessons/foundation-medicine-1/bismillah/uploads/'+id+'/session.json',record=JSON.parse(await (await f.bucket.get(key)).text());await f.bucket.put(key,JSON.stringify({...record,expires_at:Date.now()-1}));
 const expired=await f.call(path,input);assert.equal(expired.status,409);assert.equal(expired.data.error.code,'LESSON_UPLOAD_EXPIRED');assert.match(expired.data.error.message,/kedaluwarsa/);
 assert.equal((await f.call(path,input,{role:''})).status,401);
 const other=randomUUID();await f.call('/materials/'+other+'/upload',input);const bytes=Buffer.alloc(64,120);
 const invalid=await f.dispatch(new Request('https://fixture.test'+lessonBase+'/materials/'+other+'/upload?part=0',{method:'POST',headers:{Authorization:'Bearer admin',Origin:'https://fixture.test','X-Arbor-Content-SHA256':createHash('sha256').update(bytes).digest('hex')},body:bytes}));assert.equal(invalid.status,415);assert.match((await invalid.json()).error.message,/HTML/);
});
