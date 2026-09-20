import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AI_PROVIDER_CONTRACT_VERSION,
  AI_PROVIDER_REGISTRY_VERSION,
  AI_PROVIDER_IDS,
  AI_PROVIDER_APP_REQUIREMENTS,
  AI_PROVIDER_FAILOVER_POLICY,
  getProviderRegistry,
  publicProviderRegistry,
  providerCompatibility,
  classifyProviderFailure,
  createCanonicalProviderRequest,
  createCanonicalProviderResult,
  providerContractSummary
} from "../worker/ai/provider-contract.js";

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const wrangler=fs.readFileSync(path.join(root,"wrangler.jsonc"),"utf8");
const providerModule=fs.readFileSync(path.join(root,"worker/ai/provider-contract.js"),"utf8");

const results=[];
function test(name,fn){
  try{fn();results.push({name,pass:true});}
  catch(error){results.push({name,pass:false,error:error?.message||String(error)});}
}

const mockEnv={
  GEMINI_API_KEY:"DO_NOT_EXPOSE_GEMINI_SECRET",
  MISTRAL_API_KEY:"DO_NOT_EXPOSE_MISTRAL_SECRET",
  AI:{run(){throw new Error("not called");}}
};
const registry=getProviderRegistry(mockEnv);
const publicRegistry=publicProviderRegistry(mockEnv);

// Contract/registry identity.
test("contract version is canonical v1",()=>assert.equal(AI_PROVIDER_CONTRACT_VERSION,"hcms.ai-provider-contract.v1"));
test("registry version is canonical v1",()=>assert.equal(AI_PROVIDER_REGISTRY_VERSION,"hcms.ai-provider-registry.v1"));
test("provider IDs are deterministic",()=>assert.deepEqual([...AI_PROVIDER_IDS],["gemini","cloudflare_workers_ai","mistral","local_deterministic"]));
test("registry declares four providers",()=>assert.equal(registry.providers.length,4));
test("registry routing remains legacy Gemini only",()=>assert.equal(registry.routing_mode,"legacy_gemini_only"));
test("registry failover is explicitly inactive",()=>assert.equal(registry.failover_active,false));

// Configuration is only boolean metadata; secrets must not escape.
test("Gemini configured state detected without exposing secret",()=>{
  const g=publicRegistry.providers.find(x=>x.id==="gemini");assert.equal(g.configured,true);assert.equal(JSON.stringify(publicRegistry).includes(mockEnv.GEMINI_API_KEY),false);
});
test("Workers AI binding may be detected but adapter stays disabled",()=>{
  const p=publicRegistry.providers.find(x=>x.id==="cloudflare_workers_ai");assert.equal(p.configured,true);assert.equal(p.adapter_implemented,false);assert.equal(p.route_enabled,false);assert.equal(p.selectable_now,false);
});
test("Mistral key may be detected but adapter stays disabled",()=>{
  const p=publicRegistry.providers.find(x=>x.id==="mistral");assert.equal(p.configured,true);assert.equal(p.adapter_implemented,false);assert.equal(p.route_enabled,false);assert.equal(p.selectable_now,false);assert.equal(JSON.stringify(publicRegistry).includes(mockEnv.MISTRAL_API_KEY),false);
});
test("local deterministic engine is recognized but not routed in 001A",()=>{
  const p=publicRegistry.providers.find(x=>x.id==="local_deterministic");assert.equal(p.configured,true);assert.equal(p.route_enabled,false);assert.equal(p.selectable_now,false);
});
test("only current Gemini legacy adapter is implemented",()=>assert.deepEqual(registry.providers.filter(x=>x.adapter_implemented).map(x=>x.id),["gemini"]));

// Application capability requirements.
test("Fifi requires chat and tool call",()=>assert.deepEqual([...AI_PROVIDER_APP_REQUIREMENTS.fifi.required],["chat","tool_call"]));
test("Fafa requires chat and tool call",()=>assert.deepEqual([...AI_PROVIDER_APP_REQUIREMENTS.fafa.required],["chat","tool_call"]));
test("Dokter Ami requires chat and evidence context",()=>assert.deepEqual([...AI_PROVIDER_APP_REQUIREMENTS.ami.required],["chat","evidence_context"]));
test("mutation ownership remains browser authorized for Fifi",()=>assert.equal(AI_PROVIDER_APP_REQUIREMENTS.fifi.mutation_owner,"browser_authorized_acms_tools"));
test("mutation ownership remains browser authorized for Fafa",()=>assert.equal(AI_PROVIDER_APP_REQUIREMENTS.fafa.mutation_owner,"browser_authorized_acms_tools"));

// Compatibility cannot promote planned/unverified providers.
test("configured Gemini is compatible with Fifi current requirements",()=>assert.equal(providerCompatibility("gemini","fifi",mockEnv).compatible,true));
test("configured Gemini is compatible with Ami current requirements",()=>assert.equal(providerCompatibility("gemini","ami",mockEnv).compatible,true));
test("Gemini without key is not compatible",()=>assert.equal(providerCompatibility("gemini","fifi",{}).compatible,false));
test("Workers AI cannot become compatible before adapter implementation",()=>assert.equal(providerCompatibility("cloudflare_workers_ai","ami",mockEnv).reason,"adapter_not_implemented"));
test("Mistral cannot become compatible before adapter implementation",()=>assert.equal(providerCompatibility("mistral","fifi",mockEnv).reason,"adapter_not_implemented"));
test("local engine cannot silently replace Fifi tool-calling provider",()=>assert.equal(providerCompatibility("local_deterministic","fifi",mockEnv).compatible,false));

// Failover eligibility policy: availability only, never policy/gate shopping.
test("rate limit is failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_RATE_LIMIT").failover_eligible,true));
test("timeout is failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_TIMEOUT").failover_eligible,true));
test("network failure is failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_NETWORK").failover_eligible,true));
test("capability mismatch is failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_CAPABILITY_MISMATCH").failover_eligible,true));
test("safety refusal cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("SAFETY_REFUSAL").failover_eligible,false));
test("consent denial cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("CONSENT_REQUIRED").failover_eligible,false));
test("authentication failure cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("AUTH_REQUIRED").failover_eligible,false));
test("feature entitlement denial cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("FEATURE_UNAVAILABLE").failover_eligible,false));
test("strong confirmation gate cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("STRONG_CONFIRMATION_REQUIRED").failover_eligible,false));
test("unknown errors default to non-failover",()=>assert.equal(classifyProviderFailure("SOMETHING_NEW").failover_eligible,false));
test("failover policy itself is disabled in 001A",()=>assert.equal(AI_PROVIDER_FAILOVER_POLICY.active,false));

// Canonical request/result envelopes.
const requestEnvelope=createCanonicalProviderRequest({
  persona_id:"ami",
  input:[{type:"user_input",content:[{type:"text",text:"Jelaskan demam"}]}],
  system_instruction:"system",
  evidence:[{source_id:"MEDLINEPLUS:test",title:"Fever"}],
  tools:[],
  task_type:"medical_education",
  max_output_tokens:99999,
  privacy_class:"health_sensitive",
  intent_hint:"general",
  metadata:{turn_scope:"current"}
});
test("canonical request uses contract schema",()=>assert.equal(requestEnvelope.schema_version,AI_PROVIDER_CONTRACT_VERSION));
test("canonical request preserves persona",()=>assert.equal(requestEnvelope.persona_id,"ami"));
test("canonical request preserves evidence separately",()=>assert.equal(requestEnvelope.evidence[0].source_id,"MEDLINEPLUS:test"));
test("canonical request clamps max output tokens",()=>assert.equal(requestEnvelope.max_output_tokens,8192));
test("canonical request preserves privacy classification",()=>assert.equal(requestEnvelope.privacy_class,"health_sensitive"));

const successResult=createCanonicalProviderResult({ok:true,provider_id:"gemini",model:"gemini-x",output_text:"ok",tool_calls:[{tool:"finance_query"}],latency_ms:123,finish_reason:"completed"});
test("canonical result uses same contract schema",()=>assert.equal(successResult.schema_version,AI_PROVIDER_CONTRACT_VERSION));
test("canonical result normalizes provider ID",()=>assert.equal(successResult.provider_id,"gemini"));
test("canonical result preserves tool calls",()=>assert.equal(successResult.tool_calls.length,1));
const failureResult=createCanonicalProviderResult({ok:false,provider_id:"gemini",error_code:"provider_rate_limit",upstream_status:429});
test("canonical result attaches deterministic failover policy",()=>assert.equal(failureResult.error_policy.failover_eligible,true));
test("canonical result normalizes error code uppercase",()=>assert.equal(failureResult.error_code,"PROVIDER_RATE_LIMIT"));

// Worker integration is observability-only in this phase.
test("worker imports provider contract module",()=>assert.match(worker,/from "\.\/ai\/provider-contract\.js"/));
test("companion status exposes provider contract summary",()=>assert.match(worker,/provider_contract:providerContractSummary\(env\)/));
test("authorized maintainer registry endpoint exists",()=>assert.match(worker,/\/api\/maintainer-provider-registry/));
test("maintainer endpoint uses existing authorization gate",()=>assert.match(worker,/handleMaintainerProviderRegistry[\s\S]{0,260}authorizedMaintainerUser\(request,env\)/));
test("maintainer registry explicitly reports provider router disabled",()=>assert.match(worker,/provider_router_enabled:false/));
test("maintainer registry explicitly reports fallback execution disabled",()=>assert.match(worker,/fallback_execution_enabled:false/));
test("current Gemini direct URL remains intact",()=>assert.match(worker,/https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions/));
test("current Companion chat still reads GEMINI_API_KEY directly",()=>assert.match(worker,/const apiKey = String\(env\.GEMINI_API_KEY \|\| ""\)\.trim\(\)/));
test("001A does not add Workers AI binding to wrangler",()=>assert.doesNotMatch(wrangler,/"ai"\s*:/));
test("001A does not add Mistral configuration to wrangler",()=>assert.doesNotMatch(wrangler,/MISTRAL/i));
test("provider contract source contains no literal real secrets",()=>assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}/.test(providerModule),false));

const summary=providerContractSummary(mockEnv);
test("summary identifies 001A scope",()=>assert.equal(summary.phase,"AI_PROVIDER_RESILIENCE_001A"));
test("summary declares failover inactive",()=>assert.equal(summary.failover_active,false));
test("summary keeps current primary as Gemini",()=>assert.equal(summary.current_primary_provider,"gemini"));

const passed=results.filter(x=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?"PASS":"FAIL"} - ${r.name}${r.pass?"":` :: ${r.error}`}`);
console.log(`\nAI_PROVIDER_RESILIENCE_001A: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:""}`);
if(failed)process.exitCode=1;
