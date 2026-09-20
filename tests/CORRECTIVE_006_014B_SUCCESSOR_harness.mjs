import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { executeMediaProviderRoute } from "../worker/ai/media-provider-router.js";

let pass=0;
async function check(name,fn){try{await fn();pass+=1;console.log("PASS",name);}catch(error){console.error("FAIL",name,error?.stack||error);process.exitCode=1;}}

const [media,styles,ami,chat,fifi,worker,router,html,store] = await Promise.all([
  fs.readFile(new URL("../public/assets/companion-ephemeral-media.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/styles.css",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/companion-ami-chat.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/companion-chat.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/companion-fifi-generic-engine.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/index.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/ai/media-provider-router.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/index.html",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/ephemeral-media-store.js",import.meta.url),"utf8")
]);

await check("composer plus is compact and vertically aligned while input remains dominant",()=>{
  assert(styles.includes('grid-template-columns:26px minmax(0,1fr) auto;align-items:center;gap:5px'));
  assert(styles.includes('grid-template-columns:24px minmax(0,1fr) auto;gap:4px;align-items:center'));
  assert(styles.includes('>.companion-chat-input{grid-column:2;min-width:0;width:100%;max-width:none}'));
});

await check("ephemeral media exposes a real attachment turn without consuming the temporary source",()=>{
  assert(media.includes('function getAttachmentTurn(persona)'));
  assert(media.includes('display_name:String(ctx.display_name||"Media sementara")'));
  assert(media.includes('getAttachmentTurn,clearContext'));
});

await check("Dokter Ami allows attachment-only send and uses attachment context internally",()=>{
  assert(ami.includes('if((!clean&&!attachment)||busy)return false'));
  assert(ami.includes('visibleText=clean||(attachment?.label||"📄 Lampiran")'));
  assert(ami.includes('message:modelText'));
  assert(ami.includes('ephemeral_media_context:pendingMedia'));
});

await check("Fifi/Fafa allow attachment-only send as a real user turn",()=>{
  assert(chat.includes('if((!clean&&!attachment)||busy[p])return false'));
  assert(chat.includes('appendMessage?.("user",visibleText'));
  assert(chat.includes('attachment:Object.freeze({media_id:attachment.media_id'));
  assert(chat.includes('message:modelText'));
});

await check("attachment-only generic chat requests consent before appending a duplicate turn",()=>{
  const early=chat.indexOf('earlyConsentState=consent()?.getState?.()');
  const append=chat.indexOf('appendMessage?.("user",visibleText');
  assert(early>0 && append>early);
});

await check("audio trace spans browser capture through transcript preview without content logging",()=>{
  for(const stage of ['CAPTURE_REQUESTED','CAPTURE_OK','RECORDER_READY','RECORDER_STARTED','BLOB_READY','TEMP_UPLOAD_REQUESTED','TEMP_UPLOAD_OK','PROVIDER_ROUTED','TRANSCRIPT_READY','PREVIEW_SHOWN','AUDIO_FAILED'])assert(media.includes(`"${stage}"`),stage);
  assert(media.includes('getAudioTrace:(persona)'));
  assert(!media.includes('audioTrace[p].push({text:'));
});

await check("MediaRecorder chooses a supported audio MIME and keeps one request id across capture/transcription",()=>{
  assert(media.includes('MediaRecorder.isTypeSupported'));
  assert(media.includes('"audio/webm;codecs=opus"'));
  assert(media.includes('recorder.start(1000)'));
  assert(media.includes('transcribeBlob(session.persona,blob,session.request_id||"")'));
});

await check("server returns metadata-only transcription diagnostics",()=>{
  assert(worker.includes('requestId=String(form.get("request_id")'));
  assert(worker.includes('stage:"POLICY_RESOLVED"'));
  assert(worker.includes('selected_primary:String(capabilityPolicy.primary?.provider_id||"")'));
  assert(worker.includes('stage:"PROVIDER_FAILED"'));
  assert(worker.includes('stage:"TRANSCRIPT_READY"'));
});

await check("Gemini normalizes browser codec MIME before inline audio request",async()=>{
  const original=globalThis.fetch;let body=null;
  globalThis.fetch=async(url,init)=>{body=JSON.parse(String(init?.body||"{}"));return new Response(JSON.stringify({candidates:[{content:{parts:[{text:"ok"}]}}]}),{status:200,headers:{"content-type":"application/json"}});};
  try{
    const policy={version:"acms.media-provider-policy.v1",capabilities:{
      document:{enabled:true,privacy_mode:"standard_external",primary:{provider_id:"cloudflare_workers_ai",model:"markdown-conversion"},fallbacks:[]},
      vision:{enabled:true,privacy_mode:"standard_external",primary:{provider_id:"cloudflare_workers_ai",model:"markdown-conversion"},fallbacks:[]},
      transcription:{enabled:true,privacy_mode:"standard_external",primary:{provider_id:"gemini",model:"gemini-test"},fallbacks:[]}
    }};
    const result=await executeMediaProviderRoute({GEMINI_API_KEY:"test"},policy,{capability:"transcription",bytes:new Uint8Array([1,2,3]).buffer,mime:"audio/webm;codecs=opus",name:"voice.webm"});
    assert.equal(result.ok,true);
    assert.equal(result.final_provider,"gemini");
    assert.equal(body.contents[0].parts[1].inline_data.mime_type,"audio/webm");
  }finally{globalThis.fetch=original;}
});

await check("Fifi neutral greeting is close but non-romantic",()=>{
  assert(fifi.includes('Hai bro 👋 gimanaa?'));
  assert(fifi.includes('Halo ma bro 😄 ada apa nih?'));
  assert(fifi.includes('Haiii bestie 😆 gimanaa hari inii?'));
  assert(worker.includes("jangan menginisiasi 'sayang', 'beb', atau panggilan romantis sejenis"));
  assert(worker.includes('Panggilan romantis tetap boleh dimirror setelah pengguna lebih dulu menginisiasinya'));
});

await check("temporary source remains fixed at 30 minutes",()=>{
  assert(store.includes('TEMP_MEDIA_TTL_SECONDS = 30 * 60'));
  assert(store.includes('createdMs+TEMP_MEDIA_TTL_MS'));
});

await check("Corrective 006 assets have explicit cache busting",()=>{
  assert(html.includes('media=006'));
  assert(html.includes('companion-ephemeral-media.js?v=media-014b-direct-camera-gallery'));
  assert(html.includes('ux=comp-006'));
  assert(html.includes('greeting=006'));
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nCORRECTIVE-006-STAGE2: ${pass}/12 PASS`);
