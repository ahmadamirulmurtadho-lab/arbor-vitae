import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AI_PROVIDER_REGISTRY_VERSION,
  AI_PROVIDER_CAPABILITY_STATES,
  getProviderRegistry,
  publicProviderRegistry,
  providerCompatibility,
  providerContractSummary,
  createCanonicalProviderRequest
} from "../worker/ai/provider-contract.js";
import {
  CLOUDFLARE_WORKERS_AI_ADAPTER_VERSION,
  CLOUDFLARE_WORKERS_AI_DEFAULT_SHADOW_MODEL,
  cloudflareWorkersAIAdapterStatus,
  runCloudflareWorkersAI
} from "../worker/ai/providers/cloudflare-workers-ai.js";

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const wrangler=fs.readFileSync(path.join(root,"wrangler.jsonc"),"utf8");
const providerModule=fs.readFileSync(path.join(root,"worker/ai/provider-contract.js"),"utf8");
const adapterModule=fs.readFileSync(path.join(root,"worker/ai/providers/cloudflare-workers-ai.js"),"utf8");
const results=[];
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error?.message||String(error)});}}

const calls=[];
const env={
  GEMINI_API_KEY:"TEST_ONLY_NOT_SECRET",
  ACMS_WORKERS_AI_SHADOW_MODEL:CLOUDFLARE_WORKERS_AI_DEFAULT_SHADOW_MODEL,
  AI:{async run(model,payload){calls.push({model,payload});return {response:"HCMS Workers AI shadow response"};}}
};
const registry=getProviderRegistry(env);
const publicRegistry=publicProviderRegistry(env);
const cf=publicRegistry.providers.find((p)=>p.id==="cloudflare_workers_ai");
const canonical=createCanonicalProviderRequest({
  persona_id:"ami",
  input:[{type:"user_input",content:[{type:"text",text:"Jelaskan fungsi jantung secara singkat."}]}],
  system_instruction:"Jawab dalam Bahasa Indonesia.",
  evidence:[{source_id:"SYNTHETIC",title:"Evidence sintetis",summary:"Jantung memompa darah."}],
  tools:[],
  max_output_tokens:96,
  privacy_class:"synthetic_non_user_data"
});

await test("registry revision preserves 001B lineage and may advance for 001D",()=>assert.match(AI_PROVIDER_REGISTRY_VERSION,/^hcms\.ai-provider-registry\.v1\.(?:2|3)$/));
await test("new capability state exists for adapter awaiting live verification",()=>assert.equal(AI_PROVIDER_CAPABILITY_STATES.SUPPORTED_ADAPTER_UNVERIFIED_LIVE,"supported_adapter_unverified_live"));
await test("Workers AI binding is detected as configured",()=>assert.equal(cf.configured,true));
await test("Workers AI adapter is implemented",()=>assert.equal(cf.adapter_implemented,true));
await test("Workers AI route is enabled only after 001D promotion",()=>assert.equal(cf.route_enabled,true));
await test("Workers AI becomes selectable by server policy in 001D",()=>assert.equal(cf.selectable_now,true));
await test("Workers AI routing state advances to policy-routable in 001D",()=>assert.equal(cf.routing_state,"policy_routable_001d"));
await test("Workers AI chat is promoted after live verification",()=>assert.equal(cf.capabilities.chat,"supported_current"));
await test("Workers AI tool calling remains unsupported in 001B",()=>assert.equal(cf.capabilities.tool_call,"unsupported"));
await test("Workers AI Ami chat/evidence compatibility is available after 001D promotion",()=>assert.equal(providerCompatibility("cloudflare_workers_ai","ami",env).compatible,true));
await test("Workers AI Fifi compatibility remains blocked because tool call is unsupported",()=>assert.equal(providerCompatibility("cloudflare_workers_ai","fifi",env).compatible,false));
await test("001D route set includes configured Gemini and Workers AI",()=>assert.deepEqual(registry.providers.filter((p)=>p.route_enabled).map((p)=>p.id),["gemini","cloudflare_workers_ai"]));
await test("001D activates ordered failover while preserving 001B adapter contract",()=>assert.equal(registry.failover_active,true));

const adapterStatus=cloudflareWorkersAIAdapterStatus(env);
await test("adapter version is deterministic",()=>assert.equal(adapterStatus.adapter_version,"hcms.workers-ai-adapter.v1"));
await test("adapter reports shadow only",()=>assert.equal(adapterStatus.mode,"shadow_only"));
await test("adapter exposes no user secret",()=>assert.equal(JSON.stringify(adapterStatus).includes(env.GEMINI_API_KEY),false));
await test("active shadow model is the non-deprecated fast variant",()=>assert.equal(adapterStatus.default_shadow_model,"@cf/meta/llama-3.1-8b-instruct-fast"));
await test("adapter requires provider-neutral consent before user traffic",()=>assert.match(adapterStatus.consent_gate,/provider_neutral_external_ai_required/i));

const noBinding=await runCloudflareWorkersAI({},canonical,{benchmark_only:true});
await test("missing AI binding fails closed",()=>assert.equal(noBinding.error_code,"PROVIDER_NOT_CONFIGURED"));
const noConsent=await runCloudflareWorkersAI(env,canonical,{});
await test("non-benchmark request without neutral consent fails closed",()=>assert.equal(noConsent.error_code,"CONSENT_REQUIRED"));
const benchmark=await runCloudflareWorkersAI(env,canonical,{benchmark_only:true});
await test("synthetic benchmark can execute through binding",()=>assert.equal(benchmark.ok,true));
await test("synthetic benchmark normalizes provider id",()=>assert.equal(benchmark.provider_id,"cloudflare_workers_ai"));
await test("synthetic benchmark normalizes output text",()=>assert.equal(benchmark.output_text,"HCMS Workers AI shadow response"));
await test("synthetic benchmark is marked shadow only",()=>assert.equal(benchmark.metadata.shadow_only,true));
await test("binding receives configured model",()=>assert.equal(calls.at(-1).model,"@cf/meta/llama-3.1-8b-instruct-fast"));
await test("binding receives structured messages",()=>assert.equal(Array.isArray(calls.at(-1).payload.messages),true));
await test("binding receives system evidence without changing canonical request",()=>assert.match(calls.at(-1).payload.messages[0].content,/HCMS EVIDENCE/));
await test("binding receives max_tokens cap",()=>assert.equal(calls.at(-1).payload.max_tokens,96));
await test("binding is non-streaming",()=>assert.equal(calls.at(-1).payload.stream,false));

let toolCalls=0;
const toolEnv={AI:{async run(){toolCalls++;return {response:"should not run"};}}};
const toolReq=createCanonicalProviderRequest({persona_id:"fifi",input:[{type:"user_input",content:[{type:"text",text:"Buka dashboard"}]}],tools:[{type:"function",name:"navigation_open_acms_tab"}]});
const toolBlocked=await runCloudflareWorkersAI(toolEnv,toolReq,{benchmark_only:true});
await test("tool-bearing request is blocked before upstream call",()=>assert.equal(toolBlocked.error_code,"PROVIDER_CAPABILITY_MISMATCH"));
await test("blocked tool request never calls Workers AI",()=>assert.equal(toolCalls,0));

const functionStepReq=createCanonicalProviderRequest({persona_id:"fifi",input:[{type:"function_result",name:"x",output:"y"}],tools:[]});
const functionStepBlocked=await runCloudflareWorkersAI(toolEnv,functionStepReq,{benchmark_only:true});
await test("function continuation is blocked before tool parity exists",()=>assert.equal(functionStepBlocked.error_code,"PROVIDER_CAPABILITY_MISMATCH"));

const malformed=await runCloudflareWorkersAI({AI:{async run(){return {unexpected:true};}}},canonical,{benchmark_only:true});
await test("malformed upstream response is deterministic",()=>assert.equal(malformed.error_code,"PROVIDER_MALFORMED_RESPONSE"));
const rate=await runCloudflareWorkersAI({AI:{async run(){const e=new Error("429 rate limit");e.status=429;throw e;}}},canonical,{benchmark_only:true});
await test("429 becomes provider rate limit",()=>assert.equal(rate.error_code,"PROVIDER_RATE_LIMIT"));
await test("429 remains failover-eligible class for future router",()=>assert.equal(rate.error_policy.failover_eligible,true));
const safetyReqResult=await runCloudflareWorkersAI(env,{...canonical,schema_version:"wrong"},{benchmark_only:true});
await test("contract mismatch is blocked before upstream",()=>assert.equal(safetyReqResult.error_code,"CONTRACT_MISMATCH"));
await test("contract mismatch is not failover eligible",()=>assert.equal(safetyReqResult.error_policy.failover_eligible,false));

await test("Wrangler contains one Workers AI binding",()=>assert.match(wrangler,/"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"/s));
await test("Wrangler pins shadow model explicitly",()=>assert.match(wrangler,/ACMS_WORKERS_AI_SHADOW_MODEL/));
await test("Wrangler does not add OpenAI secret/config",()=>assert.doesNotMatch(wrangler,/OPENAI_API_KEY|sk-/i));
await test("Wrangler does not add Mistral secret/config",()=>assert.doesNotMatch(wrangler,/MISTRAL_API_KEY/i));
await test("provider module contains no literal credential",()=>assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}/.test(providerModule+adapterModule),false));

await test("Worker imports Workers AI adapter",()=>assert.match(worker,/cloudflare-workers-ai\.js/));
await test("maintainer synthetic probe endpoint exists",()=>assert.match(worker,/\/api\/maintainer-workers-ai-probe/));
await test("probe is explicitly synthetic",()=>assert.match(worker,/WORKERS_AI_SYNTHETIC_PROBES/));
await test("probe marks user_data_sent false",()=>assert.match(worker,/user_data_sent:false/));
await test("probe accepts case id instead of arbitrary prompt",()=>assert.match(worker,/body\?\.case_id/));
await test("probe passes benchmark_only true",()=>assert.match(worker,/runCloudflareWorkersAI\(env,canonical,\{benchmark_only:true\}\)/));
await test("maintainer provider registry reports 001B",()=>assert.match(worker,/work_package:"AI_PROVIDER_RESILIENCE_001B"/));
await test("registry reports Workers AI adapter enabled",()=>assert.match(worker,/workers_ai_adapter_enabled:true/));
await test("registry reports shadow probe enabled",()=>assert.match(worker,/workers_ai_shadow_probe_enabled:true/));
await test("provider router advances to active in 001D",()=>assert.match(worker,/provider_router_enabled:true/));
await test("fallback execution advances to active in 001D",()=>assert.match(worker,/fallback_execution_enabled:true/));
await test("Gemini direct API endpoint remains intact",()=>assert.match(worker,/https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions/));
await test("Companion chat may call Workers AI only through 001D router",()=>{const i=worker.indexOf("async function handleCompanionChat");const part=worker.slice(i);assert.match(part,/executeProviderRoute\(/);assert.match(part,/runCloudflareWorkersAI\(/);});
await test("premium provider slots remain disabled",()=>{assert.match(worker,/gemini_premium_slot_enabled:false/);assert.match(worker,/openai_premium_slot_enabled:false/);});

const summary=providerContractSummary(env);
await test("provider summary preserves 001B lineage through 001D",()=>assert.match(summary.phase,/^(?:AI_PROVIDER_RESILIENCE_001[BC]|AI_PROVIDER_ROUTER_001D)$/));
await test("provider summary advances primary selection to account policy",()=>assert.equal(summary.current_primary_provider,"policy_defined_per_account"));
await test("provider summary reports 001D failover active",()=>assert.equal(summary.failover_active,true));

const passed=results.filter((x)=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?"PASS":"FAIL"} - ${r.name}${r.pass?"":` :: ${r.error}`}`);
console.log(`\nAI_PROVIDER_RESILIENCE_001B: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:""}`);
if(failed)process.exitCode=1;
