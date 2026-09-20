import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AI_PROVIDER_REGISTRY_VERSION,
  getProviderRegistry,
  publicProviderRegistry,
  providerCompatibility,
  providerContractSummary,
  createCanonicalProviderRequest,
  classifyProviderFailure
} from "../worker/ai/provider-contract.js";
import {
  MISTRAL_ADAPTER_VERSION,
  MISTRAL_DEFAULT_SHADOW_MODEL,
  MISTRAL_CHAT_COMPLETIONS_ENDPOINT,
  mistralAdapterStatus,
  runMistral
} from "../worker/ai/providers/mistral.js";

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const wrangler=fs.readFileSync(path.join(root,"wrangler.jsonc"),"utf8");
const providerModule=fs.readFileSync(path.join(root,"worker/ai/provider-contract.js"),"utf8");
const adapterModule=fs.readFileSync(path.join(root,"worker/ai/providers/mistral.js"),"utf8");
const results=[];
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error?.message||String(error)});}}

const env={
  GEMINI_API_KEY:"TEST_ONLY_NOT_SECRET",
  MISTRAL_API_KEY:"TEST_ONLY_NOT_SECRET",
  ACMS_MISTRAL_SHADOW_MODEL:MISTRAL_DEFAULT_SHADOW_MODEL,
  AI:{async run(){return {response:"workers-shadow"};}}
};
const registry=getProviderRegistry(env);
const publicRegistry=publicProviderRegistry(env);
const mistral=publicRegistry.providers.find((p)=>p.id==="mistral");

await test("registry schema preserves 001C lineage and may advance for 001D",()=>assert.match(AI_PROVIDER_REGISTRY_VERSION,/^hcms\.ai-provider-registry\.v1\.(?:2|3)$/));
await test("Mistral key presence is detected as configured",()=>assert.equal(mistral.configured,true));
await test("Mistral adapter is implemented",()=>assert.equal(mistral.adapter_implemented,true));
await test("Mistral route becomes policy-routable after 001D",()=>assert.equal(mistral.route_enabled,true));
await test("Mistral can be selected by server policy after 001D",()=>assert.equal(mistral.selectable_now,true));
await test("Mistral routing state advances to policy-routable in 001D",()=>assert.equal(mistral.routing_state,"policy_routable_001d"));
await test("Mistral chat is promoted after live verification",()=>assert.equal(mistral.capabilities.chat,"supported_current"));
await test("Mistral evidence context is promoted after live verification",()=>assert.equal(mistral.capabilities.evidence_context,"supported_current"));
await test("Mistral HCMS tool-call parity is not claimed",()=>assert.equal(mistral.capabilities.tool_call,"unsupported"));
await test("Mistral Ami chat/evidence compatibility is available after 001D promotion",()=>assert.equal(providerCompatibility("mistral","ami",env).compatible,true));
await test("Mistral Fifi compatibility remains blocked because tool-call parity is off",()=>assert.equal(providerCompatibility("mistral","fifi",env).compatible,false));
await test("001D route set includes configured Gemini Workers AI and Mistral",()=>assert.deepEqual(registry.providers.filter((p)=>p.route_enabled).map((p)=>p.id),["gemini","cloudflare_workers_ai","mistral"]));
await test("001D activates ordered provider failover",()=>assert.equal(registry.failover_active,true));
await test("provider contract preserves 001C lineage and advances to 001D",()=>assert.equal(providerContractSummary(env).phase,"AI_PROVIDER_ROUTER_001D"));
await test("invalid Mistral credential class is future-failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_CREDENTIAL_INVALID").failover_eligible,true));

const status=mistralAdapterStatus(env);
await test("adapter version is deterministic",()=>assert.equal(status.adapter_version,"hcms.mistral-adapter.v1"));
await test("adapter reports shadow only",()=>assert.equal(status.mode,"shadow_only"));
await test("adapter route is disabled",()=>assert.equal(status.route_enabled,false));
await test("adapter uses fixed official host",()=>assert.equal(status.endpoint_host,"api.mistral.ai"));
await test("adapter default model is pinned",()=>assert.equal(status.default_shadow_model,"mistral-small-2603"));
await test("adapter does not expose API key",()=>assert.equal(JSON.stringify(status).includes(env.MISTRAL_API_KEY),false));
await test("adapter requires provider-neutral external consent before future user traffic",()=>assert.match(status.consent_gate,/provider_neutral_external_ai_required/i));
await test("tool call parity remains false",()=>assert.equal(status.tool_call_parity_enabled,false));
await test("endpoint is HTTPS Mistral API",()=>assert.equal(MISTRAL_CHAT_COMPLETIONS_ENDPOINT,"https://api.mistral.ai/v1/chat/completions"));

const canonical=createCanonicalProviderRequest({
  persona_id:"ami",
  input:[{type:"user_input",content:[{type:"text",text:"Apa fungsi jantung?"}]}],
  system_instruction:"Jawab singkat dalam Bahasa Indonesia.",
  evidence:[{source_id:"SYNTHETIC",title:"Evidence sintetis",summary:"Jantung memompa darah."}],
  tools:[],
  max_output_tokens:96,
  privacy_class:"synthetic_non_user_data"
});

const noKey=await runMistral({},canonical,{benchmark_only:true});
await test("missing Mistral secret fails closed",()=>assert.equal(noKey.error_code,"PROVIDER_NOT_CONFIGURED"));
const noConsent=await runMistral(env,canonical,{});
await test("non-benchmark Mistral request without consent fails closed",()=>assert.equal(noConsent.error_code,"CONSENT_REQUIRED"));

const fetchCalls=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=async (url,options)=>{
  fetchCalls.push({url,options});
  return new Response(JSON.stringify({
    id:"test-completion",
    model:"mistral-small-2603",
    choices:[{index:0,finish_reason:"stop",message:{role:"assistant",content:"Jantung memompa darah ke seluruh tubuh."}}],
    usage:{prompt_tokens:20,completion_tokens:10,total_tokens:30}
  }),{status:200,headers:{"content-type":"application/json"}});
};
try{
  const ok=await runMistral(env,canonical,{benchmark_only:true});
  await test("synthetic benchmark executes through Mistral adapter",()=>assert.equal(ok.ok,true));
  await test("synthetic benchmark normalizes provider id",()=>assert.equal(ok.provider_id,"mistral"));
  await test("synthetic benchmark normalizes model",()=>assert.equal(ok.model,"mistral-small-2603"));
  await test("synthetic benchmark normalizes output",()=>assert.equal(ok.output_text,"Jantung memompa darah ke seluruh tubuh."));
  await test("synthetic benchmark preserves usage",()=>assert.equal(ok.usage.total_tokens,30));
  await test("synthetic benchmark records HTTP 200",()=>assert.equal(ok.upstream_status,200));
  await test("synthetic benchmark remains shadow-only",()=>assert.equal(ok.metadata.shadow_only,true));
  await test("adapter calls only official fixed endpoint",()=>assert.equal(fetchCalls.at(-1).url,"https://api.mistral.ai/v1/chat/completions"));
  const sent=JSON.parse(fetchCalls.at(-1).options.body);
  await test("adapter sends pinned model",()=>assert.equal(sent.model,"mistral-small-2603"));
  await test("adapter sends non-streaming chat completion",()=>assert.equal(sent.stream,false));
  await test("adapter caps max tokens from canonical request",()=>assert.equal(sent.max_tokens,96));
  await test("adapter includes evidence inside system message",()=>assert.match(sent.messages[0].content,/HCMS EVIDENCE/));
  await test("adapter uses Bearer auth without placing secret in URL or body",()=>{assert.equal(fetchCalls.at(-1).options.headers.Authorization,"Bearer TEST_ONLY_NOT_SECRET");assert.equal(fetchCalls.at(-1).url.includes("TEST_ONLY_NOT_SECRET"),false);assert.equal(fetchCalls.at(-1).options.body.includes("TEST_ONLY_NOT_SECRET"),false);});
}finally{globalThis.fetch=originalFetch;}

let toolFetches=0;
globalThis.fetch=async()=>{toolFetches++;return new Response("{}",{status:200});};
try{
  const toolReq=createCanonicalProviderRequest({persona_id:"fifi",input:[{type:"user_input",content:[{type:"text",text:"Catat transaksi"}]}],tools:[{type:"function",name:"transaction_create"}]});
  const blocked=await runMistral(env,toolReq,{benchmark_only:true});
  await test("tool-bearing request is blocked before upstream",()=>assert.equal(blocked.error_code,"PROVIDER_CAPABILITY_MISMATCH"));
  await test("blocked tool-bearing request does not call Mistral",()=>assert.equal(toolFetches,0));
  const continuation=createCanonicalProviderRequest({persona_id:"fifi",input:[{type:"function_result",name:"x",output:"y"}],tools:[]});
  const continuationBlocked=await runMistral(env,continuation,{benchmark_only:true});
  await test("function continuation is blocked until HCMS tool parity phase",()=>assert.equal(continuationBlocked.error_code,"PROVIDER_CAPABILITY_MISMATCH"));
}finally{globalThis.fetch=originalFetch;}

async function runHttpError(status,body){
  globalThis.fetch=async()=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
  try{return await runMistral(env,canonical,{benchmark_only:true});}finally{globalThis.fetch=originalFetch;}
}
const rate=await runHttpError(429,{message:"rate limit"});
await test("Mistral 429 maps to provider rate limit",()=>assert.equal(rate.error_code,"PROVIDER_RATE_LIMIT"));
await test("Mistral 429 remains future-failover eligible",()=>assert.equal(rate.error_policy.failover_eligible,true));
const authFail=await runHttpError(401,{message:"invalid api key"});
await test("Mistral invalid provider credential is explicit",()=>assert.equal(authFail.error_code,"PROVIDER_CREDENTIAL_INVALID"));
await test("Mistral invalid provider credential is future-failover eligible",()=>assert.equal(authFail.error_policy.failover_eligible,true));
const upstream=await runHttpError(503,{message:"temporary unavailable"});
await test("Mistral 5xx maps to upstream availability",()=>assert.equal(upstream.error_code,"PROVIDER_UPSTREAM_5XX"));
const badModel=await runHttpError(404,{message:"model not found"});
await test("Mistral missing model maps to capability mismatch",()=>assert.equal(badModel.error_code,"PROVIDER_CAPABILITY_MISMATCH"));

await test("Wrangler pins Mistral shadow model",()=>assert.match(wrangler,/ACMS_MISTRAL_SHADOW_MODEL/));
await test("Wrangler never contains Mistral API secret",()=>assert.doesNotMatch(wrangler,/MISTRAL_API_KEY/));
await test("Wrangler preserves Workers AI binding",()=>assert.match(wrangler,/"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"/s));
await test("source contains no obvious literal credential",()=>assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|Bearer\s+[A-Za-z0-9_-]{24,}/.test(providerModule+adapterModule),false));
await test("Worker imports Mistral adapter",()=>assert.match(worker,/\.\/ai\/providers\/mistral\.js/));
await test("maintainer Mistral probe endpoint exists",()=>assert.match(worker,/\/api\/maintainer-mistral-probe/));
await test("Mistral probe is synthetic fixture only",()=>assert.match(worker,/MISTRAL_SYNTHETIC_PROBES/));
await test("Mistral probe accepts case id rather than arbitrary prompt",()=>assert.match(worker,/case_id probe Mistral/));
await test("Mistral probe sends no user data",()=>assert.match(worker,/work_package:"AI_PROVIDER_RESILIENCE_001C"[\s\S]*user_data_sent:false/));
await test("Mistral probe calls adapter in benchmark-only mode",()=>assert.match(worker,/runMistral\(env,canonical,\{benchmark_only:true\}\)/));
await test("maintainer provider registry reports 001C",()=>assert.match(worker,/work_package:"AI_PROVIDER_RESILIENCE_001C"/));
await test("registry exposes Mistral adapter enabled",()=>assert.match(worker,/mistral_adapter_enabled:true/));
await test("registry exposes Mistral shadow probe enabled",()=>assert.match(worker,/mistral_shadow_probe_enabled:true/));
await test("registry opens Mistral user traffic through 001D policy router",()=>assert.match(worker,/mistral_user_traffic_enabled:true/));
await test("provider router is enabled in 001D",()=>assert.match(worker,/provider_router_enabled:true/));
await test("fallback execution is enabled in 001D",()=>assert.match(worker,/fallback_execution_enabled:true/));
await test("current provider path follows account policy",()=>assert.match(worker,/current_provider_path:"account_policy_default_plus_ordered_fallback"/));
await test("Workers AI shadow path remains enabled",()=>assert.match(worker,/workers_ai_shadow_probe_enabled:true/));
await test("provider-neutral consent remains enabled",()=>assert.match(worker,/provider_neutral_consent_enabled:true/));

const passed=results.filter((x)=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?"PASS":"FAIL"} - ${r.name}${r.pass?"":` :: ${r.error}`}`);
console.log(`\nAI_PROVIDER_RESILIENCE_001C: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:""}`);
if(failed)process.exitCode=1;
