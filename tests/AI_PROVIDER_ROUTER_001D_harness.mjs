import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AI_PROVIDER_REGISTRY_VERSION,
  AI_PROVIDER_FAILOVER_POLICY,
  publicProviderRegistry,
  providerCompatibility,
  providerContractSummary,
  classifyProviderFailure,
  createCanonicalProviderRequest
} from '../worker/ai/provider-contract.js';
import { providerRouteFromPolicy, executeProviderRoute, AI_PROVIDER_ROUTER_VERSION, AI_PROVIDER_ROUTER_WORK_PACKAGE } from '../worker/ai/provider-router.js';
import { runCloudflareWorkersAI } from '../worker/ai/providers/cloudflare-workers-ai.js';
import { runMistral } from '../worker/ai/providers/mistral.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const worker=read('worker/index.js');
const contract=read('worker/ai/provider-contract.js');
const routerSrc=read('worker/ai/provider-router.js');
const cfSrc=read('worker/ai/providers/cloudflare-workers-ai.js');
const mistralSrc=read('worker/ai/providers/mistral.js');
const providerClient=read('public/assets/companion-chat-provider-gemini.js');
const chat=read('public/assets/companion-chat.js');
const ami=read('public/assets/companion-ami-chat.js');
const maintainer=read('public/assets/system-maintainer-provider-policy.js');
const html=read('public/index.html');
const wrangler=read('wrangler.jsonc');

const results=[];
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error?.message||String(error)});}}

await test('router work package id fixed',()=>assert.equal(AI_PROVIDER_ROUTER_WORK_PACKAGE,'AI_PROVIDER_ROUTER_001D'));
await test('router schema version fixed',()=>assert.equal(AI_PROVIDER_ROUTER_VERSION,'hcms.ai-provider-router.v1'));
await test('provider registry advances to v1.3',()=>assert.equal(AI_PROVIDER_REGISTRY_VERSION,'hcms.ai-provider-registry.v1.3'));

const policy={default_provider:'mistral',fallback_order:['gemini','cloudflare_workers_ai','local_deterministic'],allowed_providers:['gemini','mistral','cloudflare_workers_ai','local_deterministic']};
await test('route respects default then ordered fallback',()=>assert.deepEqual([...providerRouteFromPolicy(policy)],['mistral','gemini','cloudflare_workers_ai','local_deterministic']));
await test('route de-duplicates provider entries',()=>assert.deepEqual([...providerRouteFromPolicy({...policy,fallback_order:['mistral','gemini','gemini','cloudflare_workers_ai']})],['mistral','gemini','cloudflare_workers_ai']));
await test('route filters revoked providers',()=>assert.deepEqual([...providerRouteFromPolicy({...policy,allowed_providers:['mistral','gemini']})],['mistral','gemini']));
await test('route with no allowed provider is empty',()=>assert.deepEqual([...providerRouteFromPolicy({default_provider:'mistral',fallback_order:['gemini'],allowed_providers:[]})],[]));

let order=[];
const direct=await executeProviderRoute({app_policy:policy,local_terminal_allowed:true,execute_provider:async(id)=>{order.push(id);return {ok:true,provider_id:id,model:'synthetic',latency_ms:1,error_policy:null};}});
await test('default success stops without fallback',()=>{assert.equal(direct.ok,true);assert.equal(direct.final_provider,'mistral');assert.equal(direct.fallback_used,false);assert.deepEqual(order,['mistral']);});

order=[];
const fallback=await executeProviderRoute({app_policy:policy,local_terminal_allowed:true,execute_provider:async(id)=>{order.push(id);if(id==='mistral')return {ok:false,provider_id:id,error_code:'PROVIDER_RATE_LIMIT',error_policy:{failover_eligible:true},upstream_status:429};return {ok:true,provider_id:id,model:'synthetic',latency_ms:2};}});
await test('eligible failure triggers ordered fallback',()=>{assert.equal(fallback.ok,true);assert.equal(fallback.final_provider,'gemini');assert.equal(fallback.fallback_used,true);assert.deepEqual(order,['mistral','gemini']);});
await test('attempt telemetry records failed primary',()=>{assert.equal(fallback.attempts[0].provider_id,'mistral');assert.equal(fallback.attempts[0].error_code,'PROVIDER_RATE_LIMIT');assert.equal(fallback.attempts[0].failover_eligible,true);});

order=[];
const safety=await executeProviderRoute({app_policy:policy,local_terminal_allowed:true,execute_provider:async(id)=>{order.push(id);return {ok:false,provider_id:id,error_code:'SAFETY_REFUSAL',error_policy:{failover_eligible:false},upstream_status:400};}});
await test('safety refusal stops fallback',()=>{assert.equal(safety.ok,false);assert.equal(safety.error_code,'SAFETY_REFUSAL');assert.deepEqual(order,['mistral']);});

order=[];
const consent=await executeProviderRoute({app_policy:policy,local_terminal_allowed:true,execute_provider:async(id)=>{order.push(id);return {ok:false,provider_id:id,error_code:'CONSENT_REQUIRED',error_policy:{failover_eligible:false}};}});
await test('consent failure stops fallback',()=>assert.deepEqual(order,['mistral']));

order=[];
const thrown=await executeProviderRoute({app_policy:policy,local_terminal_allowed:true,execute_provider:async(id)=>{order.push(id);if(id==='mistral')throw new Error('synthetic outage');return {ok:true,provider_id:id,model:'synthetic'};}});
await test('router catches provider exception as eligible unavailable',()=>{assert.equal(thrown.ok,true);assert.equal(thrown.final_provider,'gemini');assert.equal(thrown.attempts[0].error_code,'PROVIDER_UNAVAILABLE');});

const localOnlyPolicy={default_provider:'mistral',fallback_order:['gemini','local_deterministic'],allowed_providers:['mistral','gemini','local_deterministic']};
const localTerminal=await executeProviderRoute({app_policy:localOnlyPolicy,local_terminal_allowed:true,execute_provider:async(id)=>({ok:false,provider_id:id,error_code:'PROVIDER_UNAVAILABLE',error_policy:{failover_eligible:true}})});
await test('Fifi local terminal is explicit not server-generated prose',()=>{assert.equal(localTerminal.ok,false);assert.equal(localTerminal.local_fallback_required,true);assert.equal(localTerminal.error_code,'LOCAL_FALLBACK_REQUIRED');});
const localBlocked=await executeProviderRoute({app_policy:localOnlyPolicy,local_terminal_allowed:false,execute_provider:async(id)=>({ok:false,provider_id:id,error_code:'PROVIDER_UNAVAILABLE',error_policy:{failover_eligible:true}})});
await test('local terminal can be blocked for apps without local full fallback',()=>{assert.equal(localBlocked.local_fallback_required,false);assert.equal(localBlocked.error_code,'PROVIDER_CAPABILITY_MISMATCH');});
const empty=await executeProviderRoute({app_policy:{default_provider:'mistral',fallback_order:[],allowed_providers:[]},execute_provider:async()=>({ok:true})});
await test('empty route fails closed',()=>assert.equal(empty.error_code,'PROVIDER_DISABLED'));

await test('rate limit is failover eligible',()=>assert.equal(classifyProviderFailure('PROVIDER_RATE_LIMIT').failover_eligible,true));
await test('timeout is failover eligible',()=>assert.equal(classifyProviderFailure('PROVIDER_TIMEOUT').failover_eligible,true));
await test('5xx is failover eligible',()=>assert.equal(classifyProviderFailure('PROVIDER_UPSTREAM_5XX').failover_eligible,true));
await test('capability mismatch is failover eligible',()=>assert.equal(classifyProviderFailure('PROVIDER_CAPABILITY_MISMATCH').failover_eligible,true));
await test('safety refusal is not failover eligible',()=>assert.equal(classifyProviderFailure('SAFETY_REFUSAL').failover_eligible,false));
await test('auth failure is not failover eligible',()=>assert.equal(classifyProviderFailure('AUTH_REQUIRED').failover_eligible,false));
await test('step-up failure is not failover eligible',()=>assert.equal(classifyProviderFailure('STEP_UP_REQUIRED').failover_eligible,false));
await test('strong confirmation is not failover eligible',()=>assert.equal(classifyProviderFailure('STRONG_CONFIRMATION_REQUIRED').failover_eligible,false));
await test('failover invariant explicitly forbids mutation gate bypass',()=>assert.match(AI_PROVIDER_FAILOVER_POLICY.invariant,/mutation gates/i));

const env={GEMINI_API_KEY:'TEST',MISTRAL_API_KEY:'TEST',ACMS_MISTRAL_SHADOW_MODEL:'mistral-small-2603',AI:{async run(){return {response:'workers production response'};}}};
const registry=publicProviderRegistry(env);
await test('configured Gemini is route enabled',()=>assert.equal(registry.providers.find(x=>x.id==='gemini').route_enabled,true));
await test('configured Mistral is route enabled',()=>assert.equal(registry.providers.find(x=>x.id==='mistral').route_enabled,true));
await test('configured Workers AI is route enabled',()=>assert.equal(registry.providers.find(x=>x.id==='cloudflare_workers_ai').route_enabled,true));
await test('OpenAI premium placeholder remains not routable',()=>assert.equal(registry.providers.find(x=>x.id==='openai_premium').route_enabled,false));
await test('Gemini premium placeholder remains not routable',()=>assert.equal(registry.providers.find(x=>x.id==='gemini_premium').route_enabled,false));
await test('Mistral supports Ami chat/evidence route',()=>assert.equal(providerCompatibility('mistral','ami',env).compatible,true));
await test('Workers AI supports Ami chat/evidence route',()=>assert.equal(providerCompatibility('cloudflare_workers_ai','ami',env).compatible,true));
await test('Mistral still cannot own Fifi tool calls',()=>assert.equal(providerCompatibility('mistral','fifi',env).compatible,false));
await test('Workers AI still cannot own Fifi tool calls',()=>assert.equal(providerCompatibility('cloudflare_workers_ai','fifi',env).compatible,false));
await test('provider summary reports policy-defined primary',()=>assert.equal(providerContractSummary(env).current_primary_provider,'policy_defined_per_account'));
await test('provider summary reports failover active',()=>assert.equal(providerContractSummary(env).failover_active,true));

const canonical=createCanonicalProviderRequest({persona_id:'ami',input:[{type:'user_input',content:[{type:'text',text:'fungsi jantung'}]}],system_instruction:'Gunakan evidence.',evidence:[{source_id:'S',title:'S',summary:'Jantung memompa darah.'}],tools:[],privacy_class:'synthetic_non_user_data'});
const cfProd=await runCloudflareWorkersAI(env,canonical,{external_processing_authorized:true,production_route:true});
await test('Workers AI production route executes with authorization',()=>assert.equal(cfProd.ok,true));
await test('Workers AI production metadata is not shadow',()=>{assert.equal(cfProd.metadata.production_route,true);assert.equal(cfProd.metadata.shadow_only,false);});

const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>new Response(JSON.stringify({model:'mistral-small-2603',choices:[{finish_reason:'stop',message:{content:'mistral production response'}}],usage:{prompt_tokens:1,completion_tokens:2,total_tokens:3}}),{status:200,headers:{'content-type':'application/json'}});
try{
  const mProd=await runMistral(env,canonical,{external_processing_authorized:true,production_route:true});
  await test('Mistral production route executes with authorization',()=>assert.equal(mProd.ok,true));
  await test('Mistral production metadata is not shadow',()=>{assert.equal(mProd.metadata.production_route,true);assert.equal(mProd.metadata.shadow_only,false);});
}finally{globalThis.fetch=originalFetch;}

await test('worker reads provider policy strictly before routing',()=>assert.match(worker,/readProviderPolicy\(env,String\(user\.id\),\{strict:true\}\)/));
await test('provider policy outage fails closed',()=>assert.match(worker,/PROVIDER_POLICY_UNAVAILABLE/));
await test('provider-neutral consent is checked before provider policy execution',()=>assert.ok(worker.indexOf('body.consent_version !== ACMS_CONSENT_VERSION')<worker.indexOf('readProviderPolicy(env,String(user.id),{strict:true})')));
await test('feature entitlement gate occurs before provider execution',()=>{const slice=worker.slice(worker.indexOf('async function handleCompanionChat'),worker.indexOf('export default'));assert.ok(slice.indexOf('FEATURE_UNAVAILABLE')>=0&&slice.indexOf('FEATURE_UNAVAILABLE')<slice.indexOf('executeProviderRoute({'));});
await test('router executes server-authoritative app policy',()=>assert.match(worker,/app_policy:appProviderPolicy/));
await test('Mistral production traffic uses explicit authorized production flag',()=>assert.match(worker,/runMistral\(env,canonical,\{external_processing_authorized:true,production_route:true\}\)/));
await test('Workers AI production traffic uses explicit authorized production flag',()=>assert.match(worker,/runCloudflareWorkersAI\(env,canonical,\{external_processing_authorized:true,production_route:true\}\)/));
await test('Ami external-search need causes non-Gemini capability fallback',()=>assert.match(worker,/external_search_required_but_provider_does_not_support_it/));
await test('Fifi Fafa tool intent is detected conservatively',()=>assert.match(worker,/ROUTER_TOOL_CUE_RE/));
await test('tool continuation always requires tool-capable route',()=>assert.match(worker,/intentHint\|\|""\)==="tool_continuation"/));
await test('non-Gemini adapters still block tool-bearing request',()=>{assert.match(cfSrc,/PROVIDER_CAPABILITY_MISMATCH/);assert.match(mistralSrc,/PROVIDER_CAPABILITY_MISMATCH/);});
await test('Fifi alone may request browser local terminal fallback',()=>assert.match(worker,/local_terminal_allowed:personaId==="fifi"/));
await test('Fafa local full-chat fallback is disallowed in policy',()=>assert.match(worker,/appId==="ami"\|\|appId==="fafa"/));
await test('Dokter Ami local full-chat fallback remains disallowed',()=>assert.match(worker,/appId==="ami"\|\|appId==="fafa"/));
await test('Dokter Ami client fails closed when provider chain is exhausted',()=>assert.match(ami,/seluruh provider yang diizinkan belum dapat menyelesaikan permintaan/));
await test('Dokter Ami send path no longer invokes local full-chat fallback helper',()=>assert.doesNotMatch(ami,/buildLocalKnowledgeFallback\(clean,memoryContext,error\)/));
await test('Fifi client still has local terminal resilience after external route failure',()=>assert.match(chat,/Fifi beralih ke ACMS Generic lokal/));
await test('Fafa does not silently use Fifi local fallback',()=>assert.match(chat,/if\(p==="fafa"\)throw providerError/));

const telemetrySlice=worker.slice(worker.indexOf('async function writeProviderRuntimeTelemetry'),worker.indexOf('async function readProviderRuntimeTelemetry'));
await test('runtime telemetry stores provider metadata only',()=>{assert.match(telemetrySlice,/provider_id/);assert.match(telemetrySlice,/latency_ms/);assert.match(telemetrySlice,/error_code/);});
await test('runtime telemetry does not store prompt query or chat content',()=>assert.doesNotMatch(telemetrySlice,/\b(prompt|query|message|output_text|input)\s*:/));
await test('provider policy endpoints expose runtime telemetry to authorized owner/admin',()=>{assert.match(worker,/runtime:await readProviderRuntimeTelemetry/);assert.match(worker,/runtime:await readProviderRuntimeTelemetry/);});
await test('System Maintainer shows last effective provider telemetry',()=>assert.match(maintainer,/Eksekusi terakhir:/));
await test('System Maintainer shows provider attempt trace',()=>assert.match(maintainer,/Jejak provider:/));
await test('System Maintainer declares router and fallback active',()=>assert.match(maintainer,/Router 001D aktif/));

await test('companion status is provider-router neutral',()=>assert.match(worker,/provider:"server_policy_router"/));
await test('client readiness uses routable provider ids rather than Gemini-only gate',()=>assert.match(providerClient,/routable_provider_ids/));
await test('client response preserves provider_runtime',()=>assert.match(providerClient,/provider_runtime/));
await test('Companion UI displays actual provider label',()=>assert.match(chat,/mistral:"Mistral",cloudflare_workers_ai:"Workers AI"/));
await test('Ami UI displays actual provider label',()=>assert.match(ami,/labels=\{gemini:"Gemini",mistral:"Mistral",cloudflare_workers_ai:"Workers AI"\}/));

await test('maintainer registry endpoint reports 001D active',()=>{assert.match(worker,/work_package:AI_PROVIDER_ROUTER_WORK_PACKAGE/);assert.match(worker,/provider_router_enabled:true/);assert.match(worker,/fallback_execution_enabled:true/);});
await test('fixed synthetic router probe endpoint exists',()=>assert.match(worker,/\/api\/maintainer-provider-router-probe/));
await test('router probe is Administrator-authorized',()=>{const slice=worker.slice(worker.indexOf('async function handleMaintainerProviderRouterProbe'),worker.indexOf('async function handleMaintainerMedlinePlusSearch'));assert.match(slice,/authorizedMaintainerUser\(request,env\)/);});
await test('router probe has no arbitrary prompt input',()=>{assert.match(worker,/arbitrary_prompt_allowed:false/);assert.match(worker,/ROUTER_SYNTHETIC_PROBES/);});
await test('router probe includes eligible failover case',()=>assert.match(worker,/eligible_failover/));
await test('router probe includes blocked safety case',()=>assert.match(worker,/blocked_safety/));
await test('router probe declares no user data',()=>assert.match(worker,/mode:"maintainer_synthetic_router_probe"[\s\S]*user_data_sent:false/));

await test('consent disclosure tells users provider may change by fallback',()=>assert.match(html,/provider aktual dapat berubah antara Google Gemini, Cloudflare Workers AI, atau Mistral API/));
await test('Ami disclosure tells users provider follows account policy',()=>assert.match(html,/Provider aktif Dokter Ami ditentukan oleh kebijakan akun/));
await test('router cache marker added to changed runtime assets',()=>{assert.equal((html.match(/router=001d/g)||[]).length,4);});
await test('Wrangler preserves Workers AI binding',()=>assert.match(wrangler,/"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"/s));
await test('Wrangler preserves Mistral model configuration',()=>assert.match(wrangler,/ACMS_MISTRAL_SHADOW_MODEL/));
await test('no provider secrets are embedded in router sources',()=>assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|MISTRAL_API_KEY\s*[:=]\s*["'][^"']{12,}/.test(contract+routerSrc+cfSrc+mistralSrc+worker),false));

const passed=results.filter(x=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?'PASS':'FAIL'} - ${r.name}${r.pass?'':` :: ${r.error}`}`);
console.log(`\nAI_PROVIDER_ROUTER_001D: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:''}`);
if(failed)process.exitCode=1;
