import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ASSETS=path.join(ROOT,'public','assets');
const checks=[];
function check(name,pass,detail=''){checks.push({name,pass:Boolean(pass),detail:String(detail??'')});if(!pass)process.exitCode=1;}
const window={};
const context=vm.createContext({window,console,TextEncoder,Set,Map,Object,Array,String,Number,Math,Boolean,Promise,RegExp,JSON,Date,Intl,Error});
context.fetch=async (url)=>{
  const clean=String(url).split('?')[0].replace(/^\.\//,'');
  const full=path.join(ROOT,'public',clean);
  try{const text=await fs.readFile(full,'utf8');return {ok:true,status:200,json:async()=>JSON.parse(text),text:async()=>text};}
  catch(error){return {ok:false,status:404,json:async()=>{throw error;},text:async()=>''};}
};
const code=await fs.readFile(path.join(ASSETS,'companion-ami-knowledge.js'),'utf8');
vm.runInContext(code,context,{filename:'companion-ami-knowledge.js'});
const kb=window.ACMSCompanionAmiKnowledge;
check('runtime exported',Boolean(kb));
check('runtime version 008-010',kb?.version==='clinic-kb-runtime-008-owner-library-008-010',kb?.version);
await kb.ensureLoaded();
const state=kb.getState();
check('owner source count 373',state.owner_library_source_count===373,JSON.stringify(state));
check('owner units 60785',state.owner_library_page_records===60785,String(state.owner_library_page_records));
check('owner visual pending 6411',state.owner_library_visual_pending_pages===6411,String(state.owner_library_visual_pending_pages));
const catalog=await kb.listSources();
check('catalog unique source ids',new Set(catalog.map(x=>x.source_id)).size===catalog.length,String(catalog.length));
for(const id of ['ROBBINS_BASIC_PATHOLOGY_9E_ID_2013','SPEROFF_CLINICAL_GYNECOLOGIC_ENDOCRINOLOGY_INFERTILITY_9E_2020','WARD_MILLEDGE_WEST_HIGH_ALTITUDE_MEDICINE_PHYSIOLOGY_6E_2021','KAPLAN_SADOCK_PSIKIATRI_KLINIS_ED2_ID','ADAM1_PENYAKIT_DALAM_116459_AMAYLIA_PENDEKATAN_DIAGNOSTIK_LIMFADENOPATI_E6969CB3','ADAM2_3AD5B84EAB8E8DE9']){
  check(`catalog contains ${id}`,catalog.some(x=>x.source_id===id));
}

const explicitCases=[
  ['Robbins printed-page citation','ROBBINS_BASIC_PATHOLOGY_9E_ID_2013','Robbins metaplasia bronkus perokok',/hlm\.\s*\d+\s*\(PDF p\.\d+\)/i],
  ['Speroff transparent PDF locator','SPEROFF_CLINICAL_GYNECOLOGIC_ENDOCRINOLOGY_INFERTILITY_9E_2020','Speroff steroidogenesis cholesterol pregnenolone P450scc',/PDF p\.\d+ \(nomor halaman cetak tidak terverifikasi\)/i],
  ['Ward printed-page citation','WARD_MILLEDGE_WEST_HIGH_ALTITUDE_MEDICINE_PHYSIOLOGY_6E_2021','Ward Milledge high altitude acclimatization ventilation',/hlm\.\s*\d+\s*\(PDF p\.\d+\)/i],
  ['Kaplan mapped printed-page citation','KAPLAN_SADOCK_PSIKIATRI_KLINIS_ED2_ID','Kaplan Sadock riwayat penyakit sekarang keluhan utama',/hlm\.\s*\d+\s*\(PDF p\.\d+\)/i],
  ['Adam1 slide locator','ADAM1_PENYAKIT_DALAM_116459_AMAYLIA_PENDEKATAN_DIAGNOSTIK_LIMFADENOPATI_E6969CB3','Amaylia limfadenopati pendekatan diagnostik',/slide\s+\d+/i],
  ['Adam2 slide locator','ADAM2_3AD5B84EAB8E8DE9','demam typhoid diagnosis anak',/slide\s+\d+/i]
];
for(const [name,id,q,re] of explicitCases){
  const rows=await kb.searchOwnerLibrary(q,{maxEvidence:5,sourceIds:[id],allowSourceFallback:true});
  check(`${name}: evidence`,rows.length>0,JSON.stringify(rows.slice(0,1)));
  check(`${name}: source`,rows.every(x=>x.source_id===id),rows.map(x=>x.source_id).join(','));
  check(`${name}: locator label`,rows.some(x=>re.test(x.locator_label||'')),rows.map(x=>x.locator_label).join(' | '));
  check(`${name}: citation mirrors locator`,rows.some(x=>re.test(x.public_citation||'')),rows.map(x=>x.public_citation).join(' | '));
}

const cnd=await kb.search('/CnD: demam typhoid anak patofisiologi diagnosis banding',{maxEvidence:8,commandMode:'cnd'});
check('CnD uses expanded owner-library sources',cnd.evidence.some(x=>/^ADAM[12]_/.test(x.source_id)||['ROBBINS_BASIC_PATHOLOGY_9E_ID_2013','KAPLAN_SADOCK_PSIKIATRI_KLINIS_ED2_ID'].includes(x.source_id)),cnd.evidence.map(x=>x.source_id).join(','));
check('new evidence remains source-bound',cnd.evidence.filter(x=>x.source_provider==='owner_library').every(x=>x.public_citation&&x.locator_label));

const manifest=JSON.parse(await fs.readFile(path.join(ASSETS,'ami-owner-library-v1','manifest.json'),'utf8'));
check('manifest runtime 001b',manifest.version==='ami-owner-library-runtime-001b-transparent-locator',manifest.version);
check('manifest sources 373',manifest.source_count===373,String(manifest.source_count));
check('manifest units 60785',manifest.page_records===60785,String(manifest.page_records));
check('manifest text chars 109059482',manifest.text_chars===109059482,String(manifest.text_chars));
check('libraries 001-010',Array.isArray(manifest.derived_from)&&manifest.derived_from.length===10,JSON.stringify(manifest.derived_from));
check('transparent locator policy',manifest.runtime_policy?.transparent_locator_citation===true);
check('cross library dedupe policy',manifest.runtime_policy?.exact_byte_cross_library_deduplication===true);
const integrity=JSON.parse(await fs.readFile(path.join(ASSETS,'ami-owner-library-v1','integrity.json'),'utf8'));
check('six cross-library duplicates skipped',Array.isArray(integrity.cross_library_duplicates_skipped)&&integrity.cross_library_duplicates_skipped.length===6,JSON.stringify(integrity.cross_library_duplicates_skipped));

let unitCount=0,textChars=0;
for(const source of manifest.sources){
  for(const shard of source.shards){
    const data=JSON.parse(await fs.readFile(path.join(ASSETS,'ami-owner-library-v1',shard.path),'utf8'));
    unitCount+=data.pages.length;
    for(const u of data.pages)if(typeof u.text==='string')textChars+=[...u.text].length;
  }
}
check('runtime unit parity',unitCount===manifest.page_records,`${unitCount}/${manifest.page_records}`);
check('runtime text parity',textChars===manifest.text_chars,`${textChars}/${manifest.text_chars}`);
const html=await fs.readFile(path.join(ROOT,'public','index.html'),'utf8');
check('cache bust updated',/companion-ami-knowledge\.js\?v=clinic-kb-runtime-008-owner-library-008-010/.test(html));
const worker=await fs.readFile(path.join(ROOT,'worker','index.js'),'utf8');
check('worker JSON 001-010 contract',/OWNER LIBRARY JSON 001–010/.test(worker));
check('worker transparent locator contract',/jangan mengarang nomor halaman buku/.test(worker));

const passed=checks.filter(x=>x.pass).length;
console.log(JSON.stringify({work_package:'AMI_OWNER_LIBRARY_RUNTIME_001B',passed,total:checks.length,failed:checks.filter(x=>!x.pass)},null,2));
