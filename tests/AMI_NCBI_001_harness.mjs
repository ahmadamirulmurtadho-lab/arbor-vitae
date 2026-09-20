import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {sanitizeNcbiQuery,extractNcbiLiteratureQuery,normalizeNcbiSummary,searchNcbiPubMed,AMI_NCBI_CONFIG} from "../worker/ami-ncbi.js";
import {classifyAmiMedicalToolIntent,ncbiPubMedEvidence,executeAmiMedicalToolRoute,mergeMedicalEvidence} from "../worker/ami-medical-tool-router.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const client=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8");
const publicConfig=fs.readFileSync(path.join(root,"public/config.js"),"utf8");
let pass=0,fail=0;
async function check(name,fn){try{await fn();pass+=1;console.log(`PASS ${name}`);}catch(error){fail+=1;console.error(`FAIL ${name}: ${error.message}`);}}

const searchPayload={esearchresult:{count:"2",idlist:["123","123","456"]}};
const summaryPayload={result:{uids:["123","456"],"123":{uid:"123",title:"Hypertension evidence review",authors:[{name:"A Author"},{name:"B Author"}],fulljournalname:"Journal One",pubdate:"2026 Aug",articleids:[{idtype:"doi",value:"10.1000/test"},{idtype:"pmc",value:"PMC123"}]},"456":{uid:"456",title:"Blood pressure systematic review",authors:[{name:"C Author"}],source:"Journal Two",epubdate:"2026 Jul",articleids:[]}}};
function jsonResponse(value,status=200){return new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});}
function successFetch(log=[]){return async(url)=>{log.push(String(url));return String(url).includes("esearch.fcgi")?jsonResponse(searchPayload):jsonResponse(summaryPayload);};}

await check("SAN-001 empty query rejected",()=>assert.equal(sanitizeNcbiQuery("").code,"EMPTY_QUERY"));
await check("SAN-002 oversized query rejected",()=>assert.equal(sanitizeNcbiQuery("a".repeat(241)).code,"QUERY_TOO_LONG"));
await check("SAN-003 sensitive email rejected",()=>assert.equal(sanitizeNcbiQuery("hypertension user@example.com").code,"EMAIL_PRESENT"));
await check("SAN-004 literature query minimized",()=>assert.equal(extractNcbiLiteratureQuery("Tolong carikan jurnal terbaru tentang hipertensi di PubMed").query,"hipertensi"));
await check("ROUTE-001 casual greeting does not trigger NCBI",()=>assert.equal(classifyAmiMedicalToolIntent("Halo Dokter Ami").tool,null));
await check("ROUTE-002 explicit evidence request selects NCBI",()=>assert.equal(classifyAmiMedicalToolIntent("Cari evidence terbaru hipertensi").tool,"ncbi_pubmed"));

await check("NORM-001 duplicate PMID is removed",()=>{const result=normalizeNcbiSummary(searchPayload,summaryPayload,{query:"hypertension",limit:3,retrievedAt:"2026-08-27T00:00:00.000Z"});assert.equal(result.result_count,2);assert.deepEqual(result.results.map((item)=>item.pmid),["123","456"]);});
await check("NORM-002 metadata and canonical identifiers normalized",()=>{const item=normalizeNcbiSummary(searchPayload,summaryPayload,{query:"hypertension"}).results[0];assert.equal(item.doi,"10.1000/test");assert.equal(item.pmc_id,"PMC123");assert.equal(item.canonical_url,"https://pubmed.ncbi.nlm.nih.gov/123/");assert.equal(item.source_provider,"ncbi_pubmed");assert.equal(item.abstract,null);});
await check("NORM-003 malformed search response fails closed",()=>assert.equal(normalizeNcbiSummary({},summaryPayload).error.code,"NCBI_MALFORMED_SEARCH_RESPONSE"));
await check("CITE-001 PubMed citation is explicit and canonical",()=>{const normalized=normalizeNcbiSummary(searchPayload,summaryPayload,{query:"hypertension"});const evidence=ncbiPubMedEvidence(normalized);assert.match(evidence[0].public_citation,/PubMed PMID 123/);assert.equal(evidence[0].source_url,"https://pubmed.ncbi.nlm.nih.gov/123/");});

await check("HTTP-001 no-key mode omits API key, uses relevance, and stays at 3 rps",async()=>{const urls=[],sleeps=[];const result=await searchNcbiPubMed({query:"hypertension",fetchFn:successFetch(urls),cacheApi:null,sleepFn:async(ms)=>sleeps.push(ms)});assert.equal(result.ok,true);assert.ok(urls.every((url)=>!url.includes("api_key=")));assert.equal(new URL(urls[0]).searchParams.get("sort"),"relevance");assert.deepEqual(sleeps,[340]);assert.equal(result.request_discipline.max_requests_per_second,3);});
await check("HTTP-002 API-key mode is server parameter and stays at 10 rps",async()=>{const urls=[],sleeps=[];const result=await searchNcbiPubMed({query:"hypertension",apiKey:"server-secret",fetchFn:successFetch(urls),cacheApi:null,sleepFn:async(ms)=>sleeps.push(ms)});assert.equal(result.ok,true);assert.ok(urls.every((url)=>url.includes("api_key=server-secret")));assert.deepEqual(sleeps,[110]);assert.equal(result.request_discipline.max_requests_per_second,10);});
await check("HTTP-003 429 normalized",async()=>{const result=await searchNcbiPubMed({query:"hypertension",fetchFn:async()=>jsonResponse({},429),cacheApi:null});assert.equal(result.error.code,"NCBI_RATE_LIMIT");assert.equal(result.error.status,429);});
await check("HTTP-004 timeout normalized",async()=>{const result=await searchNcbiPubMed({query:"hypertension",fetchFn:async()=>{const error=new Error("timeout");error.name="AbortError";throw error;},cacheApi:null});assert.equal(result.error.code,"NCBI_TIMEOUT");});
await check("HTTP-005 malformed upstream JSON normalized",async()=>{const result=await searchNcbiPubMed({query:"hypertension",fetchFn:async()=>new Response("not json",{status:200}),cacheApi:null});assert.equal(result.error.code,"NCBI_MALFORMED_RESPONSE");});
await check("HTTP-006 malformed summary normalized",async()=>{let call=0;const result=await searchNcbiPubMed({query:"hypertension",fetchFn:async()=>++call===1?jsonResponse(searchPayload):jsonResponse({wrong:true}),cacheApi:null,sleepFn:async()=>{}});assert.equal(result.error.code,"NCBI_MALFORMED_SUMMARY_RESPONSE");});

await check("MERGE-001 local evidence and NCBI coexist",()=>{const local=[{id:"LOCAL:1",source_id:"LOCAL:1",source_provider:"owner_library"}];const external=ncbiPubMedEvidence(normalizeNcbiSummary(searchPayload,summaryPayload,{query:"hypertension"}),{maxEvidence:1});const merged=mergeMedicalEvidence(local,external);assert.deepEqual(merged.map((item)=>item.source_provider),["owner_library","ncbi_pubmed"]);assert.match(worker,/mergeMedicalEvidence\(local,external,8\)/);});
await check("ROUTE-003 router failure is non-throwing",async()=>{const state=await executeAmiMedicalToolRoute({query:"Cari jurnal hipertensi",fetchFn:async()=>jsonResponse({},429),cacheApi:null});assert.equal(state.called,true);assert.equal(state.ok,false);assert.equal(state.error.code,"NCBI_RATE_LIMIT");assert.deepEqual(state.evidence,[]);});
await check("WIRE-001 Worker uses separate medical tool router",()=>{assert.match(worker,/from "\.\/ami-medical-tool-router\.js"/);assert.match(worker,/executeAmiMedicalToolRoute/);assert.doesNotMatch(worker,/AI_PROVIDER_IDS[^;]*ncbi_pubmed/);});
await check("WIRE-002 maintainer probe is Administrator-only and fixed-query",()=>{assert.match(worker,/handleMaintainerNcbiProbe/);assert.match(worker,/authorizedMaintainerUser\(request,env\)/);assert.match(worker,/arbitrary_query_allowed:false/);});
await check("PRIV-001 no NCBI secret in public source",()=>{assert.doesNotMatch(client,/NCBI_API_KEY|server-secret/);assert.doesNotMatch(publicConfig,/NCBI_API_KEY|NCBI_TOOL_EMAIL|server-secret/);});
await check("CONFIG-001 official rate limits are fixed",()=>{assert.equal(AMI_NCBI_CONFIG.no_key_max_requests_per_second,3);assert.equal(AMI_NCBI_CONFIG.api_key_max_requests_per_second,10);assert.equal(AMI_NCBI_CONFIG.max_results,5);});

console.log(`AMI-NCBI-001: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
