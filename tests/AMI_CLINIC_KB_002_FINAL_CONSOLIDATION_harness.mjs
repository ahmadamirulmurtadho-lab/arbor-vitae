import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const base='public/assets/ami-clinic-kb/';
const runtime=fs.readFileSync('public/assets/companion-ami-knowledge.js','utf8');
const context={window:{},fetch:async(url)=>{const name=String(url).split('/').pop().split('?')[0];return {ok:true,json:async()=>JSON.parse(fs.readFileSync(base+name,'utf8'))};}};
vm.createContext(context);vm.runInContext(runtime,context);
const kb=context.window.ACMSCompanionAmiKnowledge;await kb.ensureLoaded();
let pass=0;const t=(name,cond)=>{assert.ok(cond,name);console.log('PASS',name);pass++;};

const state=kb.getState();
t('final runtime version',state.version==='clinic-kb-runtime-005-owner-library-001a');
t('static entry count 290',state.entry_count===290);
t('legacy curated registry fallback remains 25 when owner manifest is unavailable in this harness',state.source_count===25);
t('source install pending zero',state.install_progress?.pending_count===0);
t('all required source runtime representations active',state.install_progress?.all_required_sources_active===true);

const cases=[
 ['physiology cardiac','jelaskan curah jantung stroke volume dan preload',['GUYTON_HALL_12','GANONG_24','SILVERTHORN_5','SHERWOOD_7']],
 ['physiology renal','filtrasi glomerulus reabsorpsi sekresi ginjal',['GUYTON_HALL_12','GANONG_24','SILVERTHORN_5','SHERWOOD_7']],
 ['physiology neuro','potensial aksi mielin neuron',['GUYTON_HALL_12','GANONG_24','SILVERTHORN_5','SHERWOOD_7']],
 ['anatomy terminology','apa beda medial lateral proksimal distal',['AMI_REF_LECTURE_001']],
 ['neuro anatomy','ganglia basal putamen kaudatus globus pallidus',['NETTER_NEURO_2002']],
 ['general anatomy','tingkat organisasi sel jaringan organ sistem',['MARTINI_NATH_9_2012']],
 ['nutrition plate','isi piringku sayur buah makanan pokok lauk',['ISI_PIRINGKU_GUIDE']],
 ['personal BMI reference','kategori imt bmi overweight obesitas',['WHO_BMI_ADULT']],
 ['pathophysiology','inflamasi edema mediator patofisiologi',['SILBERNAGL_LANG_PATHOPHYS','PRICE_WILSON_6_V1']],
 ['respiratory disease','asma bronkokonstriksi hiperresponsivitas inflamasi',['PRICE_WILSON_6_V2']],
 ['internal medicine','anamnesis pemeriksaan fisik penyakit dalam',['IPD_FKUI_ED6_2014']],
 ['infectious disease','pneumonia demam batuk sesak infeksi',['HARRISON_INFECTIOUS_2010']],
 ['travel medicine','malaria perjalanan nyamuk travel',['CDC_YELLOW_BOOK_2018']],
 ['hematology','anemia mikrositik mcv rdw retikulosit',['WILLIAMS_HEMATOLOGY_9_2017']],
 ['lecture cardiac marker','troponin biomarker jantung ckmb',['AMI_REF_LECTURE_003']],
 ['lecture fetal circulation','foramen ovale ductus arteriosus sirkulasi fetal',['AMI_REF_LECTURE_004']],
 ['lecture vascular','arteriol resistensi perifer kapiler vena',['AMI_REF_LECTURE_005']],
 ['lecture lymphatic','sistem limfatik limfe cairan jaringan',['AMI_REF_LECTURE_006']],
 ['lecture pharmacology','farmakokinetik farmakodinamik beta1 adrenergik',['AMI_REF_LECTURE_007']],
 ['lecture ECG','sadapan prekordial v1 v2 v3 v4 v5 v6 gelombang p',['AMI_REF_LECTURE_008']],
 ['lecture cardiac electricity','sa node av node purkinje pacemaker',['AMI_REF_LECTURE_009']]
];
for(const [name,q,ids] of cases){const r=await kb.search(q,{maxEvidence:6});t(`${name} retrieval matched`,r.retrieval_status==='matched');t(`${name} expected source`,r.evidence.some(e=>ids.includes(e.source_id)));}

const akgMale=await kb.search('berapa kebutuhan gizi energi protein air saya',{profile:{age:20,sex:'male',weight_kg:60,height_cm:168,activity_level:'moderate'},maxEvidence:6});
t('personal nutrition query injects AKG evidence',akgMale.evidence.some(e=>e.source_id==='PERMENKES_28_2019_AKG'));
t('AKG personal group male 19-29 present',akgMale.evidence.some(e=>/2650 kkal/.test(e.claim)&&/65 g/.test(e.claim)&&/2500 ml/.test(e.claim)));
const bmi=await kb.search('berapa kategori IMT BMI saya',{profile:{age:20,sex:'male',weight_kg:60,height_cm:168,activity_level:'moderate'},maxEvidence:6});
t('BMI query retrieves WHO reference',bmi.evidence.some(e=>e.source_id==='WHO_BMI_ADULT'));

const sources=JSON.parse(fs.readFileSync(base+'sources.json','utf8')).sources;
t('lecture public citation remains generic only',sources.filter(s=>s.source_type==='lecture').every(s=>s.public_citation_style==='generic_ami_reference'&&s.public_identity_policy==='generic_only'));
t('no original source flagged for runtime inclusion',sources.every(s=>s.runtime_original_file_included===false));

const html=fs.readFileSync('public/index.html','utf8');
t('final knowledge cache bust loaded',/companion-ami-knowledge\.js\?v=clinic-kb-runtime-005-owner-library-001a/.test(html));
t('personal health chat cache bust retained',/companion-ami-chat\.js\?v=ami-chat-(?:008-medlineplus-turn-evidence|009-provider-router-001d|010-citation-intent-clean-ux-r2)/.test(html));
const chat=fs.readFileSync('public/assets/companion-ami-chat.js','utf8');
t('001D makes Dokter Ami full-chat provider failure fail closed',!/buildLocalKnowledgeFallback\(clean,memoryContext,error\)/.test(chat)&&/seluruh provider yang diizinkan belum dapat menyelesaikan permintaan/.test(chat));
t('health profile loaded before provider',/profile=await profileOwner\(\)\?\.load/.test(chat));
t('account change guard retained',/ACCOUNT_CHANGED/.test(chat));
t('finance isolation retained',/Untuk data keuangan, gunakan Fifi\/Fafa/.test(chat));
const worker=fs.readFileSync('worker/index.js','utf8');
t('worker personal health read contract retained',/PERSONAL HEALTH READ/.test(worker));
t('worker personal BMI contract retained',/IMT PERSONAL/.test(worker));
t('worker personal nutrition contract retained',/GIZI PERSONAL/.test(worker));
t('worker AKG vs TDEE distinction retained',/TDEE\/BMR sebagai estimasi individual/.test(worker));

const inviteHash=crypto.createHash('sha256').update(fs.readFileSync('public/assets/invite-password.js')).digest('hex');
t('invitation implementation hash preserved',inviteHash==='9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5');

console.log(`RESULT ${pass}/${pass} PASS`);
