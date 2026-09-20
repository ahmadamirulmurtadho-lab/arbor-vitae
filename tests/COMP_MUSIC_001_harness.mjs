import fs from "node:fs";import path from "node:path";import vm from "node:vm";import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),read=(f)=>fs.readFileSync(path.join(root,f),"utf8");
const settings=read("public/assets/settings-music.js"),registry=read("public/assets/companion-capability-registry.js"),actions=read("public/assets/companion-chat-actions.js"),contextSrc=read("public/assets/companion-chat-context.js"),fifi=read("public/assets/companion-fifi-generic-engine.js"),worker=read("worker/index.js"),html=read("public/index.html"),invite=read("public/assets/invite-password.js");
let pass=0,fail=0;const assert=(v,m)=>{if(!v)throw new Error(m)};async function check(name,fn){try{await fn();pass++;console.log("PASS",String(pass).padStart(2,"0"),name)}catch(e){fail++;console.error("FAIL",name,e.message)}}

await check("settings owner exposes setEnabled",()=>assert(/setEnabled[\s\S]*window\.ACMS_MUSIC/.test(settings)&&settings.includes("getState: publicState")));
await check("music state remains account scoped",()=>assert(settings.includes("currentUserId")&&settings.includes("userSettingsKey(currentUserId)")));
await check("setEnabled requires authenticated user",()=>assert(settings.includes('error.code = "AUTH_REQUIRED"')));
await check("turn off persists and pauses via existing owner",()=>assert(settings.includes("prefs.enabled = Boolean(enabled)")&&settings.includes("savePrefs()")&&settings.includes("applyPlayback")));
await check("autoplay fallback is truthful",()=>assert(settings.includes("waitingForGesture")&&settings.includes("browser masih menunggu interaksi")));
await check("capability registry has music read",()=>assert(registry.includes('"music.get_state","music_get_state"')));
await check("capability registry has music action",()=>assert(registry.includes('"music.set_enabled","music_set_enabled"')));
await check("music action is local explicit command",()=>assert(registry.includes('"MUSIC","ACTION","music.set_enabled","music_set_enabled","B","explicit_command","ALLOW_LOCAL"')));
await check("actions route to existing ACMS_MUSIC owner",()=>assert(actions.includes('case "music.get_state"')&&actions.includes('case "music.set_enabled"')&&actions.includes("window.ACMS_MUSIC")));
await check("actions reject non boolean enabled",()=>assert(actions.includes('typeof args.enabled!=="boolean"')));
await check("client intent classifies music",()=>assert(contextSrc.includes('return "music"')));
await check("Fifi has deterministic music command",()=>assert(fifi.includes("function musicCommand")&&fifi.includes('local("music_control",1)')));
await check("Fifi music uses canonical tool router",()=>assert(fifi.includes('tool("music.set_enabled"')&&fifi.includes('tool("music.get_state"')));
await check("Fifi does not claim playback when browser blocks autoplay",()=>assert(fifi.includes("Browser menunggu satu sentuhan/interaksi")));
await check("worker exposes Gemini music tools for Fafa",()=>assert(worker.includes('name:"music_get_state"')&&worker.includes('name:"music_set_enabled"')));
await check("worker has music intent toolset",()=>assert(worker.includes('music:["music_get_state","music_set_enabled"]')));
await check("worker instruction authorizes music control",()=>assert(worker.includes("kontrol musik adalah capability terotorisasi")));
await check("index cache-busts music owners",()=>assert(html.includes("settings-music.js?v=companion-r12-music-settings&comp=music-001")&&html.includes("music=001")));
await check("invite remains outside music code",()=>assert(!/music_get_state|music_set_enabled|ACMS_MUSIC/.test(invite)));

const c={console,Date,Intl,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Map,Set,Promise};c.window=c;c.window.addEventListener=()=>{};c.ACMSCompanionContext={getRuntimeStatus:()=>({authenticated:true,demo_mode:false})};let calls=[];c.ACMS_MUSIC={getState:()=>({enabled:false,currentTrack:"Test",playing:false,waitingForGesture:false}),setEnabled:async(enabled)=>{calls.push(enabled);return{enabled,currentTrack:"Test",playing:enabled,waitingForGesture:false}}};vm.createContext(c);vm.runInContext(registry,c);vm.runInContext(actions,c);
await check("registry integrity remains valid",()=>assert(c.ACMSCompanionCapabilityRegistry.integrity().ok,JSON.stringify(c.ACMSCompanionCapabilityRegistry.integrity())));
await check("canonical music off executes",async()=>{const r=await c.ACMSCompanionActions.executeTool({tool:"music.set_enabled",args:{enabled:false},call_id:"x",persona_id:"fifi"});assert(r.ok&&r.data.enabled===false&&calls.at(-1)===false,JSON.stringify(r))});
await check("canonical music on executes",async()=>{const r=await c.ACMSCompanionActions.executeTool({tool:"music.set_enabled",args:{enabled:true},call_id:"y",persona_id:"fafa"});assert(r.ok&&r.data.enabled===true&&calls.at(-1)===true,JSON.stringify(r))});
await check("provider alias maps to canonical",()=>assert(c.ACMSCompanionCapabilityRegistry.providerToCanonical().music_set_enabled==="music.set_enabled"));

const fctx={console,Date,Intl,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Map,Set,Promise};fctx.window=fctx;fctx.window.addEventListener=()=>{};fctx.ACMSCompanionLanguage={normalize:(t)=>String(t||"").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}\s.-]/gu," ").replace(/\s+/g," ").trim(),plan:()=>({mode:"CONVERSATIONAL",domain:"GENERAL",legacyIntent:"general"}),commit:()=>{},resetContext:()=>{}};fctx.ACMSCompanionActions={executeTool:async(call)=>({ok:true,data:call.tool==="music.set_enabled"?{enabled:call.args.enabled,currentTrack:"Track",playing:false,waitingForGesture:Boolean(call.args.enabled)}:{enabled:true,currentTrack:"Track",playing:true,waitingForGesture:false},error:null})};fctx.ACMSCompanionContext={observeUserTurn:()=>{},observeAssistantReply:()=>{},resetConversationState:()=>{}};fctx.ACMSCompanionGeneralConversation={isExternalStructuredTurn:()=>false,isPrioritySupport:()=>false};vm.createContext(fctx);vm.runInContext(fifi,fctx);
await check("Fifi arbitration keeps music local",()=>assert(fctx.ACMSCompanionFifiGenericEngine.assessArbitration("Fi matikan musik").reason==="music_control"));
await check("Fifi turns music off without Gemini",async()=>{const r=await fctx.ACMSCompanionFifiGenericEngine.authoritativeAnswer("Fi matikan musik");assert(r.handled&&/dimatikan/i.test(r.reply),JSON.stringify(r))});
await check("Fifi reports autoplay wait truthfully",async()=>{const r=await fctx.ACMSCompanionFifiGenericEngine.authoritativeAnswer("Fi nyalakan musik");assert(r.handled&&/menunggu satu sentuhan/i.test(r.reply),JSON.stringify(r))});

console.log(`COMP-MUSIC-001 deterministic harness: ${pass}/${pass+fail} PASS`);if(fail)process.exitCode=1;
