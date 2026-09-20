import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { executeMediaProviderRoute } from "../worker/ai/media-provider-router.js";

let pass=0;
async function check(name,fn){try{await fn();pass+=1;console.log("PASS",name);}catch(error){console.error("FAIL",name,error?.stack||error);process.exitCode=1;}}

const [media,styles,ui,worker,router,html,store] = await Promise.all([
  fs.readFile(new URL("../public/assets/companion-ephemeral-media.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/styles.css",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/system-maintainer-media-provider.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/index.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/ai/media-provider-router.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/index.html",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/ephemeral-media-store.js",import.meta.url),"utf8")
]);

await check("microphone keeps getUserMedia authoritative and handles stale granted state with reload",()=>{
  assert(media.includes("getUserMedia is authoritative"));
  assert(media.includes('navigator.mediaDevices.getUserMedia({audio:true})'));
  assert(media.includes('permissionState==="granted"'));
  assert(media.includes('showMicHelp(persona,button,"reload_required")'));
  assert(media.includes('window.location.reload()'));
  assert(media.includes('NotFoundError'));
  assert(media.includes('NotReadableError'));
  assert(media.includes('stopTracks(session.stream)'));
});

await check("composer uses a small plus and dominant flexible chat input with higher-specificity media class",()=>{
  assert(media.includes('form.classList.add("companion-media-enabled")'));
  assert(styles.includes('.companion-chat-form.companion-media-enabled{position:relative;display:grid;grid-template-columns:26px minmax(0,1fr) auto'));
  assert(styles.includes('.companion-chat-form.companion-media-enabled>.companion-chat-input{grid-column:2;min-width:0;width:100%;max-width:none}'));
  assert(styles.includes('grid-template-columns:24px minmax(0,1fr) auto'));
});

await check("user-facing media upload limit is consistently 50 MB client and server",()=>{
  assert(media.includes('MAX_MEDIA_UPLOAD_BYTES = 50 * 1024 * 1024'));
  assert(media.includes('Ukuran media maksimal 50 MB.'));
  assert(worker.includes('document:50*1024*1024, vision:50*1024*1024, transcription:50*1024*1024'));
  assert(worker.includes('Ukuran media maksimal 50 MB.'));
});

await check("temporary media lifecycle remains a fixed 30 minutes",()=>{
  assert(store.includes('TEMP_MEDIA_TTL_SECONDS = 30 * 60'));
  assert(store.includes('createdMs+TEMP_MEDIA_TTL_MS'));
  assert(!store.includes('expiresMs=Date.now()+TEMP_MEDIA_TTL_MS'));
});

await check("System Maintainer no longer blocks provider choices with Strict Ephemeral UI",()=>{
  assert(!ui.includes('tidak eligible untuk Strict Ephemeral'));
  assert(!ui.includes('data-media-privacy='));
  assert(ui.includes('privacy_mode:"standard_external"'));
  assert(ui.includes('Penyimpanan sementara 30 menit adalah aturan kapasitas storage, bukan pembatas provider'));
  assert(html.includes('Media hanya disimpan sementara maksimal 30 menit agar storage tidak menumpuk'));
});

await check("media router retains legacy privacy field but does not filter selected provider by it",()=>{
  assert(router.includes('legacy privacy_mode field is retained only'));
  assert(router.includes('const ordered=[policy.primary,...policy.fallbacks].filter(Boolean);'));
  assert(!router.includes('filter((entry)=>privacyMode(policy.privacy_mode)!==="strict_ephemeral"'));
  assert(router.includes('provider_selection_mode:"administrator_controlled"'));
});

const originalFetch=globalThis.fetch;
function strictPolicy(cap,provider,model){
  return {version:"acms.media-provider-policy.v1",capabilities:{
    document:{enabled:true,privacy_mode:"strict_ephemeral",primary:{provider_id:cap==="document"?provider:"cloudflare_workers_ai",model:cap==="document"?model:"markdown-conversion"},fallbacks:[]},
    vision:{enabled:true,privacy_mode:"strict_ephemeral",primary:{provider_id:cap==="vision"?provider:"cloudflare_workers_ai",model:cap==="vision"?model:"markdown-conversion"},fallbacks:[]},
    transcription:{enabled:true,privacy_mode:"strict_ephemeral",primary:{provider_id:cap==="transcription"?provider:"cloudflare_workers_ai",model:cap==="transcription"?model:"@cf/openai/whisper-large-v3-turbo"},fallbacks:[]}
  }};
}

await check("Gemini selected under legacy strict policy is actually executed for document/image/audio",async()=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{calls.push(String(url));return new Response(JSON.stringify({candidates:[{content:{parts:[{text:"gemini ok"}]}}]}),{status:200,headers:{"content-type":"application/json"}});};
  const env={GEMINI_API_KEY:"test-gemini-key"};
  for(const cap of ["document","vision","transcription"]){
    const result=await executeMediaProviderRoute(env,strictPolicy(cap,"gemini","gemini-test"),{capability:cap,bytes:new Uint8Array([1,2,3]).buffer,mime:cap==="vision"?"image/png":cap==="transcription"?"audio/webm":"application/pdf",name:`x.${cap==="vision"?"png":cap==="transcription"?"webm":"pdf"}`});
    assert.equal(result.ok,true,cap);
    assert.equal(result.final_provider,"gemini",cap);
    assert.equal(result.route[0],"gemini",cap);
  }
  assert.equal(calls.length,3);
  assert(calls.every((url)=>url.includes('generativelanguage.googleapis.com')));
});

await check("Mistral selected under legacy strict policy is actually executed for document/image/audio",async()=>{
  const calls=[];
  globalThis.fetch=async(url,init)=>{
    calls.push(String(url));
    if(String(url).includes('/audio/transcriptions'))return new Response(JSON.stringify({text:"mistral audio ok"}),{status:200,headers:{"content-type":"application/json"}});
    return new Response(JSON.stringify({pages:[{markdown:"mistral ocr ok"}]}),{status:200,headers:{"content-type":"application/json"}});
  };
  const env={MISTRAL_API_KEY:"test-mistral-key"};
  for(const cap of ["document","vision","transcription"]){
    const result=await executeMediaProviderRoute(env,strictPolicy(cap,"mistral",cap==="transcription"?"voxtral-test":"ocr-test"),{capability:cap,bytes:new Uint8Array([1,2,3]).buffer,mime:cap==="vision"?"image/png":cap==="transcription"?"audio/webm":"application/pdf",name:`x.${cap==="vision"?"png":cap==="transcription"?"webm":"pdf"}`});
    assert.equal(result.ok,true,cap);
    assert.equal(result.final_provider,"mistral",cap);
    assert.equal(result.route[0],"mistral",cap);
  }
  assert(calls.some((url)=>url.includes('/v1/ocr')));
  assert(calls.some((url)=>url.includes('/v1/audio/transcriptions')));
});

await check("missing selected provider credential falls back in Administrator order",async()=>{
  const policy=strictPolicy("document","gemini","gemini-test");
  policy.capabilities.document.fallbacks=[{provider_id:"cloudflare_workers_ai",model:"markdown-conversion"}];
  const env={AI:{toMarkdown:async()=>({text:"cloudflare fallback ok"})}};
  const result=await executeMediaProviderRoute(env,policy,{capability:"document",bytes:new Uint8Array([1,2,3]).buffer,mime:"application/pdf",name:"x.pdf"});
  assert.equal(result.ok,true);
  assert.deepEqual([...result.route],["gemini","cloudflare_workers_ai"]);
  assert.equal(result.final_provider,"cloudflare_workers_ai");
  assert.equal(result.fallback_used,true);
  assert.equal(result.attempts[0].error_code,"PROVIDER_NOT_CONFIGURED");
});

globalThis.fetch=originalFetch;

await check("corrective assets receive explicit cache-bust identifiers",()=>{
  assert(html.includes('media=005'));
  assert(html.includes('companion-ephemeral-media.js?v=media-005-mic50-provider'));
  assert(html.includes('system-maintainer-media-provider.js?v=media-provider-005'));
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nMEDIA-MIC-50MB-PROVIDER-CORRECTIVE-005: ${pass}/10 PASS`);
