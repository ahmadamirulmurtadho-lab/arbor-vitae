import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {fetchMedicalUpstream} from "../worker/ami-medical-http.js";
import {extractNcbiLiteratureQuery,lookupNcbiPubMedByPmid} from "../worker/ami-ncbi.js";
import {extractRxNormDrugQuery,normalizeDrugWithRxNorm} from "../worker/ami-rxnav.js";
import {extractOpenFdaRequest} from "../worker/ami-openfda.js";
import {normalizeMedlinePlusXml} from "../worker/ami-medlineplus.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
let pass=0,fail=0;async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.message}`);}}
function responseWithUrl(payload,url,status=200){const r=new Response(typeof payload==="string"?payload:JSON.stringify(payload),{status,headers:{"content-type":"application/json"}});Object.defineProperty(r,"url",{value:url});return r;}
const maribavir={result:{uids:["35147913"],"35147913":{uid:"35147913",title:"Maribavir: First Approval",authors:[{name:"Kang C"}],fulljournalname:"Drugs",pubdate:"2022 Feb",articleids:[{idtype:"pubmed",value:"35147913"}]}}};

await check("RUNTIME-QUERY-001 PubMed full prompt minimized",()=>assert.equal(extractNcbiLiteratureQuery("Cari 3 artikel PubMed paling relevan tentang antibody-dependent enhancement pada dengue. Tampilkan judul, PMID, tahun, jurnal, dan link PubMed.").query,"antibody-dependent enhancement dengue"));
await check("RUNTIME-QUERY-002 RxNorm full prompt minimized",()=>assert.equal(extractRxNormDrugQuery("Cari RxCUI aspirin menggunakan RxNorm. Tampilkan nama obat canonical, RxCUI, dan link sumber resmi.").query,"aspirin"));
await check("RUNTIME-QUERY-003 RxNorm nonsense name remains exact",()=>assert.equal(extractRxNormDrugQuery("Cari RxCUI untuk obat bernama xyzqwertyobat123.").query,"xyzqwertyobat123"));
await check("RUNTIME-QUERY-004 openFDA full prompt minimized",()=>assert.equal(extractOpenFdaRequest("Cari informasi label openFDA untuk aspirin. Tampilkan informasi yang ditemukan dan link sumber resmi.").query,"aspirin"));

await check("REDIRECT-001 helper allows official final host",async()=>{const r=await fetchMedicalUpstream("https://eutils.ncbi.nlm.nih.gov/test",{redirect:"follow"},{allowedResponseHosts:["eutils.ncbi.nlm.nih.gov"],fetchFn:async()=>responseWithUrl({},"https://eutils.ncbi.nlm.nih.gov/test")});assert.equal(r.ok,true);});
await check("REDIRECT-002 helper rejects redirected foreign host",async()=>{const r=await fetchMedicalUpstream("https://eutils.ncbi.nlm.nih.gov/test",{redirect:"follow"},{allowedResponseHosts:["eutils.ncbi.nlm.nih.gov"],fetchFn:async()=>responseWithUrl({},"https://evil.example/test")});assert.equal(r.ok,false);assert.equal(r.error_class,"UnexpectedRedirectHost");});
await check("REDIRECT-003 NCBI uses follow but stays host-bound",async()=>{let opts=null;const result=await lookupNcbiPubMedByPmid({pmid:"35147913",cacheApi:null,fetchFn:async(_url,options)=>{opts=options;return responseWithUrl(maribavir,"https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");}});assert.equal(result.ok,true);assert.equal(result.results[0].title,"Maribavir: First Approval");assert.equal(opts.redirect,"follow");});
await check("REDIRECT-004 RxNorm uses follow but stays host-bound",async()=>{const seen=[];const result=await normalizeDrugWithRxNorm({query:"aspirin",fetchFn:async(url,options)=>{seen.push(options.redirect);if(String(url).includes("/rxcui.json"))return responseWithUrl({idGroup:{rxnormId:["1191"]}},"https://rxnav.nlm.nih.gov/REST/rxcui.json");return responseWithUrl({properties:{rxcui:"1191",name:"Aspirin",tty:"IN"}},"https://rxnav.nlm.nih.gov/REST/rxcui/1191/properties.json");}});assert.equal(result.ok,true);assert.equal(result.canonical_name,"Aspirin");assert.deepEqual(seen,["follow","follow"]);});

await check("MEDLINE-001 legacy root health-topic .htm becomes .html",()=>{const xml='<nlmSearchResult><count>1</count><list><document rank="0" url="https://medlineplus.gov/fever.htm"><content name="title">Fever</content><content name="snippet">Fever information.</content></document></list></nlmSearchResult>';const result=normalizeMedlinePlusXml(xml,{query:"fever"});assert.equal(result.results[0].url,"https://medlineplus.gov/fever.html");});
await check("MEDLINE-002 encyclopedia .htm is preserved",()=>{const xml='<nlmSearchResult><count>1</count><list><document rank="0" url="https://medlineplus.gov/ency/article/003090.htm"><content name="title">Fever</content><content name="snippet">Fever information.</content></document></list></nlmSearchResult>';const result=normalizeMedlinePlusXml(xml,{query:"fever"});assert.equal(result.results[0].url,"https://medlineplus.gov/ency/article/003090.htm");});
await check("MEDLINE-003 server returns MedlinePlus through verified source channel",()=>{assert.match(worker,/function collectAmiVerifiedSourceLinks\(medicalToolState,medlinePlusState\)/);assert.match(worker,/tool:"medlineplus"/);assert.match(worker,/ami_verified_source_links:collectAmiVerifiedSourceLinks\(medicalToolState,medlinePlusState\)/);});
await check("MEDLINE-004 model-created official URLs are stripped before renderer",()=>{assert.match(worker,/function stripAmiModelMedicalUrls/);assert.match(worker,/outputText=stripAmiModelMedicalUrls\(outputText\)/);});
await check("MEDLINE-005 model-created markdown medical links are neutralized",()=>{assert.match(worker,/AMI_MODEL_OFFICIAL_MEDICAL_MARKDOWN_LINK_RE/);assert.match(worker,/sumber resmi terverifikasi tersedia di bawah/);});

console.log(`AMI-MEDICAL-API-RUNTIME-002: ${pass}/${pass+fail} PASS`);if(fail)process.exitCode=1;
