import assert from 'node:assert/strict';
const origin=process.env.AV_TEST_ORIGIN||'https://mahasiswa.arborvitae.workers.dev';
const version=await(await fetch(origin+'/api/version')).json();
assert.ok(JSON.stringify(version).includes('ARBOR-EXPLORE-064-RC2'),JSON.stringify(version));
let token,session;
async function api(path,{method='GET',body,headers={}}={}){
 return fetch(origin+path,{method,headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
}
try{
 let r=await api('/api/explore/start',{method:'POST',body:{}});assert.equal(r.status,200);session=await r.json();token=session.access_token;assert.equal(session.duration_seconds,300);
 r=await api('/api/learning/general-consent');const consent=await r.json();
 r=await api('/api/learning/general-consent',{method:'POST',body:{version:consent.document.version,content_hash:consent.document.content_hash,affirmations:{C1:true,C2:true,C3:true,C4:true}}});assert.equal(r.status,200);
 r=await api('/api/learning/library/books');assert.equal(r.status,200,await r.clone().text());const books=await r.json();assert.ok(books.books.length>1);
 const shared=books.books.find(b=>b.can_edit===false);assert.ok(shared);
 r=await api('/api/learning/library/books/'+shared.id+'/content',{method:'HEAD'});assert.equal(r.status,200,await r.text());assert.match(r.headers.get('Content-Type'),/pdf/);
 r=await api('/api/learning/library/books/'+shared.id+'/content',{headers:{Range:'bytes=0-65535'}});assert.ok([200,206].includes(r.status));const initial=new Uint8Array(await r.arrayBuffer());assert.equal(new TextDecoder().decode(initial.slice(0,5)),'%PDF-');
 r=await api('/api/learning/catalog');assert.equal(r.status,200);const catalog=await r.json();const blocks=catalog.catalog.blocks.filter(b=>b.id!=='demo-foundation');assert.ok(blocks.length);
 let lessonCount=0;for(const block of blocks){for(const subject of block.subjects||[]){r=await api('/api/learning/lessons/'+block.id+'/'+subject.id+'/catalog');assert.equal(r.status,200,await r.clone().text());const c=await r.json();lessonCount+=(c.materials||[]).length;if(lessonCount)break;}if(lessonCount)break;}
 r=await api('/api/companion-provider');assert.equal(r.status,200);const providers=await r.json();assert.deepEqual(providers.private_providers.map(p=>p.id),['gemini','nvidia']);assert.ok(providers.private_providers.every(p=>!p.configured));
 const selected=providers.providers.find(p=>p.id==='cloudflare_workers_ai'&&p.selectable_now&&providers.policy.fifi.allowed_providers.includes(p.id))||providers.providers.find(p=>p.selectable_now&&providers.policy.fifi.allowed_providers.includes(p.id));assert.ok(selected);
 r=await api('/api/companion-provider',{method:'POST',body:{action:'select',persona:'fifi',selection:{scope:'shared',provider:selected.id}}});assert.equal(r.status,200,await r.clone().text());
 const aiConsent={consent_version:'2026-10-23.v5-provider-choice-byok',consent_scope:'external_ai_provider_neutral_multimodal_v2',consent_provider_ids:['gemini','gemini_premium','cloudflare_workers_ai','mistral','groq','openrouter','openai_premium','nvidia','grok']};
 r=await api('/api/companion-chat',{method:'POST',body:{...aiConsent,persona_id:'fifi',message:'Balas singkat: Halo.'}});const answer=await r.json();assert.equal(r.status,200,JSON.stringify(answer));assert.ok(answer.output_text?.trim());
 assert.equal((await api('/api/maintainer-status')).status,403);
 console.log(JSON.stringify({status:'PASS',build:version,duration:session.duration_seconds,books:books.books.length,labels:books.labels.length,pdfHeader:true,pdfRange:true,learningBlocks:blocks.length,publishedLessons:lessonCount,byokOptions:providers.private_providers.map(p=>p.id),liveAI:answer.provider_runtime,adminDenied:true}));
}finally{if(token){assert.equal((await api('/api/explore/end',{method:'POST'})).status,200);assert.equal((await api('/api/explore/status')).status,410);console.log('Demo session explicitly ended; status410 verified.');}}
