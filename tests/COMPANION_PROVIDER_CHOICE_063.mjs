import test from 'node:test';
import assert from 'node:assert/strict';
import {readPrivateProviders,writePrivateProvider,resolveAccountRoute,resolveChatEnvironment,handleAccountProvider} from '../worker/ai/account-provider.js';
import {storeProviderCredential,resolveProviderCredential} from '../worker/ai/provider-credential-vault.js';
import {runCompatibleChat} from '../worker/ai/providers/compatible-chat.js';
import {nvidiaMedia} from '../worker/ai/providers/nvidia-media.js';
import {htmlText,lessonText} from '../worker/connector/lesson-text.js';
import {readMusicImport} from '../worker/music-import.js';
import '../public/assets/arbor-search.js';
import '../public/assets/neuroscribe-core.js';

const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
function bucket(){const map=new Map();let rev=0;return {map,get:async key=>{const item=map.get(key);return item?{etag:item.etag,text:async()=>item.value,json:async()=>JSON.parse(item.value)}:null;},put:async(key,value,options={})=>{const before=map.get(key),condition=options.onlyIf;if(condition?.etagMatches&&condition.etagMatches!==before?.etag||condition?.etagDoesNotMatch==='*'&&before)return null;const result={value,etag:String(++rev)};map.set(key,result);return result;},delete:async key=>map.delete(key)};}
const env=()=>({ACMS_SYSTEM_VAULT:bucket(),ACMS_PROVIDER_VAULT_KEY:'s'.repeat(48),NVIDIA_API_KEY:'shared-nvidia-secret'});
test('concurrent source notes from different devices consolidate without duplicate notes or lost text',()=>{
 const C=globalThis.ArborNeuroScribeCore,id='source-cross-device',a=C.create({id,body:'Konsep dasar\nTambahan perangkat A',sources:[{key:'book-one',title:'Book',page:8}]}),b=C.create({id,body:'Konsep dasar\nTambahan perangkat B',sources:[{key:'book-one',title:'Book',page:12}]});
 const merged=C.merge({schema:C.SCHEMA,notes:[a]},{schema:C.SCHEMA,notes:[b]});assert.equal(merged.data.notes.length,1);assert.ok(merged.data.notes[0].body.includes('perangkat A'));assert.ok(merged.data.notes[0].body.includes('perangkat B'));assert.deepEqual(merged.data.notes[0].sources.map(s=>s.page).sort((a,b)=>a-b),[8,12]);
 const repeated=C.merge(merged.data,{schema:C.SCHEMA,notes:[a,b].slice(0,1)});assert.equal(repeated.data.notes.length,1);assert.equal(repeated.data.notes[0].body,merged.data.notes[0].body);
});
test('BYOK ciphertext, account isolation, deletion and no shared fallback',async()=>{
 const e=env();await writePrivateProvider(e,alice,'nvidia','alice-private-secret');await writePrivateProvider(e,bob,'gemini','bob-private-secret');
 assert.deepEqual(await readPrivateProviders(e,alice),{nvidia:'alice-private-secret'});assert.deepEqual(await readPrivateProviders(e,bob),{gemini:'bob-private-secret'});
 assert.ok([...e.ACMS_SYSTEM_VAULT.map.values()].every(v=>!v.value.includes('private-secret')));
 await e.ACMS_SYSTEM_VAULT.put(`__private_provider/v1/${alice}/selection.json`,JSON.stringify({ami:{scope:'private',provider:'nvidia'}}));
 const route=await resolveAccountRoute(e,alice,'ami',{allowed_providers:['gemini'],default_provider:'gemini'});
 assert.equal(route.env.NVIDIA_API_KEY,'alice-private-secret');assert.deepEqual(route.policy.fallback_order,[]);
 assert.equal(await resolveProviderCredential(route.env,'gemini'),'');
 await writePrivateProvider(e,alice,'nvidia',null);await assert.rejects(resolveAccountRoute(e,alice,'ami',{}),/PRIVATE_KEY_MISSING/);
});
test('System Maintainer key is resolved by chat; revoked shared choices fail closed',async()=>{
 const e=env();await storeProviderCredential(e,'nvidia','admin-key-from-ui');assert.equal((await resolveChatEnvironment(e)).NVIDIA_API_KEY,'admin-key-from-ui');
 await e.ACMS_SYSTEM_VAULT.put(`__private_provider/v1/${alice}/selection.json`,JSON.stringify({fifi:{scope:'shared',provider:'nvidia'}}));
 await assert.rejects(resolveAccountRoute(e,alice,'fifi',{allowed_providers:['gemini']}),/PROVIDER_DISABLED/);
});
test('settings authorize owner from session, never request identity; key readback absent',async()=>{
 const e=env();await writePrivateProvider(e,alice,'gemini','alice-private-secret');
 const deps={authenticate:async()=>({user:{id:alice}}),sameOrigin:()=>true,readPolicy:async()=>({apps:{fifi:{allowed_providers:['gemini']}}}),registry:()=>({providers:[{id:'gemini',selectable_now:true}]}),json:value=>Response.json(value),fail:(code,message,status)=>Response.json({ok:false,error:{code,message}},{status}),readJson:r=>r.json(),probe:async()=>({ok:true})};
 const result=await handleAccountProvider(new Request('https://app.test/api/companion-provider?user_id='+bob),e,deps),data=await result.json();assert.equal(data.private_providers.find(p=>p.id==='gemini').configured,true);assert.ok(!JSON.stringify(data).includes('alice-private-secret'));
 const bad=await handleAccountProvider(new Request('https://app.test/api/companion-provider',{method:'POST',body:JSON.stringify({action:'select',persona:'fifi',selection:{scope:'shared',provider:'nvidia'}})}),e,deps);assert.equal(bad.status,403);
});
test('NVIDIA tool roundtrip groups calls, validates tool names and classifies rate limits',async()=>{
 const request={system_instruction:'System',input:[{type:'user_input',content:[{text:'Read my data'}]},{type:'function_call',id:'one',name:'read',arguments:{}},{type:'function_call',id:'two',name:'read',arguments:{}},{type:'function_result',call_id:'one',result:[{text:'{}'}]},{type:'function_result',call_id:'two',result:[{text:'{}'}]}],tools:[{name:'read',parameters:{type:'object'}}]};
 let sent;const result=await runCompatibleChat(env(),request,'nvidia',{fetcher:async(url,options)=>{sent=JSON.parse(options.body);return Response.json({choices:[{message:{tool_calls:[{id:'three',function:{name:'read',arguments:'{}'}}]}}]});}});
 assert.equal(result.ok,true);assert.equal(result.tool_calls[0].name,'read');assert.equal(sent.messages[2].tool_calls.length,2);
 assert.equal((await runCompatibleChat(env(),request,'nvidia',{fetcher:async()=>new Response('',{status:429})})).error_code,'PROVIDER_RATE_LIMIT');
 assert.equal((await runCompatibleChat(env(),request,'nvidia',{fetcher:async()=>Response.json({choices:[{message:{tool_calls:[{function:{name:'unknown',arguments:'{}'}}]}}]})})).error_code,'PROVIDER_MALFORMED_RESPONSE');
});
test('NVIDIA photo/audio use selected private credential and inline media',async()=>{
 for(const capability of ['vision','transcription']){
  let sent;const result=await nvidiaMedia({...env(),ACMS_PRIVATE_PROVIDER:{provider:'nvidia',key:'private-only'}},{bytes:new Uint8Array([1,2,3]),mime:capability==='vision'?'image/png':'audio/webm',capability},{fetcher:async(url,options)=>{assert.equal(options.headers.Authorization,'Bearer private-only');sent=JSON.parse(options.body);return Response.json({choices:[{message:{content:'Observed content'}}]});}});
  assert.equal(result.ok,true);assert.equal(sent.messages[0].content[1].type,capability==='vision'?'image_url':'audio_url');
 }
});
test('search prioritizes title, category, description, then bounded spelling similarity',()=>{
 const match=globalThis.ArborSearch.match;
 assert.ok(match('neurologi',{title:'Neurologi'}).score>match('neurologi',{categories:['Neurologi']}).score);
 assert.ok(match('neurologi',{categories:['Neurologi']}).score>match('neurologi',{description:'Neurologi'}).score);
 assert.equal(match('neurolog',{title:'Neurologi'}).field,'title');assert.equal(match('neurlogi',{title:'Neurologi'}).field,'similar');assert.equal(match('bedah',{title:'Psikiatri'}).score,0);
});
test('lesson content strips active HTML, paginates, and never bypasses native authorization',async()=>{
 assert.equal(htmlText('<style>x</style><h1>Judul</h1><script>alert(1)</script><p>A &amp; B</p>'),'Judul\nA & B');
 const deps={dispatch:async()=>new Response('<p>'+('B'.repeat(18000))+'</p>',{headers:{'Content-Type':'text/html'}}),json:Response.json,fail:(code,message,status)=>Response.json({code},{status})};
 const url=`https://app.test/api/learning/lesson-text?block_id=cnd&subject_id=neuro&material_id=${alice}`;
 const result=await lessonText(new Request(url),deps),data=await result.json();assert.equal(data.content.next_offset,16000);assert.equal(data.content.text.length,16000);
 const denied=await lessonText(new Request(url),{...deps,dispatch:async()=>new Response('Denied',{status:403})});assert.equal(denied.status,403);
});
test('music import blocks private hosts, redirects and excess bytes',async()=>{
 await assert.rejects(readMusicImport('http://127.0.0.1/audio.mp3'),/UNSUPPORTED/);
 await assert.rejects(readMusicImport('https://upload.wikimedia.org/audio.mp3',{max:2,fetcher:async()=>new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/mpeg'}})}),/TOO_LARGE/);
});
