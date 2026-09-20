import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL,fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const checks=[];
function check(name,pass,detail=''){checks.push({name,pass:Boolean(pass),detail});if(!pass)process.exitCode=1;}

// Client runtime behavior: casual must not touch medical KB; medical must retrieve.
{
  const src=await fs.readFile(path.join(ROOT,'public/assets/companion-ami-chat.js'),'utf8');
  const calls={search:[],list:0,profile:0,provider:[]};
  const document={readyState:'loading',getElementById:()=>null,addEventListener(){},createElement:()=>({append(){}})};
  const window={document,addEventListener(){},matchMedia:()=>({matches:false}),innerWidth:1200,
    ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:'owner-a'})},
    ACMSCompanionConsent:{getState:()=>({allowed:true})},
    ACMSCompanionAmiProfile:{load:async()=>{calls.profile++;return {age:20,sex:'male',weight_kg:65,height_cm:170,activity_level:'light',records:{}};}},
    ACMSCompanionAmiWellnessEngine:{calculate:()=>({bmi:22,bmi_category:'normal',bmi_category_label:'Normal',bmr_kcal:1600,tdee_kcal:2200,carbohydrate_g:300,protein_g:80,fat_g:60,free_sugar_max_g:30,fibre_g:37,water_ml:2500})},
    ACMSCompanionAmiKnowledge:{
      listSources:async()=>{calls.list++;return [{source_id:'LILLY',title:'Pathophysiology of Heart Disease'}];},
      search:async(q)=>{calls.search.push(q);return {version:'kb',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,source_constraint:{mode:'none',source_ids:[]},evidence:[{source_id:'LILLY',claim:'SA node',public_citation:'Lilly, PDF p.23'}]};}
    },
    ACMSCompanionGeminiProvider:{sendTurn:async(payload)=>{calls.provider.push(payload);return {output_text:'ok',history:[],function_calls:[]};}}
  };window.window=window;window.globalThis=window;
  vm.runInNewContext(src,{window,document,console,Object,String,Number,Array,RegExp,Error,Set,Map,Promise,Date,Intl,Math});
  const api=window.ACMSCompanionAmiChat;
  const casual=await api.buildContextSnapshot('kamu lupain seseorang itu kah');
  check('client casual query emits casual knowledge context',casual?.knowledge_context?.query_kind==='casual',JSON.stringify(casual?.knowledge_context));
  check('client casual query skips KB search',calls.search.length===0,String(calls.search.length));
  check('client casual query skips source catalog load',calls.list===0,String(calls.list));
  const medical=await api.buildContextSnapshot('jelaskan mekanisme konduksi listrik jantung');
  check('client medical query retrieves KB',calls.search.length===1,calls.search.join(' | '));
  check('client medical query loads source catalog',calls.list===1,String(calls.list));
  check('client version updated',api.version==='ami-chat-010-citation-intent-clean-ux-r2',api.version);
}

// Worker behavior: instrument actual source and export only R2 helpers.
{
  const workerDir=path.join(ROOT,'worker');
  const original=path.join(workerDir,'index.js');
  const instrumented=path.join(workerDir,'.ami-r2-citation-intent-test.mjs');
  let src=await fs.readFile(original,'utf8');
  src=src.replace(/^import .*recovery-auth\.js.*$/m,'const handleRecoveryRequest=async()=>null; const handleInviteFinalizeRequest=async()=>null;')
    .replace(/^import .*background-reminder\.js.*$/m,'const handleBackgroundReminderRequest=async()=>null; class ACMSBackgroundReminderScheduler {}')
    .replace(/^export \{ ACMSBackgroundReminderScheduler \};$/m,'');
  src=src.replace('export default {','export { decorateAmiSourceText, applyAmiCitationIntentGuard, normalizeAmiPlainText, stripAmiModelCitation, cleanAmiWellnessContext } ;\n\nexport default {');
  await fs.writeFile(instrumented,src,'utf8');
  try{
    const mod=await import(pathToFileURL(instrumented).href+`?t=${Date.now()}`);
    const input=(text)=>[{type:'user_input',content:[{type:'text',text}]}];
    const evidence=[
      {source_id:'LILLY',source_type:'textbook',source_provider:'owner_library',page:23,title:'Pathophysiology of Heart Disease',claim:'SA node...',public_citation:'Pathophysiology of Heart Disease, Fifth Edition (2011), Lippincott Williams & Wilkins / Wolters Kluwer, PDF p.23',public_citation_style:'explicit'},
      {source_id:'LILLY',source_type:'textbook',source_provider:'owner_library',page:295,title:'Pathophysiology of Heart Disease',claim:'Arrhythmia...',public_citation:'Pathophysiology of Heart Disease, Fifth Edition (2011), Lippincott Williams & Wilkins / Wolters Kluwer, PDF p.295',public_citation_style:'explicit'}
    ];
    const casualMemory={mode:'ami_wellness',read_only:true,local_wellness_profile:'SCOPED_OUT',context_scope:'education',source_catalog:[{source_id:'LILLY'}],knowledge_context:{version:'kb',source_bound:true,query_kind:'casual',retrieval_status:'matched',local_result_relevant:false,source_constraint:{mode:'none',source_ids:[]},evidence}};
    const guarded=mod.applyAmiCitationIntentGuard(input('kamu lupain seseorang itu kah'),mod.cleanAmiWellnessContext(casualMemory));
    check('server defense clears casual evidence',guarded?.knowledge_context?.evidence?.length===0,JSON.stringify(guarded?.knowledge_context));
    check('server defense clears casual source catalog',guarded?.source_catalog?.length===0,String(guarded?.source_catalog?.length));

    const casualOut=mod.decorateAmiSourceText('Aku masih ingat kok 😊',guarded.knowledge_context,{citationMode:'transparent'});
    check('casual output has no source block',!/(?:Sumber|Rujukan|PDF hlm)/i.test(casualOut),casualOut);

    const medContext={query_kind:'medical_or_wellness',source_constraint:{mode:'explicit',source_ids:['LILLY']},evidence};
    const duplicatedModel='### Alur konduksi\n**SA node** memulai impuls.\n* Pathophysiology of Heart Disease, Fifth Edition (2011), Lippincott Williams & Wilkins / Wolters Kluwer, PDF p.23\n* Pathophysiology of Heart Disease, Fifth Edition (2011), Lippincott Williams & Wilkins / Wolters Kluwer, PDF p.295\n\nRujukan: Pathophysiology of Heart Disease, Fifth Edition (2011), PDF p.23';
    const out=mod.decorateAmiSourceText(duplicatedModel,medContext,{citationMode:'transparent'});
    check('markdown hash removed from Ami output',!out.includes('#'),out);
    check('markdown asterisks removed from Ami output',!out.includes('*'),out);
    check('heading converted to emoji plain text',out.includes('🔹 Alur konduksi'),out);
    check('deterministic source block appears once',(out.match(/📚 Sumber:/g)||[]).length===1,out);
    check('same source grouped once',(out.match(/Pathophysiology of Heart Disease/g)||[]).length===1,out);
    check('same-source pages grouped compactly',/PDF hlm\. 23, 295/.test(out),out);
    check('model-generated PDF citation bullets removed',!(/PDF p\.23|PDF p\.295/.test(out)),out);

    const generic=mod.decorateAmiSourceText('Demam adalah respons teratur.',{query_kind:'medical_or_wellness',evidence:[{...evidence[0],source_id:'HARRISON',title:'Harrison',public_citation:"Harrison's Infectious Diseases (2010), PDF p.10",page:10}]},{citationMode:'generic'});
    check('generic mode hides source identity',!/Harrison/.test(generic)&&/📚 Sumber: bahan rujukan Ami/.test(generic),generic);
  } finally {await fs.rm(instrumented,{force:true});}
}

const worker=await fs.readFile(path.join(ROOT,'worker','index.js'),'utf8');
check('system contract forbids raw markdown',/FORMAT PLAIN TEXT/.test(worker)&&/jangan gunakan Markdown mentah/.test(worker));
check('system contract defines casual no-citation behavior',/CASUAL CHAT TANPA RUJUKAN/.test(worker));
check('system contract defines single source block owner',/SATU BLOK SUMBER/.test(worker));

const html=await fs.readFile(path.join(ROOT,'public','index.html'),'utf8');
check('R2 Ami chat cache bust active',/companion-ami-chat\.js\?v=ami-chat-010-citation-intent-clean-ux-r2/.test(html));
check('R2 knowledge cache bust active',/companion-ami-knowledge\.js\?v=clinic-kb-runtime-005-owner-library-001a-r2-citation-intent-clean-ux/.test(html));

const passed=checks.filter(x=>x.pass).length;
console.log(JSON.stringify({work_package:'AMI_OWNER_LIBRARY_RUNTIME_001A_R2_CITATION_INTENT_CLEAN_UX',passed,total:checks.length,failed:checks.filter(x=>!x.pass)},null,2));
