import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(file)=>fs.readFileSync(path.join(root,file),"utf8");
const adapterSource=read("public/assets/companion-canonical-memory-import-adapters.js");
const importerSource=read("public/assets/companion-memory-importer.js");
const indexSource=read("public/assets/companion-memory-index.js");
const retrieverSource=read("public/assets/companion-memory-retriever.js");
const chatSource=read("public/assets/companion-chat.js");
const workerSource=read("worker/index.js");
const html=read("public/index.html");

function baseContext(overrides={}){
  const context={console,TextEncoder,TextDecoder,Uint8Array,Uint32Array,ArrayBuffer,Response,Blob,Date,Math,Object,Array,String,Number,Boolean,RegExp,JSON,Map,Set,WeakMap,Error,TypeError,Promise,setTimeout,clearTimeout,crypto:crypto.webcrypto,document:{readyState:"loading",addEventListener(){},getElementById(){return null;}},...overrides};
  context.window=context;context.globalThis=context;return context;
}
function runtime(initial=null){
  let bundle=initial;
  const context=baseContext({
    ACMSCompanionMemoryStore:{
      loadBundle:async()=>bundle,
      saveBundle:async(next)=>{bundle=next;const pairs=next.pairs||[];return{source_count:(next.sources||[]).length,pair_count:pairs.length,fifi_pairs:pairs.filter(x=>x.persona==="fifi").length,fafa_pairs:pairs.filter(x=>x.persona==="fafa").length};},
      getStatus:async()=>({ready:Boolean(bundle),summary:{}}),clear:async()=>{bundle=null;}
    },
    ACMSCompanionChatStore:{getPersonalConversationMemory:async()=>null}
  });
  vm.createContext(context);vm.runInContext(adapterSource,context);vm.runInContext(importerSource,context);vm.runInContext(indexSource,context);vm.runInContext(retrieverSource,context);
  return{context,adapter:context.ACMSCompanionCanonicalMemoryImportAdapters,importer:context.ACMSCompanionMemoryImporter,retriever:context.ACMSCompanionMemoryRetriever,getBundle:()=>bundle};
}
function plain(x){return JSON.parse(JSON.stringify(x));}
function importedBundle(segments,canonicalPairs=[]){
  const sources=segments.map(s=>plain(s.source));
  if(canonicalPairs.length)sources.push({source_id:"canonical-fallback"});
  return{schema:"acms-companion-canonical-memory-v1",bundle_version:"test",bundle_sha256:"",sources,pairs:[...segments.flatMap(s=>plain(s.pairs)),...canonicalPairs],profiles:{fifi:{principle:"canonical fifi"},fafa:{principle:"canonical fafa"}}};
}

let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log(`PASS ${String(pass).padStart(2,"0")} ${name}`);}catch(e){fail++;console.error(`FAIL ${name}\n${e.stack||e}`);}}

await check("013C versions are present",()=>{
  assert.match(adapterSource,/mem-canon-import-013c/);assert.match(importerSource,/mem-canon-import-013c/);assert.match(retrieverSource,/comp-persona-import-013c/);
});
await check("UI explicitly lets user target Fifi or Fafa",()=>{
  assert.match(html,/id="companionMemoryPersonaSelect"/);assert.match(html,/<option value="fifi">Fifi<\/option>/);assert.match(html,/<option value="fafa">Fafa<\/option>/);
});
await check("UI describes imported file as real prior conversation and canonical fallback",()=>{
  assert.match(html,/riwayat percakapan nyata/i);assert.match(html,/canonical tetap fallback/i);
});
await check("Fifi TXT import creates Fifi conversation pair",()=>{
  const {adapter}=runtime();const seg=adapter.parseContent("Ahmad: halo bro\nFifi: woii akhirnya nongol juga 😭",{format:"txt",filename:"fifi.txt",fingerprint:"1".repeat(64),persona:"fifi"});
  assert.equal(seg.source.target_persona,"fifi");assert.equal(seg.source.continuity_role,"prior_real_conversation");assert.equal(seg.pairs[0].persona,"fifi");assert.equal(seg.pairs[0].reply_text,"woii akhirnya nongol juga 😭");assert.equal(seg.pairs[0].role_source,"user_imported_conversation");
});
await check("Fafa TXT import creates Fafa conversation pair",()=>{
  const {adapter}=runtime();const seg=adapter.parseContent("Ahmad: halo bang\nFafa: nah gitu dong, baru nongol 😏",{format:"txt",filename:"fafa.txt",fingerprint:"2".repeat(64),persona:"fafa"});
  assert.equal(seg.source.target_persona,"fafa");assert.equal(seg.pairs[0].persona,"fafa");assert.equal(seg.pairs[0].reply_text,"nah gitu dong, baru nongol 😏");
});
await check("Fafa label is recognized as assistant",()=>{
  const {adapter}=runtime();const seg=adapter.parseContent("User: tes\nFafa: siap",{format:"txt",filename:"x.txt",fingerprint:"3".repeat(64),persona:"fafa"});assert.equal(seg.pairs.length,1);assert.equal(seg.pairs[0].reply_text,"siap");
});
await check("named human participant is inferred as user side for selected persona",()=>{
  const {adapter}=runtime();const seg=adapter.parseContent("Irul: capek banget\nFifi: sini cerita dulu, gue dengerin",{format:"txt",filename:"named.txt",fingerprint:"4".repeat(64),persona:"fifi"});assert.equal(seg.pairs.length,1);assert.equal(seg.pairs[0].prompt_text,"capek banget");
});
await check("same file can be imported separately for Fifi and Fafa",async()=>{
  const rt=runtime();const a=rt.adapter.parseContent("User: p\nAssistant: gaya khas",{format:"txt",filename:"same.txt",fingerprint:"5".repeat(64),persona:"fifi"});const b=rt.adapter.parseContent("User: p\nAssistant: gaya khas",{format:"txt",filename:"same.txt",fingerprint:"5".repeat(64),persona:"fafa"});
  const one=await rt.importer.mergeSourceSegment(null,a);const two=await rt.importer.mergeSourceSegment(one.bundle,b);assert.equal(two.quota.source_count,2);assert.equal(two.bundle.pairs.filter(x=>x.persona==="fifi").length,1);assert.equal(two.bundle.pairs.filter(x=>x.persona==="fafa").length,1);
});
await check("same file reimport for same persona replaces rather than duplicates",async()=>{
  const rt=runtime();const a=rt.adapter.parseContent("User: p\nAssistant: gaya khas",{format:"txt",filename:"same.txt",fingerprint:"6".repeat(64),persona:"fifi"});const one=await rt.importer.mergeSourceSegment(null,a);const two=await rt.importer.mergeSourceSegment(one.bundle,a);assert.equal(two.duplicate,true);assert.equal(two.quota.source_count,1);
});
await check("exact imported Fifi prompt returns exact historical reply before canonical",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: hai fifi\nFifi: WOIII akhirnya nongol 😭",{format:"txt",filename:"fifi.txt",fingerprint:"7".repeat(64),persona:"fifi"});
  const canonical={id:"canon",persona:"fifi",prompt_text:"hai fifi",reply_text:"Halo, ada yang bisa dibantu?",source_id:"canonical-fallback",role_source:"canonical"};const rt=runtime(importedBundle([seg],[canonical]));const out=await rt.retriever.retrieve("fifi","hai fifi",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.equal(out.layer,"user_imported_conversation");assert.equal(out.mode,"exact_echo");assert.equal(out.reply,"WOIII akhirnya nongol 😭");
});
await check("exact imported Fafa prompt is available independently",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: halo fafa\nFafa: ciee baru inget gue 😏",{format:"txt",filename:"fafa.txt",fingerprint:"8".repeat(64),persona:"fafa"});const rt=runtime(importedBundle([seg]));const out=await rt.retriever.retrieve("fafa","halo fafa",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.equal(out.layer,"user_imported_conversation");assert.equal(out.reply,"ciee baru inget gue 😏");
});
await check("Fifi import never contaminates Fafa",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: halo\nFifi: gaya fifi unik",{format:"txt",filename:"fifi.txt",fingerprint:"9".repeat(64),persona:"fifi"});const rt=runtime(importedBundle([seg]));const out=await rt.retriever.retrieve("fafa","halo",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.notEqual(out.layer,"user_imported_conversation");assert.notEqual(out.reply,"gaya fifi unik");
});
await check("Fafa import never contaminates Fifi",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: halo\nFafa: gaya fafa unik",{format:"txt",filename:"fafa.txt",fingerprint:"a".repeat(64),persona:"fafa"});const rt=runtime(importedBundle([seg]));const out=await rt.retriever.retrieve("fifi","halo",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.notEqual(out.layer,"user_imported_conversation");assert.notEqual(out.reply,"gaya fafa unik");
});
await check("contextual imported match carries original language samples and no forced exact reply",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: gue capek habis kelas banget\nFifi: yaelah sini dulu, cerita aja pelan pelan 😭",{format:"txt",filename:"style.txt",fingerprint:"b".repeat(64),persona:"fifi"});const rt=runtime(importedBundle([seg]));const out=await rt.retriever.retrieve("fifi","gue capek banget habis kelas hari ini",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.equal(out.layer,"user_imported_conversation");assert.ok(["contextual_echo","exact_echo"].includes(out.mode));assert.match(JSON.stringify(out.memory_context),/yaelah sini dulu/);assert.match(out.memory_context.instruction,/slang|pilihan kata/i);
});
await check("when no topic match exists imported chat still supplies style continuity before canonical",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: halo\nFifi: woi brooo wkwk 😭",{format:"txt",filename:"style.txt",fingerprint:"c".repeat(64),persona:"fifi"});const canonical={id:"canon2",persona:"fifi",prompt_text:"bahas astronomi",reply_text:"Baik, mari kita bahas.",source_id:"canonical-fallback",role_source:"canonical"};const rt=runtime(importedBundle([seg],[canonical]));const out=await rt.retriever.retrieve("fifi","cerita random soal sepatu",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.equal(out.layer,"user_imported_conversation");assert.equal(out.mode,"personality_echo");assert.match(JSON.stringify(out.memory_context.samples),/woi brooo wkwk/);
});
await check("imported memory instruction explicitly makes canonical fallback",()=>{
  assert.match(retrieverSource,/Canonical .* hanya fallback/i);assert.match(retrieverSource,/Imported conversation examples outrank canonical persona style/i);
});
await check("chat merge does not append default Fifi canonical style over imported context",()=>{
  assert.match(chatSource,/echo\?\.layer==="user_imported_conversation"/);assert.match(chatSource,/Jangan menimpanya dengan gaya canonical Fifi/);
});
await check("worker provider contract prioritizes imported language continuity",()=>{
  assert.match(workerSource,/imported_real_conversation/);assert.match(workerSource,/prioritaskan pilihan kata, slang, sapaan, ritme, humor, emoji/i);assert.match(workerSource,/Canonical persona hanya fallback/i);
});
await check("stale factual state is explicitly forbidden from replay",()=>{
  assert.match(retrieverSource,/Jangan membawa fakta temporal\/status lama sebagai fakta saat ini/);assert.match(workerSource,/Jangan replay fakta temporal lama/);
});
await check("current runtime intents still bypass imported memory",async()=>{
  const rt0=runtime();const seg=rt0.adapter.parseContent("User: saldo sekarang\nFifi: satu juta",{format:"txt",filename:"x.txt",fingerprint:"d".repeat(64),persona:"fifi"});const rt=runtime(importedBundle([seg]));const out=await rt.retriever.retrieve("fifi","saldo sekarang",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.equal(out.mode,"runtime");assert.match(out.reason,/current_state_priority/);
});
await check("hard safety precedence remains documented",()=>{
  assert.match(workerSource,/hard safety boundary/);assert.match(retrieverSource,/hard safety boundaries still win/);
});
await check("raw import remains encrypted local-store based and no new server import endpoint exists",()=>{
  const store=read("public/assets/companion-memory-store.js");assert.match(store,/AES-GCM/);assert.match(store,/IndexedDB|indexedDB/);assert.doesNotMatch(importerSource,/fetch\s*\(/);
});
await check("013A gallery and 013B voice preference remain present",()=>{
  const media=read("public/assets/companion-ephemeral-media.js");assert.match(media,/Pilih dari Galeri/);assert.match(media,/Jangan tampilkan lagi sebelum dikirim/);
});

console.log(`COMP-PERSONA-IMPORT-013C harness: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
