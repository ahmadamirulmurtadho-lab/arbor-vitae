import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
let pass=0,fail=0;
function check(name,cond,detail=''){
  if(cond){console.log(`PASS ${name}`);pass++;}
  else{console.error(`FAIL ${name}${detail?` :: ${detail}`:''}`);fail++;}
}

// --- Client chat behavior: actual source functions instrumented from candidate file ---
{
  const file=path.join(root,'public/assets/companion-ami-chat.js');
  let src=await fs.readFile(file,'utf8');
  src=src.replace(/\n\}\)\(\);\s*$/,'\n  globalThis.__AMI_CHAT_TEST__={retrievalQueryForFollowUp,contextScopeForQuery,buildContextSnapshot,messages};\n})();');
  const sandbox={
    console,
    window:{
      addEventListener(){},
      innerWidth:1200,
      matchMedia(){return {matches:false};},
      requestAnimationFrame(fn){if(typeof fn==='function')fn();},
      ACMS_APP_BRIDGE:{getCurrentUser(){return {id:'owner-a'};}},
      ACMSCompanionAmiProfile:{async load(){return null;}}
    },
    document:{readyState:'loading',addEventListener(){},getElementById(){return null;}},
    Object,Array,Set,String,Number,Boolean,RegExp,Math,Date,JSON,Intl
  };
  sandbox.globalThis=sandbox;
  vm.runInNewContext(src,sandbox,{filename:'companion-ami-chat.js'});
  const t=sandbox.__AMI_CHAT_TEST__;

  t.messages.length=0;
  t.messages.push({role:'user',text:'AKG saya berapa?'},{role:'assistant',text:'...'}, {role:'user',text:'Kalau demam ini mekanismenya gimana?'});
  const standalone=t.retrievalQueryForFollowUp('Kalau demam ini mekanismenya gimana?');
  check('TURN-001 new fever topic does not inherit prior AKG query', standalone==='Kalau demam ini mekanismenya gimana?', standalone);

  t.messages.length=0;
  t.messages.push({role:'user',text:'Jelaskan mekanisme demam'},{role:'assistant',text:'...'}, {role:'user',text:'Dari buku mana?'});
  const sourceFollowup=t.retrievalQueryForFollowUp('Dari buku mana?');
  check('TURN-002 explicit source follow-up binds to prior topic', sourceFollowup.includes('Jelaskan mekanisme demam')&&sourceFollowup.includes('Pertanyaan sumber lanjutan'));

  t.messages.length=0;
  t.messages.push({role:'user',text:'Jelaskan syok distributif'},{role:'assistant',text:'...'}, {role:'user',text:'Itu kenapa?'});
  const lowInfo=t.retrievalQueryForFollowUp('Itu kenapa?');
  check('TURN-003 low-information referential follow-up keeps prior topic', lowInfo.includes('Jelaskan syok distributif'));

  check('SCOPE-001 fever education excludes personal wellness bundle', t.contextScopeForQuery('Jelaskan patofisiologi demam')==='education');
  check('SCOPE-002 personal calorie question activates wellness scope', t.contextScopeForQuery('Berapa kebutuhan kalori saya?')==='wellness');
  check('SCOPE-003 personal blood pressure question activates records scope', t.contextScopeForQuery('Tolong cek tekanan darah saya')==='records');

  let searchCalls=0;
  sandbox.window.ACMSCompanionAmiKnowledge={
    async listSources(){return Object.freeze([]);},
    async search(q){searchCalls+=1;return Object.freeze({version:'clinic-kb-runtime-003-turn-scoped-sources',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'matched',local_result_relevant:false,evidence:Object.freeze([{id:'ev-fever',source_id:'HARRISON_INFECTIOUS_2010',public_citation_style:'explicit',public_citation:"Harrison's Infectious Diseases (2010)",claim:'Demam.'}])});}
  };
  t.messages.length=0;
  t.messages.push({role:'user',text:'Jelaskan mekanisme demam'});
  const firstCtx=await t.buildContextSnapshot('Jelaskan mekanisme demam');
  t.messages.push({role:'assistant',text:'...'},{role:'user',text:'Dari buku mana?'});
  const sourceCtx=await t.buildContextSnapshot('Dari buku mana?');
  check('TURN-004 source-detail follow-up reuses exact previous evidence without reranking',searchCalls===1&&sourceCtx.knowledge_context===firstCtx.knowledge_context,`searchCalls=${searchCalls}`);
}

// --- Registry completeness ---
const catalogJson=JSON.parse(await fs.readFile(path.join(root,'public/assets/ami-clinic-kb/sources.json'),'utf8'));
const catalog=(catalogJson.sources||[]).map((s)=>({
  source_id:s.source_id,
  source_type:s.source_type,
  title:s.title,
  year:s.year,
  edition:s.edition,
  public_citation:s.public_citation,
  public_citation_style:s.public_citation_style
}));
check('REG-001 source registry contains 25 sources',catalog.length===25,`count=${catalog.length}`);
check('REG-002 lecture registry contains 9 lecture/PPT sources',catalog.filter(x=>x.source_type==='lecture').length===9);

// --- Actual local knowledge retrieval: AKG turn must not contaminate a new fever turn ---
{
  const knowledgeFile=path.join(root,'public/assets/companion-ami-knowledge.js');
  const knowledgeSrc=await fs.readFile(knowledgeFile,'utf8');
  const publicRoot=path.join(root,'public');
  const sandbox={
    console,window:{},Object,Array,Set,String,Number,Boolean,RegExp,Math,Date,JSON,Intl,
    fetch:async (url)=>{
      const clean=String(url).split('?')[0].replace(/^\.\//,'');
      const file=path.join(publicRoot,clean);
      try{return {ok:true,status:200,json:async()=>JSON.parse(await fs.readFile(file,'utf8'))};}
      catch{return {ok:false,status:404,json:async()=>({})};}
    }
  };
  sandbox.globalThis=sandbox;
  vm.runInNewContext(knowledgeSrc,sandbox,{filename:'companion-ami-knowledge.js'});
  const kb=sandbox.window.ACMSCompanionAmiKnowledge;
  const akg=await kb.search('AKG saya berapa?',{profile:{age:20,sex:'male'},maxEvidence:6});
  const fever=await kb.search('Kalau demam ini mekanismenya gimana?',{profile:null,maxEvidence:6});
  check('TURN-005 actual AKG retrieval resolves AKG evidence',akg.evidence.some((item)=>item.source_id==='PERMENKES_28_2019_AKG'));
  check('TURN-006 actual new fever retrieval excludes prior AKG evidence',fever.evidence.length>0&&!fever.evidence.some((item)=>item.source_id==='PERMENKES_28_2019_AKG'),fever.evidence.map((item)=>item.source_id).join(','));
}

// --- Worker behavior: instrument actual candidate worker source ---
{
  const workerDir=path.join(root,'worker');
  const original=path.join(workerDir,'index.js');
  const instrumented=path.join(workerDir,'.ami-source-context-test.mjs');
  let src=await fs.readFile(original,'utf8');
  src=src.replace(/^import .*recovery-auth\.js.*$/m,'const handleRecoveryRequest=async()=>null; const handleInviteFinalizeRequest=async()=>null;').replace(/^import .*background-reminder\.js.*$/m,'const handleBackgroundReminderRequest=async()=>null; class ACMSBackgroundReminderScheduler {}').replace(/^export \{ ACMSBackgroundReminderScheduler \};$/m,'');
  src=src.replace('export default {','export { amiBibliographyResponse, decorateAmiSourceText, cleanAmiWellnessContext, isAmiSourceDetailRequest, isAmiBibliographyListRequest };\n\nexport default {');
  await fs.writeFile(instrumented,src,'utf8');
  try{
    const mod=await import(pathToFileURL(instrumented).href+`?t=${Date.now()}`);
    const input=(text)=>[{type:'user_input',content:[{type:'text',text}]}];
    const memory={source_catalog:catalog,knowledge_context:{evidence:[]}};

    const transparent=mod.amiBibliographyResponse(input('List pustaka yang dipakai Dokter Ami'),memory,'transparent');
    check('BIB-001 transparent lists full registry plus approved external enrichment',transparent?.split('\n').filter(l=>/^\d+\./.test(l)).length===26&&/MedlinePlus\.gov/.test(transparent));
    check('BIB-002 transparent includes lecture/PPT identity',/Yanwirasti/.test(transparent)&&/Wardaya/.test(transparent),transparent);
    check('BIB-003 transparent includes textbook identity',/Guyton/.test(transparent));

    const hybrid=mod.amiBibliographyResponse(input('List pustaka yang dipakai Dokter Ami'),memory,'hybrid');
    check('BIB-004 hybrid lists books only',/Guyton/.test(hybrid)&&/CDC Yellow Book/.test(hybrid)&&!/Permenkes|WHO|Isi Piringku/.test(hybrid),hybrid);
    check('BIB-005 hybrid hides lecture/PPT identities',!/Yanwirasti|Wardaya|Diana Agustini|Edwina/.test(hybrid),hybrid);

    const generic=mod.amiBibliographyResponse(input('Daftar referensi yang dipakai Dokter Ami'),memory,'generic');
    check('BIB-006 generic hides identities',/25 rujukan lokal/.test(generic)&&!/Guyton|Yanwirasti/.test(generic));

    const off=mod.amiBibliographyResponse(input('Daftar referensi yang dipakai Dokter Ami'),memory,'off');
    check('BIB-007 off blocks bibliography display',/Nonaktif/.test(off)&&!/Guyton|Yanwirasti/.test(off));

    const currentEvidence={evidence:[
      {source_id:'AMI_REF_LECTURE_004',source_type:'lecture',public_citation_style:'generic_ami_reference',public_citation:'Berdasarkan bahan rujukan Ami'},
      {source_id:'GUYTON_HALL_12',source_type:'textbook',public_citation_style:'explicit',public_citation:'Guyton & Hall, edisi ke-12 (2011)'}
    ]};
    const transDetail=mod.decorateAmiSourceText('Mekanismenya seperti ini.',currentEvidence,{citationMode:'transparent',sourceDetailRequest:true});
    check('CITE-001 transparent current-turn citation shows PPT + book',/Wardaya/.test(transDetail)&&/Guyton/.test(transDetail),transDetail);

    const hybridDetail=mod.decorateAmiSourceText('Mekanismenya seperti ini.',currentEvidence,{citationMode:'hybrid',sourceDetailRequest:true});
    check('CITE-002 hybrid current-turn citation shows book only',/Guyton/.test(hybridDetail)&&!/Wardaya|bahan kuliah\/PPT/.test(hybridDetail),hybridDetail);

    const staleModel='Demam terjadi karena perubahan set point.\n\nRujukan: Kementerian Kesehatan RI, Permenkes No. 28 Tahun 2019.';
    const feverEvidence={evidence:[{source_id:'HARRISON_INFECTIOUS_2010',public_citation_style:'explicit',public_citation:"Harrison's Infectious Diseases (2010)"}]};
    const isolated=mod.decorateAmiSourceText(staleModel,feverEvidence,{citationMode:'transparent'});
    check('CITE-003 stale AKG source line is stripped from new fever turn',!/Permenkes|AKG/.test(isolated)&&/Harrison/.test(isolated),isolated);

    const offDetail=mod.decorateAmiSourceText('Jawaban singkat.',currentEvidence,{citationMode:'off',sourceDetailRequest:true,searchUsed:true});
    check('CITE-004 off mode reveals no source identity',!/Wardaya|Guyton|penelusuran tambahan/.test(offDetail)&&/Nonaktif/.test(offDetail),offDetail);

    const scoped=mod.cleanAmiWellnessContext({mode:'ami_wellness',read_only:true,local_wellness_profile:'SCOPED_OUT',context_scope:'education',source_catalog:catalog,knowledge_context:{version:'clinic-kb-runtime-003-turn-scoped-sources',source_bound:true,query_kind:'medical_or_wellness',retrieval_status:'no_match',local_result_relevant:false,evidence:[]}});
    check('CTX-001 education scope keeps source registry but removes personal canonical wellness data',scoped?.local_wellness_profile==='SCOPED_OUT'&&Array.isArray(scoped?.source_catalog)&&!('canonical' in scoped));
  } finally {
    await fs.rm(instrumented,{force:true});
  }
}

// --- Cache-bust + policy text static gates ---
const html=await fs.readFile(path.join(root,'public/index.html'),'utf8');
check('CACHE-001 Ami knowledge cache-bust updated',html.includes('companion-ami-knowledge.js?v=clinic-kb-runtime-005-owner-library-001a'));
check('CACHE-002 Ami chat cache-bust updated',/companion-ami-chat\.js\?v=ami-chat-(?:008-medlineplus-turn-evidence|009-provider-router-001d|010-citation-intent-clean-ux-r2)/.test(html));
check('UI-001 citation mode labels match Founder contract',html.includes('Transparan — tampilkan buku dan bahan kuliah/PPT')&&html.includes('Hybrid — tampilkan buku saja, sembunyikan PPT/rujukan non-buku')&&html.includes('Off — sembunyikan seluruh sitasi publik'));

console.log(`\nRESULT ${pass} PASS / ${fail} FAIL`);
if(fail)process.exit(1);
