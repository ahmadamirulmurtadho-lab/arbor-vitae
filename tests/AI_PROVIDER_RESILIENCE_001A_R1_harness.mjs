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
function test(name,fn){try{fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error?.message||String(error)});}}

const mockEnv={GEMINI_API_KEY:"DO_NOT_EXPOSE_GEMINI_SECRET",MISTRAL_API_KEY:"DO_NOT_EXPOSE_MISTRAL_SECRET",OPENAI_API_KEY:"DO_NOT_EXPOSE_OPENAI_SECRET",AI:{run(){throw new Error("not called");}}};
const registry=getProviderRegistry(mockEnv);
const publicRegistry=publicProviderRegistry(mockEnv);
const byId=(id)=>publicRegistry.providers.find(x=>x.id===id);

// Contract identity and deterministic registry expansion.
test("contract remains canonical v1",()=>assert.equal(AI_PROVIDER_CONTRACT_VERSION,"hcms.ai-provider-contract.v1"));
test("registry revision is v1.1",()=>assert.equal(AI_PROVIDER_REGISTRY_VERSION,"hcms.ai-provider-registry.v1.1"));
test("provider IDs include premium placeholders deterministically",()=>assert.deepEqual([...AI_PROVIDER_IDS],["gemini","gemini_premium","openai_premium","cloudflare_workers_ai","mistral","local_deterministic"]));
test("registry declares six provider slots",()=>assert.equal(registry.providers.length,6));
test("routing remains legacy Gemini only",()=>assert.equal(registry.routing_mode,"legacy_gemini_only"));
test("failover remains inactive",()=>assert.equal(registry.failover_active,false));

// Current Gemini behavior preserved.
test("current Gemini configured state detected",()=>assert.equal(byId("gemini").configured,true));
test("current Gemini legacy adapter remains implemented",()=>assert.equal(byId("gemini").adapter_implemented,true));
test("current Gemini route remains enabled",()=>assert.equal(byId("gemini").route_enabled,true));
test("current Gemini selectable with key",()=>assert.equal(byId("gemini").selectable_now,true));

// Gemini Premium placeholder semantics.
test("Gemini Premium slot exists",()=>assert.equal(byId("gemini_premium").label,"Gemini Premium"));
test("Gemini Premium belongs to Google Gemini family",()=>assert.equal(byId("gemini_premium").provider_family,"google_gemini"));
test("Gemini Premium is explicitly a paid API slot",()=>assert.equal(byId("gemini_premium").service_profile,"paid_api_slot"));
test("Gemini Premium does not infer entitlement from existing Gemini API key",()=>assert.equal(byId("gemini_premium").configured,false));
test("Gemini Premium adapter remains unimplemented",()=>assert.equal(byId("gemini_premium").adapter_implemented,false));
test("Gemini Premium route remains disabled",()=>assert.equal(byId("gemini_premium").route_enabled,false));
test("Gemini Premium cannot be selected",()=>assert.equal(byId("gemini_premium").selectable_now,false));
test("Gemini Premium disclosure says consumer subscription is not API entitlement",()=>assert.match(byId("gemini_premium").subscription_note,/consumer.*subscription.*not.*API entitlement/i));

// OpenAI Premium placeholder semantics.
test("OpenAI Premium slot exists",()=>assert.equal(byId("openai_premium").label,"OpenAI Premium"));
test("OpenAI Premium belongs to OpenAI family",()=>assert.equal(byId("openai_premium").provider_family,"openai"));
test("OpenAI Premium is explicitly a paid API slot",()=>assert.equal(byId("openai_premium").service_profile,"paid_api_slot"));
test("OpenAI Premium does not infer entitlement from OPENAI_API_KEY in 001A-R1",()=>assert.equal(byId("openai_premium").configured,false));
test("OpenAI Premium adapter remains unimplemented",()=>assert.equal(byId("openai_premium").adapter_implemented,false));
test("OpenAI Premium route remains disabled",()=>assert.equal(byId("openai_premium").route_enabled,false));
test("OpenAI Premium cannot be selected",()=>assert.equal(byId("openai_premium").selectable_now,false));
test("OpenAI Premium disclosure says ChatGPT subscription is not API entitlement",()=>assert.match(byId("openai_premium").subscription_note,/ChatGPT.*subscription.*not.*API entitlement/i));

// Existing planned providers preserved.
test("Workers AI remains configured by binding but disabled",()=>{const p=byId("cloudflare_workers_ai");assert.equal(p.configured,true);assert.equal(p.adapter_implemented,false);assert.equal(p.route_enabled,false);});
test("Mistral remains detectable but disabled",()=>{const p=byId("mistral");assert.equal(p.configured,true);assert.equal(p.adapter_implemented,false);assert.equal(p.route_enabled,false);});
test("local deterministic remains non-routed",()=>{const p=byId("local_deterministic");assert.equal(p.configured,true);assert.equal(p.route_enabled,false);});
test("only current Gemini adapter is implemented",()=>assert.deepEqual(registry.providers.filter(x=>x.adapter_implemented).map(x=>x.id),["gemini"]));

// No secrets exposed.
test("public registry does not expose Gemini secret",()=>assert.equal(JSON.stringify(publicRegistry).includes(mockEnv.GEMINI_API_KEY),false));
test("public registry does not expose Mistral secret",()=>assert.equal(JSON.stringify(publicRegistry).includes(mockEnv.MISTRAL_API_KEY),false));
test("public registry does not expose OpenAI secret",()=>assert.equal(JSON.stringify(publicRegistry).includes(mockEnv.OPENAI_API_KEY),false));
test("provider source contains no literal secret patterns",()=>assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}/.test(providerModule),false));

// Compatibility gates.
test("Gemini remains compatible with Fifi",()=>assert.equal(providerCompatibility("gemini","fifi",mockEnv).compatible,true));
test("Gemini remains compatible with Ami",()=>assert.equal(providerCompatibility("gemini","ami",mockEnv).compatible,true));
test("Gemini Premium is blocked before adapter implementation",()=>assert.equal(providerCompatibility("gemini_premium","ami",mockEnv).reason,"adapter_not_implemented"));
test("OpenAI Premium is blocked before adapter implementation",()=>assert.equal(providerCompatibility("openai_premium","fifi",mockEnv).reason,"adapter_not_implemented"));
test("Workers AI remains blocked before adapter implementation",()=>assert.equal(providerCompatibility("cloudflare_workers_ai","ami",mockEnv).reason,"adapter_not_implemented"));
test("Mistral remains blocked before adapter implementation",()=>assert.equal(providerCompatibility("mistral","fifi",mockEnv).reason,"adapter_not_implemented"));
test("local engine cannot replace Fifi tool provider",()=>assert.equal(providerCompatibility("local_deterministic","fifi",mockEnv).compatible,false));

// App requirements unchanged.
test("Fifi still requires chat and tool_call",()=>assert.deepEqual([...AI_PROVIDER_APP_REQUIREMENTS.fifi.required],["chat","tool_call"]));
test("Fafa still requires chat and tool_call",()=>assert.deepEqual([...AI_PROVIDER_APP_REQUIREMENTS.fafa.required],["chat","tool_call"]));
test("Ami still requires chat and evidence_context",()=>assert.deepEqual([...AI_PROVIDER_APP_REQUIREMENTS.ami.required],["chat","evidence_context"]));
test("Fifi mutation owner unchanged",()=>assert.equal(AI_PROVIDER_APP_REQUIREMENTS.fifi.mutation_owner,"browser_authorized_acms_tools"));
test("Fafa mutation owner unchanged",()=>assert.equal(AI_PROVIDER_APP_REQUIREMENTS.fafa.mutation_owner,"browser_authorized_acms_tools"));

// Failover safety unchanged.
test("rate limit remains failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_RATE_LIMIT").failover_eligible,true));
test("timeout remains failover eligible",()=>assert.equal(classifyProviderFailure("PROVIDER_TIMEOUT").failover_eligible,true));
test("safety refusal cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("SAFETY_REFUSAL").failover_eligible,false));
test("consent required cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("CONSENT_REQUIRED").failover_eligible,false));
test("auth required cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("AUTH_REQUIRED").failover_eligible,false));
test("strong confirmation cannot trigger provider shopping",()=>assert.equal(classifyProviderFailure("STRONG_CONFIRMATION_REQUIRED").failover_eligible,false));
test("failover policy itself remains inactive",()=>assert.equal(AI_PROVIDER_FAILOVER_POLICY.active,false));

// Canonical envelopes accept placeholder IDs but do not route them.
const req=createCanonicalProviderRequest({persona_id:"ami",input:[{type:"user_input",content:[{type:"text",text:"Jelaskan demam"}]}],privacy_class:"health_sensitive"});
test("canonical request schema unchanged",()=>assert.equal(req.schema_version,AI_PROVIDER_CONTRACT_VERSION));
test("canonical request persona unchanged",()=>assert.equal(req.persona_id,"ami"));
const openaiResult=createCanonicalProviderResult({ok:false,provider_id:"openai_premium",error_code:"PROVIDER_NOT_CONFIGURED"});
test("canonical result recognizes OpenAI Premium ID",()=>assert.equal(openaiResult.provider_id,"openai_premium"));
test("OpenAI Premium not configured remains failover-eligible availability class",()=>assert.equal(openaiResult.error_policy.failover_eligible,true));
const gemPremiumResult=createCanonicalProviderResult({ok:false,provider_id:"gemini_premium",error_code:"PROVIDER_NOT_CONFIGURED"});
test("canonical result recognizes Gemini Premium ID",()=>assert.equal(gemPremiumResult.provider_id,"gemini_premium"));

// Worker observability only; no routing/config changes.
test("worker imports provider contract module",()=>assert.match(worker,/from "\.\/ai\/provider-contract\.js"/));
test("maintainer provider registry endpoint remains present",()=>assert.match(worker,/\/api\/maintainer-provider-registry/));
test("maintainer registry reports 001A-R1 work package",()=>assert.match(worker,/work_package:"AI_PROVIDER_RESILIENCE_001A_R1"/));
test("maintainer execution state includes Gemini Premium disabled slot",()=>assert.match(worker,/gemini_premium_slot_enabled:false/));
test("maintainer execution state includes OpenAI Premium disabled slot",()=>assert.match(worker,/openai_premium_slot_enabled:false/));
test("provider router remains disabled",()=>assert.match(worker,/provider_router_enabled:false/));
test("fallback execution remains disabled",()=>assert.match(worker,/fallback_execution_enabled:false/));
test("current Gemini direct API path remains intact",()=>assert.match(worker,/https:\/\/generativelanguage\.googleapis\.com\/v1beta\/interactions/));
test("current Companion still reads GEMINI_API_KEY directly",()=>assert.match(worker,/const apiKey = String\(env\.GEMINI_API_KEY \|\| ""\)\.trim\(\)/));
test("Wrangler still has no Workers AI binding",()=>assert.doesNotMatch(wrangler,/"ai"\s*:/));
test("Wrangler has no OpenAI configuration",()=>assert.doesNotMatch(wrangler,/OPENAI/i));
test("Wrangler has no Mistral configuration",()=>assert.doesNotMatch(wrangler,/MISTRAL/i));

const summary=providerContractSummary(mockEnv);
test("summary identifies 001A-R1",()=>assert.equal(summary.phase,"AI_PROVIDER_RESILIENCE_001A_R1"));
test("summary reports six provider slots",()=>assert.equal(summary.provider_count,6));
test("summary keeps Gemini current primary",()=>assert.equal(summary.current_primary_provider,"gemini"));
test("summary keeps failover inactive",()=>assert.equal(summary.failover_active,false));

const passed=results.filter(x=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?"PASS":"FAIL"} - ${r.name}${r.pass?"":` :: ${r.error}`}`);
console.log(`\nAI_PROVIDER_RESILIENCE_001A_R1: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:""}`);
if(failed)process.exitCode=1;
