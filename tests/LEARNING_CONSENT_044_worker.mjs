import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker/index.js';
import {learningConsentDocument,acceptLearningConsent,readLearningConsent,submitCopyrightReport} from '../worker/learning-consent.js';
import {defaultThalamusCatalog,readThalamusCatalog,saveThalamusCatalog} from '../worker/thalamus.js';

const A='10000000-0000-4000-8000-000000000001',B='20000000-0000-4000-8000-000000000002';
function bucket(){const records=new Map();return {records,async get(key){return records.has(key)?{text:async()=>records.get(key)}:null;},async put(key,value,options){if(options?.onlyIf?.get('If-None-Match')==='*'&&records.has(key))return null;records.set(key,String(value));return {etag:'fixture'};},async list({prefix='',limit=1000}){const keys=[...records.keys()].filter(key=>key.startsWith(prefix));return {objects:keys.slice(0,limit).map(key=>({key})),truncated:keys.length>limit};}};}
const doc=await learningConsentDocument();
const body={version:doc.version,content_hash:doc.content_hash,entry_point:'encephalon',affirmations:{C1:true,C2:true,C3:true,C4:true}};
const envFor=store=>({ACMS_SUPABASE_URL:'https://auth-fixture.supabase.co',ACMS_SUPABASE_PUBLISHABLE_KEY:'fixture',ACMS_FOUNDER_USER_ID:A,ACMS_USER_ASSETS:store});
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{assert.ok(String(url).endsWith('/auth/v1/user'),'no document or third-party request before consent');const token=options.headers.Authorization.replace('Bearer ','');return ['a','b'].includes(token)?Response.json({id:token==='a'?A:B,email:'fixture@example.org',created_at:'2020-01-01T00:00:00Z'}):new Response('',{status:401});};
const call=(env,path,token,{method='GET',body,origin='https://reader.test'}={})=>worker.fetch(new Request('https://reader.test'+path,{method,headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env,{});
process.on('exit',()=>{globalThis.fetch=originalFetch;});

test('canonical text covers both modules and retains all five sections and four affirmations',()=>{
  assert.deepEqual(doc.scope,['encephalon','thalamus']);assert.equal(doc.affirmations.length,4);assert.match(doc.content_hash,/^[a-f0-9]{64}$/);
  for(const text of ['1. Sumber dokumen','2. Pembayaran','3. Hak cipta','4. Permintaan pemilik hak','5. Pilihan persetujuan','Temuan AI bukan bukti','Ketentuan transaksi dan hak konsumen'])assert.ok(doc.text.includes(text));
});
test('acceptance is explicit, server-timestamped, atomic/idempotent, scoped to one account and shared by both modules',async()=>{
  const store=bucket();assert.equal(await readLearningConsent(store,A),null);
  const records=await Promise.all(Array.from({length:8},()=>acceptLearningConsent(store,A,body)));
  assert.equal(store.records.size,1);assert.equal(new Set(records.map(record=>record.accepted_at)).size,1);
  assert.deepEqual(records[0].scope,['encephalon','thalamus']);assert.ok(Number.isFinite(Date.parse(records[0].accepted_at)));
  assert.equal(await readLearningConsent(store,B),null);assert.ok(await readLearningConsent(store,A));
  assert.equal(JSON.stringify(records).includes(A),false);assert.equal([...store.records.keys()].some(key=>key.includes(A)),false);
});
test('incomplete affirmations, identity injection, wrong version/hash and unsafe entry point cannot save acceptance',async()=>{
  const store=bucket();for(const invalid of [{...body,affirmations:{C1:true,C2:true,C3:true,C4:false}},{...body,user_id:B},{...body,accepted_at:'2020-01-01'},{...body,entry_point:'https://foreign.test/'},{...body,version:'old'},{...body,content_hash:'fake'}])await assert.rejects(()=>acceptLearningConsent(store,A,invalid));
  assert.equal(store.records.size,0);
});
test('API rejects anonymous/cross-origin/forged acceptance and protects catalogs/content without per-document verification',async()=>{
  const store=bucket(),env=envFor(store),path='/api/learning/general-consent';
  assert.equal((await call(env,path,null)).status,401);
  assert.equal((await call(env,path,'a',{method:'POST',body,origin:'https://foreign.test'})).status,403);
  assert.equal((await call(env,path,'a',{method:'POST',body:{...body,user_id:B}})).status,400);
  assert.equal((await call(env,path,'a',{method:'POST',body:{...body,version:'old'}})).status,409);
  for(const route of ['/api/learning/thalamus/catalog','/api/learning/library/books','/api/learning/library/books/40000000-0000-4000-8000-000000000004/content']){
    const response=await call(env,route,'b');assert.equal(response.status,403);assert.equal((await response.json()).error.code,'LEARNING_CONSENT_REQUIRED');
  }
  const response=await call(env,path,'b',{method:'POST',body});assert.equal(response.status,200);assert.equal((await response.json()).accepted,true);
  assert.equal((await (await call(env,path,'a')).json()).accepted,false);
  assert.equal((await call(env,'/api/learning/thalamus/catalog','b')).status,200);
  assert.equal((await (await call(env,path,'b')).json()).accepted,true);
});
test('unavailable persistence fails closed instead of issuing browser-only acceptance',async()=>{
  const env=envFor({async get(){throw Error('private backend detail');}});
  const response=await call(env,'/api/learning/general-consent','a',{method:'POST',body});assert.equal(response.status,503);assert.ok(!(await response.text()).includes('private backend detail'));
});
test('public copyright reports are real private submissions; only authorized curators can read them',async()=>{
  const store=bucket(),env=envFor(store),report={name:'Synthetic rights holder',contact:'fixture@example.org',authority:'Synthetic owner of test document',document:'Synthetic test document',request:'Please review and stop distribution of the synthetic document.',truthful:true};
  const response=await call(env,'/api/learning/copyright-report',null,{method:'POST',body:report});assert.equal(response.status,201);const result=await response.json();assert.match(result.reference,/^[a-f0-9]{16}$/);
  const again=await submitCopyrightReport(store,report);assert.equal(again.reference,result.reference);assert.equal(store.records.size,1);
  assert.equal((await call(env,'/api/learning/copyright-reports',null)).status,401);
  assert.equal((await call(env,'/api/learning/copyright-reports','b')).status,403);
  const admin=await call(env,'/api/learning/copyright-reports','a');assert.equal(admin.status,200);assert.equal((await admin.json()).reports.length,1);
  assert.equal((await call(env,'/api/learning/copyright-report',null,{method:'POST',body:report,origin:'https://foreign.test'})).status,403);
});
test('copyright report input and bounded hourly capacity reject abuse',async()=>{
  const store=bucket();await assert.rejects(()=>submitCopyrightReport(store,{truthful:true}),/INVALID_REPORT/);
  const hour=new Date().toISOString().slice(0,13);for(let i=0;i<100;i++)store.records.set(`__learning/copyright-reports/${hour}/${i}.json`,'{}');
  await assert.rejects(()=>submitCopyrightReport(store,{name:'Test',contact:'Test',authority:'Test',document:'Test',request:'Test',truthful:true}),/REPORT_RATE_LIMIT/);
});
test('LibGen is visible with pending verification, favorites-compatible stable ID, and admin unpublish persists',async()=>{
  const store=bucket(),catalog=defaultThalamusCatalog(),libgen=catalog.resources.find(item=>item.id==='libgen');
  assert.equal(libgen.published,true);assert.equal(libgen.verification_status,'pending');assert.equal(libgen.verified_at,null);assert.match(libgen.description,/Shadow library/);
  assert.equal(catalog.resources.filter(item=>item.url==='https://libgen.li/').length,1);
  const saved=await saveThalamusCatalog(store,{...catalog,resources:catalog.resources.map(item=>item.id==='libgen'?{...item,published:false}:item)},'');
  assert.equal((await readThalamusCatalog(store)).resources.find(item=>item.id==='libgen').published,false);assert.equal(saved.version,'thalamus-044');
});
