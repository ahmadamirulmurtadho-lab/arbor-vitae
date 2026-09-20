import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { emptyProviderObservability, applyPreRouterRejectionEvent, publicProviderObservabilityView } from '../worker/ai/provider-observability.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const checks=[];
async function test(name,fn){try{await fn();checks.push({name,pass:true});}catch(error){checks.push({name,pass:false,error:error?.message||String(error)});process.exitCode=1;}}

const window={};
const document={readyState:'loading',addEventListener(){},getElementById(){return null;},querySelectorAll(){return [];}};
window.addEventListener=()=>{};
window.requestAnimationFrame=(fn)=>fn?.();
window.matchMedia=()=>({matches:false});
window.innerWidth=1440;
window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:'00000000-0000-4000-8000-000000000001'})};
window.ACMSCompanionAmiProfile={load:async()=>null};
window.ACMSCompanionAmiWellnessEngine={calculate:()=>({}),bmiReference:{}};
window.ACMSAccountFeaturePolicy={getState:()=>({policy:{clinic_citation_mode:'transparent'}}),allows:()=>true};
window.ACMSCompanionConsent={getState:()=>({allowed:true})};

const context=vm.createContext({window,document,console,TextEncoder,Set,Map,Object,Array,String,Number,Math,Boolean,Promise,RegExp,JSON,Date,Intl,Error});
context.fetch=async(url)=>{
  const clean=String(url).split('?')[0].replace(/^\.\//,'');
  const full=path.join(ROOT,'public',clean);
  try{const text=await fs.readFile(full,'utf8');return{ok:true,status:200,json:async()=>JSON.parse(text),text:async()=>text};}
  catch(error){return{ok:false,status:404,json:async()=>{throw error;},text:async()=>''};}
};
vm.runInContext(await fs.readFile(path.join(ROOT,'public/assets/companion-ami-knowledge.js'),'utf8'),context,{filename:'companion-ami-knowledge.js'});
window.ACMSCompanionAmiKnowledge=window.ACMSCompanionAmiKnowledge;

let chatSrc=await fs.readFile(path.join(ROOT,'public/assets/companion-ami-chat.js'),'utf8');
chatSrc=chatSrc.replace('window.ACMSCompanionAmiChat=Object.freeze({version:VERSION,open,close,reset,sendMessage,buildContextSnapshot,parseLearningCommand,selectLearningCommand,getState:', 'window.__AMI001C_TEST=Object.freeze({buildLocalSourceCatalogResponse,scopedHistoryForRequest,knowledgeIntentForQuery});\n  window.ACMSCompanionAmiChat=Object.freeze({version:VERSION,open,close,reset,sendMessage,buildContextSnapshot,parseLearningCommand,selectLearningCommand,getState:');
vm.runInContext(chatSrc,context,{filename:'companion-ami-chat.js'});

const kb=window.ACMSCompanionAmiKnowledge;
const chat=window.ACMSCompanionAmiChat;
const testHook=window.__AMI001C_TEST;
await kb.ensureLoaded();
const catalog=await kb.listSources();

await test('expanded registry has 398 sources',()=>assert.equal(catalog.length,398));
await test('full registry serialization reproduces oversized risk',()=>assert.ok(JSON.stringify(catalog).length>110000));

const query='/CnD: DOK PASIEN 18 TAHUN KELUHAN UTAMA DEMAM KONTINYU SEJAK 7 HARI, DISURIA, NYERI TEKAN SUPRAPUBIC POSITIF DAN NYERI TEKAN COSTOVERTEBRAL ANGLE POSITIF, MENGALAMI MENGGIGIL, DITEMUKAN NITRIT DARI URIN. DIAGNOSIS UTAMA DAN DIAGNOSIS BANDINGNYA APA YA DOK';
const snapshot=await chat.buildContextSnapshot(query);
await test('medical snapshot no longer transports source catalog',()=>assert.deepEqual([...snapshot.source_catalog],[]));
await test('medical snapshot keeps scoped evidence only',()=>assert.ok((snapshot.knowledge_context?.evidence?.length||0)<=8));
await test('scoped memory context remains compact',()=>assert.ok(JSON.stringify(snapshot).length<15000,`chars=${JSON.stringify(snapshot).length}`));
await test('CnD intent remains medical',()=>assert.equal(testHook.knowledgeIntentForQuery(query),'medical'));

const oversizedHistory=[];
for(let i=0;i<60;i++)oversizedHistory.push({type:'model_output',content:[{type:'text',text:`${i}:`+'x'.repeat(3000)}]});
const scopedHistory=testHook.scopedHistoryForRequest(oversizedHistory);
await test('history budget caps step count',()=>assert.ok(scopedHistory.length<=24,`steps=${scopedHistory.length}`));
await test('history budget caps serialized characters',()=>assert.ok(scopedHistory.reduce((n,x)=>n+JSON.stringify(x).length,0)<=30000));

const simulatedInput=[...scopedHistory,{type:'user_input',content:[{type:'text',text:query}]}];
const newBody={persona_id:'ami',input:simulatedInput,intent_hint:'general',memory_context:snapshot,client_contract_version:'rc35ab.v2',consent_version:'2026-08-23.v3-provider-neutral',consent_scope:'external_ai_provider_neutral_v1',consent_provider_ids:['gemini']};
await test('new CnD request remains safely below original 120k gate',()=>assert.ok(JSON.stringify(newBody).length<120000,`chars=${JSON.stringify(newBody).length}`));
const oldSnapshot={...snapshot,source_catalog:catalog};
const oldBody={...newBody,memory_context:oldSnapshot};
await test('old full-catalog CnD request crosses original 120k gate',()=>assert.ok(JSON.stringify(oldBody).length>120000,`chars=${JSON.stringify(oldBody).length}`));

const bibliography=await testHook.buildLocalSourceCatalogResponse();
await test('source catalog is answered locally',()=>assert.match(bibliography,/Pustaka dan sumber Dokter Ami/));
await test('local transparent catalog contains Robbins',()=>assert.match(bibliography,/Robbins/i));
await test('local transparent catalog contains MedlinePlus enrichment label',()=>assert.match(bibliography,/MedlinePlus\.gov/));

const empty=emptyProviderObservability('ami');
const pre=applyPreRouterRejectionEvent(empty,{recorded_at:'2026-08-25T03:42:00.000Z',error_code:'REQUEST_TOO_LARGE',http_status:413,request_chars:125000,limit_chars:120000},{appId:'ami'});
await test('pre-router rejection does not alter provider execution count',()=>assert.equal(pre.totals.executions,0));
await test('pre-router rejection counted separately',()=>assert.equal(pre.pre_router.rejections,1));
await test('pre-router error aggregate records 413 cause',()=>assert.equal(pre.pre_router.error_counts.REQUEST_TOO_LARGE,1));
const view=publicProviderObservabilityView(pre,'ami');
await test('public observability exposes separate pre-router count',()=>assert.equal(view.pre_router.rejections,1));
await test('public observability keeps provider success denominator untouched',()=>assert.equal(view.totals.executions,0));

const worker=await fs.readFile(path.join(ROOT,'worker/index.js'),'utf8');
const amiChat=await fs.readFile(path.join(ROOT,'public/assets/companion-ami-chat.js'),'utf8');
const obsUi=await fs.readFile(path.join(ROOT,'public/assets/system-maintainer-provider-observability.js'),'utf8');
const html=await fs.readFile(path.join(ROOT,'public/index.html'),'utf8');
await test('worker keeps full registry only for deterministic bibliography compatibility',()=>assert.match(worker,/if\(memoryContext&&!isAmiBibliographyListRequest\(body\.input\)\)memoryContext=Object\.freeze\(\{\.\.\.memoryContext,source_catalog:Object\.freeze\(\[\]\)\}\)/));
await test('compatibility ingress cushion is not the primary fix',()=>assert.match(worker,/MAX_REQUEST_CHARS = 180000; \/\/ 001C compatibility ingress cushion/));
await test('oversize 413 records pre-router telemetry',()=>assert.match(worker,/writePreRouterRejectionTelemetry/));
await test('REQUEST_TOO_LARGE no longer misreported as provider outage in Ami UI',()=>assert.match(amiChat,/Konteks percakapan terlalu besar sebelum mencapai provider/));
await test('Ami full source registry stays local',()=>assert.match(amiChat,/source_catalog_transport:"local_only"/));
await test('System Maintainer renders pre-router counts separately',()=>assert.match(obsUi,/Pre-router ditolak:/));
await test('Ami chat cache bust includes payload 001c',()=>assert.match(html,/companion-ami-chat\.js\?v=ami-chat-(?:013-command-layer-001|014-medical-tools-001|015-medical-provenance-001)[^\n]*payload=001c/));
await test('observability cache bust includes payload 001c',()=>assert.match(html,/system-maintainer-provider-observability\.js\?v=observability-001e-r1&amp;payload=001c/));

const passed=checks.filter(x=>x.pass).length;
for(const c of checks)console.log(`${c.pass?'PASS':'FAIL'} - ${c.name}${c.pass?'':` :: ${c.error}`}`);
console.log(`\nAMI-LIB-RUNTIME-001C: ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
