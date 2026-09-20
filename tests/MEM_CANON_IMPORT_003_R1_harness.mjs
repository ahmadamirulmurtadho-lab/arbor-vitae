import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(file)=>fs.readFileSync(path.join(root,file),"utf8");
const exists=(file)=>fs.existsSync(path.join(root,file));
const hash=(file)=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,file))).digest("hex");
const adapterSource=read("public/assets/companion-canonical-memory-import-adapters.js");
const importerSource=read("public/assets/companion-memory-importer.js");
const indexSource=read("public/assets/companion-memory-index.js");
const retrieverSource=read("public/assets/companion-memory-retriever.js");
const html=read("public/index.html");

function baseContext(overrides={}){
  const context={console,TextEncoder,TextDecoder,Uint8Array,Uint32Array,ArrayBuffer,Response,Blob,Date,Math,Object,Array,String,Number,Boolean,RegExp,JSON,Map,Set,WeakMap,Error,TypeError,Promise,setTimeout,clearTimeout,crypto:crypto.webcrypto,document:{readyState:"loading",addEventListener(){},getElementById(){return null;}},...overrides};
  context.window=context;context.globalThis=context;return context;
}
function adapterRuntime(){const context=baseContext();vm.createContext(context);vm.runInContext(adapterSource,context);return{context,adapter:context.ACMSCompanionCanonicalMemoryImportAdapters};}
function importerRuntime(initial=null){
  let bundle=initial,saveCount=0,invalidations=0;
  const context=baseContext({ACMSCompanionMemoryStore:{loadBundle:async()=>bundle,saveBundle:async(next)=>{bundle=next;saveCount+=1;const pairs=next.pairs||[];return{source_count:(next.sources||[]).length,pair_count:pairs.length,fifi_pairs:pairs.filter((pair)=>pair.persona==="fifi").length,fafa_pairs:pairs.filter((pair)=>pair.persona==="fafa").length};},getStatus:async()=>({ready:Boolean(bundle),summary:{}}),clear:async()=>{bundle=null;}},ACMSCompanionMemoryIndex:{invalidate:()=>{invalidations+=1;}}});
  vm.createContext(context);vm.runInContext(adapterSource,context);vm.runInContext(importerSource,context);
  return{context,adapter:context.ACMSCompanionCanonicalMemoryImportAdapters,importer:context.ACMSCompanionMemoryImporter,getBundle:()=>bundle,getSaveCount:()=>saveCount,getInvalidations:()=>invalidations};
}
function retrieverRuntime(bundle,randomValues=[0]){
  let cursor=0;const randomCrypto={getRandomValues(array){array[0]=Number(randomValues[cursor%randomValues.length]||0);cursor+=1;return array;}};
  const context=baseContext({crypto:randomCrypto,ACMSCompanionMemoryStore:{loadBundle:async()=>bundle,getStatus:async()=>({ready:Boolean(bundle)})},ACMSCompanionChatStore:{getPersonalConversationMemory:async()=>null}});
  vm.createContext(context);vm.runInContext(indexSource,context);vm.runInContext(retrieverSource,context);
  return{context,index:context.ACMSCompanionMemoryIndex,retriever:context.ACMSCompanionMemoryRetriever};
}
function fakeFile(name,text,type=""){
  const bytes=new TextEncoder().encode(text);return{name,type,size:bytes.byteLength,text:async()=>text,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
}
function parse(name,text,fingerprint="a".repeat(64),sourceBytes=0){const {adapter}=adapterRuntime();return adapter.parseContent(text,{filename:name,format:adapter.detectFormat(name),fingerprint,sourceBytes:sourceBytes||new TextEncoder().encode(text).byteLength});}
function plain(value){return JSON.parse(JSON.stringify(value));}
function importedBundle(segments){return{schema:"acms-companion-canonical-memory-v1",bundle_version:"test",bundle_sha256:"",sources:segments.map((segment)=>plain(segment.source)),pairs:segments.flatMap((segment)=>plain(segment.pairs)),profiles:{fifi:null,fafa:null}};}

let passed=0,failed=0;
async function check(name,fn){try{await fn();passed+=1;console.log(`PASS ${String(passed).padStart(2,"0")} ${name}`);}catch(error){failed+=1;console.error(`FAIL ${name}\n${error.stack||error}`);}}

await check("rejected Conversation Vault adapter is absent",()=>assert.equal(exists("public/assets/companion-conversation-import-adapters.js"),false));
await check("rejected harness and QA are absent",()=>{assert.equal(exists("tests/MEM_IMPORT_002_R1_harness.mjs"),false);assert.equal(exists("MEM_IMPORT_002_R1_QA.md"),false);});
await check("Conversation Vault transfer restored to verified parent",()=>assert.equal(hash("public/assets/companion-conversation-transfer.js"),"415a08fa74c228727fee3c6b978c9f8f1e896658a724b62b8338bcb1e83f4105"));
await check("Conversation Vault store restored to verified parent",()=>assert.equal(hash("public/assets/companion-chat-store.js"),"e7e6ff44905fbba062d6b1938f0fac73a4134e59ccaf31a19c335cec073575d6"));
await check("Conversation controller restored to verified parent",()=>assert.equal(hash("public/assets/companion-chat.js"),"d6dd508d9519c75eae35991a1555dce7055b16d22334b054d820a924b7b1cf9b"));
await check("canonical importer is the ingestion owner",()=>{assert.match(importerSource,/ACMSCompanionMemoryStore/);assert.doesNotMatch(importerSource,/ACMSCompanionChatStore|importConversationPayload/);});

await check("ordinary TXT is accepted",()=>assert.equal(parse("chat.txt","User: halo\nFifi: hai").source.source_format,"imported-txt"));
await check("speaker-prefixed TXT creates a canonical pair",()=>{const result=parse("chat.txt","You: halo\nFifi: hai");assert.equal(result.pairs.length,1);assert.equal(result.pairs[0].prompt_text,"halo");assert.equal(result.pairs[0].reply_text,"hai");});
await check("multiline TXT stays with its speaker turn",()=>{const result=parse("chat.txt","User: baris satu\nbaris dua\nFifi: selesai");assert.equal(result.pairs[0].prompt_text,"baris satu\nbaris dua");});
await check("timestamped WhatsApp-style TXT is recognized",()=>{const result=parse("chat.txt","[20/08/2026, 21.05] You: topik unik\n[20/08/2026, 21.06] Fifi: jawaban unik");assert.equal(result.pairs[0].reply_text,"jawaban unik");});
await check("plain paragraphs become usable canonical notes without invented speaker",()=>{const result=parse("notes.txt","Paragraf pertama tentang kebun.\n\nParagraf kedua tentang panen.");assert.equal(result.pairs.length,2);assert.equal(result.pairs[0].prompt_participant,"");assert.equal(result.pairs[0].reply_text,result.pairs[0].prompt_text);});
await check("date separators do not become invented messages",()=>{const result=parse("chat.txt","--- 20/08/2026 ---\nUser: halo\nFifi: hai");assert.equal(result.source.message_count,2);});
await check("zero usable TXT fails truthfully",()=>assert.throws(()=>parse("empty.txt"," \n "),/kosong|Tidak ada/));

await check("Markdown extension is accepted",()=>assert.equal(parse("chat.md","# Topik\n\nCatatan").source.source_format,"imported-markdown"));
await check("Markdown headings lists and paragraphs normalize",()=>{const result=parse("chat.md","# Rencana\n\n- beli bahan\n- masak");assert.match(result.pairs.map((pair)=>pair.prompt_text).join(" "),/Rencana/);assert.match(result.pairs.map((pair)=>pair.prompt_text).join(" "),/beli bahan/);});
await check("Markdown speaker labels create conversation pair",()=>{const result=parse("chat.md","> User: apa kabar\n> Fifi: baik");assert.equal(result.pairs[0].reply_text,"baik");});
await check("Markdown HTML and script text never executes",()=>{globalThis.__canonImportPwned=0;const result=parse("unsafe.md","<script>globalThis.__canonImportPwned=1</script>");assert.equal(globalThis.__canonImportPwned,0);assert.match(result.pairs[0].prompt_text,/<script>/);delete globalThis.__canonImportPwned;});

await check("JSON role/content array imports",()=>{const result=parse("chat.json",'[{"role":"user","content":"halo"},{"role":"assistant","content":"hai"}]');assert.equal(result.pairs[0].reply_text,"hai");});
await check("JSON messages wrapper imports",()=>assert.equal(parse("chat.json",'{"messages":[{"role":"user","text":"halo"}]}').pairs.length,1));
await check("JSON conversation wrapper imports",()=>assert.equal(parse("chat.json",'{"conversation":[{"speaker":"Fifi","message":"hai"}]}').pairs[0].reply_text,"hai"));
await check("JSON sender author and text aliases import",()=>{const result=parse("chat.json",'{"messages":[{"sender":"human","text":"tanya"},{"author":{"role":"assistant"},"message":"jawab"}]}');assert.equal(result.pairs[0].prompt_text,"tanya");assert.equal(result.pairs[0].reply_text,"jawab");});
await check("JSON timestamp and thread provenance are retained",()=>{const result=parse("chat.json",'{"thread_id":"thread-a","messages":[{"role":"user","content":"x","timestamp":"2026-08-20T01:02:03Z"}]}');assert.equal(result.pairs[0].thread_id,"thread-a");assert.equal(result.pairs[0].prompt_start_ms,Date.parse("2026-08-20T01:02:03Z"));});
await check("malformed JSON is rejected",()=>assert.throws(()=>parse("bad.json","{bad"),/tidak valid/));
await check("unknown valid JSON is rejected truthfully",()=>assert.throws(()=>parse("unknown.json",'{"settings":{"theme":"dark"}}'),/tidak didukung/));
await check("JSON depth guard works",()=>{let value={messages:[{role:"user",content:"x"}]};for(let index=0;index<14;index+=1)value={wrap:value};assert.throws(()=>parse("deep.json",JSON.stringify(value)),/Kedalaman/);});
await check("JSON record guard works",()=>{const {adapter}=adapterRuntime();const records=Array.from({length:adapter.limits.records+1},()=>({role:"user",content:"x"}));assert.throws(()=>adapter.parseContent(JSON.stringify(records),{format:"json",filename:"large.json",fingerprint:"b".repeat(64)}),/Jumlah record/);});

await check("JS-data extension is accepted",()=>assert.equal(parse("chat.js",'const messages = [{"role":"user","content":"halo"}];').source.source_format,"imported-js-data"));
await check("JS strict JSON const assignment imports",()=>assert.equal(parse("chat.js",'const messages = [{"role":"user","content":"halo"}];').pairs.length,1));
await check("JS strict JSON window assignment imports",()=>assert.equal(parse("chat.js",'window.chatExport = {"messages":[{"role":"user","content":"halo"}]};').pairs.length,1));
await check("JS strict JSON module assignment imports",()=>assert.equal(parse("chat.js",'module.exports = {"conversation":[{"speaker":"Fifi","text":"hai"}]};').pairs.length,1));
await check("JS strict JSON default export imports",()=>assert.equal(parse("chat.js",'export default [{"role":"user","content":"halo"}];').pairs.length,1));
await check("adapter contains no direct code evaluator call",()=>assert.doesNotMatch(adapterSource,/\beval\s*\(/));
await check("adapter contains no constructed code call",()=>assert.doesNotMatch(adapterSource,/\b(?:new\s+)?Function\s*\(/));
await check("adapter contains no dynamic module load",()=>assert.doesNotMatch(adapterSource,/\bimport\s*\(/));
await check("executable JS statements are rejected and never run",()=>{globalThis.__canonImportExecuted=0;assert.throws(()=>parse("bad.js",'globalThis.__canonImportExecuted=1; const messages=[];'),/tidak didukung|perintah tambahan/);assert.equal(globalThis.__canonImportExecuted,0);delete globalThis.__canonImportExecuted;});
await check("unsupported JS is rejected truthfully",()=>assert.throws(()=>parse("bad.js","alert('x')"),/tidak didukung/));

await check("all formats converge on existing source-plus-pairs shape",()=>{for(const result of [parse("a.txt","note"),parse("a.md","# note"),parse("a.json",'[{"text":"note"}]'),parse("a.js",'const x = [{"text":"note"}];')]){assert.equal(result.schema,"acms-companion-canonical-memory-segment-v1");assert.equal(result.sources.length,1);assert.equal(result.pairs[0].persona,"fifi");assert.equal(result.pairs[0].source_id,result.source.source_id);}});
await check("provenance distinguishes all four formats",()=>assert.deepEqual([parse("a.txt","x").source.source_format,parse("a.md","x").source.source_format,parse("a.json",'[{"text":"x"}]').source.source_format,parse("a.js",'const x=[{"text":"x"}];').source.source_format],["imported-txt","imported-markdown","imported-json","imported-js-data"]));
await check("all new formats enter the canonical source registry",async()=>{const runtime=importerRuntime();for(const [index,result] of [parse("a.txt","x","1".repeat(64)),parse("b.md","x","2".repeat(64)),parse("c.json",'[{"text":"x"}]',"3".repeat(64)),parse("d.js",'const x=[{"text":"x"}];',"4".repeat(64))].entries()){await runtime.importer.importSourceSegment(result);assert.equal(runtime.getBundle().sources.filter(runtime.importer.isUserSource).length,index+1);}});
await check("canonical source-count quota accepts five",async()=>{const runtime=importerRuntime();let bundle=null;for(let index=0;index<5;index+=1){const segment=parse(`s${index}.txt`,`note ${index}`,String(index+1).repeat(64),10);const merged=await runtime.importer.mergeSourceSegment(bundle,segment);bundle=merged.bundle;}assert.equal(runtime.importer.quotaState(bundle).source_count,5);});
await check("sixth canonical user source is rejected",async()=>{const runtime=importerRuntime();let bundle=null;for(let index=0;index<5;index+=1)bundle=(await runtime.importer.mergeSourceSegment(bundle,parse(`s${index}.txt`,`note ${index}`,String(index+1).repeat(64),10))).bundle;await assert.rejects(()=>runtime.importer.mergeSourceSegment(bundle,parse("sixth.txt","sixth","f".repeat(64),10)),/Maksimal 5/);});
await check("aggregate 5 MiB quota is enforced across formats",async()=>{const runtime=importerRuntime(),first=await runtime.importer.mergeSourceSegment(null,parse("large.md","x","a".repeat(64),3*1024*1024));await assert.rejects(()=>runtime.importer.mergeSourceSegment(first.bundle,parse("large.json",'[{"text":"y"}]',"b".repeat(64),3*1024*1024)),/melebihi 5 MB/);});
await check("same source re-import replaces instead of duplicating",async()=>{const runtime=importerRuntime(),segment=parse("same.txt","same","c".repeat(64),100),first=await runtime.importer.mergeSourceSegment(null,segment),second=await runtime.importer.mergeSourceSegment(first.bundle,segment);assert.equal(second.duplicate,true);assert.equal(second.quota.source_count,1);assert.equal(second.bundle.pairs.length,1);});
await check("equal text in distinct sources is not over-deduped",async()=>{const runtime=importerRuntime(),first=await runtime.importer.mergeSourceSegment(null,parse("one.txt","same","d".repeat(64),100)),second=await runtime.importer.mergeSourceSegment(first.bundle,parse("two.txt","same","e".repeat(64),100));assert.equal(second.quota.source_count,2);assert.equal(second.bundle.pairs.length,2);});
await check("source activation API persists through canonical store",async()=>{const runtime=importerRuntime();await runtime.importer.importSourceSegment(parse("one.txt","same","d".repeat(64),100));const id=runtime.getBundle().sources[0].source_id;await runtime.importer.setSourceEnabled(id,false);assert.equal(runtime.getBundle().sources[0].enabled,false);});
await check("source deletion removes only its canonical pairs",async()=>{const runtime=importerRuntime();await runtime.importer.importSourceSegment(parse("one.txt","same","d".repeat(64),100));await runtime.importer.importSourceSegment(parse("two.txt","other","e".repeat(64),100));const id=runtime.getBundle().sources[0].source_id;await runtime.importer.deleteSource(id);assert.equal(runtime.importer.quotaState(runtime.getBundle()).source_count,1);assert.ok(runtime.getBundle().pairs.every((pair)=>pair.source_id!==id));});
await check("legacy canonical JSON bundle path remains supported",async()=>{const runtime=importerRuntime(),bundle={schema:"acms-companion-canonical-memory-v1",bundle_version:"legacy",bundle_sha256:"",sources:[{source_id:"canonical-a"}],pairs:[{id:"p1",persona:"fifi",prompt_text:"halo",reply_text:"hai",source_id:"canonical-a"}],profiles:{fifi:null,fafa:null}};const result=await runtime.importer.importCanonicalPackage(bundle);assert.equal(result.mode,"canonical-package");assert.equal(runtime.getBundle().pairs[0].id,"p1");});
await check("legacy canonical package ceiling remains 32 MB",()=>assert.equal(importerRuntime().importer.limits.canonical_package_bytes,32*1024*1024));

await check("fair retrieval excludes disabled sources",()=>{const a=parse("a.txt","User: topik unik\nFifi: A","1".repeat(64)),raw=parse("b.txt","User: topik unik\nFifi: B","2".repeat(64)),b={...raw,source:{...plain(raw.source),enabled:false}};const bundle=importedBundle([a,b]),runtime=retrieverRuntime(bundle,[1,0]);for(let index=0;index<20;index+=1)assert.equal(runtime.retriever.matchImportedFair(bundle,"topik unik").reply,"A");});
await check("fair retrieval excludes irrelevant sources",()=>{const a=parse("a.txt","User: topik unik\nFifi: A","1".repeat(64)),b=parse("b.txt","User: cuaca cerah\nFifi: B","2".repeat(64)),bundle=importedBundle([a,b]),runtime=retrieverRuntime(bundle,[1,0]);for(let index=0;index<20;index+=1)assert.equal(runtime.retriever.matchImportedFair(bundle,"topik unik").reply,"A");});
await check("fair retrieval distributes eligible sources uniformly",()=>{const segments=[parse("a.txt","User: topik unik\nFifi: A","1".repeat(64)),parse("b.txt","User: topik unik\nFifi: B","2".repeat(64)),parse("c.txt","User: topik unik\nFifi: C","3".repeat(64))],bundle=importedBundle(segments),values=Array.from({length:300},(_,index)=>index%3),runtime=retrieverRuntime(bundle,values),counts={A:0,B:0,C:0};for(let index=0;index<300;index+=1)counts[runtime.retriever.matchImportedFair(bundle,"topik unik").reply]+=1;assert.deepEqual(counts,{A:100,B:100,C:100});});
await check("large relevant source cannot monopolize file-level selection",()=>{const raw=parse("a.txt","User: topik unik\nFifi: A","1".repeat(64)),a={...raw,pairs:Object.freeze(Array.from({length:100},(_,index)=>Object.freeze({...plain(raw.pairs[0]),id:`a-${index}`})))},b=parse("b.txt","User: topik unik\nFifi: B","2".repeat(64)),bundle=importedBundle([a,b]),values=[];for(let index=0;index<100;index+=1)values.push(0,0,1);const runtime=retrieverRuntime(bundle,values),counts={A:0,B:0};for(let index=0;index<200;index+=1)counts[runtime.retriever.matchImportedFair(bundle,"topik unik").reply]+=1;assert.deepEqual(counts,{A:100,B:100});});
await check("Fafa cannot consume Fifi User Imported Memory",async()=>{const segment=parse("a.txt","User: topik unik\nFifi: jawaban privat","1".repeat(64)),runtime=retrieverRuntime(importedBundle([segment]));const result=await runtime.retriever.retrieve("fafa","topik unik",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.notEqual(result.layer,"canonical_user_imported");assert.notEqual(result.reply,"jawaban privat");});
await check("current finance truth outranks imported corpus",async()=>{const segment=parse("a.txt","User: saldo saat ini\nFifi: saldo lama","1".repeat(64)),runtime=retrieverRuntime(importedBundle([segment]));const result=await runtime.retriever.retrieve("fifi","saldo saat ini",{plan:{mode:"CONVERSATIONAL",domain:"GENERAL"}});assert.equal(result.mode,"runtime");assert.match(result.reason,/current_state_priority/);});

await check("actual canonical picker exposes TXT MD JSON JS and legacy GZ",()=>{const tag=html.match(/<input[^>]*id="companionMemoryFile"[^>]*>/)?.[0]||"";for(const extension of [".txt",".md",".json",".js",".gz"])assert.ok(tag.includes(extension));});
await check("adapter loads before canonical importer",()=>{const adapterAt=html.indexOf("companion-canonical-memory-import-adapters.js"),importerAt=html.indexOf("companion-memory-importer.js");assert.ok(adapterAt>0&&adapterAt<importerAt);});
await check("Conversation Vault picker remains TXT-only",()=>{const tag=html.match(/<input[^>]*id="companionConversationImportFile"[^>]*>/)?.[0]||"";assert.ok(tag.includes(".txt"));assert.ok(!tag.includes(".md")&&!tag.includes(".json")&&!tag.includes(".js"));});
await check("new canonical importer never targets Conversation Vault",()=>{assert.doesNotMatch(adapterSource,/Conversation Vault|ACMSCompanionChatStore|importConversationPayload/);assert.doesNotMatch(importerSource,/ACMSCompanionChatStore|importConversationPayload/);});
await check("source provenance keeps file hash format order and real thread fields",()=>{const result=parse("source.json",'{"thread_id":"thread-7","messages":[{"role":"user","content":"halo","timestamp":"2026-08-20T00:00:00Z"}]}',"9".repeat(64),321);assert.equal(result.source.original_filename,"source.json");assert.equal(result.source.source_sha256,"9".repeat(64));assert.equal(result.source.source_bytes,321);assert.equal(result.pairs[0].source_order,0);assert.equal(result.pairs[0].thread_id,"thread-7");});
await check("raw source files and executable metadata are never persisted",()=>{assert.doesNotMatch(adapterSource,/indexedDB|localStorage|sessionStorage|fetch\s*\(|XMLHttpRequest/);assert.match(importerSource,/raw_files_persisted:false/);assert.doesNotMatch(importerSource,/raw_text|source_text|file_content/);});
await check("canonical encrypted store remains account scoped",()=>{const storeSource=read("public/assets/companion-memory-store.js");assert.match(storeSource,/BUNDLE_PREFIX = "canonical-bundle:"/);assert.match(storeSource,/bundleId\(ownerId=currentOwnerId\(\)\)/);assert.match(storeSource,/record\?\.owner_id!==ownerId/);assert.match(storeSource,/AES-GCM/);});
await check("canonical memory store and index remain byte-frozen",()=>{assert.equal(hash("public/assets/companion-memory-store.js"),"167ebd304d832dbd211b880aa8915fc7b77368b64f59f12fe54a3de6d47a1f3a");assert.equal(hash("public/assets/companion-memory-index.js"),"0a5fba9f2c580f95d0f95dfbfb8ba9f3e551ee14bcb4a73b268464155d976955");});
await check("provider capability worker auth and app remain byte-frozen",()=>{assert.equal(hash("public/assets/companion-chat-provider-gemini.js"),"777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb");assert.equal(hash("public/assets/companion-capability-registry.js"),"66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5");assert.equal(hash("public/assets/app.js"),"8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470");assert.equal(hash("worker/index.js"),"c2d3b3f7a2e4d2df997ddf9233a924ab12034923b99f9ad8e32cc439ff5be3e8");assert.equal(hash("public/assets/invite-password.js"),"9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5");assert.equal(hash("public/assets/auth-early-startup.js"),"db466f43a007dbddf4e8fe63e03184d985b68d8b107f1743e3936cad66b190bd");});

console.log(`MEM-CANON-IMPORT-003/R1 deterministic harness: ${passed}/${passed+failed} PASS`);
if(failed)process.exitCode=1;
