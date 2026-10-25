import test from 'node:test';
import assert from 'node:assert/strict';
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
  assert.equal(result.items.length,9);assert.equal(result.can_manage,false);assert.equal(result.can_configure_api,false);assert.equal(result.available_defaults,undefined);
  const denied=await call(env,'catalog',{action:'delete',id:'student-1',expected_revision:'initial',can_manage:true},deps());assert.equal(denied.status,403);assert.equal(env.ACMS_USER_ASSETS.records.size,0);
  assert.equal((await call(env,'admin/credentials',null,deps())).status,403);
});
test('catalog changes preserve unrelated rows and reject stale edits; built-in services can be restored',async()=>{
  const env=environment(),before=await readStudentCatalog(env);
  const deleted=await changeStudentCatalog(env,auth(true),{action:'delete',id:'student-1',expected_revision:before.revision});assert.equal(deleted.items.length,8);
  assert.deepEqual(deleted.items,before.items.slice(1));
  await assert.rejects(changeStudentCatalog(env,auth(true),{action:'delete',id:'student-2',expected_revision:'initial'}),e=>e.status===409);
  const restored=await changeStudentCatalog(env,auth(true),{action:'restore',id:'student-1',expected_revision:deleted.revision});
  assert.deepEqual(restored.items.find(i=>i.id==='student-1'),before.items[0]);assert.equal(restored.items.length,9);
});
test('preview catalog changes do not overwrite the production catalog',async()=>{
  const env=environment(),preview={...env,AV_CONNECTOR_ORIGIN:'https://mahasiswa-explore-preview.arborvitae.workers.dev'};
  await changeStudentCatalog(preview,auth(true),{action:'delete',id:'student-1',expected_revision:'initial'});
  assert.equal((await readStudentCatalog(preview)).items.length,8);assert.equal((await readStudentCatalog(env)).items.length,9);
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
