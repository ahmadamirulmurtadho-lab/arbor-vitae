import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {sanitizeOpenFdaQuery,extractOpenFdaRequest,normalizeOpenFdaResponse,queryOpenFda,renderOpenFdaCanonicalBlock,AMI_OPENFDA_CONFIG} from "../worker/ami-openfda.js";
import {classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute,openFdaToolEvidence,mergeMedicalEvidence} from "../worker/ami-medical-tool-router.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8"),client=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8"),publicConfig=fs.readFileSync(path.join(root,"public/config.js"),"utf8");
let pass=0,fail=0;async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.message}`);}}
const response=(value,status=200,headers={"content-type":"application/json"})=>new Response(typeof value==="string"?value:JSON.stringify(value),{status,headers});
const label={meta:{results:{total:1}},results:[{id:"11111111-1111-4111-8111-111111111111",effective_time:"20260827",openfda:{generic_name:["METFORMIN"],brand_name:["GLUCOPHAGE"],manufacturer_name:["Example"]},indications_and_usage:["For approved indications."],warnings:["Review official label."]}]};
const event={meta:{results:{total:1}},results:[{safetyreportid:"202608270001",receivedate:"20260827",serious:"1",patient:{reaction:[{reactionmeddrapt:"NAUSEA"}],drug:[{medicinalproduct:"METFORMIN"}]}}]};
const device={meta:{results:{total:1}},results:[{k_number:"K260001",device_name:"PACEMAKER",applicant:"Example",decision_date:"20260827",decision_code:"SESE",product_code:"DXY"}]};

await check("SAN-001 empty query rejected",()=>assert.equal(sanitizeOpenFdaQuery("").code,"EMPTY_QUERY"));
await check("SAN-002 oversized query rejected",()=>assert.equal(sanitizeOpenFdaQuery("a".repeat(121)).code,"QUERY_TOO_LONG"));
await check("SAN-003 sensitive email rejected",()=>assert.equal(sanitizeOpenFdaQuery("metformin user@example.com").code,"EMAIL_PRESENT"));
await check("SAN-004 raw broad chat rejected",()=>assert.equal(sanitizeOpenFdaQuery("saya ingin mencari seluruh data obat pribadi yang sedang saya minum setiap hari").code,"QUERY_TOO_BROAD"));
await check("PARSE-001 drug label query minimized",()=>{const x=extractOpenFdaRequest("Cari data label FDA obat metformin");assert.equal(x.dataset,"drug_label");assert.equal(x.query,"metformin");});
await check("PARSE-002 FAERS dataset selected",()=>{const x=extractOpenFdaRequest("Cari laporan efek samping FAERS untuk metformin");assert.equal(x.dataset,"drug_event");assert.equal(x.query,"metformin");});
await check("PARSE-003 device 510k dataset selected",()=>{const x=extractOpenFdaRequest("Cari data FDA 510k perangkat pacemaker");assert.equal(x.dataset,"device_510k");assert.equal(x.query,"pacemaker");});
await check("ROUTE-001 explicit FDA request selects openFDA",()=>assert.equal(classifyAmiMedicalToolIntent("Cari data label FDA untuk metformin").tool,"openfda"));
await check("ROUTE-002 ordinary drug question does not trigger",()=>assert.equal(classifyAmiMedicalToolIntent("Apa kegunaan metformin?").tool,null));
await check("ROUTE-003 casual request does not trigger",()=>assert.equal(classifyAmiMedicalToolIntent("Halo dokter Ami").tool,null));

await check("NORM-001 drug label normalization is bounded",()=>{const result=normalizeOpenFdaResponse("drug_label","metformin",{meta:{results:{total:7}},results:Array(7).fill(label.results[0])});assert.equal(result.result_count,3);assert.equal(result.total_count,7);assert.equal(result.results[0].generic_names[0],"METFORMIN");});
await check("NORM-002 FAERS normalization carries non-causality warning",()=>{const result=normalizeOpenFdaResponse("drug_event","metformin",event);assert.equal(result.results[0].report_id,"202608270001");assert.match(result.causality_warning,/does not prove a causal relationship/);assert.match(result.dataset_context,/non-causal/);});
await check("NORM-003 device 510k normalization preserves dataset context",()=>{const result=normalizeOpenFdaResponse("device_510k","pacemaker",device);assert.equal(result.results[0].k_number,"K260001");assert.match(result.dataset_context,/510\(k\)/);});
await check("NORM-004 malformed response fails closed",()=>assert.equal(normalizeOpenFdaResponse("drug_label","x",{results:{}}).error.code,"OPENFDA_MALFORMED_RESPONSE"));
await check("NORM-005 unsupported dataset fails closed",()=>assert.equal(normalizeOpenFdaResponse("bulk","x",label).error.code,"OPENFDA_UNSUPPORTED_DATASET"));

await check("HTTP-001 official HTTPS endpoint works without key",async()=>{let url="";const result=await queryOpenFda({dataset:"drug_label",query:"metformin",fetchFn:async(value)=>{url=String(value);return response(label);}});assert.equal(result.ok,true);assert.match(url,/^https:\/\/api\.fda\.gov\/drug\/label\.json\?/);assert.doesNotMatch(url,/api_key=/);assert.match(url,/limit=3/);});
await check("HTTP-002 optional key stays server-side in request",async()=>{let url="";await queryOpenFda({dataset:"drug_label",query:"metformin",apiKey:"server-secret",fetchFn:async(value)=>{url=String(value);return response(label);}});assert.match(url,/api_key=server-secret/);assert.doesNotMatch(client,/server-secret|OPENFDA_API_KEY/);assert.doesNotMatch(publicConfig,/server-secret|OPENFDA_API_KEY/);});
await check("HTTP-003 429 rate or daily limit normalized",async()=>assert.equal((await queryOpenFda({dataset:"drug_label",query:"x",fetchFn:async()=>response({},429)})).error.code,"OPENFDA_RATE_OR_DAILY_LIMIT"));
await check("HTTP-004 403 auth or limit normalized",async()=>assert.equal((await queryOpenFda({dataset:"drug_label",query:"x",fetchFn:async()=>response({},403)})).error.code,"OPENFDA_AUTH_OR_LIMIT"));
await check("HTTP-005 timeout normalized",async()=>{const result=await queryOpenFda({dataset:"drug_label",query:"x",fetchFn:async()=>{const error=new Error("timeout");error.name="AbortError";throw error;}});assert.equal(result.error.code,"OPENFDA_TIMEOUT");});
await check("HTTP-006 malformed JSON normalized",async()=>assert.equal((await queryOpenFda({dataset:"drug_label",query:"x",fetchFn:async()=>response("bad")})).error.code,"OPENFDA_MALFORMED_RESPONSE"));
await check("HTTP-007 404 is valid zero result",async()=>{const result=await queryOpenFda({dataset:"drug_label",query:"unknown",fetchFn:async()=>response({},404)});assert.equal(result.ok,true);assert.equal(result.result_count,0);});
await check("HTTP-008 response body size is bounded",async()=>{const result=await queryOpenFda({dataset:"drug_label",query:"x",fetchFn:async()=>response("x".repeat(650001))});assert.equal(result.error.code,"OPENFDA_RESPONSE_TOO_LARGE");});

await check("RESULT-001 deterministic FAERS block cannot omit causality warning",()=>{const block=renderOpenFdaCanonicalBlock(normalizeOpenFdaResponse("drug_event","metformin",event));assert.match(block,/Reported association does not prove a causal relationship/);assert.match(worker,/renderOpenFdaCanonicalBlock\(medicalToolState\?\.result\)/);});
await check("RESULT-002 evidence retains dataset source context",()=>{const item=openFdaToolEvidence(normalizeOpenFdaResponse("drug_event","metformin",event))[0];assert.equal(item.source_provider,"openfda");assert.equal(item.dataset,"drug_event");assert.equal(item.safety_scope,"reported_association_not_causality");assert.match(item.claim,/does not prove a causal relationship/);});
await check("MERGE-001 local evidence and openFDA coexist",()=>{const merged=mergeMedicalEvidence([{source_id:"LOCAL",source_provider:"owner_library"}],openFdaToolEvidence(normalizeOpenFdaResponse("drug_label","metformin",label)));assert.deepEqual(merged.map((item)=>item.source_provider),["owner_library","openfda"]);});
await check("FAIL-001 openFDA outage is nonfatal and invents no data",async()=>{const state=await executeAmiMedicalToolRoute({query:"Cari data label FDA untuk metformin",fetchFn:async()=>{throw new Error("offline");}});assert.equal(state.called,true);assert.equal(state.ok,false);assert.equal(state.error.code,"OPENFDA_UNREACHABLE");assert.equal(state.result,null);assert.deepEqual(state.evidence,[]);});
await check("PRIV-001 no-key mode and no bulk download are explicit",()=>{assert.equal(AMI_OPENFDA_CONFIG.no_key_mode_supported,true);assert.equal(AMI_OPENFDA_CONFIG.bulk_download_enabled,false);assert.deepEqual(AMI_OPENFDA_CONFIG.optional_environment,["OPENFDA_API_KEY"]);});
await check("WIRE-001 openFDA stays outside AI provider identity",()=>{assert.match(worker,/from "\.\/ami-openfda\.js"/);assert.doesNotMatch(worker,/AI_PROVIDER_IDS[^;]*openfda/);assert.match(worker,/OPENFDA DATASET BOUNDARY/);});

console.log(`AMI-OPENFDA-001: ${pass}/${pass+fail} PASS`);if(fail)process.exitCode=1;
