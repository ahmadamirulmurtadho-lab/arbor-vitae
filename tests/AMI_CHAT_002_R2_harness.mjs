import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(name)=>fs.readFileSync(path.join(root,name),"utf8");
const worker=read("worker/index.js"),chatSource=read("public/assets/companion-ami-chat.js"),ui=read("public/assets/companion-ami-ui.js"),html=read("public/index.html"),providerSource=read("public/assets/companion-chat-provider-gemini.js");
let passed=0,failed=0;
function test(name,fn){try{const value=fn();if(value&&typeof value.then==="function")return value.then(()=>{passed++;console.log(`PASS ${name}`);},(error)=>{failed++;console.error(`FAIL ${name}: ${error.message}`);});passed++;console.log(`PASS ${name}`);}catch(error){failed++;console.error(`FAIL ${name}: ${error.message}`);}}
const assert=(condition,message)=>{if(!condition)throw new Error(message);};

const pending=[];
test("worker recognizes ami without Fifi fallback",()=>{assert(worker.includes('["fifi","fafa","ami"].includes(body.persona_id)'),"ami allowlist missing");});
test("fifi and fafa mappings remain",()=>{assert(worker.includes('PERSONAS = Object.freeze')&&worker.includes('fifi: "Anda adalah Fifi')&&worker.includes('fafa: "Anda adalah Fafa'),"persona mappings changed");});
test("existing companion gateway remains",()=>{assert(providerSource.includes('const API_PATH = "/api/companion-chat"')&&!worker.includes('/api/ami-chat')&&!worker.includes('/api/dokter-ami'),"gateway duplicated");});
test("existing Gemini upstream and secret remain sole path",()=>{assert(worker.includes('generativelanguage.googleapis.com/v1beta/interactions')&&worker.includes('env.GEMINI_API_KEY')&&!chatSource.includes('GEMINI_API_KEY'),"Gemini path/secret invalid");});
test("warm Ami wellness persona contract exists",()=>{assert(worker.includes("Dokter Ami")&&worker.includes("hangat, tenang, ramah")&&worker.includes("wellness, nutrisi"),"Ami contract absent");});
test("canonical context is explicitly read-only",()=>{assert(worker.includes("CANONICAL_LOCAL_WELLNESS_CONTEXT")&&worker.includes("READ_ONLY = TRUE")&&worker.includes("jangan hitung ulang"),"numeric truth contract absent");});
test("Ami receives no tools or tool choice",()=>{assert(worker.includes('personaId === "ami" ? {} : { tools:TOOLS }')&&worker.includes('personaId === "ami" ? {} : { tool_choice:'),"no-tool policy absent");});
test("Ami intent is forced to general",()=>{assert(worker.includes('personaId === "ami" ? "general" : requestedIntent'),"intent restriction absent");});
test("Ami context has bounded allowlists",()=>{for(const key of ["age","sex","weight_kg","height_cm","activity_level","bmi","bmr_kcal","tdee_kcal","carbohydrate_g","protein_g","fat_g","free_sugar_max_g","fibre_g","water_ml","systolic_bp","diastolic_bp","total_cholesterol","ldl","hdl","triglycerides","examination_date"])assert(worker.includes(key),`missing ${key}`);assert(!chatSource.includes("getCompanionFinanceSnapshot"),"finance snapshot exposed");});
test("AKG unavailable sentinel is enforced",()=>{assert(chatSource.includes("UNAVAILABLE_VERIFIED_RULESET")&&worker.includes('candidate === "UNAVAILABLE_VERIFIED_RULESET"'),"AKG sentinel missing");});
test("no Fifi/Fafa memory integration",()=>{assert(!chatSource.includes("ACMSCompanionMemory")&&!chatSource.includes("ACMSCompanionChatStore")&&!chatSource.includes("MemoryRetriever"),"private memory dependency found");});
test("session-scoped history only",()=>{assert(chatSource.includes("let history=[]")&&chatSource.includes("session_scoped:true")&&!chatSource.includes("localStorage")&&!chatSource.includes("indexedDB"),"history is not session-only");});
test("duplicate send guard exists",()=>{assert(chatSource.includes("if(!clean||busy)return false"),"busy guard absent");});
test("truthful provider fallback exists",()=>{assert(chatSource.includes("Dokter Ami sedang tidak tersedia")&&chatSource.includes("Perhitungan wellness lokal tetap dapat digunakan"),"fallback absent");});
test("finance redirects without provider tools",()=>{assert(chatSource.includes("Untuk data keuangan, gunakan Fifi/Fafa")&&chatSource.includes("isFinanceQuestion"),"finance redirect absent");});
test("no diagnosis/prescription/emergency claim",()=>{assert(worker.includes("Jangan mengklaim diagnosis definitif")&&worker.includes("kewenangan resep")&&worker.includes("pertolongan medis nyata"),"medical boundary absent");});
test("no human support success claim",()=>{assert(worker.includes("Tidak ada inbox/escalation manusia")&&!chatSource.includes("sudah dikirim ke dokter"),"human support boundary absent");});
test("text-only: no voice implementation",()=>{assert(!/SpeechRecognition|speechSynthesis|getUserMedia|microphone|wake word/i.test(chatSource),"voice code found");});
test("UI entry, chat shell, messages, form and back exist",()=>{for(const id of ["amiChatDoctorButton","amiChatShell","amiChatMessages","amiChatForm","amiChatBackButton"])assert(html.includes(id),`missing ${id}`);assert(ui.includes("ACMSCompanionAmiChat?.open"),"entry not wired");});
test("asset order loads provider before Ami controller",()=>{assert(html.indexOf("companion-chat-provider-gemini.js")<html.indexOf("companion-ami-chat.js"),"provider order invalid");});
test("no DB/RLS implementation added",()=>{assert(!/supabase|neon|\brls\b|\.sql\b/i.test(chatSource),"DB/RLS reference found");});

function runtime({profile=true,fail=false,delay=false}={}){
  const calls=[];let release;
  const nodes=new Map();
  const document={readyState:"loading",getElementById:(id)=>nodes.get(id)||null,addEventListener(){},createElement:()=>({className:"",textContent:"",append(){}})};
  const window={document,setTimeout,clearTimeout,addEventListener(){},ACMSCompanionConsent:{getState:()=>({allowed:true})},ACMS_APP_BRIDGE:{getCurrentUser:()=>({id:"owner-a"})},ACMSCompanionAmiProfile:{load:async()=>profile?{age:25,sex:"male",weight_kg:65,height_cm:170,activity_level:"light",records:{ldl:170,examination_date:"2026-08-21"}}:null},ACMSCompanionAmiWellnessEngine:{calculate:()=>({bmi:22.491,bmr_kcal:1661.2,tdee_kcal:2284.15,carbohydrate_g:342.62,protein_g:85.65,fat_g:63.45,free_sugar_max_g:28.55,fibre_g:37,water_ml:2500})},ACMSCompanionGeminiProvider:{sendTurn:async(payload)=>{calls.push(payload);if(fail)throw Object.assign(new Error("offline"),{code:"PROVIDER_ERROR"});if(delay)await new Promise((resolve)=>{release=resolve;});return{output_text:"Jawaban Ami",history:[{type:"model_output"}],function_calls:[]};}}};window.window=window;window.globalThis=window;
  vm.runInNewContext(chatSource,{window,document,console,setTimeout,clearTimeout,Object,String,Number,Array,RegExp,Error});
  return {api:window.ACMSCompanionAmiChat,calls,release:()=>release?.()};
}
pending.push(test("valid local snapshot preserves every canonical number",async()=>{const {api}=runtime(),s=await api.buildContextSnapshot();assert(s.read_only&&s.canonical.tdee_kcal===2284.15&&s.canonical.bmi===22.491&&s.canonical.bmr_kcal===1661.2&&s.canonical.carbohydrate_g===342.62&&s.canonical.protein_g===85.65&&s.canonical.fat_g===63.45&&s.canonical.free_sugar_max_g===28.55&&s.canonical.fibre_g===37&&s.canonical.water_ml===2500,"canonical value changed");assert(s.optional_records.ldl===170,"optional record missing");}));
pending.push(test("missing profile fabricates no values",async()=>{const {api}=runtime({profile:false}),s=await api.buildContextSnapshot();assert(s.local_wellness_profile==="NOT_AVAILABLE"&&!s.canonical&&!s.profile,"missing profile fabricated");}));
pending.push(test("send uses ami persona and shared provider once",async()=>{const {api,calls}=runtime();await api.sendMessage("Energi saya berapa?");assert(calls.length===1&&calls[0].persona_id==="ami"&&calls[0].intent_hint==="general"&&calls[0].memory_context.mode==="ami_wellness","provider contract invalid");}));
pending.push(test("concurrent duplicate send is suppressed",async()=>{const rt=runtime({delay:true}),first=rt.api.sendMessage("Halo");const second=await rt.api.sendMessage("Halo");await Promise.resolve();await Promise.resolve();assert(second===false&&rt.calls.length===1,"duplicate request fired");rt.release();await first;}));
pending.push(test("provider failure returns false truthfully",async()=>{const {api,calls}=runtime({fail:true});assert(await api.sendMessage("Halo")===false&&calls.length===1,"failure contract invalid");}));

await Promise.all(pending.filter(Boolean));
console.log(`AMI_CHAT_002_R2 ${passed}/${passed+failed} PASS`);
if(failed)process.exitCode=1;
