import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {planAmiEvidenceOrchestration,assessCanonicalEvidenceSufficiency,orchestrationOfferText,AMI_EVIDENCE_ORCHESTRATOR_VERSION} from '../worker/ami-evidence-orchestrator.js';
import {classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute} from '../worker/ami-medical-tool-router.js';
import {extractRxNormDrugQuery} from '../worker/ami-rxnav.js';

let pass=0;
function ok(condition,label){assert.ok(condition,label);pass++;console.log(`PASS ${pass}: ${label}`);}
function localKnowledge(claim='Fisiologi normal menjelaskan mekanisme regulasi tekanan darah.',extra={}){
  return {source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:true,evidence:[{source_id:'LOCAL:1',source_provider:'owner_library',source_type:extra.source_type||'textbook',title:extra.title||'Canonical source',claim,public_citation:'Rujukan Ami'}]};
}

{
  const k=localKnowledge('Fisiologi demam melibatkan set point hipotalamus dan mediator inflamasi.');
  const s=assessCanonicalEvidenceSufficiency({query:'jelaskan fisiologi demam',knowledgeContext:k});
  ok(s.state==='CANONICAL_SUFFICIENT','stable canonical evidence is sufficient');
  const p=planAmiEvidenceOrchestration({query:'apa itu demam',knowledgeContext:k,explicitRoute:classifyAmiMedicalToolIntent('apa itu demam')});
  ok(p.decision==='CANONICAL_ONLY'&&p.tool===null,'stable disease concept does not call an external API when canonical is enough');
}

{
  const k={source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'no_match',local_result_relevant:false,evidence:[]};
  const p=planAmiEvidenceOrchestration({query:'apa itu hipertensi',knowledgeContext:k,explicitRoute:classifyAmiMedicalToolIntent('apa itu hipertensi')});
  ok(p.decision==='AUTO_ENRICH'&&p.tool==='medlineplus','canonical gap allows MedlinePlus gap fill');
}

{
  const k=localKnowledge('Hipertensi adalah peningkatan tekanan darah yang menetap.');
  const p=planAmiEvidenceOrchestration({query:'rentang hipertensi stage 2',knowledgeContext:k,explicitRoute:classifyAmiMedicalToolIntent('rentang hipertensi stage 2')});
  ok(p.canonical_sufficiency==='CANONICAL_PARTIAL'&&p.tool==='medlineplus','classification question without local numeric support requests external gap fill');
}

{
  const k=localKnowledge('ADE dapat dijelaskan melalui antibodi non-netralisasi dan Fc receptor.');
  const p=planAmiEvidenceOrchestration({query:'jelaskan mekanisme ADE pada dengue',knowledgeContext:k,explicitRoute:classifyAmiMedicalToolIntent('jelaskan mekanisme ADE pada dengue')});
  ok(p.decision==='OFFER_ENRICHMENT'&&p.tool==='ncbi_pubmed','canonical mechanism answer can offer PubMed without calling it');
  ok(/PubMed/i.test(orchestrationOfferText(p)),'PubMed offer is capability-aware and explicit');
}

{
  const q='carikan penelitian terbaru tentang ADE dengue';
  const route=classifyAmiMedicalToolIntent(q);
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:localKnowledge(),explicitRoute:route});
  ok(p.decision==='TOOL_REQUIRED'&&p.tool==='ncbi_pubmed','explicit research request routes to PubMed');
}

{
  const q='Wells DVT relevan pada kasus ini?';
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:localKnowledge(),explicitRoute:classifyAmiMedicalToolIntent(q)});
  ok(p.decision==='OFFER_ENRICHMENT'&&p.tool==='openmedcalc','supported calculator can be offered when relevant but not requested');
}

{
  const q='hitung Wells score DVT';
  const route=classifyAmiMedicalToolIntent(q);
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:localKnowledge(),explicitRoute:route});
  ok(p.decision==='TOOL_REQUIRED'&&p.tool==='openmedcalc','explicit supported calculation remains tool-required');
}

{
  const q='apa nama generik Panadol';
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:localKnowledge(),explicitRoute:classifyAmiMedicalToolIntent(q)});
  ok(p.decision==='AUTO_ENRICH'&&p.tool==='rxnorm'&&p.route_override?.tool==='rxnorm','drug identity ambiguity can auto-enrich through RxNorm');
  const extracted=extractRxNormDrugQuery(q);
  ok(extracted.ok&&/panadol/i.test(extracted.query)&&!/generik/i.test(extracted.query),'RxNorm adaptive query strips identity cue and preserves drug name');
}

{
  const q='lihat data FAERS untuk obat ini';
  const route=classifyAmiMedicalToolIntent(q);
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:localKnowledge(),explicitRoute:route});
  ok(p.decision==='TOOL_REQUIRED'&&p.tool==='openfda','regulatory request keeps openFDA high-threshold explicit routing');
}

{
  const q='pedoman terbaru hipertensi';
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:localKnowledge(),explicitRoute:classifyAmiMedicalToolIntent(q)});
  ok(p.decision==='AUTO_ENRICH'&&p.tool==='current_search','fresh guideline gap routes to current search rather than stale model knowledge');
}

{
  const k=localKnowledge('Pedoman hipertensi menjelaskan klasifikasi dan prinsip terapi.',{source_type:'guideline',title:'Guideline hipertensi'});
  const q='pedoman hipertensi';
  const p=planAmiEvidenceOrchestration({query:q,knowledgeContext:k,explicitRoute:classifyAmiMedicalToolIntent(q)});
  ok(p.decision==='CANONICAL_ONLY','local guideline evidence prevents unnecessary current-search call when freshness was not requested');
}

{
  const p=planAmiEvidenceOrchestration({query:'halo Ami',knowledgeContext:{query_kind:'casual',evidence:[]},explicitRoute:classifyAmiMedicalToolIntent('halo Ami')});
  ok(p.decision==='CANONICAL_ONLY'&&p.external_call_budget===1,'casual chat makes zero enrichment decision and keeps one-call ceiling');
}

{
  const accepted=planAmiEvidenceOrchestration({query:'iya',knowledgeContext:localKnowledge(),explicitRoute:classifyAmiMedicalToolIntent('iya'),acceptedOffer:{tool:'ncbi_pubmed',topic:'jelaskan mekanisme ADE dengue'}});
  ok(accepted.decision==='TOOL_REQUIRED'&&accepted.tool==='ncbi_pubmed'&&/ADE dengue/i.test(accepted.tool_query),'accepted PubMed offer becomes a real tool call using prior topic');
}

{
  const responses=[
    new Response(JSON.stringify({idGroup:{rxnormId:['161']}}),{status:200,headers:{'content-type':'application/json'}}),
    new Response(JSON.stringify({properties:{rxcui:'161',name:'Acetaminophen 500 MG Oral Tablet',synonym:'',tty:'SCD'}}),{status:200,headers:{'content-type':'application/json'}})
  ];
  const fetchFn=async()=>responses.shift();
  const state=await executeAmiMedicalToolRoute({query:'apa nama generik Panadol',routeOverride:{intent:'drug_normalization',tool:'rxnorm',requested:true,reason:'drug_identity_material_to_answer'},fetchFn,timeoutMs:100});
  ok(state.called===true&&state.tool==='rxnorm'&&state.result?.rxcui==='161','medical router executes safe orchestrator route override');
}

{
  const index=await fs.readFile(new URL('../worker/index.js',import.meta.url),'utf8');
  ok(index.includes('shouldCallMedlinePlusForPlan(orchestrationPlan)'),'MedlinePlus policy is gated by orchestration plan');
  ok(index.includes('orchestrationOfferText(amiEvidencePlan)'),'provider response supports deterministic optional enrichment offer');
  ok(index.includes('externalAlreadyUsed'),'offer is suppressed when an external enrichment already ran');
  ok(index.includes('evidence_orchestration_decision'),'provenance records orchestration decision');
  ok(index.includes('evidence_orchestrator_version:AMI_EVIDENCE_ORCHESTRATOR_VERSION'),'runtime provenance exposes the deterministic orchestrator version');
}

ok(AMI_EVIDENCE_ORCHESTRATOR_VERSION==='acms.ami-evidence-orchestrator.v1','orchestrator version is deterministic');
console.log(`\nAMI-EVIDENCE-ORCHESTRATION-011: ${pass}/${pass} PASS`);
