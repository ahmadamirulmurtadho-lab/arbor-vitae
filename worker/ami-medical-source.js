"use strict";

const POSITIVE_NUMERIC_ID_RE=/^[1-9]\d{0,11}$/;
const OPENFDA_LABEL_ID_RE=/^[A-Za-z0-9][A-Za-z0-9._:-]{7,119}$/;
const OPENFDA_EVENT_ID_RE=/^[1-9]\d{3,29}$/;
const OPENFDA_510K_ID_RE=/^K\d{6,10}$/i;

const OPENFDA_DATASETS=Object.freeze({
  drug_label:Object.freeze({path:"/drug/label.json",field:"id",docs_url:"https://open.fda.gov/apis/drug/label/"}),
  drug_event:Object.freeze({path:"/drug/event.json",field:"safetyreportid",docs_url:"https://open.fda.gov/apis/drug/event/"}),
  device_510k:Object.freeze({path:"/device/510k.json",field:"k_number",docs_url:"https://open.fda.gov/apis/device/510k/"})
});
const OPENMEDCALC_SOURCE_URLS=Object.freeze({meld:"https://api.openmedcalc.org/docs",meld_na:"https://api.openmedcalc.org/docs",wells_dvt:"https://api.openmedcalc.org/docs"});

function cleanText(value,max=500){return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim().slice(0,max);}
function parseSafeHttpsUrl(value){try{const url=new URL(String(value||""));if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;return url;}catch{return null;}}

export function cleanPositiveNumericIdentifier(value){const id=String(value??"").trim();return POSITIVE_NUMERIC_ID_RE.test(id)?id:"";}
export function canonicalPubMedUrl(pmid){const id=cleanPositiveNumericIdentifier(pmid);return id?`https://pubmed.ncbi.nlm.nih.gov/${id}/`:null;}
export function canonicalRxNavUrl(rxcui){const id=cleanPositiveNumericIdentifier(rxcui);return id?`https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCUI&searchTerm=${id}`:null;}
export function canonicalRxNormRecordUrl(rxcui){const id=cleanPositiveNumericIdentifier(rxcui);return id?`https://rxnav.nlm.nih.gov/REST/rxcui/${id}/properties.json`:null;}
export function canonicalOpenMedCalcUrl(calculatorId){return OPENMEDCALC_SOURCE_URLS[String(calculatorId||"").trim().toLowerCase()]||null;}
export function canonicalOpenFdaDatasetUrl(dataset){return OPENFDA_DATASETS[String(dataset||"").trim()]?.docs_url||null;}
export function cleanOpenFdaIdentifier(dataset,value){const id=String(value??"").normalize("NFKC").trim();if(dataset==="drug_label")return OPENFDA_LABEL_ID_RE.test(id)?id:"";if(dataset==="drug_event")return OPENFDA_EVENT_ID_RE.test(id)?id:"";if(dataset==="device_510k")return OPENFDA_510K_ID_RE.test(id)?id.toUpperCase():"";return "";}
export function canonicalOpenFdaRecordUrl(dataset,value){const definition=OPENFDA_DATASETS[String(dataset||"").trim()],identifier=cleanOpenFdaIdentifier(dataset,value);if(!definition||!identifier)return null;const url=new URL(`https://api.fda.gov${definition.path}`);url.searchParams.set("search",`${definition.field}:\"${identifier}\"`);url.searchParams.set("limit","1");return url.toString();}

export function validateOfficialMedicalSourceUrl(value,{tool="",identifier="",dataset="",calculatorId=""}={}){
  const url=parseSafeHttpsUrl(value);if(!url)return null;const sourceTool=String(tool||"").trim().toLowerCase();let expected=null;
  if(sourceTool==="ncbi_pubmed")expected=canonicalPubMedUrl(identifier);
  else if(sourceTool==="rxnorm")expected=canonicalRxNormRecordUrl(identifier);
  else if(sourceTool==="openmedcalc")expected=canonicalOpenMedCalcUrl(calculatorId||identifier);
  else if(sourceTool==="openfda")expected=identifier?canonicalOpenFdaRecordUrl(dataset,identifier):canonicalOpenFdaDatasetUrl(dataset);
  else if(sourceTool==="medlineplus"){if(url.hostname!=="medlineplus.gov"||!url.pathname.startsWith("/")||url.search)return null;return url.toString();}
  else if(sourceTool==="satusehat"){const hosts=new Set(["api-satusehat.kemkes.go.id","api-satusehat-stg.dto.kemkes.go.id","satusehat.kemkes.go.id"]);if(!hosts.has(url.hostname)||url.searchParams.has("client_id")||url.searchParams.has("client_secret")||url.searchParams.has("token"))return null;return url.toString();}
  return expected&&url.toString()===expected?expected:null;
}

export function createVerifiedMedicalSourceLink({tool,sourceIdentifier,sourceTitle,sourceUrl,dataset=null,calculatorId=null}={}){const source_url=validateOfficialMedicalSourceUrl(sourceUrl,{tool,identifier:sourceIdentifier,dataset,calculatorId});if(!source_url)return null;const source_identifier=cleanText(sourceIdentifier,160),source_title=cleanText(sourceTitle,500);if(!source_identifier||!source_title)return null;return Object.freeze({tool:cleanText(tool,40),source_identifier,source_title,source_url,verified:true});}

export const AMI_MEDICAL_SOURCE_POLICY=Object.freeze({version:"hcms.ami-medical-source-policy.v1",https_only:true,arbitrary_domains_allowed:false,javascript_urls_allowed:false,data_urls_allowed:false,official_hosts:Object.freeze(["pubmed.ncbi.nlm.nih.gov","eutils.ncbi.nlm.nih.gov","pmc.ncbi.nlm.nih.gov","mor.nlm.nih.gov","rxnav.nlm.nih.gov","api.fda.gov","open.fda.gov","api.openmedcalc.org","openmedcalc.org","medlineplus.gov","api-satusehat.kemkes.go.id","api-satusehat-stg.dto.kemkes.go.id","satusehat.kemkes.go.id"])});
