import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let pass=0,fail=0;const failures=[];
function check(name,fn){try{const result=typeof fn==='function'?fn():fn;if(result&&typeof result.then==='function')throw new Error('ASYNC_CHECK_NOT_AWAITED');if(result===false)throw new Error('FALSE');console.log(`PASS ${name}`);pass++;}catch(error){console.error(`FAIL ${name} :: ${error?.message||error}`);fail++;failures.push({name,error:String(error?.message||error)});}}
async function checkAsync(name,fn){try{await fn();console.log(`PASS ${name}`);pass++;}catch(error){console.error(`FAIL ${name} :: ${error?.message||error}`);fail++;failures.push({name,error:String(error?.message||error)});}}

const html=await fs.readFile(path.join(ROOT,'public/index.html'),'utf8');
const css=await fs.readFile(path.join(ROOT,'public/assets/companion-ami.css'),'utf8');
const chatSrc=await fs.readFile(path.join(ROOT,'public/assets/companion-ami-chat.js'),'utf8');
const kbSrc=await fs.readFile(path.join(ROOT,'public/assets/companion-ami-knowledge.js'),'utf8');
const workerSrc=await fs.readFile(path.join(ROOT,'worker/index.js'),'utf8');

check('UI-001 COMMAND drawer exists',()=>assert.ok(/id="amiCommandDrawer"/.test(html)&&/>COMMAND</.test(html)));
for(const [id,label] of [['fm','/FM'],['cnd','/CnD'],['gizi','/Gizi'],['diet','/Diet']]){
  check(`UI-${id.toUpperCase()} command option exists`,()=>assert.ok(new RegExp(`data-ami-command="${id}"[\\s\\S]{0,220}${label.replace('/','\\/')}`).test(html)));
}
check('UI-002 CnD label is Complaint and Disease',()=>assert.ok(/\/CnD<\/strong><span>Complaint and Disease/.test(html)));
check('UI-003 command note says one-message behavior',()=>assert.ok(/Command berlaku untuk satu pesan/i.test(html)));
check('UI-004 Ami shell has four-row grid for command bar',()=>assert.ok(/grid-template-rows:auto auto minmax\(0,1fr\) auto/.test(css)));
check('UI-005 command menu is scoped to Ami CSS',()=>assert.ok(/AMI-CMD-001/.test(css)&&/\.ami-command-option/.test(css)));
check('CACHE-001 Ami CSS cache-bust updated',()=>assert.ok(/companion-ami\.css\?v=ami-cmd-001/.test(html)));
check('CACHE-002 Ami chat cache-bust updated',()=>assert.ok(/companion-ami-chat\.js\?v=ami-chat-011-command-layer-001/.test(html)));
check('CACHE-003 Ami KB cache-bust updated',()=>assert.ok(/companion-ami-knowledge\.js\?v=clinic-kb-runtime-007-command-source-profile/.test(html)));

// Client behavior with minimal browser surface.
{
  const calls={search:[],profile:0,provider:0};
  const nodes=new Map();
  const mk=(id)=>({id,value:'',hidden:false,disabled:false,dataset:{},open:false,textContent:'',addEventListener(){},setAttribute(){},removeAttribute(){},focus(){this.focused=true;},setSelectionRange(){},scrollIntoView(){}});
  for(const id of ['amiChatInput','amiChatStatus','amiCommandDrawer'])nodes.set(id,mk(id));
  const document={readyState:'loading',getElementById:(id)=>nodes.get(id)||null,addEventListener(){},querySelectorAll(){return [];},createElement(){return {append(){},className:'',textContent:'',dataset:{}};}};
  const window={document,addEventListener(){},matchMedia(){return {matches:false};},innerWidth:1200,
    ACMS_APP_BRIDGE:{getCurrentUser(){return {id:'owner-a'};}},
    ACMSCompanionConsent:{getState(){return {allowed:true};}},
    ACMSCompanionAmiProfile:{async load(){calls.profile++;return {age:20,sex:'male',weight_kg:65,height_cm:170,activity_level:'light',records:{}};}},
    ACMSCompanionAmiWellnessEngine:{calculate(){return {bmi:22,bmi_category:'normal',bmi_category_label:'Normal',bmi_classification_status:'verified',bmr_kcal:1600,tdee_kcal:2200,carbohydrate_g:300,protein_g:80,fat_g:60,free_sugar_max_g:30,fibre_g:37,water_ml:2500,nutrition_reference:{}};}},
    ACMSCompanionAmiKnowledge:{async listSources(){return [];},async search(q,opt){calls.search.push({q,opt});return {version:'test',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,source_constraint:{mode:'none',source_ids:[]},evidence:[]};}},
    ACMSCompanionGeminiProvider:{async sendTurn(){calls.provider++;return {output_text:'ok',history:[],function_calls:[]};}}
  };window.window=window;window.globalThis=window;
  const sandbox={window,document,console,Object,String,Number,Array,RegExp,Error,Set,Map,Promise,Date,Intl,Math,Boolean,JSON};sandbox.globalThis=sandbox;
  vm.runInNewContext(chatSrc,sandbox,{filename:'companion-ami-chat.js'});
  const api=window.ACMSCompanionAmiChat;
  check('CLIENT-001 command parser recognizes /FM',()=>assert.equal(api.parseLearningCommand('/FM: homeostasis')?.id,'fm'));
  check('CLIENT-002 command parser recognizes /CnD case-insensitively',()=>assert.equal(api.parseLearningCommand('/cNd: demam 7 hari')?.id,'cnd'));
  check('CLIENT-003 command parser recognizes /Gizi',()=>assert.equal(api.parseLearningCommand('/Gizi: nilai status gizi saya')?.id,'gizi'));
  check('CLIENT-004 command parser recognizes /Diet',()=>assert.equal(api.parseLearningCommand('/Diet: susun strategi makan saya')?.id,'diet'));
  check('CLIENT-005 normal Ami prompt has no command',()=>assert.equal(api.parseLearningCommand('jelaskan demam'),null));
  await checkAsync('CLIENT-006 /CnD strips command from retrieval and uses cnd source profile',async()=>{calls.search.length=0;calls.profile=0;await api.buildContextSnapshot('/CnD: demam 7 hari dengan nyeri kepala');assert.equal(calls.search.length,1);assert.equal(calls.search[0].q,'demam 7 hari dengan nyeri kepala');assert.equal(calls.search[0].opt.commandMode,'cnd');assert.equal(calls.profile,0);});
  await checkAsync('CLIENT-007 /Gizi loads wellness profile and gizi source profile',async()=>{calls.search.length=0;calls.profile=0;const ctx=await api.buildContextSnapshot('/Gizi: nilai status gizi saya');assert.equal(calls.search[0].opt.commandMode,'gizi');assert.equal(calls.profile,1);assert.equal(ctx.context_scope,'wellness');});
  await checkAsync('CLIENT-008 /Diet loads wellness profile',async()=>{calls.search.length=0;calls.profile=0;const ctx=await api.buildContextSnapshot('/Diet: buat strategi makan saya');assert.equal(calls.search[0].opt.commandMode,'diet');assert.equal(calls.profile,1);assert.equal(ctx.context_scope,'wellness');});
  await checkAsync('CLIENT-009 default Ami retrieval remains command-neutral',async()=>{calls.search.length=0;await api.buildContextSnapshot('jelaskan patofisiologi demam');assert.equal(calls.search[0].opt.commandMode,null);});
  check('CLIENT-010 command selector fills input but does not send',()=>{calls.provider=0;api.selectLearningCommand('cnd');assert.equal(nodes.get('amiChatInput').value,'/CnD: ');assert.equal(calls.provider,0);assert.equal(nodes.get('amiCommandDrawer').open,false);});
}

// Knowledge ranking: instrument actual pure sourcePriority helper.
{
  let src=kbSrc.replace(/\n\}\)\(\);\s*$/,'\n  globalThis.__AMI_KB_CMD_TEST__={sourcePriority};\n})();');
  const sandbox={console,Object,String,Number,Array,RegExp,Error,Set,Map,Promise,Date,Intl,Math,Boolean,JSON,TextEncoder,window:{}};sandbox.globalThis=sandbox;
  vm.runInNewContext(src,sandbox,{filename:'companion-ami-knowledge.js'});
  const f=sandbox.__AMI_KB_CMD_TEST__.sourcePriority;
  const lecture={source_type:'lecture',title:'Lecture Foundation Physiology',year:2025};
  const guideline={source_type:'guideline',title:'Clinical Guideline',year:2025};
  const textbook={source_type:'textbook',title:'Pathophysiology of Disease',year:2018};
  check('KB-001 default ranking still favors guideline over lecture',()=>assert.ok(f(guideline,'demam',null)>f(lecture,'demam',null)));
  check('KB-002 /FM prioritizes relevant lecture over guideline',()=>assert.ok(f(lecture,'homeostasis','fm')>f(guideline,'homeostasis','fm')));
  check('KB-003 /CnD strongly boosts pathophysiology textbook',()=>assert.ok(f(textbook,'demam','cnd')>f(textbook,'demam',null)+4));
  check('KB-004 /Diet boosts nutrition source',()=>assert.ok(f({source_type:'lecture',title:'Clinical Nutrition and Diet',year:2025},'diet pasien','diet')>f({source_type:'lecture',title:'General Anatomy',year:2025},'diet pasien','diet')));
  check('KB-005 search accepts commandMode and forwards to owner retrieval',()=>assert.ok(/search\(query, \{ profile = null, maxEvidence = 6, commandMode = null \}/.test(kbSrc)&&/searchOwnerLibrary\(q,\{[^}]*commandMode/.test(kbSrc)));
}

// Worker behavior: instrument actual helpers.
{
  const workerDir=path.join(ROOT,'worker');
  const instrumented=path.join(workerDir,'.ami-cmd-001-test.mjs');
  let src=workerSrc;
  src=src.replace(/^import .*recovery-auth\.js.*$/m,'const handleRecoveryRequest=async()=>null; const handleInviteFinalizeRequest=async()=>null; const handleSelfRegistrationRequest=async()=>null;')
    .replace(/^import .*background-reminder\.js.*$/m,'const handleBackgroundReminderRequest=async()=>null; class ACMSBackgroundReminderScheduler {}')
    .replace(/^export \{ ACMSBackgroundReminderScheduler \};$/m,'');
  src=src.replace('export default {','export { detectAmiLearningCommand, amiLearningCommandInstruction, amiSearchPolicy, amiMedlinePlusPolicy, systemInstruction } ;\n\nexport default {');
  await fs.writeFile(instrumented,src,'utf8');
  try{
    const mod=await import(pathToFileURL(instrumented).href+`?t=${Date.now()}`);
    const input=(text)=>[{type:'user_input',content:[{type:'text',text}]}];
    const localMemory={mode:'ami_wellness',read_only:true,local_wellness_profile:'SCOPED_OUT',context_scope:'education',source_catalog:[],knowledge_context:{version:'kb',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,source_constraint:{mode:'none',source_ids:[]},evidence:[{source_id:'LECTURE_1',source_type:'lecture',source_provider:'owner_library',claim:'Demam terjadi...',public_citation_style:'generic_ami_reference'}]}};
    const noEvidence={...localMemory,knowledge_context:{...localMemory.knowledge_context,retrieval_status:'no_match',evidence:[]}};
    check('WORKER-001 detects Complaint and Disease command',()=>assert.equal(mod.detectAmiLearningCommand(input('/CnD: kasus demam'))?.id,'cnd'));
    check('WORKER-002 CnD contract explicitly says Complaint and Disease',()=>assert.ok(/COMPLAINT AND DISEASE/.test(mod.amiLearningCommandInstruction({id:'cnd'}))));
    check('WORKER-003 CnD separates fact from expected findings',()=>assert.ok(/FAKTA KASUS/.test(mod.amiLearningCommandInstruction({id:'cnd'}))&&/SUDAH ADA/.test(mod.amiLearningCommandInstruction({id:'cnd'}))));
    check('WORKER-004 CnD makes pathophysiology core',()=>assert.ok(/bagian inti/i.test(mod.amiLearningCommandInstruction({id:'cnd'}))));
    check('WORKER-005 CnD guards gold/reference standard',()=>assert.ok(/Gold standard\/reference standard hanya boleh disebut/.test(mod.amiLearningCommandInstruction({id:'cnd'}))));
    check('WORKER-006 FM contains tutorial problem-mechanism-basic-science structure',()=>{const x=mod.amiLearningCommandInstruction({id:'fm'});assert.ok(/Terminologi Baru/.test(x)&&/Problem\/Pertanyaan/.test(x)&&/Anatomi/.test(x)&&/Histologi/.test(x));});
    check('WORKER-007 Gizi distinguishes AKG from individual estimates',()=>assert.ok(/AKG sebagai acuan kelompok penduduk/.test(mod.amiLearningCommandInstruction({id:'gizi'}))));
    check('WORKER-008 Diet requires real user data',()=>assert.ok(/data user yang benar-benar tersedia/.test(mod.amiLearningCommandInstruction({id:'diet'}))));
    check('WORKER-009 default Ami system prompt does not enable learning command',()=>{const x=mod.systemInstruction('ami','unpaid',localMemory,{clinic_citation_mode:'generic'},null);assert.ok(!/AMI LEARNING COMMAND/.test(x));assert.ok(/KONTRAK DOKTER AMI ACMS/.test(x));});
    check('WORKER-010 CnD system prompt gets command contract only on command turn',()=>{const cmd=mod.detectAmiLearningCommand(input('/CnD: kasus demam'));const x=mod.systemInstruction('ami','unpaid',localMemory,{clinic_citation_mode:'generic'},cmd);assert.ok(/AMI LEARNING COMMAND \/CnD/.test(x));});
    check('ROUTE-001 /CnD with local curriculum evidence skips MedlinePlus enrichment',()=>{const p=mod.amiMedlinePlusPolicy(input('/CnD: jelaskan demam'),localMemory);assert.equal(p.enabled,false);assert.equal(p.reason,'learning_command_local_curriculum_priority');});
    check('ROUTE-002 /FM with local curriculum evidence skips MedlinePlus enrichment',()=>{const p=mod.amiMedlinePlusPolicy(input('/FM: homeostasis'),localMemory);assert.equal(p.enabled,false);assert.equal(p.reason,'learning_command_local_curriculum_priority');});
    check('ROUTE-003 /Gizi stays local/canonical',()=>{const p=mod.amiMedlinePlusPolicy(input('/Gizi: status gizi'),noEvidence);assert.equal(p.enabled,false);assert.ok(['learning_command_wellness_local_priority','personal_wellness_or_local_calculation'].includes(p.reason));});
    check('ROUTE-004 /Diet stays local/canonical',()=>{const p=mod.amiMedlinePlusPolicy(input('/Diet: susun pola makan'),noEvidence);assert.equal(p.enabled,false);assert.ok(['learning_command_wellness_local_priority','personal_wellness_or_local_calculation'].includes(p.reason));});
    check('ROUTE-005 CnD explicit reference-standard request activates current verification router',()=>{const p=mod.amiSearchPolicy(input('/CnD: apa gold standard diagnosis penyakit ini?'),localMemory);assert.equal(p.enabled,true);assert.equal(p.reason,'cnd_reference_standard_verification');});
    check('ROUTE-006 ordinary CnD with local evidence does not force Google search',()=>{const p=mod.amiSearchPolicy(input('/CnD: jelaskan patofisiologi demam'),localMemory);assert.equal(p.enabled,false);assert.equal(p.reason,'local_evidence_sufficient');});
  } finally {await fs.rm(instrumented,{force:true});}
}

check('WIRE-001 Gemini provider receives amiLearningCommand',()=>assert.ok(/runGeminiCompanionProvider\(env,\{[^}]*amiLearningCommand/.test(workerSrc)&&/systemInstruction\(personaId,serviceMode,effectiveMemoryContext,accountPolicy,amiLearningCommand\)/.test(workerSrc)));
check('WIRE-002 Mistral/Workers canonical request receives command instruction',()=>assert.ok(/system_instruction:systemInstruction\(personaId,serviceMode,effectiveMemoryContext,accountPolicy,amiLearningCommand\)/.test(workerSrc)));
check('WIRE-003 response provenance records command id',()=>assert.ok(/learning_command:amiLearningCommand\?\.id\|\|null/.test(workerSrc)));
check('GUARD-001 default answer path remains command-neutral when no prefix',()=>assert.ok(/const amiLearningCommand=personaId==="ami"\?detectAmiLearningCommand\(body\.input\):null/.test(workerSrc)));
check('GUARD-002 no database/auth/payment/system-maintainer command mutations introduced in Ami client',()=>assert.ok(!/payment|subscription|system-maintainer|recovery-auth|service_role/i.test(chatSrc)));

console.log(`\nAMI-CMD-001 RESULT ${pass} PASS / ${fail} FAIL`);
if(fail){console.log(JSON.stringify(failures,null,2));process.exit(1);}
