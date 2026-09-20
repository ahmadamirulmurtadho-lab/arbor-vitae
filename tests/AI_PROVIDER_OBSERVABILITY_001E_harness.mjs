import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AI_PROVIDER_OBSERVABILITY_WORK_PACKAGE,
  AI_PROVIDER_OBSERVABILITY_SCHEMA,
  AI_PROVIDER_OBSERVABILITY_RECENT_LIMIT,
  sanitizeProviderRuntimeEvent,
  emptyProviderObservability,
  applyProviderRuntimeEvent,
  publicProviderObservabilityView
} from '../worker/ai/provider-observability.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const worker=read('worker/index.js');
const obsSrc=read('worker/ai/provider-observability.js');
const ui=read('public/assets/system-maintainer-provider-observability.js');
const providerUi=read('public/assets/system-maintainer-provider-policy.js');
const html=read('public/index.html');

const results=[];
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(error){results.push({name,pass:false,error:error?.message||String(error)});}}

await test('work package fixed to 001E',()=>assert.equal(AI_PROVIDER_OBSERVABILITY_WORK_PACKAGE,'AI_PROVIDER_OBSERVABILITY_001E_R1'));
await test('schema fixed to observability v1',()=>assert.equal(AI_PROVIDER_OBSERVABILITY_SCHEMA,'hcms.ai-provider-observability.v1'));
await test('recent telemetry window is bounded',()=>assert.equal(AI_PROVIDER_OBSERVABILITY_RECENT_LIMIT,24));

const event=sanitizeProviderRuntimeEvent({
  policy_default:'mistral',route:['mistral','gemini'],attempts:[
    {provider_id:'mistral',ok:false,model:'mistral-small',latency_ms:900,error_code:'PROVIDER_RATE_LIMIT',upstream_status:429},
    {provider_id:'gemini',ok:true,model:'gemini-test',latency_ms:1200,error_code:null,upstream_status:200}
  ],final_provider:'gemini',fallback_used:true,ok:true,requires_tools:false,requires_external_search:false,
  prompt:'SECRET',query:'SECRET',message:'SECRET',output_text:'SECRET',financial_value:999999
},{appId:'fifi',recordedAt:'2026-08-23T10:00:00.000Z'});
await test('event keeps app id',()=>assert.equal(event.app_id,'fifi'));
await test('event keeps provider route only',()=>assert.deepEqual([...event.route],['mistral','gemini']));
await test('event keeps attempt metadata',()=>assert.equal(event.attempts[0].error_code,'PROVIDER_RATE_LIMIT'));
await test('event strips prompt content',()=>assert.equal(Object.hasOwn(event,'prompt'),false));
await test('event strips query content',()=>assert.equal(Object.hasOwn(event,'query'),false));
await test('event strips message content',()=>assert.equal(Object.hasOwn(event,'message'),false));
await test('event strips model output content',()=>assert.equal(Object.hasOwn(event,'output_text'),false));
await test('event strips financial value content',()=>assert.equal(Object.hasOwn(event,'financial_value'),false));

const empty=emptyProviderObservability('fifi');
await test('empty observability has zero executions',()=>assert.equal(empty.totals.executions,0));
await test('empty observability does not invent started_at',()=>assert.equal(empty.started_at,null));

const once=applyProviderRuntimeEvent(empty,event,{appId:'fifi'});
await test('first event starts observability window',()=>assert.equal(once.started_at,'2026-08-23T10:00:00.000Z'));
await test('first event updates observability timestamp',()=>assert.equal(once.updated_at,'2026-08-23T10:00:00.000Z'));
await test('execution total increments',()=>assert.equal(once.totals.executions,1));
await test('successful route increments success total',()=>assert.equal(once.totals.successes,1));
await test('fallback route increments fallback total',()=>assert.equal(once.totals.fallbacks,1));
await test('Mistral attempt recorded as failure',()=>assert.equal(once.providers.mistral.failures,1));
await test('Gemini attempt recorded as success',()=>assert.equal(once.providers.gemini.successes,1));
await test('Mistral measured latency stored',()=>assert.equal(once.providers.mistral.total_latency_ms,900));
await test('Gemini measured latency stored',()=>assert.equal(once.providers.gemini.total_latency_ms,1200));

const failEvent=sanitizeProviderRuntimeEvent({
  policy_default:'mistral',route:['mistral'],attempts:[{provider_id:'mistral',ok:false,latency_ms:500,error_code:'SAFETY_REFUSAL',upstream_status:400}],final_provider:'mistral',fallback_used:false,ok:false,error_code:'SAFETY_REFUSAL',requires_tools:true
},{appId:'fifi',recordedAt:'2026-08-23T10:01:00.000Z'});
const twice=applyProviderRuntimeEvent(once,failEvent,{appId:'fifi'});
await test('failed route increments failures',()=>assert.equal(twice.totals.failures,1));
await test('tool-required route counted',()=>assert.equal(twice.totals.tool_required,1));
await test('error code aggregate increments',()=>assert.equal(twice.error_counts.SAFETY_REFUSAL,1));
await test('non-fallback route does not increase fallback count',()=>assert.equal(twice.totals.fallbacks,1));

let bounded=twice;
for(let i=0;i<40;i+=1){
  bounded=applyProviderRuntimeEvent(bounded,{recorded_at:`2026-08-23T11:${String(i).padStart(2,'0')}:00.000Z`,app_id:'fifi',route:['gemini'],attempts:[{provider_id:'gemini',ok:true,latency_ms:100+i}],final_provider:'gemini',ok:true},{appId:'fifi'});
}
await test('recent events are capped at 24',()=>assert.equal(bounded.recent_events.length,24));
await test('cumulative executions continue beyond recent window',()=>assert.equal(bounded.totals.executions,42));

const view=publicProviderObservabilityView(bounded,'fifi');
await test('public view includes success rate',()=>assert.equal(view.totals.success_rate_pct,97.6));
await test('public view includes fallback rate',()=>assert.equal(view.totals.fallback_rate_pct,2.4));
await test('public view limits recent events further for UI payload',()=>assert.equal(view.recent_events.length,10));
await test('public provider view computes average latency',()=>assert.ok(Number.isFinite(view.providers.gemini.average_latency_ms)));
await test('provider sample state becomes healthy with enough success data',()=>assert.equal(view.providers.gemini.sample_state,'HEALTHY_SAMPLE'));
await test('small Mistral sample remains insufficient',()=>assert.equal(view.providers.mistral.sample_state,'INSUFFICIENT_SAMPLE'));

await test('worker imports observability module',()=>assert.match(worker,/AI_PROVIDER_OBSERVABILITY_WORK_PACKAGE/));
await test('observability uses private System Maintainer R2 namespace',()=>assert.match(worker,/__system_maintainer\/provider-observability\//));
await test('R2 metadata purpose identifies provider observability',()=>assert.match(worker,/purpose:"ai-provider-observability"/));
await test('runtime latest telemetry remains preserved for 001D compatibility',()=>assert.match(worker,/__system_maintainer\/provider-runtime\//));
await test('runtime telemetry adds observability layer marker',()=>assert.match(worker,/observability_work_package:AI_PROVIDER_OBSERVABILITY_WORK_PACKAGE/));
await test('telemetry persistence is registered with Worker lifecycle',()=>assert.match(worker,/executionCtx\.waitUntil\(telemetryPromise\)/));
await test('fetch passes execution context into companion handler',()=>assert.match(worker,/handleCompanionChat\(request,env,ctx\)/));
await test('non-Worker fallback awaits telemetry persistence',()=>assert.match(worker,/else await telemetryPromise/));
await test('unsafe fire-and-forget telemetry call removed',()=>assert.doesNotMatch(worker,/void writeProviderRuntimeTelemetry\(/));
await test('observability endpoint exists',()=>assert.match(worker,/\/api\/maintainer-provider-observability/));
await test('observability endpoint is maintainer-authorized',()=>{const slice=worker.slice(worker.indexOf('async function handleMaintainerProviderObservability'),worker.indexOf('function cleanMaintainerSnapshot'));assert.match(slice,/authorizedMaintainerUser\(request,env\)/);});
await test('observability endpoint is read-only GET',()=>{const slice=worker.slice(worker.indexOf('async function handleMaintainerProviderObservability'),worker.indexOf('function cleanMaintainerSnapshot'));assert.match(slice,/request\.method!=="GET"/);});
await test('observability endpoint reuses validated target UUID',()=>{const slice=worker.slice(worker.indexOf('async function handleMaintainerProviderObservability'),worker.indexOf('function cleanMaintainerSnapshot'));assert.match(slice,/validAccountPolicyUserId\(raw\)/);});
await test('observability endpoint defaults to current Administrator',()=>{const slice=worker.slice(worker.indexOf('async function handleMaintainerProviderObservability'),worker.indexOf('function cleanMaintainerSnapshot'));assert.match(slice,/String\(auth\.user\.id\)/);});
await test('observability privacy response says prompt not stored',()=>assert.match(worker,/prompt_stored:false/));
await test('observability privacy response says response text not stored',()=>assert.match(worker,/response_text_stored:false/));
await test('observability privacy response says financial values not stored',()=>assert.match(worker,/financial_values_stored:false/));
await test('observability privacy response says transaction content not stored',()=>assert.match(worker,/transaction_content_stored:false/));

const telemetrySlice=worker.slice(worker.indexOf('async function writeProviderRuntimeTelemetry'),worker.indexOf('async function readProviderRuntimeTelemetry'));
await test('telemetry persistence code contains no prompt field',()=>assert.doesNotMatch(telemetrySlice,/\bprompt\s*:/));
await test('telemetry persistence code contains no query field',()=>assert.doesNotMatch(telemetrySlice,/\bquery\s*:/));
await test('telemetry persistence code contains no message field',()=>assert.doesNotMatch(telemetrySlice,/\bmessage\s*:/));
await test('telemetry persistence code contains no output_text field',()=>assert.doesNotMatch(telemetrySlice,/\boutput_text\s*:/));
await test('telemetry persistence code contains no transaction content field',()=>assert.doesNotMatch(telemetrySlice,/\btransaction\w*\s*:/i));

await test('System Maintainer has Observability Provider section',()=>assert.match(html,/Observability Provider/));
await test('System Maintainer has observability load button',()=>assert.match(html,/loadSystemMaintainerProviderObservabilityButton/));
await test('System Maintainer has observability output textarea',()=>assert.match(html,/systemMaintainerProviderObservabilityOutput/));
await test('old 001A router-off notice removed',()=>assert.doesNotMatch(html,/Effective runtime tetap Gemini sampai/));
await test('current router-active notice is shown',()=>assert.match(html,/AI_PROVIDER_ROUTER_001D aktif:/));
await test('Fafa local fallback disclosure corrected',()=>assert.match(html,/Dokter Ami dan Fafa tidak menggunakan local deterministic/));
await test('001E script is cache-busted',()=>assert.match(html,/system-maintainer-provider-observability\.js\?v=observability-001e-r1/));
await test('provider policy cache marker includes 001E',()=>assert.match(html,/system-maintainer-provider-policy\.js\?v=provider-control-001a&amp;router=001d&amp;obs=001e/));

await test('observability UI uses same target account field',()=>assert.match(ui,/systemMaintainerTargetUserId/));
await test('observability UI calls dedicated endpoint',()=>assert.match(ui,/\/api\/maintainer-provider-observability/));
await test('observability UI labels privacy boundary',()=>assert.match(ui,/isi chat\/prompt\/jawaban\/nominal\/transaksi TIDAK disimpan/));
await test('observability UI shows execution count',()=>assert.match(ui,/Eksekusi:/));
await test('observability UI shows success rate',()=>assert.match(ui,/success_rate_pct/));
await test('observability UI shows fallback rate',()=>assert.match(ui,/fallback_rate_pct/));
await test('observability UI shows average latency',()=>assert.match(ui,/average_latency_ms/));
await test('observability UI shows recent execution trace',()=>assert.match(ui,/5 eksekusi terbaru/));
await test('observability UI explains sample health is not global uptime',()=>assert.match(ui,/bukan status uptime global provider/));
await test('provider policy UI remains router 001D aware',()=>assert.match(providerUi,/Router 001D aktif/));
await test('no obvious provider secrets embedded in 001E sources',()=>assert.equal(/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|MISTRAL_API_KEY\s*[:=]\s*["'][^"']{12,}/.test(obsSrc+ui+worker),false));

const passed=results.filter(x=>x.pass).length;
const failed=results.length-passed;
for(const r of results)console.log(`${r.pass?'PASS':'FAIL'} - ${r.name}${r.pass?'':` :: ${r.error}`}`);
console.log(`\nAI_PROVIDER_OBSERVABILITY_001E_R1: ${passed}/${results.length} PASS${failed?` (${failed} FAIL)`:''}`);
if(failed)process.exitCode=1;
