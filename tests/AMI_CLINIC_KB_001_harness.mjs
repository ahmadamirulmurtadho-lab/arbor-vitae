import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const pub=path.join(root,'public');
const assets=path.join(pub,'assets');
let pass=0;
function ok(name,fn){try{fn();console.log(`PASS ${name}`);pass++;}catch(e){console.error(`FAIL ${name}: ${e.message}`);process.exitCode=1;}}

const sources=JSON.parse(fs.readFileSync(path.join(assets,'ami-clinic-kb','sources.json'),'utf8'));
const cvs=JSON.parse(fs.readFileSync(path.join(assets,'ami-clinic-kb','knowledge-cardiovascular-001.json'),'utf8'));
const akg=JSON.parse(fs.readFileSync(path.join(assets,'ami-clinic-kb','akg-2019.json'),'utf8'));
const worker=fs.readFileSync(path.join(root,'worker','index.js'),'utf8');
const amiChat=fs.readFileSync(path.join(assets,'companion-ami-chat.js'),'utf8');
const index=fs.readFileSync(path.join(pub,'index.html'),'utf8');

ok('registry source-bound',()=>assert.equal(sources.policy.source_bound,true));
ok('runtime PDFs not bundled by registry',()=>assert.ok(sources.sources.every(s=>s.runtime_original_file_included===false)));
ok('lecture citations generic',()=>assert.ok(sources.sources.filter(s=>s.source_type==='lecture').every(s=>s.public_citation==='Berdasarkan bahan rujukan Ami'&&s.public_identity_policy==='generic_only')));
ok('public lecture registry hides lecturer identity',()=>{const raw=fs.readFileSync(path.join(assets,'ami-clinic-kb','sources.json'),'utf8');assert.doesNotMatch(raw,/Diana|Tuty|Wardaya|Afifa|Edwina|Suryaguna|Yanwirasti|UPN|LAKESPRA/i);});
ok('official Kemenkes citation explicit',()=>{const s=sources.sources.find(s=>s.source_id==='PERMENKES_28_2019_AKG');assert.equal(s.public_citation_style,'explicit');assert.match(s.public_citation,/2019/);});
ok('cardiovascular seed populated',()=>assert.ok(cvs.entries.length>=30));
ok('all knowledge entries have provenance and citation',()=>assert.ok(cvs.entries.every(e=>e.source_id&&e.claim&&e.public_citation&&e.public_citation_style)));
ok('AKG population average exact',()=>{assert.equal(akg.population_average.energy_kcal_per_person_per_day,2100);assert.equal(akg.population_average.protein_g_per_person_per_day,57);});
ok('AKG male 19-29 row exact',()=>{const r=akg.rows.find(r=>r.sex==='male'&&r.age_min_years===19);assert.deepEqual([r.energy_kcal,r.protein_g,r.fat_total_g,r.carbohydrate_g,r.fibre_g,r.water_ml],[2650,65,75,430,37,2500]);});
ok('AKG female 19-29 row exact',()=>{const r=akg.rows.find(r=>r.sex==='female'&&r.age_min_years===19);assert.deepEqual([r.energy_kcal,r.protein_g,r.fat_total_g,r.carbohydrate_g,r.fibre_g,r.water_ml],[2250,60,65,360,32,2350]);});
ok('worker has source-first hard rule',()=>assert.match(worker,/SOURCE-FIRST HARD RULE/));
ok('worker has no-source guard',()=>assert.match(worker,/fixedAmiNoSourceResponse/));
ok('worker has deterministic source decoration',()=>assert.match(worker,/decorateAmiSourceText/));
ok('worker blocks definitive diagnosis/prescribing',()=>{assert.match(worker,/Jangan mengklaim diagnosis definitif/);assert.match(worker,/Jangan memberi resep atau dosis individual/);});
ok('worker generic lecture identity stays hidden',()=>assert.match(worker,/jangan bocorkan identitas internal source_id, nama dosen, institusi, tahun, atau file/));
ok('worker only generic citation when evidence allows it',()=>assert.match(worker,/public_citation_style === "generic_ami_reference"/));
ok('Ami chat retrieves KB before Gemini',()=>{assert.match(amiChat,/knowledge\(\)\?\.search/);assert.match(amiChat,/buildContextSnapshot\(clean\)/);});
ok('index loads KB before Ami chat',()=>assert.ok(index.indexOf('companion-ami-knowledge.js')<index.indexOf('companion-ami-chat.js')));

// Runtime search test using stubbed fetch.
const sandbox={window:{},console,fetch:async(url)=>{
  const name=String(url).split('/').pop().split('?')[0];
  const file=path.join(assets,'ami-clinic-kb',name);
  return {ok:true,status:200,json:async()=>JSON.parse(fs.readFileSync(file,'utf8'))};
}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(assets,'companion-ami-knowledge.js'),'utf8'),sandbox);
const kb=sandbox.window.ACMSCompanionAmiKnowledge;

const heart=await kb.search('dimana letak jantung');
ok('runtime retrieval heart matched',()=>{assert.equal(heart.retrieval_status,'matched');assert.ok(heart.evidence.some(e=>e.id==='cvs-heart-location'));assert.ok(heart.evidence.some(e=>e.public_citation_style==='generic_ami_reference'));});
const troponin=await kb.search('apa itu troponin dan kenapa dipakai');
ok('runtime retrieval troponin matched',()=>{assert.equal(troponin.retrieval_status,'matched');assert.ok(troponin.evidence.some(e=>/troponin/i.test(e.claim)));});
const diet=await kb.search('berapa kebutuhan protein dan air saya',{profile:{age:20,sex:'male'}});
ok('runtime AKG profile retrieval',()=>{assert.equal(diet.retrieval_status,'matched');const e=diet.evidence.find(e=>e.source_id==='PERMENKES_28_2019_AKG');assert.ok(e);assert.match(e.claim,/2650 kkal/);assert.match(e.claim,/65 g/);assert.match(e.claim,/2500 ml/);});
const unknown=await kb.search('apa penyebab psoriasis vulgaris');
ok('runtime unknown topic no-match',()=>assert.equal(unknown.retrieval_status,'no_match'));
const casual=await kb.search('halo');
ok('runtime casual no citation required',()=>{assert.equal(casual.query_kind,'casual');assert.equal(casual.retrieval_status,'not_required');});

console.log(`RESULT ${pass}/23 PASS`);
if(process.exitCode) process.exit(process.exitCode);
