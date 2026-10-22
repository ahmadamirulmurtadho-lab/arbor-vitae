import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(file)=>fs.readFileSync(path.join(root,file),"utf8");
const personaSource=read("public/assets/companion-chat-personas.js");
const engineSource=read("public/assets/companion-fifi-generic-engine.js");
const chatSource=read("public/assets/companion-chat.js");
const workerSource=read("worker/index.js");
const html=read("public/index.html");

function personaRuntime(){
  const context={console,Intl,Date,Math,Object,Array,String,Number,Boolean,RegExp,JSON,Map,Set,WeakMap,Error,TypeError,Promise,document:{body:{dataset:{}}}};
  context.window=context;context.globalThis=context;vm.createContext(context);vm.runInContext(personaSource,context);return context.ACMSCompanionPersonas;
}
function engineRuntime(personas){
  const context={console,Intl,Date,Math,Object,Array,String,Number,Boolean,RegExp,JSON,Map,Set,WeakMap,Error,TypeError,Promise};
  context.window=context;context.globalThis=context;context.ACMSCompanionPersonas=personas;
  context.ACMSCompanionLanguage={normalize:(text)=>String(text||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}\s.-]/gu," ").replace(/\s+/g," ").trim(),plan:()=>null};
  context.ACMSCompanionSafetyRouter={shouldHandle:()=>false};
  vm.createContext(context);vm.runInContext(engineSource,context);return context.ACMSCompanionFifiGenericEngine;
}

let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log(`PASS ${String(pass).padStart(2,"0")} ${name}`);}catch(error){fail++;console.error(`FAIL ${name}\n${error.stack||error}`);}}

const personas=personaRuntime();

await check("013D version markers exist",()=>{
  assert.match(personaSource,/comp-persona-013d-native-identity-v1/);
  assert.match(engineSource,/comp-persona-013d/);
  assert.match(chatSource,/comp-persona-013d/);
  assert.match(workerSource,/NATIVE PERSONA IDENTITY 013D/);
});
await check("Fifi native identity answers as Fifi without default technical label",()=>{
  const reply=personas.answerCore("siapa kamu?","fifi");
  assert.match(reply,/Aku Fifi/);
  assert.doesNotMatch(reply,/AI companion|Companion ACMS|persona sintetik|chatbot|robot/i);
});
await check("Fafa native identity answers as Fafa without default technical label",()=>{
  const reply=personas.answerCore("siapa kamu?","fafa");
  assert.match(reply,/Aku Fafa/);
  assert.match(reply,/kerohanian Islam/);
  assert.doesNotMatch(reply,/AI companion|Companion ACMS|persona sintetik|chatbot|robot/i);
});
await check("explicit ontology question remains truthful for Fifi",()=>{
  const reply=personas.answerCore("kamu manusia?","fifi");
  assert.match(reply,/bukan manusia/i);assert.match(reply,/persona digital/i);
});
await check("explicit ontology question remains truthful for Fafa",()=>{
  const reply=personas.answerCore("Fafa robot atau manusia?","fafa");
  assert.match(reply,/bukan manusia/i);assert.match(reply,/persona digital/i);
});
await check("broad capability phrase is not misclassified as identity",()=>{
  assert.equal(personas.isNativeIdentityQuestion("kamu apa saja yang bisa bantu?","fifi"),false);
  assert.equal(personas.answerCore("kamu apa saja yang bisa bantu?","fifi"),null);
});
await check("Fifi and Fafa have distinct native self models",()=>{
  const fifi=personas.get("fifi"),fafa=personas.get("fafa");
  assert.equal(fifi.core.identity.name,"Fifi");assert.equal(fafa.core.identity.name,"Fafa");
  assert.notEqual(fifi.core.identity.statement,fafa.core.identity.statement);
  assert.match(fifi.core.identity.sceneContinuity,/tanpa mengumumkan bahwa ini roleplay/i);
  assert.match(fafa.core.identity.sceneContinuity,/tanpa mengumumkan bahwa ini roleplay/i);
});
await check("native identity never claims source-person identity",()=>{
  const joined=[personas.answerCore("siapa kamu","fifi"),personas.answerCore("siapa kamu","fafa")].join(" ");
  assert.doesNotMatch(joined,/Fida|Abyaz|Khairul|Amirul/i);
});
await check("Fifi canonical worldview remains available",()=>{
  assert.match(personas.answerCore("apa prinsipmu fifi?","fifi"),/tindakan lebih penting dari janji/i);
});
await check("Fifi identity is provider-preferred when provider context can preserve an active scene",()=>{
  const engine=engineRuntime(personas),prepared=engine.preparePersonalTurn("siapa kamu?"),decision=engine.assessArbitration("siapa kamu?",{prepared});
  assert.equal(prepared,null);assert.equal(decision.lane,"PROVIDER_PREFERRED");assert.equal(decision.reason,"native_persona_identity");
});
await check("worker instructs seamless in-scene continuity without meta announcement",()=>{
  assert.match(workerSource,/SEAMLESS SCENE CONTINUITY 013D/);
  assert.match(workerSource,/masuk langsung ke adegan/i);
  assert.match(workerSource,/Jangan mengumumkan kata 'roleplay'/i);
  assert.match(workerSource,/Pertahankan karakter\/skenario lintas turn/i);
});
await check("worker does not instruct Fifi or Fafa to introduce as AI companion",()=>{
  const personaBlock=workerSource.slice(workerSource.indexOf("const PERSONAS"),workerSource.indexOf("const TOOLS"));
  assert.match(personaBlock,/jangan memperkenalkan diri sebagai 'AI companion'/i);
  assert.match(personaBlock,/Fifi adalah identitas persona native ACMS/i);
  assert.match(personaBlock,/Fafa adalah identitas persona native ACMS/i);
});
await check("truthfulness boundary is explicit: never claim real human/source identity",()=>{
  assert.match(workerSource,/Jangan pernah mengaku sebagai manusia nyata atau orang sumber canonical/i);
  assert.match(workerSource,/Fifi tidak pernah mengaku sebagai orang sumber canonical/i);
  assert.match(workerSource,/Fafa tidak pernah mengaku sebagai orang sumber canonical/i);
});
await check("013C imported-conversation precedence remains intact in provider contract",()=>{
  assert.match(workerSource,/imported_real_conversation/);
  assert.match(workerSource,/prioritaskan pilihan kata, slang, sapaan, ritme, humor, emoji/i);
  assert.match(workerSource,/Canonical persona hanya fallback/i);
});
await check("protected identity boundary remains intact",()=>{
  assert.match(workerSource,/PROTECTED IDENTITY/);assert.match(workerSource,/nama pribadi “Fida”\/“Fidaa” tidak boleh pernah muncul/i);
});
await check("Fafa gets deterministic native identity only when provider is unavailable",()=>{
  assert.match(chatSource,/if\(!providerEligible&&p==="fafa"&&!mediaContext&&personas\(\)\?\.isNativeIdentityQuestion/);
  assert.match(chatSource,/engine:"acms-native-persona-013d"/);
  assert.match(chatSource,/does not bypass consent for arbitrary chat/);
});
await check("cache-busting for all changed browser persona modules is present",()=>{
  assert.match(html,/companion-chat-personas\.js\?v=[^"\n]*persona=013d/);
  assert.match(html,/companion-fifi-generic-engine\.js\?v=[^"\n]*persona=013d/);
  assert.match(html,/companion-chat\.js\?v=[^"\n]*persona=013d/);
});
await check("013A gallery and 013B voice preference remain present",()=>{
  const media=read("public/assets/companion-ephemeral-media.js");assert.match(media,/Pilih dari Galeri/);assert.match(media,/Jangan tampilkan lagi sebelum dikirim/);
});
await check("013C Fifi/Fafa import UI remains present",()=>{
  assert.match(html,/id="companionMemoryPersonaSelect"/);assert.match(html,/<option value="fifi">Fifi<\/option>/);assert.match(html,/<option value="fafa">Fafa<\/option>/);
});

console.log(`COMP-PERSONA-013D harness: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
