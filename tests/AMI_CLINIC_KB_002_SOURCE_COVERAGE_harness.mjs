import fs from 'node:fs';
import assert from 'node:assert/strict';

const base='public/assets/ami-clinic-kb';
const sources=JSON.parse(fs.readFileSync(`${base}/sources.json`,'utf8'));
const progress=JSON.parse(fs.readFileSync(`${base}/install-progress.json`,'utf8'));
const akg=JSON.parse(fs.readFileSync(`${base}/akg-2019.json`,'utf8'));
const packs=[
  'knowledge-cardiovascular-001.json',
  'knowledge-physiology-core-002.json',
  'knowledge-anatomy-neuro-nutrition-003.json',
  'knowledge-pathophys-clinical-004.json'
].map(name=>JSON.parse(fs.readFileSync(`${base}/${name}`,'utf8')));

let pass=0;
function t(name, cond){assert.ok(cond,name);console.log('PASS',name);pass++;}

const registryIds=new Set(sources.sources.map(s=>s.source_id));
const runtimeIds=new Set([akg.source_id]);
let entryCount=0;
for(const pack of packs){
  for(const e of (pack.entries||[])){
    entryCount++;
    runtimeIds.add(e.source_id);
    t(`entry ${e.id} has source_id`, typeof e.source_id==='string' && e.source_id.length>0);
    t(`entry ${e.id} source registered`, registryIds.has(e.source_id));
    t(`entry ${e.id} claim bounded`, typeof e.claim==='string' && e.claim.length>0 && e.claim.length<=1200);
    t(`entry ${e.id} citation policy`, ['explicit','generic_ami_reference'].includes(e.public_citation_style));
  }
}

t('registry has 25 sources (24 Founder-supplied + WHO BMI)', registryIds.size===25);
t('runtime knowledge has 290 static entries', entryCount===290);
t('all registered source IDs represented in runtime', [...registryIds].every(id=>runtimeIds.has(id)));
t('no unregistered runtime source IDs', [...runtimeIds].every(id=>registryIds.has(id)));
t('progress pending_count zero', progress.pending_count===0);
t('progress all_required_sources_active true', progress.all_required_sources_active===true);
t('progress covers 25 sources', new Set(progress.sources.map(s=>s.source_id)).size===25);
t('progress records 24 Founder-supplied sources', progress.founder_supplied_source_count===24);
t('progress records one external verified reference', progress.external_verified_reference_count===1);
t('lecture identities remain generic in public registry', sources.sources.filter(s=>s.source_type==='lecture').every(s=>s.public_identity_policy==='generic_only' && s.public_citation==='Berdasarkan bahan rujukan Ami'));
t('original source files not declared included', sources.sources.every(s=>s.runtime_original_file_included===false));

const publicFiles=fs.readdirSync('public',{recursive:true}).map(x=>String(x));
t('no PDF source bundled in public', publicFiles.every(x=>!x.toLowerCase().endsWith('.pdf')));

console.log(`RESULT ${pass}/${pass} PASS`);
