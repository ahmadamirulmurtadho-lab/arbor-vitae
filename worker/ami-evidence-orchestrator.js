"use strict";

export const AMI_EVIDENCE_ORCHESTRATOR_VERSION="acms.ami-evidence-orchestrator.v1";
export const AMI_EVIDENCE_ORCHESTRATOR_WORK_PACKAGE="AMI-EVIDENCE-ORCHESTRATION-011";

const EXTERNAL_PROVIDERS=new Set(["medlineplus","ncbi_pubmed","openmedcalc","rxnorm","openfda","gemini_search"]);
const CASUAL_RE=/^\s*(?:halo|hai|hi|hello|pagi|siang|sore|malam|ass?alamu['’]?alaikum|dok(?:ter)?\s+ami|ami)\b[\s!.?]*$/i;
const MEDICAL_RE=/\b(kesehatan|medis|kedokteran|anatomi|fisiologi|patofisiologi|penyakit|gejala|diagnosis|terapi|tatalaksana|obat|dosis|infeksi|inflamasi|imunologi|hipertensi|tekanan\s+darah|diabetes|ginjal|renal|jantung|kardi|paru|respirasi|darah|hemat|anemia|demam|nyeri|gizi|nutrisi|etiologi|epidemiologi|prognosis|patogenesis|mekanisme|sindrom|kanker|tumor|farmakologi)\b|\b\w+(?:itis|osis|emia|oma|pathy|patia)\b/i;
const FRESHNESS_RE=/\b(terbaru|terkini|paling\s+baru|update|saat\s+ini|current|tahun\s+20\d{2}|202[5-9])\b/i;
const GUIDELINE_RE=/\b(guideline|pedoman|rekomendasi|konsensus|consensus)\b/i;
const RESEARCH_EXPLICIT_RE=/\b(pubmed|jurnal|paper|penelitian|riset|literatur\s+ilmiah|scientific\s+literature|evidence|meta[- ]?analysis|systematic\s+review|randomi[sz]ed|rct)\b/i;
const RESEARCH_DEPTH_RE=/\b(mekanisme|patofisiologi|patogenesis|efektivitas|efikasi|prognosis|hubungan|asosiasi|faktor\s+risiko|komplikasi|outcome|terapi|tatalaksana|intervensi)\b/i;
const CLASSIFICATION_RE=/\b(stage|grade|derajat|stadium|kelas|class|classification|klasifikasi|kategori|category|cut[- ]?off|ambang|threshold|rentang|range|score|skor|dosis|dose|regimen|kriteria|criteria|criterion)\b/i;
const CALCULATOR_NAME_RE=/\b(?:meld(?:[-\s]?na)?|wells(?:['’]s)?(?:\s+(?:score|skor|criteria|kriteria))?\s+(?:dvt|trombosis\s+vena\s+dalam))\b/i;
const CALCULATION_CUE_RE=/\b(?:hitung(?:kan)?|kalkulator|kalkulasi|calculate|score|skor|nilai)\b/i;
const DRUG_IDENTITY_RE=/\b(?:nama\s+generik|generiknya|nama\s+dagang|merek|brand|kandungan\s+obat|setara\s+dengan|rxnorm|rxnav|rxcui)\b/i;
const REGULATORY_RE=/\b(?:openfda|faers|fda\s+(?:label|data|laporan|informasi|adverse\s+event|510\s*\(?k\)?|510k))\b/i;

function cleanText(value,max=5000){return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim().slice(0,max);}
function localEvidence(knowledgeContext){
  return (Array.isArray(knowledgeContext?.evidence)?knowledgeContext.evidence:[]).filter((item)=>!EXTERNAL_PROVIDERS.has(String(item?.source_provider||"").toLowerCase()));
}
function evidenceText(items){return items.map((item)=>`${String(item?.title||"")} ${String(item?.claim||"")}`).join(" ");}
function hasClinicalNumber(text){return /(?:[<>≤≥]=?\s*)?\b\d+(?:[.,]\d+)?\b\s*(?:mmhg|mg\/dl|mmol\/l|mg|mcg|µg|ug|g|kg|ml|l|bpm|%|percent|persen)?/i.test(String(text||""));}

export function assessCanonicalEvidenceSufficiency({query="",knowledgeContext=null}={}){
  const text=cleanText(query);
  const local=localEvidence(knowledgeContext);
  const count=local.length;
  if(!text||CASUAL_RE.test(text)||String(knowledgeContext?.query_kind||"")==="casual")return Object.freeze({state:"CANONICAL_SUFFICIENT",reason:"casual_or_nonmedical",local_evidence_count:count});
  if(!count)return Object.freeze({state:"CANONICAL_NO_MATCH",reason:"no_local_evidence",local_evidence_count:0});
  if(FRESHNESS_RE.test(text))return Object.freeze({state:"CANONICAL_PARTIAL",reason:"fresh_verification_requested",local_evidence_count:count});
  if(GUIDELINE_RE.test(text)){
    const hasGuideline=local.some((item)=>/guideline|official_regulation|reference|consensus/i.test(String(item?.source_type||""))||/guideline|pedoman|konsensus|consensus/i.test(`${String(item?.title||"")} ${String(item?.claim||"")}`));
    if(!hasGuideline)return Object.freeze({state:"CANONICAL_PARTIAL",reason:"guideline_claim_without_local_guideline_evidence",local_evidence_count:count});
  }
  if(CLASSIFICATION_RE.test(text)&&!hasClinicalNumber(evidenceText(local)))return Object.freeze({state:"CANONICAL_PARTIAL",reason:"numeric_or_classification_claim_not_supported_locally",local_evidence_count:count});
  if(knowledgeContext?.local_result_relevant===false&&count<2)return Object.freeze({state:"CANONICAL_PARTIAL",reason:"weak_local_relevance",local_evidence_count:count});
  return Object.freeze({state:"CANONICAL_SUFFICIENT",reason:"local_evidence_supports_stable_claim",local_evidence_count:count});
}

export function planAmiEvidenceOrchestration({query="",knowledgeContext=null,explicitRoute=null,acceptedOffer=null}={}){
  const text=cleanText(query);
  const suff=assessCanonicalEvidenceSufficiency({query:text,knowledgeContext});
  const base={
    orchestrator_version:AMI_EVIDENCE_ORCHESTRATOR_VERSION,
    work_package:AMI_EVIDENCE_ORCHESTRATOR_WORK_PACKAGE,
    canonical_sufficiency:suff.state,
    canonical_reason:suff.reason,
    local_evidence_count:suff.local_evidence_count,
    external_call_budget:1,
    decision:"CANONICAL_ONLY",
    tool:null,
    reason:"canonical_sufficient",
    offer_text:"",
    route_override:null,
    tool_query:text
  };
  if(acceptedOffer?.tool==="ncbi_pubmed"&&String(acceptedOffer?.topic||"").trim()){
    const route=Object.freeze({intent:"literature_search",tool:"ncbi_pubmed",requested:true,reason:"accepted_pubmed_offer"});
    return Object.freeze({...base,decision:"TOOL_REQUIRED",tool:"ncbi_pubmed",reason:"accepted_pubmed_offer",route_override:route,tool_query:String(acceptedOffer.topic).slice(0,1200)});
  }
  if(acceptedOffer?.tool==="openmedcalc"&&String(acceptedOffer?.topic||"").trim()){
    const route=Object.freeze({intent:"clinical_calculation",tool:"openmedcalc",requested:true,reason:"accepted_openmedcalc_offer"});
    return Object.freeze({...base,decision:"TOOL_REQUIRED",tool:"openmedcalc",reason:"accepted_openmedcalc_offer",route_override:route,tool_query:String(acceptedOffer.topic).slice(0,1200)});
  }
  if(!text||CASUAL_RE.test(text))return Object.freeze({...base,decision:"CANONICAL_ONLY",reason:"casual_or_empty"});

  if(explicitRoute?.requested){
    return Object.freeze({...base,decision:"TOOL_REQUIRED",tool:explicitRoute.tool||null,reason:String(explicitRoute.reason||"explicit_tool_request"),route_override:explicitRoute});
  }

  if(RESEARCH_EXPLICIT_RE.test(text)){
    const route=Object.freeze({intent:"literature_search",tool:"ncbi_pubmed",requested:true,reason:"adaptive_research_enrichment"});
    return Object.freeze({...base,decision:"AUTO_ENRICH",tool:"ncbi_pubmed",reason:"research_evidence_requested",route_override:route});
  }

  if((FRESHNESS_RE.test(text)||GUIDELINE_RE.test(text))&&suff.state!=="CANONICAL_SUFFICIENT"&&MEDICAL_RE.test(text)){
    return Object.freeze({...base,decision:"AUTO_ENRICH",tool:"current_search",reason:"current_guideline_or_freshness_required"});
  }

  if(DRUG_IDENTITY_RE.test(text)){
    const route=Object.freeze({intent:"drug_normalization",tool:"rxnorm",requested:true,reason:"drug_identity_material_to_answer"});
    return Object.freeze({...base,decision:"AUTO_ENRICH",tool:"rxnorm",reason:"drug_identity_requires_normalization",route_override:route});
  }

  if(REGULATORY_RE.test(text)){
    return Object.freeze({...base,decision:"TOOL_REQUIRED",tool:"openfda",reason:"explicit_regulatory_data_request"});
  }

  if(CALCULATOR_NAME_RE.test(text)&&!CALCULATION_CUE_RE.test(text)){
    return Object.freeze({...base,decision:"OFFER_ENRICHMENT",tool:"openmedcalc",reason:"supported_calculator_relevant_but_not_requested",offer_text:"Kalau kamu mau, saya juga bisa menghitung skor ini dengan OpenMedCalc. Sebutkan atau lengkapi parameter yang diperlukan."});
  }

  if(suff.state==="CANONICAL_NO_MATCH"){
    return Object.freeze({...base,decision:"AUTO_ENRICH",tool:"medlineplus",reason:"canonical_gap_patient_education_enrichment"});
  }

  if(suff.state==="CANONICAL_PARTIAL"&&CLASSIFICATION_RE.test(text)){
    return Object.freeze({...base,decision:"AUTO_ENRICH",tool:"medlineplus",reason:"canonical_partial_claim_support_gap"});
  }

  if(suff.state==="CANONICAL_SUFFICIENT"&&RESEARCH_DEPTH_RE.test(text)&&MEDICAL_RE.test(text)){
    return Object.freeze({...base,decision:"OFFER_ENRICHMENT",tool:"ncbi_pubmed",reason:"canonical_sufficient_research_can_add_depth",offer_text:"Untuk konsep dasarnya, sumber canonical Ami sudah cukup. Kalau kamu mau, saya bisa lanjut mencarikan artikel PubMed yang relevan untuk memperkuat bagian ini."});
  }

  return Object.freeze(base);
}

export function shouldCallMedlinePlusForPlan(plan){
  return Boolean(plan&&plan.decision==="AUTO_ENRICH"&&plan.tool==="medlineplus");
}

export function orchestrationOfferText(plan){
  if(!plan||plan.decision!=="OFFER_ENRICHMENT")return "";
  return cleanText(plan.offer_text,600);
}
