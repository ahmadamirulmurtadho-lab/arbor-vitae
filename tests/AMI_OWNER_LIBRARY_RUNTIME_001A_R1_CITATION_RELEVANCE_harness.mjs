import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ASSETS=path.join(ROOT,'public','assets');
const checks=[];
function check(name,pass,detail=''){checks.push({name,pass:Boolean(pass),detail});if(!pass)process.exitCode=1;}

const window={};
const context=vm.createContext({window,console,TextEncoder,Set,Map,Object,Array,String,Number,Math,Boolean,Promise,RegExp,JSON,Date,Intl,Error});
context.fetch=async (url)=>{
  const clean=String(url).split('?')[0].replace(/^\.\//,'');
  const full=path.join(ROOT,'public',clean);
  try{const text=await fs.readFile(full,'utf8');return {ok:true,status:200,json:async()=>JSON.parse(text),text:async()=>text};}
  catch(error){return {ok:false,status:404,json:async()=>{throw error;},text:async()=>''};}
};
vm.runInContext(await fs.readFile(path.join(ASSETS,'companion-ami-knowledge.js'),'utf8'),context,{filename:'companion-ami-knowledge.js'});
const kb=window.ACMSCompanionAmiKnowledge;
await kb.ensureLoaded();

const lillyQuery='Berdasarkan Pathophysiology of Heart Disease karya Leonard S. Lilly, jelaskan sistem konduksi listrik jantung dari SA node sampai serabut Purkinje.';
const lilly=await kb.search(lillyQuery,{maxEvidence:6});
check('citation guard exposed',kb.getState().citation_guard_version==='ami-citation-relevance-001a-r1',kb.getState().citation_guard_version);
check('explicit Lilly constraint',lilly.source_constraint?.mode==='explicit'&&lilly.source_constraint?.source_ids?.length===1&&lilly.source_constraint.source_ids[0]==='LILLY_PATHOPHYSIOLOGY_HEART_DISEASE_5E_2011',JSON.stringify(lilly.source_constraint));
check('Lilly evidence exists',lilly.evidence.length>=1,JSON.stringify(lilly.evidence));
check('Lilly evidence source-pure',lilly.evidence.every((item)=>item.source_id==='LILLY_PATHOPHYSIOLOGY_HEART_DISEASE_5E_2011'),lilly.evidence.map((item)=>item.source_id).join(','));
check('Lilly page citation retained',lilly.evidence.every((item)=>/PDF p\.\d+/.test(item.public_citation)),lilly.evidence.map((item)=>item.public_citation).join(' | '));
check('Lilly expected conduction pages represented',lilly.evidence.some((item)=>[17,23,24].includes(Number(item.page))),lilly.evidence.map((item)=>item.page).join(','));

const bates=await kb.search('Bates Guide to Physical Examination: jelaskan pemeriksaan abdomen.',{maxEvidence:6});
check('named source without berdasarkan still constrained',bates.source_constraint?.mode==='explicit'&&bates.source_constraint.source_ids.includes('BATES_GUIDE_PHYSICAL_EXAMINATION_8E'),JSON.stringify(bates.source_constraint));
check('Bates evidence source-pure',bates.evidence.length>0&&bates.evidence.every((item)=>item.source_id==='BATES_GUIDE_PHYSICAL_EXAMINATION_8E'),bates.evidence.map((item)=>item.source_id).join(','));

const generic=await kb.search('gagal jantung dan mekanismenya',{maxEvidence:6});
check('generic topic is not falsely source-pinned',generic.source_constraint?.mode==='none',JSON.stringify(generic.source_constraint));
check('generic retrieval still multi-source capable',new Set(generic.evidence.map((item)=>item.source_id)).size>=2,generic.evidence.map((item)=>item.source_id).join(','));

const perki=await kb.search('PERKI gagal jantung 2023',{maxEvidence:6});
check('named organization/source can pin',perki.source_constraint?.mode==='explicit'&&perki.source_constraint.source_ids.includes('PERKI_GAGAL_JANTUNG_2023'),JSON.stringify(perki.source_constraint));
check('PERKI evidence source-pure',perki.evidence.length>0&&perki.evidence.every((item)=>item.source_id==='PERKI_GAGAL_JANTUNG_2023'),perki.evidence.map((item)=>item.source_id).join(','));

const worker=await fs.readFile(path.join(ROOT,'worker','index.js'),'utf8');
check('worker defense-in-depth guard present',/applyAmiCitationRelevanceGuard/.test(worker));
check('worker explicit-source contract present',/EXPLICIT SOURCE CONSTRAINT/.test(worker));
check('worker decoration filters constrained evidence',/constraintIds\?allEvidence\.filter/.test(worker));
check('worker provenance exposes constraint',/source_constraint_mode/.test(worker)&&/source_constraint_ids/.test(worker));

const html=await fs.readFile(path.join(ROOT,'public','index.html'),'utf8');
check('cache bust updated',/companion-ami-knowledge\.js\?v=clinic-kb-runtime-005-owner-library-001a-r(?:1-citation-guard|2-citation-intent-clean-ux)/.test(html));

const passed=checks.filter((item)=>item.pass).length;
console.log(JSON.stringify({work_package:'AMI_OWNER_LIBRARY_RUNTIME_001A_R1_CITATION_RELEVANCE',passed,total:checks.length,failed:checks.filter((item)=>!item.pass)},null,2));
