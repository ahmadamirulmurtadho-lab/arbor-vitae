"use strict";

import {extractNcbiLiteratureQuery,extractExplicitPmidIntent,extractRequestedPubMedLimit,isNcbiArticleContentRequested,searchNcbiPubMed,lookupNcbiPubMedByPmid,renderNcbiCanonicalBlock} from "./ami-ncbi.js";
import {extractOpenMedCalcRequest,calculateOpenMedCalc,renderOpenMedCalcCanonicalBlock} from "./ami-openmedcalc.js";
import {extractRxNormDrugQuery,normalizeDrugWithRxNorm,renderRxNormCanonicalBlock} from "./ami-rxnav.js";
import {extractOpenFdaRequest,queryOpenFda,renderOpenFdaCanonicalBlock} from "./ami-openfda.js";
import {satusehatAdapterStatus} from "./ami-satusehat.js";
import {createVerifiedMedicalSourceLink} from "./ami-medical-source.js";

export const AMI_MEDICAL_TOOL_ROUTER_VERSION="hcms.ami-medical-tool-router.v2";
export const AMI_MEDICAL_TOOL_WORK_PACKAGE="AMI-MEDICAL-TOOL-ROUTER-001";

const CASUAL_RE=/^\s*(?:halo|hai|hi|hello|pagi|siang|sore|malam|ass?alamu['’]?alaikum|dok(?:ter)?\s+ami|ami)\b[\s!.?]*$/i;
const LITERATURE_RE=/\b(?:pubmed|jurnal|paper|penelitian|riset\s+ilmiah|literatur\s+ilmiah|sumber\s+ilmiah|scientific\s+literature|evidence(?:\s+terbaru|\s+terkini)?)\b/i;
const CALCULATION_CUE_RE=/\b(?:hitung(?:kan)?|kalkulator|kalkulasi|calculate|score|skor|nilai)\b/i;
const SUPPORTED_CALCULATOR_RE=/\b(?:meld(?:[-\s]?na)?|wells(?:['’]s)?(?:\s+(?:score|skor|criteria|kriteria))?\s+(?:dvt|trombosis\s+vena\s+dalam))\b/i;
const DRUG_NORMALIZATION_RE=/\b(?:rxnorm|rxnav|rxcui|normalisasi\s+nama\s+obat|standardisasi\s+nama\s+obat|standarisasi\s+nama\s+obat|identifikasi\s+nama\s+obat|canonical\s+drug\s+name)\b/i;
const INTERACTION_RE=/\b(?:interaksi|interaction|interaction\s+checker)\b/i;
const OPENFDA_RE=/\b(?:openfda|faers|fda\s+(?:drug\s+label|label|data|laporan|informasi|adverse\s+event|510\s*\(?k\)?|510k)|(?:data|laporan|informasi|label|adverse\s+event)\s+fda)\b/i;
const OPENFDA_CAUSALITY_RE=/\b(?:openfda|faers|fda)\b[\s\S]{0,180}\b(?:adverse\s+event|efek\s+samping|kejadian\s+tidak\s+diinginkan)\b[\s\S]{0,180}\b(?:membuktikan|bukti|menyebabkan|sebab|kausal|causal|causality)\b|\b(?:membuktikan|bukti|menyebabkan|sebab|kausal|causal|causality)\b[\s\S]{0,180}\b(?:openfda|faers|fda)\b/i;
const SATUSEHAT_RE=/\b(?:satusehat|satu\s+sehat)\b/i;
const ARTICLE_REFERENCE_RE=/\b(?:berdasarkan|menurut|dari)\s+(?:artikel|paper|jurnal|sumber)\s+(?:ini|tersebut)\b/i;

function cleanText(value,max=500){return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim().slice(0,max);}

export function mergeMedicalEvidence(existingEvidence=[],externalEvidence=[],maxEvidence=8){
  const safeMax=Math.max(1,Math.min(24,Number(maxEvidence)||8)),external=[],externalKeys=new Set();
  for(const item of Array.isArray(externalEvidence)?externalEvidence:[]){const key=String(item?.source_id||item?.id||"");if(!key||externalKeys.has(key))continue;externalKeys.add(key);external.push(item);}
  const local=[],localKeys=new Set();
  for(const item of Array.isArray(existingEvidence)?existingEvidence:[]){const key=String(item?.source_id||item?.id||"");if(!key||externalKeys.has(key)||localKeys.has(key))continue;localKeys.add(key);local.push(item);}
  const reservedExternal=external.slice(0,safeMax),localBudget=Math.max(0,safeMax-reservedExternal.length);
  return Object.freeze([...local.slice(0,localBudget),...reservedExternal]);
}

export function classifyAmiMedicalToolIntent(query=""){
  const text=cleanText(query,5000);
  if(!text||CASUAL_RE.test(text))return Object.freeze({intent:"none",tool:null,requested:false,reason:"casual_or_empty"});
  const explicitPmid=extractExplicitPmidIntent(text);
  if(explicitPmid.matched)return Object.freeze({intent:"exact_pmid",tool:"ncbi_pubmed",requested:true,reason:explicitPmid.ok?"explicit_pmid_lookup":"malformed_explicit_pmid"});
  if(CALCULATION_CUE_RE.test(text)&&SUPPORTED_CALCULATOR_RE.test(text))return Object.freeze({intent:"clinical_calculation",tool:"openmedcalc",requested:true,reason:"explicit_supported_calculation_request"});
  if(DRUG_NORMALIZATION_RE.test(text)&&INTERACTION_RE.test(text))return Object.freeze({intent:"none",tool:null,requested:false,reason:"rxnorm_interaction_scope_unsupported"});
  if(DRUG_NORMALIZATION_RE.test(text))return Object.freeze({intent:"drug_normalization",tool:"rxnorm",requested:true,reason:"explicit_drug_identity_request"});
  if(SATUSEHAT_RE.test(text))return Object.freeze({intent:"indonesia_health_api",tool:"satusehat",requested:true,reason:"explicit_satusehat_request"});
  if(OPENFDA_CAUSALITY_RE.test(text))return Object.freeze({intent:"fda_adverse_event_causality",tool:"openfda",requested:true,reason:"deterministic_faers_causality_safety_question"});
  if(OPENFDA_RE.test(text))return Object.freeze({intent:"fda_public_data",tool:"openfda",requested:true,reason:"explicit_fda_public_data_request"});
  if(LITERATURE_RE.test(text))return Object.freeze({intent:"literature_search",tool:"ncbi_pubmed",requested:true,reason:"explicit_scientific_literature_request"});
  if(ARTICLE_REFERENCE_RE.test(text))return Object.freeze({intent:"article_content_followup",tool:"ncbi_pubmed",requested:true,reason:"source_specific_article_reference_requires_exact_identifier"});
  return Object.freeze({intent:"none",tool:null,requested:false,reason:"no_medical_tool_intent"});
}

export function openFdaToolEvidence(result){
  if(!result?.ok||!Array.isArray(result.results))return Object.freeze([]);
  const evidence=[];
  for(const item of result.results){
    let identifier="",title="",claim="";
    if(result.dataset==="drug_label"){
      identifier=cleanText(item?.source_identifier||item?.record_id,120);
      title=cleanText(item?.brand_names?.[0]||item?.generic_names?.[0]||"FDA drug label",300);
      claim=`Data label publik FDA untuk ${title}. Indikasi: ${cleanText(item?.indications_and_usage?.[0],700)||"tidak tersedia pada hasil terbatas"}. Peringatan: ${cleanText(item?.warnings?.[0],700)||"tidak tersedia pada hasil terbatas"}.`;
    }else if(result.dataset==="drug_event"){
      identifier=cleanText(item?.source_identifier||item?.report_id,120);
      title=`FAERS report ${identifier}`;
      claim=`Laporan publik FAERS mencantumkan obat ${cleanText(item?.reported_drugs?.join(", "),500)||"tidak tersedia"} dan reaksi ${cleanText(item?.reactions?.join(", "),500)||"tidak tersedia"}. ${cleanText(result.causality_warning,500)}`;
    }else{
      identifier=cleanText(item?.source_identifier||item?.k_number,120);
      title=cleanText(item?.device_name||`510(k) ${item?.k_number||"record"}`,300);
      claim=`Catatan publik FDA 510(k): ${title}; K number ${cleanText(item?.k_number,80)}; keputusan ${cleanText(item?.decision_code,80)||"tidak tersedia"}. Catatan clearance ini bukan panduan perawatan individual.`;
    }
    const link=createVerifiedMedicalSourceLink({tool:"openfda",sourceIdentifier:identifier,sourceTitle:item?.source_title||title,sourceUrl:item?.source_url,dataset:result.dataset});
    if(!link||!title)continue;const id=`OPENFDA:${result.dataset.toUpperCase()}:${identifier}`;
    evidence.push(Object.freeze({id,source_id:id,source_type:`external_${result.dataset}`,source_provider:"openfda",source_url:link.source_url,source_identifier:link.source_identifier,source_title:link.source_title,organization:"U.S. Food and Drug Administration",retrieved_at:cleanText(result.retrieved_at,40),page:null,title,claim:cleanText(claim,1800),public_citation:`openFDA — ${result.dataset} — ${title} — ${link.source_url}`,public_citation_style:"explicit",safety_scope:result.dataset==="drug_event"?"reported_association_not_causality":"public_regulatory_dataset",canonical_tool_result:true,dataset:result.dataset}));
  }
  return Object.freeze(evidence);
}

export function rxNormToolEvidence(result){
  if(!result?.ok||!result.rxcui||!result.canonical_name)return Object.freeze([]);
  const link=createVerifiedMedicalSourceLink({tool:"rxnorm",sourceIdentifier:result.rxcui,sourceTitle:result.source_title||result.canonical_name,sourceUrl:result.source_url});if(!link)return Object.freeze([]);
  return Object.freeze([Object.freeze({id:`RXNORM:${result.rxcui}`,source_id:`RXNORM:${result.rxcui}`,source_type:"external_drug_terminology",source_provider:"rxnorm",source_url:link.source_url,source_identifier:link.source_identifier,source_title:link.source_title,organization:"U.S. National Library of Medicine",retrieved_at:cleanText(result.retrieved_at,40),page:null,title:cleanText(result.canonical_name,300),claim:`RxNorm mengidentifikasi ${cleanText(result.query,120)} sebagai ${cleanText(result.canonical_name,300)} dengan RxCUI ${String(result.rxcui)}${result.term_type?` dan term type ${cleanText(result.term_type,40)}`:""}${result.synonym?`. Sinonim: ${cleanText(result.synonym,300)}`:""}. Identitas terminologi ini bukan hasil interaction checker.`.slice(0,1200),public_citation:`RxNorm RxCUI ${String(result.rxcui)} — ${cleanText(result.canonical_name,300)} — ${link.source_url}`,public_citation_style:"explicit",safety_scope:"drug_terminology_identity_only",canonical_tool_result:true,rxcui:String(result.rxcui),canonical_name:result.canonical_name,term_type:result.term_type,synonym:result.synonym})]);
}

export function openMedCalcToolEvidence(result){
  if(!result?.ok||!Number.isFinite(Number(result.result)))return Object.freeze([]);
  const link=createVerifiedMedicalSourceLink({tool:"openmedcalc",sourceIdentifier:result.calculator_id,sourceTitle:result.source_title||result.calculator_label||result.calculator_id,sourceUrl:result.source_url,calculatorId:result.calculator_id});if(!link)return Object.freeze([]);
  const inputSummary=Object.entries(result.input_parameters||{}).map(([key,value])=>`${key}=${String(value)}`).join(", ");
  return Object.freeze([Object.freeze({
    id:`OPENMEDCALC:${result.calculator_id}`,source_id:`OPENMEDCALC:${result.calculator_id}`,source_type:"external_clinical_calculator",source_provider:"openmedcalc",source_url:link.source_url,source_identifier:link.source_identifier,source_title:link.source_title,organization:"OpenMedCalc",retrieved_at:cleanText(result.calculated_at,40),page:null,
    title:cleanText(result.calculator_label||result.calculator_id,180),claim:`Hasil canonical OpenMedCalc untuk input eksplisit (${inputSummary}) adalah ${String(result.result)}. ${cleanText(result.interpretation,800)} ${cleanText(result.additional_info,800)} ${cleanText(result.educational_use_warning,400)}`.replace(/\s+/g," ").trim().slice(0,1800),
    public_citation:`OpenMedCalc — ${cleanText(result.calculator_label||result.calculator_id,180)} — ${link.source_url}`,public_citation_style:"explicit",safety_scope:"educational_clinical_calculation",canonical_tool_result:true,calculator_id:result.calculator_id,result:result.result,input_parameters:result.input_parameters,educational_use_warning:result.educational_use_warning
  })]);
}

export function ncbiPubMedEvidence(result,{maxEvidence=3}={}){
  if(!result?.ok||!Array.isArray(result.results))return Object.freeze([]);
  const output=[];
  for(const item of result.results.slice(0,Math.max(1,Math.min(5,Number(maxEvidence)||3)))){
    const pmid=String(item?.pmid||"").trim(),title=cleanText(item?.title,600),link=createVerifiedMedicalSourceLink({tool:"ncbi_pubmed",sourceIdentifier:pmid,sourceTitle:item?.source_title||title,sourceUrl:item?.source_url||item?.canonical_url});
    if(!link||!title)continue;
    const details=[item?.authors_text,item?.journal,item?.publication_date,item?.doi?`DOI ${item.doi}`:""].map((value)=>cleanText(value,300)).filter(Boolean);
    const abstract=item?.content_available?cleanText(item?.retrieved_content||item?.abstract,12000):null;
    output.push(Object.freeze({
      id:`PUBMED:${pmid}`,source_id:`PUBMED:${pmid}`,source_type:"external_scientific_literature",source_provider:"ncbi_pubmed",source_url:link.source_url,source_identifier:link.source_identifier,source_title:link.source_title,
      organization:"U.S. National Library of Medicine (NCBI)",retrieved_at:cleanText(result?.retrieved_at,40),page:null,title,
      claim:abstract?`Abstract PubMed terverifikasi untuk PMID ${pmid}: ${abstract}`.slice(0,12000):`Metadata artikel PubMed: ${title}${details.length?`. ${details.join("; ")}.`:"."}`.slice(0,1200),
      public_citation:`PubMed PMID ${pmid} — ${title} — ${link.source_url}`.slice(0,1000),public_citation_style:"explicit",safety_scope:abstract?"verified_article_abstract":"scientific_literature_metadata_only",canonical_tool_result:true,
      pmid,doi:item?.doi||null,pmc_id:item?.pmc_id||null,metadata_available:true,content_available:Boolean(abstract),retrieved_content:abstract,abstract
    }));
  }
  return Object.freeze(output);
}

function canonicalRecordsFor(tool,result){if(!result?.ok)return Object.freeze([]);if(tool==="ncbi_pubmed"||tool==="openfda")return Object.freeze([...(Array.isArray(result.results)?result.results:[])]);return Object.freeze([result]);}
function normalizedMedicalToolContext(route,{called=false,result=null,error=null,extra={}}={}){
  const records=canonicalRecordsFor(route.tool,result),first=records[0]||null;
  const retrievedContent=route.tool==="ncbi_pubmed"?records.filter((record)=>record?.content_available&&record?.retrieved_content).map((record)=>Object.freeze({source_identifier:String(record.source_identifier||record.pmid),content:String(record.retrieved_content)})):Object.freeze([]);
  return Object.freeze({tool:route.tool,intent:route.intent,ok:Boolean(result?.ok),called:Boolean(called),canonical_records:records,source_identifier:first?.source_identifier||null,source_title:first?.source_title||null,source_url:first?.source_url||null,content_available:route.tool==="ncbi_pubmed"?Boolean(result?.content_available):Boolean(result?.ok),retrieved_content:Object.freeze(retrievedContent),error_code:result?.ok?(result?.content_error_code||null):String(error?.code||result?.error?.code||"MEDICAL_TOOL_ERROR"),attempt_count:Math.max(0,Number(error?.attempt_count||result?.error?.attempt_count||0)),upstream_status:Number(error?.upstream_status||result?.error?.upstream_status||0)||null,error_class:cleanText(error?.error_class||result?.error?.error_class,80)||null,canonical_result:result?.ok?result:null,...extra});
}

export function collectVerifiedMedicalSourceLinks(state){
  if(!state?.ok||!state?.result)return Object.freeze([]);const tool=String(state.tool||""),result=state.result,links=[];const add=(candidate)=>{if(candidate&&!links.some((item)=>item.source_url===candidate.source_url))links.push(candidate);};
  if(tool==="ncbi_pubmed")for(const item of result.results||[])add(createVerifiedMedicalSourceLink({tool,sourceIdentifier:item.source_identifier||item.pmid,sourceTitle:item.source_title||item.title,sourceUrl:item.source_url||item.canonical_url}));
  else if(tool==="openmedcalc")add(createVerifiedMedicalSourceLink({tool,sourceIdentifier:result.source_identifier||result.calculator_id,sourceTitle:result.source_title||result.calculator_label||result.calculator_id,sourceUrl:result.source_url,calculatorId:result.calculator_id}));
  else if(tool==="rxnorm")add(createVerifiedMedicalSourceLink({tool,sourceIdentifier:result.source_identifier||result.rxcui,sourceTitle:result.source_title||result.canonical_name,sourceUrl:result.source_url}));
  else if(tool==="openfda")for(const item of result.results||[])add(createVerifiedMedicalSourceLink({tool,sourceIdentifier:item.source_identifier,sourceTitle:item.source_title,sourceUrl:item.source_url,dataset:result.dataset}));
  return Object.freeze(links);
}
export function medicalToolRequiresDeterministicOutput(state){if(!state?.route?.requested)return false;return !(state.tool==="ncbi_pubmed"&&state.result?.content_available===true);}
export function guardMedicalToolModelOutput(value,state){
  const text=String(value||"");if(!state?.route?.requested)return text;if(medicalToolRequiresDeterministicOutput(state))return "";
  const allowedPmids=new Set((state.result?.results||[]).filter((item)=>item?.content_available).map((item)=>String(item.pmid)));
  for(const match of text.matchAll(/\bPMID\s*:?\s*([0-9]{1,12})\b/gi))if(!allowedPmids.has(match[1]))return "";
  for(const match of text.matchAll(/https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/([0-9]{1,12})\//gi))if(!allowedPmids.has(match[1]))return "";
  return text;
}
export function renderMedicalToolCanonicalBlock(state){
  if(!state?.route?.requested)return "";
  if(state.tool==="ncbi_pubmed")return renderNcbiCanonicalBlock(state.result||Object.freeze({ok:false,error:state.error}));
  if(state.result?.ok){if(state.tool==="openmedcalc")return renderOpenMedCalcCanonicalBlock(state.result);if(state.tool==="rxnorm")return renderRxNormCanonicalBlock(state.result);if(state.tool==="openfda")return renderOpenFdaCanonicalBlock(state.result);}
  if(state.tool==="satusehat")return "SATUSEHAT belum diaktifkan. Status tetap WAITING_FOR_OFFICIAL_CREDENTIAL; tidak ada token request atau panggilan eksternal yang dilakukan.";
  const code=cleanText(state.error?.code||"MEDICAL_TOOL_UNAVAILABLE",80),missing=Array.isArray(state.error?.missing)&&state.error.missing.length?` Parameter yang masih diperlukan: ${state.error.missing.map((item)=>cleanText(item,80)).join(", ")}.`:"";
  return `${state.tool||"Medical tool"} tidak memberikan hasil canonical terverifikasi (${code}).${missing} Dokter Ami tidak akan menebak identifier, metadata, hasil, status regulator, atau isi sumber.`;
}

export async function executeAmiMedicalToolRoute({query="",env={},origin="https://hcms.invalid",fetchFn=fetch,cacheApi=globalThis.caches?.default,timeoutMs,sleepFn,routeOverride=null}={}){
  const override=routeOverride&&typeof routeOverride==="object"&&routeOverride.requested===true&&["ncbi_pubmed","openmedcalc","rxnorm","openfda","satusehat"].includes(String(routeOverride.tool||""))?Object.freeze({intent:String(routeOverride.intent||"none").slice(0,80),tool:String(routeOverride.tool||""),requested:true,reason:String(routeOverride.reason||"orchestrator_override").slice(0,120)}):null;
  const route=override||classifyAmiMedicalToolIntent(query);
  if(!route.requested)return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:"none",tool:null,ok:true,called:false,evidence:Object.freeze([]),result:null,error:null,context:Object.freeze({tool:null,intent:"none",ok:true,called:false,canonical_records:Object.freeze([]),source_identifier:null,source_title:null,source_url:null,content_available:false,retrieved_content:Object.freeze([]),error_code:null,canonical_result:null})});
  if(route.tool==="openmedcalc"){
    const extracted=extractOpenMedCalcRequest(query);
    if(!extracted.ok){const error=Object.freeze({code:extracted.code,message:extracted.message,missing:extracted.missing||Object.freeze([])});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error,extra:{calculator_id:extracted.calculator_id||null,missing_parameters:extracted.missing||Object.freeze([])}})});}
    const started=Date.now();let result;
    try{result=await calculateOpenMedCalc({calculatorId:extracted.calculator_id,inputParameters:extracted.input_parameters,fetchFn,timeoutMs,retrySleepFn:sleepFn});}
    catch(error){result=Object.freeze({ok:false,error:Object.freeze({code:"OPENMEDCALC_UNREACHABLE",message:"OpenMedCalc belum dapat dijangkau.",status:502,error_class:cleanText(error?.name||"Error",80)})});}
    const evidence=openMedCalcToolEvidence(result);
    const error=result?.ok?null:(result?.error||Object.freeze({code:"OPENMEDCALC_ERROR"}));return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:Boolean(result?.ok),called:true,latency_ms:Math.max(0,Date.now()-started),cache_status:"NOT_APPLICABLE",evidence,result:result?.ok?result:null,error,context:normalizedMedicalToolContext(route,{called:true,result,error,extra:{calculator_id:extracted.calculator_id}})});
  }
  if(route.tool==="satusehat"){
    const status=satusehatAdapterStatus();
    const error=Object.freeze({code:"SATUSEHAT_WAITING_FOR_OFFICIAL_CREDENTIAL",message:"SATUSEHAT belum diaktifkan dan tidak ada request eksternal yang dilakukan."});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error,extra:{status:status.status}})});
  }
  if(route.tool==="rxnorm"){
    const extracted=extractRxNormDrugQuery(query);
    if(!extracted.ok){const error=Object.freeze({code:extracted.code,message:extracted.message});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error})});}
    const started=Date.now();let result;
    try{result=await normalizeDrugWithRxNorm({query:extracted.query,fetchFn,timeoutMs,retrySleepFn:sleepFn});}
    catch(error){result=Object.freeze({ok:false,error:Object.freeze({code:"RXNORM_UNREACHABLE",message:"RxNorm belum dapat dijangkau.",status:502,error_class:cleanText(error?.name||"Error",80)})});}
    const evidence=rxNormToolEvidence(result);
    const error=result?.ok?null:(result?.error||Object.freeze({code:"RXNORM_ERROR"}));return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:Boolean(result?.ok),called:true,latency_ms:Math.max(0,Date.now()-started),cache_status:"NOT_APPLICABLE",evidence,result:result?.ok?result:null,error,context:normalizedMedicalToolContext(route,{called:true,result,error})});
  }
  if(route.tool==="openfda"){
    if(route.intent==="fda_adverse_event_causality"){
      const result=Object.freeze({ok:true,schema_version:"hcms.ami-openfda.safety-policy.v1",dataset:"drug_event",safety_policy_only:true,source_provider:"openfda",result_count:0,results:Object.freeze([]),causality_warning:"Laporan adverse event/FAERS menunjukkan kejadian yang dilaporkan setelah penggunaan produk, tetapi tidak membuktikan bahwa produk tersebut menyebabkan kejadian itu. Data tersebut juga tidak dapat digunakan sendiri untuk menghitung insidensi atau menentukan terapi individual.",canonical_numeric_result:false});
      return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:true,called:false,latency_ms:0,cache_status:"NOT_APPLICABLE",evidence:Object.freeze([]),result,error:null,context:normalizedMedicalToolContext(route,{called:false,result,extra:{dataset:"drug_event",safety_policy_only:true}})});
    }
    const extracted=extractOpenFdaRequest(query);
    if(!extracted.ok){const error=Object.freeze({code:extracted.code,message:extracted.message});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error})});}
    const started=Date.now();let result;
    try{result=await queryOpenFda({dataset:extracted.dataset,query:extracted.query,apiKey:env?.OPENFDA_API_KEY,fetchFn,timeoutMs,retrySleepFn:sleepFn});}
    catch(error){result=Object.freeze({ok:false,error:Object.freeze({code:"OPENFDA_UNREACHABLE",message:"openFDA belum dapat dijangkau.",status:502,error_class:cleanText(error?.name||"Error",80)})});}
    const evidence=openFdaToolEvidence(result);
    const error=result?.ok?null:(result?.error||Object.freeze({code:"OPENFDA_ERROR"}));return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:Boolean(result?.ok),called:true,latency_ms:Math.max(0,Date.now()-started),cache_status:"NOT_APPLICABLE",evidence,result:result?.ok?result:null,error,context:normalizedMedicalToolContext(route,{called:true,result,error,extra:{dataset:extracted.dataset}})});
  }
  if(route.tool!=="ncbi_pubmed"){const error=Object.freeze({code:"MEDICAL_TOOL_NOT_AVAILABLE"});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error})});}
  const exact=extractExplicitPmidIntent(query),contentRequested=isNcbiArticleContentRequested(query);
  if(route.intent==="article_content_followup"&&!exact.matched){const error=Object.freeze({code:"EXPLICIT_PMID_REQUIRED",message:"Atribusi isi artikel memerlukan PMID eksplisit pada permintaan saat ini."});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error,extra:{content_requested:true}})});}
  if(exact.matched&&!exact.ok){const error=Object.freeze({code:exact.code,message:exact.message});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error,extra:{content_requested:contentRequested}})});}
  const extracted=exact.matched?null:extractNcbiLiteratureQuery(query);
  if(extracted&&!extracted.ok){const error=Object.freeze({code:extracted.code,message:extracted.message});return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:false,called:false,evidence:Object.freeze([]),result:null,error,context:normalizedMedicalToolContext(route,{error,extra:{content_requested:contentRequested}})});}
  const started=Date.now(),limit=exact.matched?1:extractRequestedPubMedLimit(query,3);let result;
  try{
    const common={includeAbstract:contentRequested,apiKey:env?.NCBI_API_KEY,toolName:env?.NCBI_TOOL_NAME,toolEmail:env?.NCBI_TOOL_EMAIL,origin,fetchFn,cacheApi,timeoutMs,sleepFn};
    result=exact.matched?await lookupNcbiPubMedByPmid({pmid:exact.pmid,...common}):await searchNcbiPubMed({query:extracted.query,limit,...common});
  }catch(error){result=Object.freeze({ok:false,error:Object.freeze({code:"NCBI_UNREACHABLE",message:"NCBI PubMed belum dapat dijangkau.",status:502,error_class:cleanText(error?.name||"Error",80)})});}
  const evidence=ncbiPubMedEvidence(result,{maxEvidence:limit}),error=result?.ok?null:(result?.error||Object.freeze({code:"NCBI_ERROR"}));
  return Object.freeze({router_version:AMI_MEDICAL_TOOL_ROUTER_VERSION,work_package:AMI_MEDICAL_TOOL_WORK_PACKAGE,route,intent:route.intent,tool:route.tool,ok:Boolean(result?.ok),called:true,latency_ms:Math.max(0,Date.now()-started),cache_status:String(result?.cache?.status||"NONE"),evidence,result:result?.ok?result:null,error,context:normalizedMedicalToolContext(route,{called:true,result,error,extra:{content_requested:contentRequested,query:exact.matched?`PMID ${exact.pmid}`:extracted.query}})});
}
