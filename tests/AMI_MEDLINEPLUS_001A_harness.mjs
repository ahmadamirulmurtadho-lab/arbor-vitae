import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sanitizeMedlinePlusConcept,normalizeMedlinePlusXml,searchMedlinePlus,AMI_MEDLINEPLUS_CONFIG} from '../worker/ami-medlineplus.js';

const sampleXml=`<?xml version="1.0" encoding="UTF-8"?>
<nlmSearchResult>
  <term>fever</term><count>2</count><retstart>0</retstart><retmax>2</retmax>
  <spellingCorrection></spellingCorrection>
  <list>
    <document url="https://medlineplus.gov/fever.html" rank="0">
      <content name="title">&lt;span class="qt0"&gt;Fever&lt;/span&gt;</content>
      <content name="organizationName">National Library of Medicine</content>
      <content name="altTitle">Pyrexia</content>
      <content name="fullSummary">&lt;p&gt;A &lt;span class="qt0"&gt;fever&lt;/span&gt; is a body temperature that is higher than normal.&lt;/p&gt;&lt;p&gt;Other causes include:&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Medicines&lt;/li&gt;&lt;li&gt;Heat illness&lt;/li&gt;&lt;/ul&gt;</content>
      <content name="mesh">&lt;span class="qt0"&gt;Fever&lt;/span&gt;</content>
      <content name="groupName">Symptoms</content>
      <content name="snippet">Learn about &lt;span class="qt0"&gt;fever&lt;/span&gt; and when to seek care.</content>
    </document>
    <document url="https://medlineplus.gov/feverofunknownorigin.html" rank="1">
      <content name="title">Fever of Unknown Origin</content>
      <content name="organizationName">National Library of Medicine</content>
      <content name="mesh">Fever of Unknown Origin</content>
      <content name="snippet">Persistent fever without a clear cause.</content>
    </document>
  </list>
</nlmSearchResult>`;

let checks=0;
function check(name,fn){
  try{fn();checks++;console.log('PASS',name);}catch(e){console.error('FAIL',name,e);process.exitCode=1;}
}
async function checkAsync(name,fn){
  try{await fn();checks++;console.log('PASS',name);}catch(e){console.error('FAIL',name,e);process.exitCode=1;}
}

check('maps Indonesian demam to fever',()=>{
  const x=sanitizeMedlinePlusConcept('demam'); assert.equal(x.ok,true); assert.equal(x.query,'fever'); assert.equal(x.mapped,true);
});
check('accepts compact medical concept HbA1c',()=>{
  const x=sanitizeMedlinePlusConcept('HbA1c'); assert.equal(x.ok,true); assert.equal(x.query,'hemoglobin a1c');
});
check('accepts COVID-19 punctuation',()=>{
  const x=sanitizeMedlinePlusConcept('COVID-19'); assert.equal(x.ok,true);
});
check('rejects email',()=>{
  const x=sanitizeMedlinePlusConcept('fever user@example.com'); assert.equal(x.ok,false); assert.equal(x.code,'EMAIL_PRESENT');
});
check('rejects URL',()=>{
  const x=sanitizeMedlinePlusConcept('fever https://example.com/a'); assert.equal(x.ok,false); assert.equal(x.code,'URL_PRESENT');
});
check('rejects UUID',()=>{
  const x=sanitizeMedlinePlusConcept('fever 123e4567-e89b-12d3-a456-426614174000'); assert.equal(x.ok,false); assert.equal(x.code,'UUID_PRESENT');
});
check('rejects phone-like identifier',()=>{
  const x=sanitizeMedlinePlusConcept('fever 081234567890'); assert.equal(x.ok,false); assert.equal(x.code,'PHONE_LIKE_PRESENT');
});
check('rejects long conversation',()=>{
  const x=sanitizeMedlinePlusConcept('saya ingin bertanya tentang demam saya kemarin setelah pergi ke kampus lalu badan saya menggigil dan teman saya bilang mungkin infeksi'); assert.equal(x.ok,false);
});
check('normalizes XML to authoritative evidence',()=>{
  const x=normalizeMedlinePlusXml(sampleXml,{query:'fever',limit:2,retrievedAt:'2026-08-23T00:00:00.000Z'});
  assert.equal(x.ok,true); assert.equal(x.result_count,2); assert.equal(x.results[0].title,'Fever'); assert.equal(x.results[0].url,'https://medlineplus.gov/fever.html'); assert.equal(x.results[0].source_type,'external_authoritative_health'); assert.deepEqual(x.results[0].mesh_terms,['Fever']);
});
check('strips XML-escaped live query highlighting and HTML from all normalized text',()=>{
  const x=normalizeMedlinePlusXml(sampleXml,{query:'fever',limit:2});
  const r=x.results[0];
  assert.equal(r.title,'Fever');
  assert.equal(r.mesh_terms[0],'Fever');
  assert.ok(r.summary.includes('A fever is a body temperature'));
  assert.ok(r.summary.includes('• Medicines'));
  assert.ok(r.summary.includes('• Heat illness'));
  for(const value of [r.title,r.organization,r.summary,r.snippet,...r.alt_titles,...r.mesh_terms,...r.groups]){
    assert.ok(!/[<>]/.test(value),`markup survived: ${value}`);
    assert.ok(!/&(?:lt|gt);/i.test(value),`encoded markup survived: ${value}`);
  }
});
check('defensively strips double-encoded highlight markup',()=>{
  const xml=sampleXml.replace('&lt;span class="qt0"&gt;Fever&lt;/span&gt;','&amp;lt;span class=&quot;qt0&quot;&amp;gt;Fever&amp;lt;/span&amp;gt;');
  const x=normalizeMedlinePlusXml(xml,{query:'fever',limit:1});
  assert.equal(x.results[0].title,'Fever');
  assert.ok(!/[<>]/.test(x.results[0].title));
});
check('drops non-MedlinePlus URLs',()=>{
  const xml=sampleXml.replace('https://medlineplus.gov/fever.html','https://evil.example/fever');
  const x=normalizeMedlinePlusXml(xml,{query:'fever',limit:2}); assert.equal(x.result_count,1); assert.equal(x.results[0].title,'Fever of Unknown Origin');
});
check('config TTL is within NLM recommended 12-24h window',()=>{
  assert.ok(AMI_MEDLINEPLUS_CONFIG.cache_ttl_seconds>=12*3600); assert.ok(AMI_MEDLINEPLUS_CONFIG.cache_ttl_seconds<=24*3600);
});
check('R1 uses a fresh cache namespace so dirty 001A cache cannot survive corrective deploy',()=>{
  assert.equal(AMI_MEDLINEPLUS_CONFIG.cache_namespace,'ami-medlineplus-v1r1');
  assert.equal(AMI_MEDLINEPLUS_CONFIG.sanitizer_revision,'live-markup-r1');
});

const workerIndex=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
check('worker imports canonical MedlinePlus adapter',()=>{ assert.ok(workerIndex.includes('from "./ami-medlineplus.js"')); });
check('probe route is maintainer-only entry point',()=>{ assert.ok(workerIndex.includes('/api/maintainer-medlineplus-search')); assert.ok(workerIndex.includes('const auth=await authorizedMaintainerUser(request,env)')); });
check('probe identifies R1 corrective and exposes sanitizer revision without secrets',()=>{
  assert.ok(workerIndex.includes('integration:"AMI_MEDLINEPLUS_001A_R1"'));
  assert.ok(workerIndex.includes('sanitizer_revision:AMI_MEDLINEPLUS_CONFIG.sanitizer_revision'));
});
check('001A does not wire MedlinePlus into Companion chat',()=>{
  const chat=workerIndex.slice(workerIndex.indexOf('async function handleCompanionChat'),workerIndex.indexOf('export default'));
  assert.ok(!chat.includes('searchMedlinePlus('));
});

class MemoryCache{
  constructor(){this.map=new Map();}
  async match(req){const r=this.map.get(req.url);return r?r.clone():undefined;}
  async put(req,res){this.map.set(req.url,res.clone());}
}

await checkAsync('search builds official NLM request and normalizes response',async()=>{
  let called='';
  const fakeFetch=async(url)=>{called=String(url); return new Response(sampleXml,{status:200,headers:{'Content-Type':'application/xml'}});};
  const result=await searchMedlinePlus({query:'demam',origin:'https://example.test',limit:2,fetchFn:fakeFetch,cacheApi:new MemoryCache()});
  assert.equal(result.ok,true); assert.equal(result.query,'fever'); assert.equal(result.result_count,2); assert.equal(result.cache.status,'MISS');
  const u=new URL(called); assert.equal(u.origin,'https://wsearch.nlm.nih.gov'); assert.equal(u.pathname,'/ws/query'); assert.equal(u.searchParams.get('db'),'healthTopics'); assert.equal(u.searchParams.get('term'),'fever'); assert.equal(u.searchParams.get('rettype'),'brief'); assert.equal(u.searchParams.get('retmax'),'2'); assert.equal(u.searchParams.get('tool'),'HCMSDokterAmi');
});
await checkAsync('cache avoids duplicate upstream call',async()=>{
  let calls=0; const cache=new MemoryCache();
  const fakeFetch=async()=>{calls++;return new Response(sampleXml,{status:200});};
  const a=await searchMedlinePlus({query:'fever',origin:'https://example.test',limit:2,fetchFn:fakeFetch,cacheApi:cache});
  const b=await searchMedlinePlus({query:'fever',origin:'https://example.test',limit:2,fetchFn:fakeFetch,cacheApi:cache});
  assert.equal(a.cache.status,'MISS'); assert.equal(b.cache.status,'HIT'); assert.equal(calls,1);
});
await checkAsync('429 becomes deterministic rate-limit error',async()=>{
  const x=await searchMedlinePlus({query:'fever',fetchFn:async()=>new Response('no',{status:429}),cacheApi:null});
  assert.equal(x.ok,false); assert.equal(x.error.code,'MEDLINEPLUS_RATE_LIMIT'); assert.equal(x.error.status,429);
});
await checkAsync('empty upstream response fails closed',async()=>{
  const x=await searchMedlinePlus({query:'fever',fetchFn:async()=>new Response('',{status:200}),cacheApi:null});
  assert.equal(x.ok,false); assert.equal(x.error.code,'EMPTY_UPSTREAM_RESPONSE');
});

if(!process.exitCode) console.log(`AMI_MEDLINEPLUS_001A_R1_HARNESS_PASS ${checks} checks`);
