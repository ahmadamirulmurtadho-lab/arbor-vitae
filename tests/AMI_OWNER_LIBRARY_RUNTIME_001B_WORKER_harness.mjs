import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const workerDir=path.join(ROOT,'worker');
const original=path.join(workerDir,'index.js');
const instrumented=path.join(workerDir,'.ami-owner-001b-worker-test.mjs');
const checks=[];
function check(name,pass,detail=''){checks.push({name,pass:Boolean(pass),detail:String(detail??'')});if(!pass)process.exitCode=1;}
let src=await fs.readFile(original,'utf8');
src=src.replace(/^import .*recovery-auth\.js.*$/m,'const handleRecoveryRequest=async()=>null; const handleInviteFinalizeRequest=async()=>null;')
  .replace(/^import .*background-reminder\.js.*$/m,'const handleBackgroundReminderRequest=async()=>null; class ACMSBackgroundReminderScheduler {}')
  .replace(/^export \{ ACMSBackgroundReminderScheduler \};$/m,'');
src=src.replace('export default {','export { decorateAmiSourceText, cleanAmiWellnessContext } ;\n\nexport default {');
await fs.writeFile(instrumented,src,'utf8');
try{
 const mod=await import(pathToFileURL(instrumented).href+`?t=${Date.now()}`);
 const evidence=[
   {source_id:'ROBBINS',source_type:'textbook',source_provider:'owner_library',page:18,locator_type:'pdf_page',locator_key:'pdf:18',locator_label:'hlm. 5 (PDF p.18)',title:'Robbins',claim:'Metaplasia...',public_citation:'Robbins, hlm. 5 (PDF p.18)',public_citation_style:'explicit'},
   {source_id:'ROBBINS',source_type:'textbook',source_provider:'owner_library',page:19,locator_type:'pdf_page',locator_key:'pdf:19',locator_label:'hlm. 6 (PDF p.19)',title:'Robbins',claim:'Adaptasi...',public_citation:'Robbins, hlm. 6 (PDF p.19)',public_citation_style:'explicit'},
   {source_id:'ADAM2_SLIDE',source_type:'lecture',source_provider:'owner_library',page:null,locator_type:'slide',locator_key:'slide:4',locator_label:'slide 4',title:'Demam Typhoid',claim:'Demam...',public_citation:'Demam Typhoid, slide 4',public_citation_style:'explicit'}
 ];
 const memory={mode:'ami_wellness',read_only:true,local_wellness_profile:'SCOPED_OUT',context_scope:'education',source_catalog:[],knowledge_context:{version:'kb',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,source_constraint:{mode:'none',source_ids:[]},evidence}};
 const clean=mod.cleanAmiWellnessContext(memory);
 check('worker preserves locator label',clean.knowledge_context.evidence[0].locator_label==='hlm. 5 (PDF p.18)',JSON.stringify(clean.knowledge_context.evidence[0]));
 check('worker preserves slide locator',clean.knowledge_context.evidence[2].locator_type==='slide'&&clean.knowledge_context.evidence[2].locator_label==='slide 4');
 const out=mod.decorateAmiSourceText('Jawaban klinis.',clean.knowledge_context,{citationMode:'transparent'});
 check('printed page is primary and PDF trace remains',/Robbins, hlm\. 5 \(PDF p\.18\), hlm\. 6 \(PDF p\.19\)/.test(out),out);
 check('slide locator is not mislabeled PDF',/Demam Typhoid, slide 4/.test(out)&&!/Demam Typhoid, PDF hlm/.test(out),out);
 check('single source block', (out.match(/📚 Sumber:/g)||[]).length===1,out);
 const worker=await fs.readFile(original,'utf8');
 check('source catalog capacity covers expanded library',/value\.slice\(0,450\)/.test(worker));
 check('001-010 provenance contract present',/OWNER LIBRARY JSON 001–010/.test(worker));
 check('no fabricated page contract present',/jangan mengarang nomor halaman buku/.test(worker));
} finally {await fs.rm(instrumented,{force:true});}
console.log(JSON.stringify({work_package:'AMI_OWNER_LIBRARY_RUNTIME_001B_WORKER',passed:checks.filter(x=>x.pass).length,total:checks.length,failed:checks.filter(x=>!x.pass)},null,2));
