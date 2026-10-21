import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let pass=0,fail=0;
function check(name,fn){try{fn();pass++;console.log('PASS',name);}catch(error){fail++;console.error('FAIL',name,error?.message||error);}}

const workerDir=path.join(root,'worker');
const original=path.join(workerDir,'index.js');
const instrumented=path.join(workerDir,'.ami-accuracy-010-test.mjs');
let src=await fs.readFile(original,'utf8');
src=src
  .replace(/^import .*recovery-auth\.js.*$/m,'const handleRecoveryRequest=async()=>null; const handleSelfRegistrationRequest=async()=>null;')
  .replace(/^import .*background-reminder\.js.*$/m,'const handleBackgroundReminderRequest=async()=>null; class ACMSBackgroundReminderScheduler {}')
  .replace(/^export \{ ACMSBackgroundReminderScheduler \};$/m,'');
assert.ok(src.includes('export default arborWorker;'),'native Worker export is available for test instrumentation');
src=src.replace('export default arborWorker;','export { amiClinicalNumericValues, amiEvidenceSupportsOutputNumericClaim, amiGroundingViolation, guardAmiGuidelineNumericOutput, decorateAmiSourceText, collectAmiVerifiedSourceLinks, collectAmiVerifiedSourceLinksForOutput, medlinePlusEvidence, systemInstruction } ;\n\nexport default arborWorker;');
await fs.writeFile(instrumented,src,'utf8');

try{
  const mod=await import(pathToFileURL(instrumented).href+`?t=${Date.now()}`);
  const input=(text)=>[{type:'user_input',content:[{type:'text',text}]}];
  const medEvidence={
    id:'MEDLINEPLUS:https://medlineplus.gov/highbloodpressure.html',
    source_id:'MEDLINEPLUS:https://medlineplus.gov/highbloodpressure.html',
    source_type:'external_authoritative_health',
    source_provider:'medlineplus',
    source_url:'https://medlineplus.gov/highbloodpressure.html',
    title:'High Blood Pressure',
    claim:'Blood Pressure Category. High Blood Pressure Stage 1 130 - 139 or 80 - 89. High Blood Pressure Stage 2 140 or higher or 90 or higher. Hypertensive Crisis higher than 180 and higher than 120.',
    public_citation:'MedlinePlus — High Blood Pressure — https://medlineplus.gov/highbloodpressure.html',
    public_citation_style:'explicit'
  };
  const ctx={query_kind:'medical_or_wellness',evidence:[medEvidence]};

  check('NUM-001 extracts clinically meaningful blood-pressure values',()=>{
    const values=mod.amiClinicalNumericValues('Stage 2: sistolik ≥160 mmHg atau diastolik ≥100 mmHg.');
    assert.ok(values.includes('160'));assert.ok(values.includes('100'));
  });

  check('GROUND-001 rejects unsupported Stage 2 threshold against available evidence',()=>{
    const g=mod.amiGroundingViolation(input('rentang hipertensi stage 2'),'Hipertensi Stage 2 adalah ≥160 mmHg atau ≥100 mmHg.',[medEvidence]);
    assert.equal(g.violated,true);assert.ok(g.unsupported.includes('160'));assert.ok(g.unsupported.includes('100'));
  });

  check('GROUND-002 accepts evidence-supported Stage 2 threshold',()=>{
    const g=mod.amiGroundingViolation(input('rentang hipertensi stage 2'),'Hipertensi Stage 2 dimulai pada sistolik ≥140 mmHg atau diastolik ≥90 mmHg.',[medEvidence]);
    assert.equal(g.violated,false);
  });

  check('GROUND-003 Grade-vs-Stage mismatch fails closed instead of presenting unsupported cutoff',()=>{
    const guarded=mod.guardAmiGuidelineNumericOutput(input('rentang hipertensi grade 2'),'Grade 2 adalah ≥160 mmHg atau ≥100 mmHg.',ctx);
    assert.equal(guarded.violated,true);assert.ok(!/160|100/.test(guarded.text));assert.ok(/pedoman|evidence/i.test(guarded.text));
  });

  check('GROUND-004 non-hypertension numeric cutoff is also evidence-bound',()=>{
    const hba={source_id:'TEST_HBA1C',title:'Diabetes criterion',claim:'Diagnostic threshold HbA1c 6.5%.',public_citation:'Test source',public_citation_style:'explicit'};
    const wrong=mod.amiGroundingViolation(input('cutoff HbA1c diabetes'),'Cutoff HbA1c adalah 7.0%.',[hba]);
    const right=mod.amiGroundingViolation(input('cutoff HbA1c diabetes'),'Cutoff HbA1c adalah 6.5%.',[hba]);
    assert.equal(wrong.violated,true);assert.equal(right.violated,false);
  });


  check('GROUND-005 a search actually used on this turn can satisfy the verification boundary',()=>{
    const g=mod.amiGroundingViolation(input('guideline cutoff hypertension'),'Cutoff 130 mmHg.',[],{searchUsed:true});
    assert.equal(g.violated,false);
  });

  check('CITE-001 unsupported numeric answer does not receive MedlinePlus citation label',()=>{
    const out=mod.decorateAmiSourceText('Stage 2 adalah ≥160 mmHg atau ≥100 mmHg.',ctx,{citationMode:'transparent'});
    assert.ok(!/MedlinePlus/.test(out));
  });

  check('CITE-002 supported numeric answer may retain matching MedlinePlus citation',()=>{
    const out=mod.decorateAmiSourceText('Stage 2 dimulai pada ≥140 mmHg atau ≥90 mmHg.',ctx,{citationMode:'transparent'});
    assert.ok(/MedlinePlus/.test(out));
  });

  const medState={
    result:{results:[{source_id:medEvidence.source_id,title:medEvidence.title,url:medEvidence.source_url}]},
    memory_context:{knowledge_context:{evidence:[medEvidence]}}
  };
  check('LINK-001 verified MedlinePlus link is suppressed for unsupported numeric output',()=>{
    const links=mod.collectAmiVerifiedSourceLinksForOutput({},{...medState},{outputText:'Stage 2 adalah ≥160 mmHg atau ≥100 mmHg.'});
    assert.equal(links.some((x)=>x.source_url===medEvidence.source_url),false);
  });
  check('LINK-002 verified MedlinePlus link is retained when numeric output overlaps its evidence',()=>{
    const links=mod.collectAmiVerifiedSourceLinksForOutput({},{...medState},{outputText:'Stage 2 adalah ≥140 mmHg atau ≥90 mmHg.'});
    assert.equal(links.some((x)=>x.source_url===medEvidence.source_url),true);
  });

  check('EVID-001 MedlinePlus evidence preserves enough summary for classification tables',()=>{
    const long='A'.repeat(1100)+' Stage 2 140 or higher or 90 or higher. '+ 'B'.repeat(400);
    const ev=mod.medlinePlusEvidence({ok:true,retrieved_at:'2026-08-31T00:00:00Z',results:[{source_id:medEvidence.source_id,title:medEvidence.title,url:medEvidence.source_url,summary:long}]},{maxEvidence:1});
    assert.equal(ev.length,1);assert.ok(ev[0].claim.length>900);assert.ok(ev[0].claim.includes('Stage 2 140'));
  });

  check('PROMPT-001 system contract forbids unsupported numeric filling and requires guideline disambiguation',()=>{
    const text=mod.systemInstruction('ami','unpaid',{mode:'ami_wellness',read_only:true,context_scope:'education',source_catalog:[],knowledge_context:ctx},{clinic_citation_mode:'transparent'},null,null);
    assert.ok(/JANGAN mengisi angka klinis/i.test(text));
    assert.ok(/GUIDELINE \/ CLASSIFICATION DISAMBIGUATION/i.test(text));
    assert.ok(/Jangan menyamakan Stage 2 dengan Grade 2/i.test(text));
  });

  const worker=await fs.readFile(original,'utf8');
  check('WIRE-001 final Ami output passes through deterministic numeric grounding guard',()=>{
    assert.ok(worker.includes('guardAmiGuidelineNumericOutput(body.input,outputText,effectiveMemoryContext?.knowledge_context,{searchUsed})'));
    assert.ok(worker.includes('numeric_grounding_guard:"ami-claim-ground-010"'));
  });
  check('WIRE-002 MedlinePlus verified links use output-aware claim support',()=>{
    assert.ok(worker.includes('collectAmiVerifiedSourceLinksForOutput(medicalToolState,medlinePlusState,{outputText})'));
    assert.ok(worker.includes('amiEvidenceSupportsOutputNumericClaim'));
  });
  check('BUILD-001 Accuracy 010 remains a behavior contract rather than a stale release-string gate',()=>{
    assert.ok(worker.includes('guardAmiGuidelineNumericOutput'));
    assert.ok(worker.includes('numeric_grounding_guard:"ami-claim-ground-010"'));
    assert.ok(worker.includes('collectAmiVerifiedSourceLinksForOutput'));
  });
} finally {
  await fs.rm(instrumented,{force:true});
}

console.log(`\nRESULT ${pass} PASS / ${fail} FAIL`);
if(fail)process.exit(1);
