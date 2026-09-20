import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const consentSrc=fs.readFileSync(path.join(root,"public/assets/companion-chat-consent.js"),"utf8");
const providerSrc=fs.readFileSync(path.join(root,"public/assets/companion-chat-provider-gemini.js"),"utf8");
const chatSrc=fs.readFileSync(path.join(root,"public/assets/companion-chat.js"),"utf8");
const amiSrc=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8");
const index=fs.readFileSync(path.join(root,"public/index.html"),"utf8");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const providerContract=fs.readFileSync(path.join(root,"worker/ai/provider-contract.js"),"utf8");
const cfAdapter=fs.readFileSync(path.join(root,"worker/ai/providers/cloudflare-workers-ai.js"),"utf8");
const wrangler=fs.readFileSync(path.join(root,"wrangler.jsonc"),"utf8");

const results=[];
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error?.message||String(error)});}}

function browserConsentHarness({legacy=false,newRecord=null}={}){
  const storage=new Map();
  const uid="user-test-001";
  if(legacy)storage.set(`acms:companion:gemini-consent:v1:${uid}`,JSON.stringify({allowed:true,consent_version:"2026-08-15.v2-memory",granted_at:"2026-08-20T00:00:00.000Z"}));
  if(newRecord)storage.set(`acms:companion:external-ai-consent:v1:${uid}`,JSON.stringify(newRecord));
  const events=[];
  const context={
    localStorage:{
      getItem:(k)=>storage.has(k)?storage.get(k):null,
      setItem:(k,v)=>storage.set(k,String(v)),
      removeItem:(k)=>storage.delete(k)
    },
    CustomEvent:class CustomEvent{constructor(type,init={}){this.type=type;this.detail=init.detail;}},
    window:{
      ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:uid})},
      dispatchEvent:(event)=>events.push(event)
    }
  };
  vm.createContext(context);
  vm.runInContext(consentSrc,context,{filename:"companion-chat-consent.js"});
  return {api:context.window.ACMSCompanionConsent,storage,events,uid};
}

const expectedProviders=["gemini","gemini_premium","cloudflare_workers_ai","mistral","openai_premium"];

await test("consent module version is PRIV-AI-001",()=>assert.match(consentSrc,/const VERSION = "priv-ai-001"/));
await test("consent version is provider-neutral v3",()=>assert.match(consentSrc,/2026-08-23\.v3-provider-neutral/));
await test("consent scope is provider neutral",()=>assert.match(consentSrc,/external_ai_provider_neutral_v1/));
await test("new consent uses external AI storage namespace",()=>assert.match(consentSrc,/acms:companion:external-ai-consent:v1/));
await test("legacy Gemini namespace is retained only for invalidation cleanup",()=>assert.match(consentSrc,/LEGACY_PREFIX = "acms:companion:gemini-consent:v1"/));

const legacyHarness=browserConsentHarness({legacy:true});
await test("legacy Gemini consent is not automatically accepted",()=>assert.equal(legacyHarness.api.getState().allowed,false));
await test("legacy consent presence is disclosed internally",()=>assert.equal(legacyHarness.api.getState().legacy_gemini_consent_present,true));
await test("fresh provider-neutral grant succeeds",()=>assert.equal(legacyHarness.api.grant().allowed,true));
await test("grant removes stale legacy Gemini consent",()=>assert.equal(legacyHarness.storage.has(`acms:companion:gemini-consent:v1:${legacyHarness.uid}`),false));
await test("grant emits consent change",()=>assert.equal(legacyHarness.events.at(-1)?.type,"acms:companion-consent-change"));
await test("granted state exposes exact provider set",()=>assert.deepEqual([...legacyHarness.api.getState().provider_ids],expectedProviders));
await test("local deterministic is not treated as external provider",()=>assert.equal(legacyHarness.api.getState().provider_ids.includes("local_deterministic"),false));
await test("provider labels include Google Gemini API",()=>assert.match(legacyHarness.api.getState().provider_labels.gemini,/Google Gemini API/));
await test("provider labels include Workers AI",()=>assert.match(legacyHarness.api.getState().provider_labels.cloudflare_workers_ai,/Cloudflare Workers AI/));
await test("provider labels include Mistral API",()=>assert.match(legacyHarness.api.getState().provider_labels.mistral,/Mistral API/));
await test("provider labels distinguish OpenAI API paid profile",()=>assert.match(legacyHarness.api.getState().provider_labels.openai_premium,/OpenAI API/));
await test("revoke disables external AI consent",()=>{legacyHarness.api.revoke();assert.equal(legacyHarness.api.getState().allowed,false);});

const incompleteHarness=browserConsentHarness({newRecord:{allowed:true,consent_version:"2026-08-23.v3-provider-neutral",consent_scope:"external_ai_provider_neutral_v1",provider_ids:["gemini"]}});
await test("partial provider list cannot masquerade as valid consent",()=>assert.equal(incompleteHarness.api.getState().allowed,false));
const wrongScopeHarness=browserConsentHarness({newRecord:{allowed:true,consent_version:"2026-08-23.v3-provider-neutral",consent_scope:"gemini_only",provider_ids:expectedProviders}});
await test("wrong consent scope is rejected",()=>assert.equal(wrongScopeHarness.api.getState().allowed,false));

await test("Gemini transport requires external AI consent",()=>assert.match(providerSrc,/Persetujuan layanan AI eksternal belum diberikan/));
await test("Gemini transport sends consent version",()=>assert.match(providerSrc,/consent_version:consent\.consent_version/));
await test("Gemini transport sends consent scope",()=>assert.match(providerSrc,/consent_scope:consent\.consent_scope/));
await test("Gemini transport sends authorized provider ids",()=>assert.match(providerSrc,/consent_provider_ids:Array\.isArray\(consent\.provider_ids\)/));

await test("worker consent version matches browser",()=>assert.match(worker,/ACMS_CONSENT_VERSION = "2026-08-23\.v3-provider-neutral"/));
await test("worker consent scope matches browser",()=>assert.match(worker,/ACMS_CONSENT_SCOPE = "external_ai_provider_neutral_v1"/));
for(const id of expectedProviders){await test(`worker consent allow-list includes ${id}`,()=>assert.match(worker,new RegExp(`\\"${id}\\"`)));}
await test("worker validates exact provider set",()=>assert.match(worker,/consentProviderSetMatches\(body\.consent_provider_ids\)/));
await test("worker requires current Gemini provider to be consented",()=>assert.match(worker,/includes\("gemini"\)/));
await test("worker uses neutral consent error text",()=>assert.match(worker,/Versi persetujuan layanan AI eksternal belum berlaku/));
await test("companion status exposes consent contract",()=>assert.match(worker,/consent_contract:consentContractSummary\(\)/));
await test("consent contract requires new version for new provider",()=>assert.match(worker,/new_provider_requires_new_consent_version:true/));
await test("consent contract refuses legacy migration",()=>assert.match(worker,/legacy_gemini_consent_migrated:false/));
await test("consent contract allows account-policy provider routing under same neutral consent",()=>assert.match(worker,/current_user_traffic_provider:"account_policy_router"/));
await test("consent contract can authorize Workers AI user traffic after router promotion",()=>assert.match(worker,/workers_ai_user_traffic_enabled:true/));
await test("maintainer state exposes neutral consent enabled",()=>assert.match(worker,/provider_neutral_consent_enabled:true/));
await test("maintainer state reports external routing is no longer Gemini-only after 001D",()=>assert.match(worker,/external_ai_user_routing_still_gemini_only:false/));

for(const app of ["Fifi","Fafa"]){
  await test(`${app} card uses external AI consent heading`,()=>assert.match(index,new RegExp(`Aktifkan layanan AI eksternal untuk ${app}`)));
}
await test("Dokter Ami card uses external AI consent",()=>assert.match(index,/PERSETUJUAN AI EKSTERNAL<\/small><strong>Aktifkan chat Dokter Ami/));
await test("consent disclosure names Gemini",()=>assert.match(index,/Google Gemini API/));
await test("consent disclosure names Cloudflare Workers AI",()=>assert.match(index,/Cloudflare Workers AI/));
await test("consent disclosure names Mistral API",()=>assert.match(index,/Mistral API/));
await test("consent disclosure names OpenAI API",()=>assert.match(index,/OpenAI API/));
await test("consent disclosure says new providers require new consent",()=>assert.match(index,/penambahan provider baru memerlukan versi persetujuan baru/i));
await test("consent disclosure explains account-policy default and fallback",()=>assert.match(index,/Provider aktif Companion ditentukan oleh kebijakan akun[\s\S]*provider default lalu fallback/i));
await test("consent disclosure names routable external provider choices",()=>assert.match(index,/Google Gemini, Cloudflare Workers AI, atau Mistral API/));
await test("consent disclosure lists protected secret classes",()=>assert.match(index,/PIN, Personal Key, CryptoKey, service-role key, token login, private key, atau credential database/));
await test("consent can be revoked at any time",()=>assert.match(index,/Izin dapat dicabut kapan saja/));
await test("Ami disclosure preserves memory isolation",()=>assert.match(index,/Data Dokter Ami tidak masuk ke memori Fifi\/Fafa/));
await test("Ami disclosure explains MedlinePlus sanitized-concept boundary",()=>assert.match(index,/MedlinePlus.*konsep medis yang sudah disanitasi, bukan profil atau chat penuh/s));
await test("consent button is provider neutral",()=>assert.equal((index.match(/>Izinkan AI eksternal<\/button>/g)||[]).length,3));
await test("old consent button label is gone",()=>assert.doesNotMatch(index,/>Izinkan Gemini<\/button>/));
await test("consent script cache bust is PRIV-AI-001",()=>assert.match(index,/companion-chat-consent\.js\?v=priv-ai-001/));
await test("Gemini provider script adds PRIV-AI-001 cache marker while preserving prior version token",()=>assert.match(index,/companion-chat-provider-gemini\.js\?v=(?:ami-medlineplus-001b|ami-medical-provenance-001)&amp;priv=ai001/));
await test("Ami script adds PRIV-AI-001 cache marker while preserving prior version token",()=>assert.match(index,/companion-ami-chat\.js\?v=ami-chat-(?:008-medlineplus-turn-evidence|009-provider-router-001d|010-citation-intent-clean-ux-r2|013-command-layer-001|014-medical-tools-001|015-medical-provenance-001)&amp;priv=ai001/));
await test("Companion chat adds PRIV-AI-001 cache marker while preserving prior tokens",()=>assert.match(index,/companion-chat\.js\?v=wp-01-hybrid-confidence-arbitration-r1&amp;comp=multi-001-r1&amp;mem=fifi-001-r1&amp;priv=ai001/));

await test("Ami status uses provider-neutral consent language",()=>assert.match(amiSrc,/Persetujuan layanan AI eksternal diperlukan/));
await test("Companion revoke label is provider neutral",()=>assert.match(chatSrc,/Cabut izin AI eksternal/));
await test("Companion enable label is provider neutral",()=>assert.match(chatSrc,/Aktifkan AI eksternal/));
await test("Companion consent error is provider neutral",()=>assert.match(chatSrc,/Layanan AI eksternal tersedia, tetapi persetujuan belum diberikan/));

await test("Workers AI stays shadow-only",()=>assert.match(cfAdapter,/mode:"shadow_only"/));
await test("Workers AI still blocks non-benchmark user traffic without neutral consent",()=>assert.match(cfAdapter,/provider_neutral_external_ai_required_before_user_traffic/));
await test("provider router may advance under provider-neutral consent",()=>assert.match(providerContract,/routing_mode:"policy_default_plus_ordered_failover"/));
await test("provider-neutral consent remains valid when ordered failover is active",()=>assert.match(providerContract,/failover_active:true/));
await test("router enables only implemented configured provider families",()=>assert.match(providerContract,/\["gemini","cloudflare_workers_ai","mistral"\]\.includes\(id\)&&adapterImplemented&&configured/));
await test("Wrangler has no OpenAI secret",()=>assert.doesNotMatch(wrangler,/OPENAI_API_KEY|sk-[A-Za-z0-9_-]{12,}/));
await test("Wrangler has no Mistral secret",()=>assert.doesNotMatch(wrangler,/MISTRAL_API_KEY/));
await test("Wrangler preserves Workers AI binding",()=>assert.match(wrangler,/"ai"\s*:\s*\{\s*"binding"\s*:\s*"AI"/s));

const passed=results.filter((x)=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?"PASS":"FAIL"} - ${r.name}${r.pass?"":` :: ${r.error}`}`);
console.log(`\nPRIV_AI_001: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:""}`);
if(failed)process.exitCode=1;
