import assert from "node:assert/strict";
import fs from "node:fs";
import {extractNcbiLiteratureQuery,lookupNcbiPubMedByPmid,normalizeNcbiSummary,normalizeNcbiAbstractXml,attachNcbiAbstractContent} from "../worker/ami-ncbi.js";
import {calculateOpenMedCalc} from "../worker/ami-openmedcalc.js";
import {extractRxNormDrugQuery,normalizeDrugWithRxNorm,renderRxNormCanonicalBlock} from "../worker/ami-rxnav.js";
import {extractOpenFdaRequest,queryOpenFda} from "../worker/ami-openfda.js";
import {searchMedlinePlus} from "../worker/ami-medlineplus.js";
import {guardMedicalToolModelOutput} from "../worker/ami-medical-tool-router.js";
import {fetchMedicalUpstream} from "../worker/ami-medical-http.js";

let pass=0,fail=0;
async function check(name,fn){try{await fn();pass+=1;console.log(`PASS ${name}`);}catch(error){fail+=1;console.error(`FAIL ${name}: ${error.message}`);}}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});
const retrySleepFn=async()=>{};
const summary={result:{uids:["35147913"],"35147913":{uid:"35147913",title:"Maribavir: First Approval",authors:[{name:"Kang C"}],fulljournalname:"Drugs",pubdate:"2022 Feb",articleids:[{idtype:"pubmed",value:"35147913"}]}}};

await check("QUERY-001 PubMed strips explanation formatting",()=>assert.equal(extractNcbiLiteratureQuery("jelaskan patofisiologi demam menurut pubmed").query,"patofisiologi demam"));
await check("QUERY-002 RxNorm strips connector words",()=>assert.equal(extractRxNormDrugQuery("berikan RxCUI aspirin dengan RxNorm").query,"aspirin"));
await check("QUERY-003 openFDA strips explanation words",()=>assert.equal(extractOpenFdaRequest("jelaskan label openFDA untuk aspirin").query,"aspirin"));
await check("QUERY-004 RxNorm strips full runtime presentation clause",()=>assert.equal(extractRxNormDrugQuery("Cari RxCUI aspirin menggunakan RxNorm. Tampilkan nama obat canonical, RxCUI, dan link sumber resmi.").query,"aspirin"));
await check("QUERY-005 RxNorm strips bernama connector",()=>assert.equal(extractRxNormDrugQuery("Cari RxCUI untuk obat bernama xyzqwertyobat123.").query,"xyzqwertyobat123"));
await check("QUERY-006 openFDA strips full runtime presentation clause",()=>{const x=extractOpenFdaRequest("Cari informasi label openFDA untuk aspirin. Tampilkan informasi yang ditemukan dan link sumber resmi.");assert.equal(x.dataset,"drug_label");assert.equal(x.query,"aspirin");});

await check("RETRY-001 NCBI retries one transient transport failure",async()=>{let calls=0;const result=await lookupNcbiPubMedByPmid({pmid:"35147913",cacheApi:null,sleepFn:retrySleepFn,fetchFn:async()=>{calls+=1;if(calls===1)throw new TypeError("transient");return json(summary);}});assert.equal(result.ok,true);assert.equal(calls,2);assert.equal(result.results[0].title,"Maribavir: First Approval");});
await check("RETRY-002 OpenMedCalc retries one transient transport failure",async()=>{let calls=0;const result=await calculateOpenMedCalc({calculatorId:"meld",inputParameters:{is_on_dialysis:false,creatinine:1,bilirubin:1,inr:1},retrySleepFn,fetchFn:async()=>{calls+=1;if(calls===1)throw new TypeError("transient");return json({success:true,score:6,message:"ok"});}});assert.equal(result.result,6);assert.equal(calls,2);});
await check("RETRY-003 RxNorm retries one transient transport failure",async()=>{let calls=0;const result=await normalizeDrugWithRxNorm({query:"aspirin",retrySleepFn,fetchFn:async(url)=>{calls+=1;if(calls===1)throw new TypeError("transient");return String(url).includes("properties")?json({properties:{rxcui:"1191",name:"Aspirin",tty:"IN"}}):json({idGroup:{rxnormId:["1191"]}});}});assert.equal(result.rxcui,"1191");assert.equal(calls,3);});
await check("RETRY-004 openFDA retries one transient transport failure",async()=>{let calls=0;const id="11111111-1111-4111-8111-111111111111",result=await queryOpenFda({dataset:"drug_label",query:"aspirin",limit:1,retrySleepFn,fetchFn:async()=>{calls+=1;if(calls===1)throw new TypeError("transient");return json({meta:{results:{total:1}},results:[{id,openfda:{generic_name:["Aspirin"]}}]});}});assert.equal(result.ok,true);assert.equal(calls,2);});
await check("RETRY-005 MedlinePlus retries one transient transport failure",async()=>{let calls=0;const xml=`<nlmSearchResult><count>1</count><list><document url="https://medlineplus.gov/fever.html"><content name="title">Fever</content><content name="organizationName">National Library of Medicine</content><content name="snippet">Fever information.</content></document></list></nlmSearchResult>`,result=await searchMedlinePlus({query:"fever",cacheApi:null,retrySleepFn,fetchFn:async()=>{calls+=1;if(calls===1)throw new TypeError("transient");return new Response(xml,{status:200});}});assert.equal(result.ok,true);assert.equal(calls,2);});


await check("RETRY-006 non-retryable HTTP statuses never duplicate request",async()=>{for(const status of [400,403,404,422,429]){let calls=0;const result=await fetchMedicalUpstream("https://example.invalid",{method:"GET"},{fetchFn:async()=>{calls+=1;return new Response("x",{status});},sleepFn:retrySleepFn});assert.equal(result.ok,true);assert.equal(result.response.status,status);assert.equal(result.attempt_count,1);assert.equal(calls,1);}});
await check("RETRY-007 transient 503 retries exactly once",async()=>{let calls=0;const result=await fetchMedicalUpstream("https://example.invalid",{method:"GET"},{fetchFn:async()=>{calls+=1;return new Response("x",{status:calls===1?503:200});},sleepFn:retrySleepFn});assert.equal(result.ok,true);assert.equal(result.response.status,200);assert.equal(result.attempt_count,2);assert.equal(calls,2);});
await check("RETRY-008 arbitrary thrown Error is not retried",async()=>{let calls=0;const result=await fetchMedicalUpstream("https://example.invalid",{method:"GET"},{fetchFn:async()=>{calls+=1;throw new Error("programming");},sleepFn:retrySleepFn});assert.equal(result.ok,false);assert.equal(result.attempt_count,1);assert.equal(calls,1);});

await check("UX-001 valid RxNorm no-match never renders blank",()=>assert.match(renderRxNormCanonicalBlock({ok:true,rxcui:null,canonical_name:null}),/tidak menemukan/i));
await check("CONTENT-001 literature synthesis is allowed only with retrieved content",()=>{const search={esearchresult:{count:"1",idlist:["35147913"]}},xml=`<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>35147913</PMID><Article><Abstract><AbstractText>Verified abstract content.</AbstractText></Abstract></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>`,result=attachNcbiAbstractContent(normalizeNcbiSummary(search,summary),normalizeNcbiAbstractXml(xml)),state={route:{requested:true},tool:"ncbi_pubmed",intent:"literature_search",result};assert.match(guardMedicalToolModelOutput("Ringkasan abstract PMID 35147913.",state),/35147913/);assert.equal(guardMedicalToolModelOutput("Ringkasan PMID 99999999.",state),"");});
await check("OBS-001 telemetry contains metadata-only transport diagnostics",()=>{const worker=fs.readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");assert.match(worker,/medical_tool_attempt_count/);assert.match(worker,/medical_tool_upstream_status/);assert.match(worker,/medical_tool_transport_error_class/);assert.doesNotMatch(worker,/medical_tool_query_body/);});

console.log(`AMI-MEDICAL-API-RESILIENCE-001: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
