import test from 'node:test';
import assert from 'node:assert/strict';
import defaults from '../public/assets/student-tools/catalog.json' with {type: 'json'};
import {handleStudentTools} from '../worker/student-tools.js';
import {readStudentCatalog,changeStudentCatalog,studentWebsite} from '../worker/student-tools-catalog.js';
import {resolveStudentToolsEnvironment,readStudentCredential,studentCredentialStatus} from '../worker/student-tools-config.js';

const owner='11111111-1111-4111-8111-111111111111';
function bucket(){
  const records=new Map();let revision=0;
  return {records,get:async key=>{const row=records.get(key);return row?{etag:row.etag,json:async()=>JSON.parse(row.value),text:async()=>row.value}:null;},
    put:async(key,value,options={})=>{const old=records.get(key);if(options.onlyIf?.etagMatches&&old?.etag!==options.onlyIf.etagMatches||options.onlyIf?.etagDoesNotMatch==='*'&&old)return null;const row={value,etag:String(++revision)};records.set(key,row);return row;}};
}
const environment=()=>({ACMS_USER_ASSETS:bucket(),ACMS_SYSTEM_VAULT:bucket(),ACMS_PROVIDER_VAULT_KEY:'fixture-master-key-'.repeat(4)});
const auth=(manage=false)=>({user:{id:owner},can_manage:manage,can_configure_api:manage});
const deps=(manage=false,overrides={})=>({authorize:async()=>auth(manage),reserve:async()=>{},authorizeCredentials:async()=>manage?auth(true):{error:Response.json({error:'Forbidden'},{status:403})},unlockCredentials:async()=>({ok:true,record:{step_up_method:'fixture'}}),fetcher:async()=>Response.json({character_count:1,character_limit:1000}),...overrides});
const req=(path,body)=>new Request('https://arbor.test/api/student-tools/'+path,{method:body?'POST':'GET',headers:{Origin:'https://arbor.test','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
const call=(env,path,body,options=deps(true))=>handleStudentTools(req(path,body),env,options);

test('member and demo catalog reads expose no management; forged administration is rejected',async()=>{
  const env=environment();const result=await (await call(env,'catalog',null,deps())).json();
  assert.equal(result.items.length,defaults.length);assert.equal(result.can_manage,false);assert.equal(result.can_configure_api,false);assert.equal(result.available_defaults,undefined);
  const denied=await call(env,'catalog',{action:'delete',id:'student-1',expected_revision:'initial',can_manage:true},deps());assert.equal(denied.status,403);assert.equal(env.ACMS_USER_ASSETS.records.size,0);
  assert.equal((await call(env,'admin/credentials',null,deps())).status,403);
});
test('catalog changes preserve unrelated rows and reject stale edits; built-in services can be restored',async()=>{
  const env=environment(),before=await readStudentCatalog(env);
  const deleted=await changeStudentCatalog(env,auth(true),{action:'delete',id:'student-1',expected_revision:before.revision});assert.equal(deleted.items.length,defaults.length-1);
  assert.deepEqual(deleted.items,before.items.slice(1));
  await assert.rejects(changeStudentCatalog(env,auth(true),{action:'delete',id:'student-2',expected_revision:'initial'}),e=>e.status===409);
  const restored=await changeStudentCatalog(env,auth(true),{action:'restore',id:'student-1',expected_revision:deleted.revision});
  assert.deepEqual(restored.items.find(i=>i.id==='student-1'),before.items[0]);assert.equal(restored.items.length,defaults.length);
});
test('preview catalog changes do not overwrite the production catalog',async()=>{
  const env=environment(),preview={...env,AV_CONNECTOR_ORIGIN:'https://mahasiswa-explore-preview.arborvitae.workers.dev'};
  await changeStudentCatalog(preview,auth(true),{action:'delete',id:'student-1',expected_revision:'initial'});
  assert.equal((await readStudentCatalog(preview)).items.length,defaults.length-1);assert.equal((await readStudentCatalog(env)).items.length,defaults.length);
});
test('custom service creates a sandboxed internal browser route and escapes text, with no proxy fetch',async()=>{
  const env=environment();
  const added=await changeStudentCatalog(env,auth(true),{action:'add',expected_revision:'initial',service:{name:'<script>alert(1)</script>',officialUrl:'https://example.org/path',description:'An example',category:'Reference'}});
  const item=added.items.at(-1);assert.equal(item.integration,'website');assert.match(item.id,/^custom-/);
  let fetches=0;const response=await call(env,'browser/'+item.id,null,deps(false,{fetcher:async()=>fetches++}));assert.equal(response.status,200);
  const html=await response.text();assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>alert'));assert.ok(!html.includes('allow-popups'));assert.ok(!html.includes('allow-top-navigation'));assert.equal(fetches,0);
  assert.match(response.headers.get('content-security-policy'),/frame-src https:\/\/example.org;/);assert.equal(response.headers.get('X-Frame-Options'),'SAMEORIGIN');
});
test('non-HTTPS, embedded credentials and local network service URLs are rejected',()=>{
  for(const url of ['http://example.org','https://user:secret@example.org/','https://localhost/','https://127.0.0.1/','https://[::1]/','https://0x7f000001/','https://server.internal/','https://example.org:8443/'])assert.throws(()=>studentWebsite(url));
  assert.equal(studentWebsite('https://example.org/path'),'https://example.org/path');
});
test('credentials require founder authorization and step-up before any provider call',async()=>{
  const env=environment();let called=0;
  const response=await call(env,'admin/credentials',{action:'save',provider:'deepl',expected_revision:'initial',api_key:'fixture-only-secret'},deps(true,{unlockCredentials:async()=>({ok:false,error:Response.json({error:'Locked'},{status:403})}),fetcher:async()=>called++}));
  assert.equal(response.status,403);assert.equal(called,0);assert.equal(env.ACMS_SYSTEM_VAULT.records.size,0);
});
test('API save probes fixed provider endpoint, encrypts storage, masks readback and is used by processing',async()=>{
  const env=environment();let sent=0;
  const options=deps(true,{fetcher:async(url,init)=>{sent++;assert.equal(url,'https://api-free.deepl.com/v2/usage');assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'DeepL-Auth-Key fixture-only-secret');return Response.json({character_count:1,character_limit:1000});}});
  const response=await call(env,'admin/credentials',{action:'save',provider:'deepl',plan:'free',api_key:'fixture-only-secret',expected_revision:'initial'},options);
  assert.equal(response.status,200);assert.equal(sent,1);const text=await response.text();assert.ok(!text.includes('fixture-only-secret'));assert.equal(JSON.parse(text).providers.deepl.configured,true);
  assert.ok([...env.ACMS_SYSTEM_VAULT.records.values()].every(row=>!row.value.includes('fixture-only-secret')));
  assert.equal((await resolveStudentToolsEnvironment(env)).DEEPL_API_KEY,'fixture-only-secret');
  assert.equal((await readStudentCredential(env,'deepl')).record.api_key,'fixture-only-secret');
});
test('disable blocks environment fallback and stale writes cannot replace credentials',async()=>{
  const env={...environment(),DEEPL_API_KEY:'environment-old-secret'};
  const response=await call(env,'admin/credentials',{action:'disable',provider:'deepl',expected_revision:'initial'});
  assert.equal(response.status,200);assert.equal((await resolveStudentToolsEnvironment(env)).DEEPL_API_KEY,'');
  assert.equal((await studentCredentialStatus(env)).providers.deepl.source,'disabled');
  const stale=await call(env,'admin/credentials',{action:'save',provider:'deepl',api_key:'fixture-only-secret',plan:'free',expected_revision:'initial'});assert.equal(stale.status,409);
});
test('invalid provider credentials are not persisted, and error details never disclose a key',async()=>{
  const env=environment();const response=await call(env,'admin/credentials',{action:'save',provider:'deepl',api_key:'fixture-only-secret',plan:'free',expected_revision:'initial'},deps(true,{fetcher:async()=>new Response('fixture-only-secret',{status:403})}));
  assert.equal(response.status,400);assert.ok(!(await response.text()).includes('fixture-only-secret'));assert.equal(env.ACMS_SYSTEM_VAULT.records.size,0);
});
test('wrong vault master key fails closed instead of silently using an environment credential',async()=>{
  const env=environment();await call(env,'admin/credentials',{action:'save',provider:'deepl',api_key:'fixture-only-secret',plan:'free',expected_revision:'initial'});
  await assert.rejects(resolveStudentToolsEnvironment({...env,DEEPL_API_KEY:'fallback-must-not-be-used',ACMS_PROVIDER_VAULT_KEY:'wrong-key-'.repeat(8)}),e=>e.code==='VAULT_UNAVAILABLE');
});

test('delegated catalog administrators cannot read or change founder credentials',async()=>{
  const env=environment();let sent=0;
  const options=deps(true,{authorize:async()=>({...auth(true),can_configure_api:false}),authorizeCredentials:async()=>({error:Response.json({error:'FOUNDER_ONLY'},{status:403})}),fetcher:async()=>sent++});
  assert.equal((await (await call(env,'catalog',null,options)).json()).can_configure_api,false);
  for(const body of [null,{action:'save',provider:'deepl',api_key:'fixture-only-secret',expected_revision:'initial'}])assert.equal((await call(env,'admin/credentials',body,options)).status,403);
  assert.equal(sent,0);assert.equal(env.ACMS_SYSTEM_VAULT.records.size,0);
});
test('moving or relabeling encrypted credentials across providers fails authentication',async()=>{
  const env=environment();await call(env,'admin/credentials',{action:'save',provider:'deepl',api_key:'fixture-only-secret',plan:'free',expected_revision:'initial'});
  const original=[...env.ACMS_SYSTEM_VAULT.records.values()][0],envelope=JSON.parse(original.value);envelope.provider='languagetool';
  env.ACMS_SYSTEM_VAULT.records.set('__system_maintainer/student-tools/credentials/languagetool.json',{...original,value:JSON.stringify(envelope)});
  await assert.rejects(readStudentCredential(env,'languagetool'),e=>e.code==='VAULT_UNAVAILABLE');
});
test('provider malformed responses, oversized streams and quotas never persist credentials',async()=>{
  for(const upstream of [()=>Response.json(null),()=>Response.json({character_count:-1,character_limit:100}),()=>Response.json({character_count:0}),()=>new Response('invalid JSON'),()=>new Response('x'.repeat(100001)),()=>new Response('fixture-only-secret',{status:456})]){
    const env=environment(),response=await call(env,'admin/credentials',{action:'save',provider:'deepl',api_key:'fixture-only-secret',expected_revision:'initial'},deps(true,{fetcher:async()=>upstream()}));
    const data=await response.json();assert.ok([429,502].includes(response.status));assert.match(data.error.code,/^PROVIDER_(INVALID_RESPONSE|QUOTA)$/);assert.ok(!JSON.stringify(data).includes('fixture-only-secret'));assert.equal(env.ACMS_SYSTEM_VAULT.records.size,0);
  }
});
test('LanguageTool probes the paid fixed endpoint and supplies saved credentials to processing',async()=>{
  const env=environment();let calls=0;
  const options=deps(true,{fetcher:async(url,init)=>{calls++;assert.equal(url,'https://api.languagetoolplus.com/v2/check');assert.equal(init.redirect,'error');const data=new URLSearchParams(init.body);assert.equal(data.get('username'),'fixture@example.test');assert.equal(data.get('apiKey'),'fixture-only-secret');return Response.json({matches:[]});}});
  const saved=await call(env,'admin/credentials',{action:'save',provider:'languagetool',username:'fixture@example.test',api_key:'fixture-only-secret',expected_revision:'initial'},options);assert.equal(saved.status,200);
  assert.ok(!(await saved.text()).includes('fixture@example.test'));
  const processed=await call(env,'process',{provider:'languagetool',language:'en-US',text:'This is a test.',consent:true},options);assert.equal(processed.status,200);assert.equal(calls,2);
});
test('connection test does not store keys; a saved DeepL Pro key uses the Pro processing endpoint',async()=>{
  const env=environment(),body={action:'test',provider:'deepl',plan:'pro',api_key:'fixture-only-secret',expected_revision:'initial'};
  const options=deps(true,{fetcher:async(url)=>{assert.equal(url,'https://api.deepl.com/v2/usage');return Response.json({character_count:0,character_limit:100});}});
  assert.equal((await call(env,'admin/credentials',body,options)).status,200);assert.equal(env.ACMS_SYSTEM_VAULT.records.size,0);
  assert.equal((await call(env,'admin/credentials',{...body,action:'save'},options)).status,200);
  const processed=await call(env,'process',{provider:'deepl',text:'Hello',target_language:'ID',consent:true},deps(true,{fetcher:async(url,init)=>{assert.equal(url,'https://api.deepl.com/v2/translate');assert.equal(init.headers.Authorization,'DeepL-Auth-Key fixture-only-secret');return Response.json({translations:[{text:'Halo'}]});}}));assert.equal(processed.status,200);
});
test('racing catalog and credential writes preserve exactly one winner',async()=>{
  const env=environment();
  const catalog=await Promise.allSettled(['student-1','student-2'].map(id=>changeStudentCatalog(env,auth(true),{action:'delete',id,expected_revision:'initial'})));
  assert.equal(catalog.filter(r=>r.status==='fulfilled').length,1);assert.equal(catalog.find(r=>r.status==='rejected').reason.status,409);assert.equal((await readStudentCatalog(env)).items.length,defaults.length-1);
  const writes=await Promise.all(['first-fixture-secret','second-fixture-secret'].map(api_key=>call(env,'admin/credentials',{action:'save',provider:'deepl',api_key,expected_revision:'initial'})));
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);assert.equal(env.ACMS_SYSTEM_VAULT.records.size,1);
});
test('all-deleted catalog stays empty until restored, and restore obeys the catalog capacity',async()=>{
  const env=environment();let catalog=await readStudentCatalog(env);
  for(const item of [...catalog.items])catalog=await changeStudentCatalog(env,auth(true),{action:'delete',id:item.id,expected_revision:catalog.revision});
  assert.equal((await readStudentCatalog(env)).items.length,0);
  const key=[...env.ACMS_USER_ASSETS.records.keys()][0],row=env.ACMS_USER_ASSETS.records.get(key),record=JSON.parse(row.value);record.items=Array.from({length:50},(_,i)=>({id:'fixture-'+i}));row.value=JSON.stringify(record);
  await assert.rejects(changeStudentCatalog(env,auth(true),{action:'restore',id:'student-1',expected_revision:record.revision}),e=>e.code==='CATALOG_FULL');
});
test('credential writes reject cross-origin requests before authorization, and browser errors stay structured',async()=>{
  const env=environment();let authorized=0;
  const response=await handleStudentTools(new Request('https://arbor.test/api/student-tools/admin/credentials',{method:'POST',headers:{Origin:'https://other.test'}}),env,deps(true,{authorize:async()=>authorized++}));assert.equal(response.status,403);assert.equal(authorized,0);
  const missing=await call(env,'browser/not-a-service');assert.equal(missing.status,404);assert.equal((await missing.json()).error.code,'SERVICE_NOT_FOUND');
});

