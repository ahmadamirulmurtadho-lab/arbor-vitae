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
  try{
    const text=await fs.readFile(full,'utf8');
    return {ok:true,status:200,json:async()=>JSON.parse(text),text:async()=>text};
  }catch(error){return {ok:false,status:404,json:async()=>{throw error;},text:async()=>''};}
};
const code=await fs.readFile(path.join(ASSETS,'companion-ami-knowledge.js'),'utf8');
vm.runInContext(code,context,{filename:'companion-ami-knowledge.js'});
const kb=window.ACMSCompanionAmiKnowledge;
check('runtime exported',Boolean(kb));
check('runtime version',kb?.version==='clinic-kb-runtime-005-owner-library-001a',kb?.version);
await kb.ensureLoaded();
const state=kb.getState();
check('owner source count 136',state.owner_library_source_count===136,JSON.stringify(state));
check('owner page records 17561',state.owner_library_page_records===17561,String(state.owner_library_page_records));
check('total source catalog 161',state.source_count===161,String(state.source_count));
const catalog=await kb.listSources();
check('catalog unique source ids',new Set(catalog.map(x=>x.source_id)).size===catalog.length,String(catalog.length));
check('catalog contains Kumar Clark',catalog.some(x=>x.source_id==='KUMAR_CLARK_ESSENTIALS_CLINICAL_MEDICINE_6E_2018'));
check('catalog contains IDAI tropical',catalog.some(x=>x.source_id==='IDAI_INFEKSI_PEDIATRI_TROPIS_ED2_2008'));
check('catalog serialized < 90k',JSON.stringify(catalog).length<90000,String(JSON.stringify(catalog).length));

const cases=[
  ['gagal jantung','gagal jantung dan patofisiologinya',['PERKI_GAGAL_JANTUNG_2023','LILLY_PATHOPHYSIOLOGY_HEART_DISEASE_5E_2011']],
  ['malaria anak','jelaskan malaria pada anak',['IDAI_INFEKSI_PEDIATRI_TROPIS_ED2_2008']],
  ['informed consent','jelaskan informed consent dan dasar etik hukumnya',['HANAFIAH_AMIR_ETIKA_KEDOKTERAN_HUKUM_KESEHATAN_ED4_2008']],
  ['pemeriksaan fisik','Bates physical examination abdomen',['BATES_GUIDE_PHYSICAL_EXAMINATION_8E']],
  ['diabetes mellitus','pedoman diabetes melitus tipe 2',['PERKENI_DMT2_2021','KEMENKES_PPK_FKTP_2022']]
];
for(const [name,q,expected] of cases){
  const r=await kb.searchOwnerLibrary(q,{maxEvidence:6});
  check(`${name}: evidence exists`,r.length>0,JSON.stringify(r.slice(0,2)));
  check(`${name}: expected source`,r.some(x=>expected.includes(x.source_id)),r.map(x=>x.source_id).join(','));
  check(`${name}: page citation`,r.every(x=>/PDF p\.\d+/.test(x.public_citation)),r.map(x=>x.public_citation).join(' | '));
  check(`${name}: owner provider`,r.every(x=>x.source_provider==='owner_library'));
  check(`${name}: claims bounded`,r.every(x=>x.claim.length>0&&x.claim.length<=650));
}
const law=await kb.searchOwnerLibrary('apa hukum informed consent dan peraturan yang berlaku',{maxEvidence:6});
check('legal source caution propagated',law.some(x=>x.safety_scope.includes('current_verification_required')),law.map(x=>x.safety_scope).join(','));
const combined=await kb.search('gagal jantung dan mekanismenya',{maxEvidence:6});
check('combined search source-bound',combined.source_bound===true&&combined.retrieval_status==='matched');
check('combined search owner evidence',combined.evidence.some(x=>x.source_provider==='owner_library'),combined.evidence.map(x=>x.source_id).join(','));


const html=await fs.readFile(path.join(ROOT,'public','index.html'),'utf8');
check('owner runtime cache bust loaded',/companion-ami-knowledge\.js\?v=clinic-kb-runtime-005-owner-library-001a/.test(html));
const worker=await fs.readFile(path.join(ROOT,'worker','index.js'),'utf8');
check('worker source catalog cap expanded',/value\.slice\(0,220\)/.test(worker));
check('worker owner-library safety contract present',/OWNER LIBRARY JSON 001–007/.test(worker));
check('worker current law search sensitivity present',/undang\[- \]\?undang|medikolegal/.test(worker));

const manifest=JSON.parse(await fs.readFile(path.join(ASSETS,'ami-owner-library-v1','manifest.json'),'utf8'));
let pageCount=0,textChars=0;
for(const source of manifest.sources){
  for(const shard of source.shards){
    const data=JSON.parse(await fs.readFile(path.join(ASSETS,'ami-owner-library-v1',shard.path),'utf8'));
    pageCount+=data.pages.length;
    for(const p of data.pages)if(typeof p.text==='string')textChars+=[...p.text].length;
  }
}
check('derived page parity',pageCount===manifest.page_records,`${pageCount}/${manifest.page_records}`);
check('derived text-char parity',textChars===manifest.text_chars,`${textChars}/${manifest.text_chars}`);

const passed=checks.filter(x=>x.pass).length;
console.log(JSON.stringify({work_package:'AMI_OWNER_LIBRARY_RUNTIME_001A',passed,total:checks.length,failed:checks.filter(x=>!x.pass)},null,2));
