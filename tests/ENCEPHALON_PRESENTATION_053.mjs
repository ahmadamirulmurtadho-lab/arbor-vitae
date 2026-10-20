import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {encode} from 'fast-png';
import {LessonBucket,lessonFixture,lessonBase,founder} from './helpers/lesson-fixture.mjs';
import {readLibraryPresentation,saveLibraryPresentation,handleLibraryPresentation} from '../worker/learning-library-presentation.js';
import {learningConsentDocument,acceptLearningConsent,readLearningConsent,requireLearningConsent} from '../worker/learning-consent.js';
import {inspectPdfHealth,administratorLibrarySource} from '../worker/learning-library-health.js';
import {learningTools} from '../worker/connector/learning-definitions.js';

const user='10000000-0000-4000-8000-000000000002';
const agree=async(bucket,id)=>{const doc=await learningConsentDocument(bucket);return acceptLearningConsent(bucket,id,{version:doc.version,content_hash:doc.content_hash,entry_point:'encephalon',affirmations:{C1:true,C2:true,C3:true,C4:true}});};
test('global metadata preserves old consent until a consent edit; each changed letter versions and retains history for all accounts',async()=>{
 const bucket=new LessonBucket(),original=await learningConsentDocument();await agree(bucket,founder);await agree(bucket,user);
 const first=await saveLibraryPresentation(bucket,founder,{expected_revision:'',fields:{title:'Pustaka Kedokteran',description:'Koleksi bersama'}});
 assert.equal((await learningConsentDocument(bucket)).content_hash,original.content_hash);assert.ok(await readLearningConsent(bucket,user));
 const updated=await saveLibraryPresentation(bucket,founder,{expected_revision:first.revision,fields:{consent_text:original.text+'!'}});
 assert.notEqual(updated.document.version,original.version);assert.ok(Date.parse(updated.document.updated_at));
 for(const id of [founder,user]){assert.equal(await readLearningConsent(bucket,id),null);await assert.rejects(()=>requireLearningConsent(bucket,id),/LEARNING_CONSENT_REQUIRED/);}
 assert.ok([...bucket.records.keys()].filter(key=>key.startsWith('__learning/general-consent/')).length===2);
 await agree(bucket,user);assert.ok(await readLearningConsent(bucket,user));assert.equal(await readLearningConsent(bucket,founder),null);
 const same=await saveLibraryPresentation(bucket,founder,{expected_revision:updated.revision,fields:{consent_text:updated.document.text}});assert.equal(same.unchanged,true);
 const relabelled=await saveLibraryPresentation(bucket,founder,{expected_revision:updated.revision,fields:{consent_label:'Persetujuan'}});assert.notEqual(relabelled.document.version,updated.document.version);
 assert.equal(await readLearningConsent(bucket,user),null);
 const histories=[...bucket.records].filter(([key])=>key.endsWith('-intent.json')).map(([,value])=>JSON.parse(new TextDecoder().decode(value.bytes)));
 assert.equal(histories.length,3);assert.ok(histories.every(value=>value.actor_user_id===founder&&value.before&&value.after));
});
test('competing global edits use R2 CAS and reject stale or forged consent-schema updates',async()=>{
 const bucket=new LessonBucket();const results=await Promise.allSettled([saveLibraryPresentation(bucket,founder,{expected_revision:'',fields:{title:'A'}}),saveLibraryPresentation(bucket,founder,{expected_revision:'',fields:{title:'B'}})]);
 assert.equal(results.filter(value=>value.status==='fulfilled').length,1);assert.equal(results.find(value=>value.status==='rejected').reason.code,'PRESENTATION_CONFLICT');
 const current=await readLibraryPresentation(bucket);assert.ok(['A','B'].includes(current.value.title));
 await assert.rejects(()=>saveLibraryPresentation(bucket,founder,{expected_revision:current.value.revision,fields:{scope:['finance']}}),/INVALID_PRESENTATION/);
 await assert.rejects(()=>saveLibraryPresentation(bucket,founder,{expected_revision:'',fields:{title:'Stale'}}),/PRESENTATION_CONFLICT/);
});
test('server metadata endpoint requires authenticated native admin permission and same-origin edits',async()=>{
 const f=lessonFixture();
 const call=async(role,body,origin='https://fixture.test')=>handleLibraryPresentation(new Request('https://fixture.test/api/learning/library/presentation',{method:body?'POST':'GET',headers:{...(role?{Authorization:'Bearer '+role}:{}),Origin:origin},...(body?{body:JSON.stringify(body)}:{})}),f.env,f.deps);
 assert.equal((await call('')).status,401);assert.equal((await call('user')).status,200);
 assert.equal((await call('user',{expected_revision:'',fields:{title:'Escalation'}})).status,403);
 assert.equal((await call('admin',{expected_revision:'',fields:{title:'Cross-site'}},'https://evil.test')).status,403);
 assert.equal((await call('admin',{expected_revision:'',fields:{title:'Shared'}})).status,200);
 assert.equal((await (await call('user')).json()).presentation.title,'Shared');
});
test('bounded file health distinguishes unavailable, access denied and non-PDF responses without claiming reader or offline success',async()=>{
 const request=new Request('https://fixture.test/health'),source={book_id:randomUUID(),provider:'google_drive',locator:'fixture_drive_12345',total_bytes:5000};
 const available=await inspectPdfHealth(request,source,{}, {proxy:async()=>new Response('%PDF-1.7\nheader',{status:206})});
 assert.equal(available.source_status,'AVAILABLE');assert.equal(available.reader_verified,false);assert.equal(available.offline_verified,false);
 assert.equal((await inspectPdfHealth(request,source,{}, {proxy:async()=>new Response('login',{status:403})})).source_status,'AUTH_REQUIRED');
 assert.equal((await inspectPdfHealth(request,source,{}, {proxy:async()=>new Response('<html>login</html>')})).source_status,'INVALID_PDF_RESPONSE');
 assert.equal((await inspectPdfHealth(request,source,{}, {timeoutMs:5,proxy:()=>new Promise(()=>{})})).code,'SOURCE_CHECK_TIMEOUT');
 const adminSource=administratorLibrarySource(source);assert.equal(adminSource.private_source_url,'https://drive.google.com/file/d/fixture_drive_12345/view');assert.equal(adminSource.locator,undefined);
 for(const name of ['arbor_admin_get_library_source','arbor_admin_check_library_book_health']){const tool=learningTools.find(item=>item.name===name);assert.equal(tool.permission,'learning.manage');assert.equal(tool.scope,'learning:admin');}
 assert.ok(!JSON.stringify(available).includes('drive.google.com'));
});
test('new Maintainer subjects, including equal subject IDs in different blocks, keep materials and consent independent',async()=>{
 const f=lessonFixture();let blocks=[{id:'foundation-medicine-1',subjects:[{id:'bismillah'}]}];f.deps.readCatalog=async()=>({blocks});
 const call=async(base,path,body)=>{const response=await f.dispatch(new Request('https://fixture.test'+base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer admin',Origin:'https://fixture.test'},...(body?{body:JSON.stringify(body)}:{})}));return {status:response.status,data:(response.headers.get('Content-Type')||'').includes('application/json')?await response.json():await response.text(),response};};
 const accept=async base=>{const {data}=await call(base,'/consent');return call(base,'/consent',{version:data.document.version,content_hash:data.document.content_hash,agreed:true});};
 await accept(lessonBase);const id=randomUUID();await call(lessonBase,'/materials',{...f.html('Materi A'),id});
 blocks[0].subjects.push({id:'kelas-kedua'});blocks.push({id:'foundation-medicine-2',subjects:[{id:'bismillah'}]});
 const second=lessonBase.replace('/bismillah','/kelas-kedua'),third=lessonBase.replace('foundation-medicine-1','foundation-medicine-2');
 for(const [base,title] of [[second,'Materi B'],[third,'Materi C']]){
  assert.equal((await call(base,'/catalog')).data.materials.length,0);
  assert.equal((await call(base,'/consent')).data.accepted,false);await accept(base);
  assert.equal((await call(base,'/materials',{...f.html(title),id,html:'<html><body>'+title+'</body></html>'})).status,201);
 }
 assert.deepEqual((await call(lessonBase,'/catalog')).data.materials.map(item=>item.title),['Materi A']);
 assert.match((await call(second,'/materials/'+id+'/content')).data,/Materi B/);assert.match((await call(third,'/materials/'+id+'/content')).data,/Materi C/);
 const old=await call(second,'/consent');await call(second,'/consent',{action:'edit',text:old.data.document.text+'!',expected_revision:old.data.revision});
 assert.equal((await call(second,'/materials/'+id+'/content')).status,403);assert.equal((await call(lessonBase,'/materials/'+id+'/content')).status,200);assert.equal((await call(third,'/materials/'+id+'/content')).status,200);
});
test('PDF sources and verified covers in two classes cannot be fetched through the other class catalog',async()=>{
 const f=lessonFixture(),oldFetch=globalThis.fetch;f.deps.readCatalog=async()=>({blocks:[{id:'foundation-medicine-1',subjects:[{id:'bismillah'},{id:'kedua'}]}]});
 const raw=new TextEncoder().encode('%PDF-1.7\n'+'x'.repeat(5000)+'\n%%EOF');
 globalThis.fetch=async()=>new Response(raw,{status:200,headers:{'Content-Type':'application/pdf','Content-Length':String(raw.length)}});
 const call=async(base,path,body)=>{const response=await f.dispatch(new Request('https://fixture.test'+base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer admin',Origin:'https://fixture.test'},...(body?{body:JSON.stringify(body)}:{})}));return {status:response.status,data:(response.headers.get('Content-Type')||'').includes('application/json')?await response.json():new Uint8Array(await response.arrayBuffer())};};
 try{
  const entries=[];
  for(const [index,base] of [lessonBase,lessonBase.replace('bismillah','kedua')].entries()){
   const consent=(await call(base,'/consent')).data.document;await call(base,'/consent',{version:consent.version,content_hash:consent.content_hash,agreed:true});
   const id=randomUUID(),saved=await call(base,'/materials',{id,title:'PDF '+index,kind:'pdf',source:'https://drive.google.com/file/d/class_source_12345'+index+'/view',expected_revision:''});assert.equal(saved.status,201);
   const pixels=Uint8Array.from({length:120*180*4},(_,i)=>i%4===3?255:(i+index*59)%250),png=encode({width:120,height:180,data:pixels});
   assert.equal((await call(base,'/materials/'+id+'/cover',{expected_revision:saved.data.revision,source_revision:id,source:'pdf_page_1',content_type:'image/png',base64:Buffer.from(png).toString('base64')})).status,200);entries.push({id,base,png});
  }
  for(const entry of entries){assert.deepEqual((await call(entry.base,'/materials/'+entry.id+'/cover')).data,new Uint8Array(entry.png));assert.equal((await call(entries.find(x=>x!==entry).base,'/materials/'+entry.id+'/cover')).status,404);assert.equal((await call(entries.find(x=>x!==entry).base,'/materials/'+entry.id+'/content')).status,404);}
 }finally{globalThis.fetch=oldFetch;}
});
