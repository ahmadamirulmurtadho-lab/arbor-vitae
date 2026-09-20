import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import vm from 'node:vm';
import {extractMedlinePlusConcept} from '../worker/ami-medlineplus.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let pass=0,fail=0;
function check(name,fn){
  try{fn();pass++;console.log('PASS',name);}catch(error){fail++;console.error('FAIL',name,error?.message||error);}
}

check('MAP-001 extracts Indonesian concept from full sentence without sending full conversation',()=>{
  const x=extractMedlinePlusConcept('Dok Ami, tolong jelaskan kenapa demam bisa terjadi pada infeksi');
  assert.equal(x.ok,true);assert.equal(x.query,'fever');assert.equal(x.extracted_from_text,true);
});
check('MAP-002 extracts only medical concept even if unrelated identifier-like text surrounds it',()=>{
  const x=extractMedlinePlusConcept('Saya ingin belajar demam, email saya user@example.com tidak perlu dipakai');
  assert.equal(x.ok,true);assert.equal(x.query,'fever');
});
check('MAP-003 maps HbA1c',()=>{
  const x=extractMedlinePlusConcept('Apa fungsi HbA1c?');assert.equal(x.ok,true);assert.equal(x.query,'hemoglobin a1c');
});
check('MAP-003B prefers compound dengue concept over generic fever',()=>{
  const x=extractMedlinePlusConcept('Jelaskan patofisiologi demam berdarah dengue');assert.equal(x.ok,true);assert.equal(x.query,'dengue');
});
check('MAP-004 refuses broad text with no recognized safe concept',()=>{
  const x=extractMedlinePlusConcept('Tolong jelaskan hasil pemeriksaan saya secara keseluruhan dari data sebelumnya');assert.equal(x.ok,false);assert.equal(x.code,'NO_MEDICAL_CONCEPT');
});

const workerDir=path.join(root,'worker');
const original=path.join(workerDir,'index.js');
const instrumented=path.join(workerDir,'.ami-medlineplus-001b-test.mjs');
let src=await fs.readFile(original,'utf8');
src=src
  .replace(/^import .*recovery-auth\.js.*$/m,'const handleRecoveryRequest=async()=>null; const handleInviteFinalizeRequest=async()=>null;')
  .replace(/^import .*background-reminder\.js.*$/m,'const handleBackgroundReminderRequest=async()=>null; class ACMSBackgroundReminderScheduler {}')
  .replace(/^export \{ ACMSBackgroundReminderScheduler \};$/m,'');
src=src.replace('export default {','export { amiMedlinePlusPolicy, medlinePlusEvidence, mergeAmiEvidenceContext, amiBibliographyResponse, decorateAmiSourceText, cleanAmiWellnessContext } ;\n\nexport default {');
await fs.writeFile(instrumented,src,'utf8');
try{
  const mod=await import(pathToFileURL(instrumented).href+`?t=${Date.now()}`);
  const input=(text)=>[{type:'user_input',content:[{type:'text',text}]}];
  const baseMemory={mode:'ami_wellness',read_only:true,local_wellness_profile:'SCOPED_OUT',context_scope:'education',source_catalog:[],knowledge_context:{version:'clinic-kb-runtime-003-turn-scoped-sources',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,evidence:[{id:'local-fever',source_id:'HARRISON_INFECTIOUS_2010',source_type:'textbook',claim:'Demam merupakan respons teratur terhadap pirogen.',public_citation:"Harrison's Infectious Diseases (2010)",public_citation_style:'explicit',safety_scope:'education_only'}]}};

  check('ROUTE-001 general fever education requests MedlinePlus enrichment',()=>{
    const p=mod.amiMedlinePlusPolicy(input('Jelaskan mekanisme demam'),baseMemory);assert.equal(p.enabled,true);assert.equal(p.concept,'fever');assert.equal(p.reason,'authoritative_external_enrichment');
  });
  check('ROUTE-002 personal AKG calculation skips MedlinePlus',()=>{
    const p=mod.amiMedlinePlusPolicy(input('AKG saya berapa?'),baseMemory);assert.equal(p.enabled,false);assert.equal(p.reason,'personal_wellness_or_local_calculation');
  });
  check('ROUTE-003 source detail request does not re-query MedlinePlus',()=>{
    const p=mod.amiMedlinePlusPolicy(input('Jawaban tadi dari sumber mana?'),baseMemory);assert.equal(p.enabled,false);assert.equal(p.reason,'source_request_reuses_current_turn_evidence');
  });
  check('ROUTE-004 freshness-sensitive treatment query stays with current-search router',()=>{
    const p=mod.amiMedlinePlusPolicy(input('Guideline terapi hipertensi terbaru 2026'),baseMemory);assert.equal(p.enabled,false);assert.equal(p.reason,'freshness_sensitive_use_current_search_router');
  });

  const liveLike={ok:true,retrieved_at:'2026-08-23T03:17:15.833Z',results:[{source_id:'MEDLINEPLUS:https://medlineplus.gov/fever.html',source_type:'external_authoritative_health',source_provider:'medlineplus',title:'Fever',organization:'National Library of Medicine',url:'https://medlineplus.gov/fever.html',summary:'A fever is a body temperature that is higher than normal.',snippet:'A fever is a body temperature that is higher than normal.'}]};
  const external=mod.medlinePlusEvidence(liveLike,{maxEvidence:1});
  check('EVID-001 converts MedlinePlus response to canonical evidence',()=>{
    assert.equal(external.length,1);assert.equal(external[0].source_provider,'medlineplus');assert.equal(external[0].source_type,'external_authoritative_health');assert.ok(external[0].public_citation.includes('MedlinePlus — Fever'));assert.equal(external[0].safety_scope,'patient_education_enrichment');
  });
  const merged=mod.mergeAmiEvidenceContext(baseMemory,external);
  check('EVID-002 preserves local evidence before adding MedlinePlus',()=>{
    const ev=merged.knowledge_context.evidence;assert.equal(ev.length,2);assert.equal(ev[0].source_id,'HARRISON_INFECTIOUS_2010');assert.equal(ev[1].source_provider,'medlineplus');
  });
  check('EVID-003 canonical merged context preserves URL and provenance',()=>{
    const m=merged.knowledge_context.evidence[1];assert.equal(m.source_url,'https://medlineplus.gov/fever.html');assert.equal(m.organization,'National Library of Medicine');assert.equal(m.retrieved_at,'2026-08-23T03:17:15.833Z');
  });

  const medContext={evidence:merged.knowledge_context.evidence};
  const transparent=mod.decorateAmiSourceText('Demam merupakan peningkatan suhu tubuh yang teratur.',medContext,{citationMode:'transparent',sourceDetailRequest:true});
  check('CITE-001 Transparent shows local book and MedlinePlus actually used',()=>{assert.ok(/Harrison/.test(transparent));assert.ok(/MedlinePlus — Fever/.test(transparent));});
  check('CITE-001B Transparent does not hide MedlinePlus behind a truncated source count',()=>{
    const many={evidence:[1,2,3,4,5,6].map((n)=>({source_id:`BOOK_${n}`,source_type:'textbook',public_citation_style:'explicit',public_citation:`Book ${n}`})).concat(external)};
    const out=mod.decorateAmiSourceText('Jawaban.',many,{citationMode:'transparent'});assert.ok(/MedlinePlus — Fever/.test(out));assert.ok(!/rujukan lain/.test(out));
  });
  const hybrid=mod.decorateAmiSourceText('Demam merupakan peningkatan suhu tubuh yang teratur.',medContext,{citationMode:'hybrid',sourceDetailRequest:true});
  check('CITE-002 Hybrid hides MedlinePlus and shows books only',()=>{assert.ok(/Harrison/.test(hybrid));assert.ok(!/MedlinePlus/.test(hybrid));});
  const generic=mod.decorateAmiSourceText('Demam merupakan peningkatan suhu tubuh yang teratur.',medContext,{citationMode:'generic'});
  check('CITE-003 Generic hides source identities',()=>{assert.ok(/(?:Berdasarkan bahan rujukan Ami|📚 Sumber: bahan rujukan Ami)/i.test(generic));assert.ok(!/Harrison|MedlinePlus/.test(generic));});
  const off=mod.decorateAmiSourceText('Demam merupakan peningkatan suhu tubuh yang teratur.',medContext,{citationMode:'off',sourceDetailRequest:true});
  check('CITE-004 Off hides all identities',()=>{assert.ok(!/Harrison|MedlinePlus/.test(off));assert.ok(/Nonaktif/.test(off));});

  const catalog=JSON.parse(await fs.readFile(path.join(root,'public/assets/ami-clinic-kb/sources.json'),'utf8')).sources||[];
  const memory={source_catalog:catalog,knowledge_context:{evidence:[]}};
  const all=mod.amiBibliographyResponse(input('List pustaka yang dipakai Dokter Ami'),memory,'transparent');
  check('BIB-001 Transparent full list includes 25 local entries plus MedlinePlus and PubMed',()=>{assert.equal(all.split('\n').filter((line)=>/^\d+\./.test(line)).length,27);assert.ok(/MedlinePlus\.gov/.test(all));assert.ok(/PubMed/.test(all));});
  const books=mod.amiBibliographyResponse(input('List pustaka yang dipakai Dokter Ami'),memory,'hybrid');
  check('BIB-002 Hybrid bibliography never exposes MedlinePlus',()=>{assert.ok(!/MedlinePlus/.test(books));assert.ok(/Guyton/.test(books));});
  const hidden=mod.amiBibliographyResponse(input('List pustaka yang dipakai Dokter Ami'),memory,'off');
  check('BIB-003 Off bibliography never exposes MedlinePlus',()=>{assert.ok(!/MedlinePlus/.test(hidden));});
} finally {
  await fs.rm(instrumented,{force:true});
}


// Runtime-shaped client proof: Worker-returned merged evidence becomes the exact source-followup context.
{
  const amiSrc=await fs.readFile(path.join(root,'public/assets/companion-ami-chat.js'),'utf8');
  let searches=0;
  const localCtx=Object.freeze({version:'clinic-kb-runtime-003-turn-scoped-sources',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,evidence:Object.freeze([{id:'local-fever',source_id:'HARRISON_INFECTIOUS_2010',source_type:'textbook',claim:'Demam.',public_citation:"Harrison's Infectious Diseases (2010)",public_citation_style:'explicit'}])});
  const mergedCtx=Object.freeze({version:'clinic-kb-runtime-004-medlineplus-evidence',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,evidence:Object.freeze([...localCtx.evidence,{id:'MEDLINEPLUS:https://medlineplus.gov/fever.html',source_id:'MEDLINEPLUS:https://medlineplus.gov/fever.html',source_type:'external_authoritative_health',source_provider:'medlineplus',source_url:'https://medlineplus.gov/fever.html',claim:'A fever is a body temperature that is higher than normal.',public_citation:'MedlinePlus — Fever — https://medlineplus.gov/fever.html',public_citation_style:'explicit'}])});
  const sandbox={
    console,Object,Array,Set,String,Number,Boolean,RegExp,Math,Date,JSON,Intl,
    document:{readyState:'loading',getElementById(){return null;},addEventListener(){},createElement(){return {append(){},className:'',textContent:'',dataset:{}};}},
    window:{
      addEventListener(){},innerWidth:1200,matchMedia(){return {matches:false};},requestAnimationFrame(fn){if(typeof fn==='function')fn();},
      ACMS_APP_BRIDGE:{getCurrentUser(){return {id:'owner-a'};}},
      ACMSAccountFeaturePolicy:{allows(){return true;},getState(){return {policy:{clinic_citation_mode:'transparent'}};}},
      ACMSCompanionConsent:{getState(){return {allowed:true};}},
      ACMSCompanionAmiProfile:{async load(){return null;}},
      ACMSCompanionAmiKnowledge:{async listSources(){return [];},async search(){searches+=1;return localCtx;}},
      ACMSCompanionGeminiProvider:{async sendTurn(){return {output_text:'Jawaban demam.',history:[],function_calls:[],ami_knowledge_context:mergedCtx,ami_provenance:{medlineplus_used:true}};}}
    }
  };
  sandbox.globalThis=sandbox;
  vm.runInNewContext(amiSrc,sandbox,{filename:'companion-ami-chat.js'});
  await sandbox.window.ACMSCompanionAmiChat.sendMessage('Jelaskan demam');
  const follow=await sandbox.window.ACMSCompanionAmiChat.buildContextSnapshot('Jawaban tadi dari sumber mana?');
  check('TURN-003 runtime source follow-up reuses Worker-merged MedlinePlus evidence without reranking',()=>{
    assert.equal(searches,1);assert.equal(follow.knowledge_context.evidence.some((item)=>item.source_provider==='medlineplus'),true);
  });
}

const worker=await fs.readFile(path.join(root,'worker/index.js'),'utf8');
check('WIRE-001 Companion chat invokes MedlinePlus enrichment before provider request',()=>{const chat=worker.slice(worker.indexOf('async function handleCompanionChat'),worker.indexOf('export default'));assert.ok(chat.includes('enrichAmiWithMedlinePlus(body.input,memoryContext,request)'));assert.ok(chat.includes('systemInstruction(personaId,serviceMode,effectiveMemoryContext,accountPolicy,amiLearningCommand,medicalToolState?.context)'));});
check('WIRE-002 Companion response returns canonical turn evidence and MedlinePlus provenance',()=>{assert.ok(worker.includes('ami_knowledge_context:effectiveMemoryContext?.knowledge_context'));assert.ok(worker.includes('medlineplus_evidence_count'));assert.ok(worker.includes('medlineplus_cache_status'));});

const provider=await fs.readFile(path.join(root,'public/assets/companion-chat-provider-gemini.js'),'utf8');
const chat=await fs.readFile(path.join(root,'public/assets/companion-ami-chat.js'),'utf8');
check('TURN-001 provider preserves Ami evidence envelope returned by Worker',()=>{assert.ok(provider.includes('ami_knowledge_context:data.ami_knowledge_context'));assert.ok(provider.includes('ami_provenance:data.ami_provenance'));});
check('TURN-002 Ami stores Worker merged evidence for exact source follow-up on next turn',()=>{assert.ok(chat.includes('lastKnowledgeContext=response.ami_knowledge_context'));});

const html=await fs.readFile(path.join(root,'public/index.html'),'utf8');
check('CACHE-001 provider cache-bust updated',()=>assert.ok(/companion-chat-provider-gemini\.js\?v=(?:ami-medlineplus-001b|ami-medical-provenance-001)/.test(html)));
check('CACHE-002 Ami chat cache-bust updated',()=>assert.ok(/companion-ami-chat\.js\?v=ami-chat-(?:008-medlineplus-turn-evidence|009-provider-router-001d|010-citation-intent-clean-ux-r2|013-command-layer-001|014-medical-tools-001|015-medical-provenance-001)/.test(html)));

console.log(`\nRESULT ${pass} PASS / ${fail} FAIL`);
if(fail)process.exit(1);
