import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {sanitizeRxNormDrugQuery,extractRxNormDrugQuery,normalizeRxNormResult,normalizeDrugWithRxNorm,renderRxNormCanonicalBlock,AMI_RXNORM_CONFIG} from "../worker/ami-rxnav.js";
import {classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute,rxNormToolEvidence,mergeMedicalEvidence} from "../worker/ami-medical-tool-router.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8"),client=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8"),publicConfig=fs.readFileSync(path.join(root,"public/config.js"),"utf8");
let pass=0,fail=0;async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.message}`);}}
const ids={idGroup:{name:"metformin",rxnormId:["6809","6809"]}},properties={properties:{rxcui:"6809",name:"Metformin",synonym:"metformin",tty:"IN",language:"ENG",suppress:"N"}};
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});
function fetchSuccess(log=[]){return async(url)=>{log.push(String(url));return String(url).includes("/rxcui.json")?response(ids):response(properties);};}

await check("SAN-001 empty drug name rejected",()=>assert.equal(sanitizeRxNormDrugQuery("").code,"EMPTY_QUERY"));
await check("SAN-002 oversized drug name rejected",()=>assert.equal(sanitizeRxNormDrugQuery("a".repeat(121)).code,"QUERY_TOO_LONG"));
await check("SAN-003 sensitive email rejected",()=>assert.equal(sanitizeRxNormDrugQuery("metformin user@example.com").code,"EMAIL_PRESENT"));
await check("SAN-004 full chat is too broad",()=>assert.equal(sanitizeRxNormDrugQuery("saya ingin mengetahui nama canonical obat yang sedang saya minum setiap hari sekarang").code,"QUERY_TOO_BROAD"));
await check("PARSE-001 RxCUI query minimized to drug name",()=>assert.equal(extractRxNormDrugQuery("Tolong cari RxCUI untuk obat metformin").query,"metformin"));
await check("PARSE-002 interaction checker request rejected",()=>assert.equal(extractRxNormDrugQuery("RxNav interaksi metformin dan warfarin").code,"INTERACTION_SCOPE_UNSUPPORTED"));
await check("ROUTE-001 explicit normalization selects RxNorm",()=>assert.equal(classifyAmiMedicalToolIntent("Normalisasi nama obat metformin ke RxNorm").tool,"rxnorm"));
await check("ROUTE-002 non-drug conversation does not trigger",()=>assert.equal(classifyAmiMedicalToolIntent("Bagaimana cuaca hari ini?").tool,null));
await check("ROUTE-003 interaction request does not trigger universal checker",()=>{const route=classifyAmiMedicalToolIntent("RxNav cek interaksi metformin dan warfarin");assert.equal(route.tool,null);assert.equal(route.reason,"rxnorm_interaction_scope_unsupported");});

await check("NORM-001 duplicate RxCUI collapses to canonical identity",()=>{const result=normalizeRxNormResult("metformin",ids,properties,{retrievedAt:"2026-08-27T00:00:00.000Z"});assert.equal(result.rxcui,"6809");assert.equal(result.canonical_name,"Metformin");assert.equal(result.synonym,"metformin");assert.equal(result.term_type,"IN");assert.equal(result.source,"rxnorm");});
await check("NORM-002 canonical RxNav URL is attributed",()=>assert.equal(normalizeRxNormResult("metformin",ids,properties).canonical_url,"https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCUI&searchTerm=6809"));
await check("NORM-003 zero results are valid no-match",()=>{const result=normalizeRxNormResult("unknown",{idGroup:{name:"unknown"}},null);assert.equal(result.ok,true);assert.equal(result.result_count,0);assert.equal(result.rxcui,null);});
await check("NORM-004 malformed search response fails closed",()=>assert.equal(normalizeRxNormResult("x",{idGroup:{rxnormId:"6809"}},properties).error.code,"RXNORM_MALFORMED_SEARCH_RESPONSE"));
await check("NORM-005 mismatched properties fail closed",()=>assert.equal(normalizeRxNormResult("x",ids,{properties:{...properties.properties,rxcui:"999"}}).error.code,"RXNORM_MALFORMED_PROPERTIES_RESPONSE"));

await check("HTTP-001 official two-step RxNorm endpoints used sequentially",async()=>{const urls=[],result=await normalizeDrugWithRxNorm({query:"metformin",fetchFn:fetchSuccess(urls)});assert.equal(result.ok,true);assert.equal(urls.length,2);assert.match(urls[0],/^https:\/\/rxnav\.nlm\.nih\.gov\/REST\/rxcui\.json\?/);assert.equal(urls[1],"https://rxnav.nlm.nih.gov/REST/rxcui/6809/properties.json");});
await check("HTTP-002 429 normalized",async()=>assert.equal((await normalizeDrugWithRxNorm({query:"metformin",fetchFn:async()=>response({},429)})).error.code,"RXNORM_RATE_LIMIT"));
await check("HTTP-003 timeout normalized",async()=>{const result=await normalizeDrugWithRxNorm({query:"metformin",fetchFn:async()=>{const error=new Error("timeout");error.name="AbortError";throw error;}});assert.equal(result.error.code,"RXNORM_TIMEOUT");});
await check("HTTP-004 malformed JSON normalized",async()=>assert.equal((await normalizeDrugWithRxNorm({query:"metformin",fetchFn:async()=>new Response("bad",{status:200})})).error.code,"RXNORM_MALFORMED_RESPONSE"));
await check("HTTP-005 malformed properties normalized",async()=>{let call=0;const result=await normalizeDrugWithRxNorm({query:"metformin",fetchFn:async()=>++call===1?response(ids):response({wrong:true})});assert.equal(result.error.code,"RXNORM_MALFORMED_PROPERTIES_RESPONSE");});

await check("RESULT-001 deterministic block preserves RxCUI",()=>{const result=normalizeRxNormResult("metformin",ids,properties);const block=renderRxNormCanonicalBlock(result);assert.match(block,/Identitas canonical RxNorm: Metformin/);assert.match(block,/RxCUI: 6809/);assert.match(worker,/renderRxNormCanonicalBlock\(medicalToolState\?\.result\)/);});
await check("RESULT-002 tool evidence is terminology identity only",()=>{const evidence=rxNormToolEvidence(normalizeRxNormResult("metformin",ids,properties))[0];assert.equal(evidence.source_provider,"rxnorm");assert.equal(evidence.rxcui,"6809");assert.match(evidence.claim,/bukan hasil interaction checker/);});
await check("MERGE-001 RxNorm coexists with local evidence",()=>{const merged=mergeMedicalEvidence([{source_id:"LOCAL",source_provider:"owner_library"}],rxNormToolEvidence(normalizeRxNormResult("metformin",ids,properties)));assert.deepEqual(merged.map((item)=>item.source_provider),["owner_library","rxnorm"]);});
await check("FAIL-001 RxNorm outage does not invent RxCUI",async()=>{const state=await executeAmiMedicalToolRoute({query:"Cari RxCUI obat metformin",fetchFn:async()=>{throw new Error("offline");}});assert.equal(state.called,true);assert.equal(state.ok,false);assert.equal(state.error.code,"RXNORM_UNREACHABLE");assert.equal(state.result,null);assert.deepEqual(state.evidence,[]);});
await check("PRIV-001 RxNorm has no secret or frontend transport",()=>{assert.equal(AMI_RXNORM_CONFIG.api_key_required,false);assert.equal(AMI_RXNORM_CONFIG.interaction_checker_enabled,false);assert.doesNotMatch(client,/rxnav\.nlm|RXNORM_API/);assert.doesNotMatch(publicConfig,/rxnav\.nlm|RXNORM_API/);});
await check("WIRE-001 RxNorm stays outside AI provider registry",()=>{assert.match(worker,/from "\.\/ami-rxnav\.js"/);assert.doesNotMatch(worker,/AI_PROVIDER_IDS[^;]*rxnorm/);assert.match(worker,/RXNORM IDENTITY/);});

console.log(`AMI-RXNAV-001: ${pass}/${pass+fail} PASS`);if(fail)process.exitCode=1;
