import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','public');
const src=await fs.readFile(path.join(ROOT,'assets/companion-ami-knowledge.js'),'utf8');
const window={};
async function fetchLocal(url){
  const raw=String(url||'').split('?')[0].replace(/^\.\//,'');
  const file=path.join(ROOT,raw);
  try{const text=await fs.readFile(file,'utf8');return {ok:true,status:200,async json(){return JSON.parse(text);}};}
  catch{return {ok:false,status:404,async json(){return {};}};}
}
const sandbox={window,console,Object,String,Number,Array,RegExp,Error,Set,Map,Promise,Date,Intl,Math,Boolean,JSON,TextEncoder,fetch:fetchLocal};
sandbox.globalThis=sandbox;
vm.runInNewContext(src,sandbox,{filename:'companion-ami-knowledge.js'});
const kb=window.ACMSCompanionAmiKnowledge;
let pass=0;
async function check(name,fn){await fn();console.log(`PASS ${name}`);pass++;}

await check('FM retrieves grounded lecture/textbook evidence',async()=>{
  const r=await kb.search('homeostasis membran sel fisiologi',{maxEvidence:8,commandMode:'fm'});
  assert.equal(r.retrieval_status,'matched');
  assert.ok(r.evidence.length>0);
  assert.ok(r.evidence.some(e=>['lecture','textbook','atlas'].includes(String(e.source_type||''))));
});
await check('CnD retrieves pathology/clinical evidence without requiring MedlinePlus',async()=>{
  const r=await kb.search('demam tifoid patofisiologi diagnosis',{maxEvidence:8,commandMode:'cnd'});
  assert.equal(r.retrieval_status,'matched');
  assert.ok(r.evidence.some(e=>['textbook','guideline','lecture'].includes(String(e.source_type||''))));
  assert.ok(r.evidence.some(e=>/tifoid|patofisiologi|demam/i.test(`${e.title||''} ${e.claim||''}`)));
});
await check('Gizi keeps AKG evidence available',async()=>{
  const r=await kb.search('AKG energi protein usia 20 tahun laki-laki',{maxEvidence:8,commandMode:'gizi',profile:{age:20,sex:'male',weight_kg:65,height_cm:170,activity_level:'light'}});
  assert.equal(r.retrieval_status,'matched');
  assert.ok(r.evidence.some(e=>/AKG|Permenkes/i.test(`${e.title||''} ${e.public_citation||''}`)));
});
await check('Diet retrieves nutrition/diet evidence while preserving canonical data path',async()=>{
  const r=await kb.search('diet obesitas kebutuhan energi',{maxEvidence:8,commandMode:'diet',profile:{age:20,sex:'male',weight_kg:65,height_cm:170,activity_level:'light'}});
  assert.equal(r.retrieval_status,'matched');
  assert.ok(r.evidence.some(e=>/AKG|gizi|nutrition|diet|obes|metabol/i.test(`${e.title||''} ${e.claim||''} ${e.public_citation||''}`)));
});
console.log(`AMI-CMD-001 RETRIEVAL SMOKE ${pass}/4 PASS`);
