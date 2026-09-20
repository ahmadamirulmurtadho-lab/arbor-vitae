import assert from "node:assert/strict";
import fs from "node:fs/promises";

let pass=0;
async function check(name,fn){try{await fn();pass+=1;console.log("PASS",name);}catch(error){console.error("FAIL",name,error?.stack||error);process.exitCode=1;}}

const [media,styles,maintainer,html] = await Promise.all([
  fs.readFile(new URL("../public/assets/companion-ephemeral-media.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/styles.css",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/ai-maintainer-companion-map.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/index.html",import.meta.url),"utf8")
]);

await check("System Maintainer top status is simplified to Aktif/Nonaktif",()=>{
  assert(maintainer.includes('node.textContent=active?"Aktif":"Nonaktif"'));
  assert(html.includes('id="aiMaintainerStatusBadge">Nonaktif</span>'));
  assert(!maintainer.includes('node.textContent=label'));
});

await check("composer plus button is compact and message input keeps flexible full width",()=>{
  assert(styles.includes('.companion-chat-form>.companion-chat-input{min-width:0;flex:1 1 auto;width:100%}'));
  assert(styles.includes('.companion-media-plus{flex:0 0 30px;width:30px;height:30px'));
  assert(styles.includes('.companion-media-plus{flex-basis:28px;width:28px;height:28px;font-size:18px}'));
});

await check("selected upload is rendered as compact attachment chip instead of a dominant full panel",()=>{
  assert(styles.includes('.ephemeral-media-pending{display:inline-flex'));
  assert(styles.includes('max-width:min(100%,560px)'));
  assert(styles.includes('border-radius:999px'));
});

await check("microphone flow no longer pre-blocks based on Permissions API",()=>{
  assert(media.includes('getUserMedia is authoritative'));
  assert(media.includes('navigator.mediaDevices.getUserMedia({audio:true})'));
  assert(!media.includes('if(state?.state==="denied")'));
});

await check("microphone false-denial path distinguishes granted permission from actual stream failure",()=>{
  assert(media.includes('permissionState==="granted"'));
  assert(media.includes('granted_but_failed'));
  assert(media.includes('Izin mikrofon terdeteksi aktif, tetapi stream belum dapat dibuka.'));
});

await check("consent-required response never revokes an already accepted local consent",()=>{
  const block=media.slice(media.indexOf('function rememberConsentRetry'),media.indexOf('async function retryAfterConsent'));
  assert(!block.includes('revoke?.'));
  assert(block.includes('if(consentState()?.allowed)'));
  assert(block.includes('queueMicrotask(()=>void retryAfterConsent(persona))'));
});

await check("mobile consent recovery has a single-flight retry guard",()=>{
  assert(media.includes('const consentRetryInFlight = { ami:false, fifi:false, fafa:false }'));
  assert(media.includes('consentRetryInFlight[persona]'));
  assert(media.includes('finally{consentRetryInFlight[persona]=false;}'));
});

await check("repeated server CONSENT_REQUIRED after local grant stops instead of reopening consent forever",()=>{
  assert(media.includes('Permintaan dihentikan agar tidak terjadi loop'));
  const retryCatch=media.slice(media.indexOf('async function retryAfterConsent'),media.indexOf('async function processFile'));
  assert(retryCatch.includes('if(consentState()?.allowed){setStatus'));
});

await check("corrective assets have explicit cache-bust identifiers",()=>{
  assert(html.includes('companion-chat-consent.js?v=priv-ai-001-consent-loop-004'));
  assert(html.includes('companion-ephemeral-media.js?v=media-004-compact-mic-consent'));
  assert(html.includes('adminchat=001&amp;media=004'));
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nMEDIA-UX-MIC-CONSENT-CORRECTIVE-004: ${pass}/9 PASS`);
