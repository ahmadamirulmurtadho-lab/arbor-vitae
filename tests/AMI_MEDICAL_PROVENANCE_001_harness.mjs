import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {
  extractNcbiLiteratureQuery,extractExplicitPmidIntent,normalizeNcbiSummary,normalizeNcbiAbstractXml,
  attachNcbiAbstractContent,lookupNcbiPubMedByPmid,renderNcbiCanonicalBlock
} from "../worker/ami-ncbi.js";
import {
  classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute,ncbiPubMedEvidence,mergeMedicalEvidence,
  collectVerifiedMedicalSourceLinks,guardMedicalToolModelOutput,renderMedicalToolCanonicalBlock
} from "../worker/ami-medical-tool-router.js";
import {
  canonicalPubMedUrl,canonicalRxNormRecordUrl,canonicalOpenMedCalcUrl,canonicalOpenFdaRecordUrl,
  validateOfficialMedicalSourceUrl,createVerifiedMedicalSourceLink
} from "../worker/ami-medical-source.js";
import {sanitizeOpenMedCalcRequest,normalizeOpenMedCalcResponse} from "../worker/ami-openmedcalc.js";
import {normalizeRxNormResult} from "../worker/ami-rxnav.js";
import {normalizeOpenFdaResponse} from "../worker/ami-openfda.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
const client=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8");
const bridge=fs.readFileSync(path.join(root,"public/assets/companion-chat-provider-gemini.js"),"utf8");
let pass=0,fail=0;
async function check(name,fn){try{await fn();pass+=1;console.log(`PASS ${name}`);}catch(error){fail+=1;console.error(`FAIL ${name}: ${error.message}`);}}
const jsonResponse=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});
const maribavirSummary={result:{uids:["35147913"],"35147913":{uid:"35147913",title:"Maribavir: First Approval",authors:[{name:"Kang C"}],fulljournalname:"Drugs",pubdate:"2022 Feb",articleids:[{idtype:"pubmed",value:"35147913"},{idtype:"doi",value:"10.1007/s40265-022-01677-4"}]}}};
const maribavirSearch={esearchresult:{count:"1",idlist:["35147913"]}};
const abstractXml=`<?xml version="1.0"?><PubmedArticleSet><PubmedArticle><MedlineCitation><PMID Version="1">35147913</PMID><Article><Abstract><AbstractText>Maribavir is an antiviral agent approved for post-transplant cytomegalovirus infection.</AbstractText></Abstract></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>`;
const incidentQuery="Cari 3 artikel PubMed tentang antibody-dependent enhancement pada dengue. Tampilkan judul, PMID, tahun, dan sumber PubMed.";

await check("QUERY-001 formatting instructions removed",()=>assert.equal(extractNcbiLiteratureQuery(incidentQuery).query,"antibody-dependent enhancement dengue"));
for(const [index,value] of ["PMID 35147913","PMID: 35147913","jelaskan artikel PMID 35147913","apa isi PMID 35147913","patof dari PMID 35147913"].entries()){
  await check(`PMID-00${index+1} explicit form detected`,()=>assert.deepEqual(extractExplicitPmidIntent(value),{matched:true,ok:true,pmid:"35147913"}));
}
await check("PMID-006 malformed identifier fails closed",()=>assert.equal(extractExplicitPmidIntent("PMID abc").code,"INVALID_PMID"));
await check("PMID-007 zero identifier fails closed",()=>assert.equal(extractExplicitPmidIntent("PMID 0").code,"INVALID_PMID"));
await check("ROUTE-001 explicit PMID always routes exact",()=>assert.equal(classifyAmiMedicalToolIntent("apa isi PMID 35147913").intent,"exact_pmid"));
await check("ROUTE-002 article follow-up requires source verification",()=>assert.equal(classifyAmiMedicalToolIntent("jelaskan patofisiologi berdasarkan artikel ini").intent,"article_content_followup"));

await check("ATOM-001 exact fixture metadata is atomic",()=>{const item=normalizeNcbiSummary(maribavirSearch,maribavirSummary,{query:"PMID 35147913"}).results[0];assert.deepEqual([item.pmid,item.title,item.publication_year,item.doi,item.source_url],["35147913","Maribavir: First Approval","2022","10.1007/s40265-022-01677-4","https://pubmed.ncbi.nlm.nih.gov/35147913/"]);});
await check("ATOM-002 mismatched result UID fails closed",()=>{const bad=structuredClone(maribavirSummary);bad.result["35147913"].uid="999";assert.equal(normalizeNcbiSummary(maribavirSearch,bad).error.code,"NCBI_METADATA_INCONSISTENT");});
await check("ATOM-003 mismatched article PMID fails closed",()=>{const bad=structuredClone(maribavirSummary);bad.result["35147913"].articleids[0].value="999";assert.equal(normalizeNcbiSummary(maribavirSearch,bad).error.code,"NCBI_METADATA_INCONSISTENT");});
await check("ATOM-004 mismatched summary UID set fails closed",()=>{const bad=structuredClone(maribavirSummary);bad.result.uids=["999"];assert.equal(normalizeNcbiSummary(maribavirSearch,bad).error.code,"NCBI_METADATA_INCONSISTENT");});
await check("ATOM-005 invalid DOI fails closed",()=>{const bad=structuredClone(maribavirSummary);bad.result["35147913"].articleids[1].value="not-doi";assert.equal(normalizeNcbiSummary(maribavirSearch,bad).error.code,"NCBI_METADATA_INCONSISTENT");});
await check("ATOM-006 PMID zero never creates a record",()=>{const result=normalizeNcbiSummary({esearchresult:{count:"1",idlist:["0"]}},{result:{uids:["0"]}});assert.equal(result.result_count,0);});

await check("EXACT-001 lookup calls ESummary directly",async()=>{const urls=[];const result=await lookupNcbiPubMedByPmid({pmid:"35147913",fetchFn:async(url)=>{urls.push(String(url));return jsonResponse(maribavirSummary);},cacheApi:null});assert.equal(result.results[0].title,"Maribavir: First Approval");assert.equal(urls.length,1);assert.match(urls[0],/esummary\.fcgi/);assert.doesNotMatch(urls[0],/esearch\.fcgi/);});
await check("EXACT-002 exact mismatch never trusts requested identity",async()=>{const bad=structuredClone(maribavirSummary);bad.result.uids=["999"];const result=await lookupNcbiPubMedByPmid({pmid:"35147913",fetchFn:async()=>jsonResponse(bad),cacheApi:null});assert.equal(result.error.code,"NCBI_METADATA_INCONSISTENT");});
await check("EXACT-003 not-found exact PMID is honest",async()=>{const result=await lookupNcbiPubMedByPmid({pmid:"35147913",fetchFn:async()=>jsonResponse({result:{uids:[]}}),cacheApi:null});assert.equal(result.error.code,"PMID_NOT_FOUND");});

await check("CONTENT-001 abstract XML maps content by exact PMID",()=>{const parsed=normalizeNcbiAbstractXml(abstractXml);assert.equal(parsed.records[0].pmid,"35147913");assert.match(parsed.records[0].abstract,/antiviral agent/);});
await check("CONTENT-002 foreign PMID content is rejected",async()=>{const foreign=abstractXml.replaceAll("35147913","99999999"),calls=[];const result=await lookupNcbiPubMedByPmid({pmid:"35147913",includeAbstract:true,fetchFn:async(url)=>{calls.push(String(url));return String(url).includes("esummary")?jsonResponse(maribavirSummary):new Response(foreign,{status:200});},cacheApi:null,sleepFn:async()=>{}});assert.equal(result.content_available,false);assert.equal(result.content_error_code,"NCBI_ABSTRACT_INCONSISTENT");});
await check("CONTENT-003 unavailable abstract preserves metadata only",async()=>{const result=await lookupNcbiPubMedByPmid({pmid:"35147913",includeAbstract:true,fetchFn:async(url)=>String(url).includes("esummary")?jsonResponse(maribavirSummary):jsonResponse({},404),cacheApi:null,sleepFn:async()=>{}});assert.equal(result.ok,true);assert.equal(result.results[0].title,"Maribavir: First Approval");assert.equal(result.content_available,false);assert.match(renderNcbiCanonicalBlock(result),/belum berhasil diambil/);});
await check("CONTENT-004 available abstract is attached atomically",()=>{const normalized=normalizeNcbiSummary(maribavirSearch,maribavirSummary),attached=attachNcbiAbstractContent(normalized,normalizeNcbiAbstractXml(abstractXml));assert.equal(attached.results[0].pmid,"35147913");assert.equal(attached.results[0].content_available,true);assert.match(attached.results[0].retrieved_content,/cytomegalovirus/);});
await check("CONTENT-005 metadata-only route discards model claims",()=>{const result=normalizeNcbiSummary(maribavirSearch,maribavirSummary),state={route:{requested:true},tool:"ncbi_pubmed",intent:"exact_pmid",result};assert.equal(guardMedicalToolModelOutput("According to PMID 35147913, it proves ADE dengue.",state),"");});
await check("CONTENT-006 verified-content route rejects another PMID",()=>{const result=attachNcbiAbstractContent(normalizeNcbiSummary(maribavirSearch,maribavirSummary),normalizeNcbiAbstractXml(abstractXml)),state={route:{requested:true},tool:"ncbi_pubmed",intent:"exact_pmid",result};assert.equal(guardMedicalToolModelOutput("According to PMID 99999999, mechanism proven.",state),"");});
await check("CONTENT-007 verified-content route may cite same PMID",()=>{const result=attachNcbiAbstractContent(normalizeNcbiSummary(maribavirSearch,maribavirSummary),normalizeNcbiAbstractXml(abstractXml)),state={route:{requested:true},tool:"ncbi_pubmed",intent:"exact_pmid",result};assert.match(guardMedicalToolModelOutput("Ringkasan abstract PMID 35147913.",state),/35147913/);});
await check("CONTENT-008 unbound follow-up fails before network",async()=>{let called=false;const state=await executeAmiMedicalToolRoute({query:"jelaskan patofisiologi berdasarkan artikel ini",fetchFn:async()=>{called=true;throw new Error("must not call");}});assert.equal(state.error.code,"EXPLICIT_PMID_REQUIRED");assert.equal(called,false);});

await check("INCIDENT-001 three PubMed records remain internally consistent",async()=>{
  const ids=["11111111","22222222","33333333"],search={esearchresult:{count:"3",idlist:ids}},summary={result:{uids:ids}};
  ids.forEach((id,index)=>{summary.result[id]={uid:id,title:`ADE dengue article ${index+1}`,authors:[{name:`Author ${index+1}`}],fulljournalname:`Journal ${index+1}`,pubdate:`${2024-index} Jan`,articleids:[{idtype:"pubmed",value:id}]};});
  const urls=[];const state=await executeAmiMedicalToolRoute({query:incidentQuery,fetchFn:async(url)=>{urls.push(String(url));return String(url).includes("esearch")?jsonResponse(search):jsonResponse(summary);},cacheApi:null,sleepFn:async()=>{}});
  assert.equal(state.result.result_count,3);assert.equal(new URL(urls[0]).searchParams.get("term"),"antibody-dependent enhancement dengue");
  state.result.results.forEach((item,index)=>assert.deepEqual([item.pmid,item.title,item.publication_year,item.source_url],[ids[index],`ADE dengue article ${index+1}`,String(2024-index),`https://pubmed.ncbi.nlm.nih.gov/${ids[index]}/`]));
});
await check("INCIDENT-002 deterministic renderer owns literature output",()=>{const state={route:{requested:true},tool:"ncbi_pubmed",intent:"literature_search",result:normalizeNcbiSummary(maribavirSearch,maribavirSummary)};assert.match(renderMedicalToolCanonicalBlock(state),/Maribavir: First Approval/);assert.equal(guardMedicalToolModelOutput("PMID 123 Fake title",state),"");});

await check("MERGE-001 verified external evidence cannot be starved",()=>{const local=Array.from({length:8},(_,index)=>({source_id:`LOCAL:${index}`})),external=[{source_id:"PUBMED:35147913",source_provider:"ncbi_pubmed"}];const merged=mergeMedicalEvidence(local,external,8);assert.equal(merged.length,8);assert.equal(merged.at(-1).source_id,"PUBMED:35147913");});
await check("MERGE-002 verified external duplicate wins stale local",()=>{const local=[{source_id:"PUBMED:35147913",title:"Fake"}],external=[{source_id:"PUBMED:35147913",title:"Maribavir: First Approval"}];assert.equal(mergeMedicalEvidence(local,external,8)[0].title,"Maribavir: First Approval");});
await check("EVIDENCE-001 PubMed evidence marks metadata-only scope",()=>assert.equal(ncbiPubMedEvidence(normalizeNcbiSummary(maribavirSearch,maribavirSummary))[0].safety_scope,"scientific_literature_metadata_only"));

await check("LINK-001 valid PMID produces exact HTTPS URL",()=>assert.equal(canonicalPubMedUrl("35147913"),"https://pubmed.ncbi.nlm.nih.gov/35147913/"));
await check("LINK-002 malformed PMID produces no URL",()=>assert.equal(canonicalPubMedUrl("0"),null));
await check("LINK-003 valid RxCUI produces exact official record URL",()=>assert.equal(canonicalRxNormRecordUrl("6809"),"https://rxnav.nlm.nih.gov/REST/rxcui/6809/properties.json"));
await check("LINK-004 malformed RxCUI produces no URL",()=>assert.equal(canonicalRxNormRecordUrl("abc"),null));
await check("LINK-005 OpenMedCalc only exposes audited source",()=>assert.equal(canonicalOpenMedCalcUrl("meld"),"https://api.openmedcalc.org/docs"));
await check("LINK-006 openFDA record URL binds dataset and identifier",()=>assert.match(canonicalOpenFdaRecordUrl("drug_event","202608270001"),/^https:\/\/api\.fda\.gov\/drug\/event\.json\?/));
await check("LINK-007 javascript URL rejected",()=>assert.equal(validateOfficialMedicalSourceUrl("javascript:alert(1)",{tool:"ncbi_pubmed",identifier:"35147913"}),null));
await check("LINK-008 data URL rejected",()=>assert.equal(validateOfficialMedicalSourceUrl("data:text/html,x",{tool:"ncbi_pubmed",identifier:"35147913"}),null));
await check("LINK-009 malicious official-looking URL rejected",()=>assert.equal(validateOfficialMedicalSourceUrl("https://pubmed.ncbi.nlm.nih.gov.evil.example/35147913/",{tool:"ncbi_pubmed",identifier:"35147913"}),null));
await check("LINK-010 LLM cannot overwrite canonical URL",()=>assert.equal(createVerifiedMedicalSourceLink({tool:"ncbi_pubmed",sourceIdentifier:"35147913",sourceTitle:"Maribavir: First Approval",sourceUrl:"https://example.com/fake"}),null));
await check("LINK-011 verified source list is generated from canonical record",()=>{const result=normalizeNcbiSummary(maribavirSearch,maribavirSummary),links=collectVerifiedMedicalSourceLinks({ok:true,tool:"ncbi_pubmed",result});assert.deepEqual(links[0],{tool:"ncbi_pubmed",source_identifier:"35147913",source_title:"Maribavir: First Approval",source_url:"https://pubmed.ncbi.nlm.nih.gov/35147913/",verified:true});});

const meld={is_on_dialysis:false,creatinine:1,bilirubin:1,inr:1};
await check("OMC-001 null score is not coerced to zero",()=>assert.equal(normalizeOpenMedCalcResponse({success:true,score:null},sanitizeOpenMedCalcRequest("meld",meld)).error.code,"OPENMEDCALC_MALFORMED_RESPONSE"));
await check("OMC-002 false score is not coerced to zero",()=>assert.equal(normalizeOpenMedCalcResponse({success:true,score:false},sanitizeOpenMedCalcRequest("meld",meld)).error.code,"OPENMEDCALC_MALFORMED_RESPONSE"));
await check("OMC-003 numeric result retains verified official source",()=>{const result=normalizeOpenMedCalcResponse({success:true,score:0},sanitizeOpenMedCalcRequest("meld",meld));assert.equal(result.result,0);assert.equal(result.source_url,"https://api.openmedcalc.org/docs");});
await check("RX-001 ambiguous RxCUI fails closed",()=>assert.equal(normalizeRxNormResult("drug",{idGroup:{rxnormId:["6809","123"]}},{properties:{rxcui:"6809",name:"Metformin"}}).error.code,"RXNORM_AMBIGUOUS_IDENTIFIER"));
await check("RX-002 canonical RxCUI and properties stay atomic",()=>{const result=normalizeRxNormResult("metformin",{idGroup:{rxnormId:["6809"]}},{properties:{rxcui:"6809",name:"Metformin",tty:"IN"}});assert.deepEqual([result.rxcui,result.canonical_name,result.source_url],["6809","Metformin","https://rxnav.nlm.nih.gov/REST/rxcui/6809/properties.json"]);});
await check("FDA-001 missing upstream label identifier is not fabricated",()=>assert.equal(normalizeOpenFdaResponse("drug_label","x",{meta:{results:{total:1}},results:[{openfda:{generic_name:["X"]}}]}).error.code,"OPENFDA_RECORD_IDENTIFIER_INVALID"));
await check("FDA-002 valid record source is bound to same identifier",()=>{const id="11111111-1111-4111-8111-111111111111",result=normalizeOpenFdaResponse("drug_label","x",{meta:{results:{total:1}},results:[{id,openfda:{generic_name:["X"]}}]});assert.equal(result.results[0].source_identifier,id);assert.equal(result.results[0].source_url,canonicalOpenFdaRecordUrl("drug_label",id));});
await check("FDA-003 zero total remains zero",()=>assert.equal(normalizeOpenFdaResponse("drug_label","x",{meta:{results:{total:0}},results:[]}).total_count,0));

await check("UI-001 response bridge carries only structured verified sources",()=>assert.match(bridge,/ami_verified_source_links:Array\.isArray/));
await check("UI-002 message body remains textContent-sanitized",()=>{assert.match(client,/body\.textContent=message\.text/);assert.doesNotMatch(client,/\.innerHTML\s*=/);});
await check("UI-003 verified links use DOM anchor and new-tab isolation",()=>{assert.match(client,/document\.createElement\("a"\)/);assert.match(client,/link\.target="_blank"/);assert.match(client,/link\.rel="noopener noreferrer"/);});
await check("UI-004 client rejects non-HTTPS structured link",()=>assert.match(client,/url\.protocol!=="https:"/));
await check("INDEX-001 server returns combined verified medical link contract",()=>{assert.match(worker,/function collectAmiVerifiedSourceLinks\(medicalToolState,medlinePlusState\)/);assert.match(worker,/ami_verified_source_links:collectAmiVerifiedSourceLinks\(medicalToolState,medlinePlusState\)/);});
await check("INDEX-002 sanitized final replaces medical raw history steps",()=>assert.match(worker,/medicalToolState\?\.route\?\.requested\)safeSteps=\[\{type:"model_output"/));
await check("INDEX-003 medical request blocks generic search fallback",()=>assert.match(worker,/medicalToolState\?\.route\?\.requested\?Object\.freeze/));
await check("INDEX-004 exact PMID provider input excludes prior model history",()=>assert.match(worker,/medicalToolState\?\.intent==="exact_pmid"[\s\S]{0,300}filter\(\(step\)=>step\?\.type==="user_input"\)\.slice\(-1\)/));

console.log(`AMI-MEDICAL-PROVENANCE-001: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
