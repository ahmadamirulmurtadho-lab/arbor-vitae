import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const worker=read('worker/index.js');
const html=read('public/index.html');
const client=read('public/assets/system-maintainer-provider-policy.js');
const contract=read('worker/ai/provider-contract.js');

const checks=[];
function check(name,fn){try{fn();checks.push([name,true]);}catch(error){checks.push([name,false,error.message]);}}
function has(text,needle){assert.ok(text.includes(needle),`missing: ${needle}`);}
function not(text,needle){assert.ok(!text.includes(needle),`unexpected: ${needle}`);}

check('work package endpoint exists',()=>has(worker,'/api/maintainer-provider-policy'));
check('authenticated provider policy endpoint exists',()=>has(worker,'/api/provider-policy'));
check('server policy schema version fixed',()=>has(worker,'hcms.ai-provider-account-policy.v1'));
check('provider policy stored server-side in R2 namespace',()=>has(worker,'__system_maintainer/provider-policy/${userId}.json'));
check('provider policy audit stored separately',()=>has(worker,'__system_maintainer/audit/provider-policy/'));
check('apply requires recent step-up',()=>has(worker,'STEP_UP_REQUIRED","Verifikasi ulang sandi Administrator diperlukan sebelum mengubah kebijakan provider.'));
check('apply requires exact founder phrase',()=>has(worker,'ACC PROVIDER POLICY'));
check('provider policy records audit actor and target',()=>{has(worker,'actor_user_id:String(auth.user.id)');has(worker,'target_user_id:target');});
check('default provider persisted per app',()=>has(worker,'default_provider'));
check('ordered fallback persisted per app',()=>has(worker,'fallback_order'));
check('allow/revoke entitlement persisted per app',()=>has(worker,'allowed_providers'));
check('three app scopes present',()=>{has(worker,'["fifi","fafa","ami"]');});
check('Ami local full-chat fallback blocked',()=>{has(worker,'appId==="ami"&&id==="local_deterministic"');has(worker,'AMI_LOCAL_FULL_CHAT_NOT_ALLOWED');});
check('001A policy is consumed by active 001D router',()=>{has(worker,'router_enabled:true');has(worker,'automatic_failover_active:true');has(worker,'AI_PROVIDER_ROUTER_001D');});
check('effective provider view follows policy default after 001D',()=>has(worker,'effective_provider:app.default_provider'));
check('default/fallback runtime validation rejects unconfigured adapter',()=>{has(worker,'PROVIDER_POLICY_INVALID');has(worker,'provider.configured||!provider.adapter_implemented');});
check('existing failover safety contract is activated only by 001D',()=>{has(contract,'active:true');has(contract,'failover_active:true');has(contract,'AI_PROVIDER_ROUTER_001D');});
check('UI panel added',()=>has(html,'Kontrol Provider AI'));
check('UI editor container added',()=>has(html,'systemMaintainerProviderPolicyEditor'));
check('UI shows router 001D boundary',()=>has(html,'AI_PROVIDER_ROUTER_001D'));
check('UI includes step-up password field',()=>has(html,'systemMaintainerProviderPolicyPassword'));
check('UI includes Founder ACC field',()=>has(html,'systemMaintainerProviderPolicyAcc'));
check('UI script loaded',()=>has(html,'system-maintainer-provider-policy.js?v=provider-control-001a'));
check('client uses maintainer bridge only',()=>has(client,'requestAIMaintainer'));
check('client performs explicit step-up',()=>has(client,'stepUpSystemMaintainer'));
check('client exact ACC phrase',()=>has(client,'ACC PROVIDER POLICY'));
check('client supports default selector',()=>has(client,'data-provider-default'));
check('client supports ordered fallback selectors',()=>has(client,'data-provider-fallback-index'));
check('client supports provider allow toggles',()=>has(client,'data-provider-allow'));
check('client labels actual first runtime provider after 001D',()=>has(client,'Provider pertama runtime'));
check('no arbitrary secret field in provider policy UI',()=>{not(client,'MISTRAL_API_KEY');not(client,'GEMINI_API_KEY');not(client,'OPENAI_API_KEY');});
check('provider secret values are not serialized into policy',()=>{not(worker,'provider_policy_api_key');not(worker,'allowed_providers_api_key');});
check('provider registry still has Gemini + Workers AI + Mistral',()=>{has(contract,'"gemini"');has(contract,'"cloudflare_workers_ai"');has(contract,'"mistral"');});
check('premium slots remain represented',()=>{has(contract,'"gemini_premium"');has(contract,'"openai_premium"');});
check('001A policy becomes execution input for 001D routing mode',()=>has(contract,'routing_mode:"policy_default_plus_ordered_failover"'));
check('provider fallback safety invariant preserved',()=>has(contract,'It must never bypass safety, consent, authentication, entitlement, validation, step-up, strong-confirmation, or mutation gates.'));

const providerModule=await import(pathToFileURL(path.join(root,'worker/ai/provider-contract.js')).href+'?t='+Date.now());
check('registry reports 001D failover active at runtime',()=>{
  const fakeEnv={GEMINI_API_KEY:'x',MISTRAL_API_KEY:'x',AI:{run(){}}};
  const registry=providerModule.publicProviderRegistry(fakeEnv);
  assert.equal(registry.failover_active,true);
  assert.equal(registry.routing_mode,'policy_default_plus_ordered_failover');
});
check('Mistral and Workers AI become route-enabled only when configured in 001D',()=>{
  const fakeEnv={GEMINI_API_KEY:'x',MISTRAL_API_KEY:'x',AI:{run(){}}};
  const registry=providerModule.publicProviderRegistry(fakeEnv);
  for(const id of ['mistral','cloudflare_workers_ai']){
    const provider=registry.providers.find(x=>x.id===id);
    assert.equal(provider.adapter_implemented,true);
    assert.equal(provider.route_enabled,true);
  }
});

const failed=checks.filter(x=>!x[1]);
for(const [name,ok,msg] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}${msg?`: ${msg}`:''}`);
console.log(`\nSYSTEM_MAINTAINER_PROVIDER_CONTROL_001A: ${checks.length-failed.length}/${checks.length} PASS`);
if(failed.length)process.exit(1);
