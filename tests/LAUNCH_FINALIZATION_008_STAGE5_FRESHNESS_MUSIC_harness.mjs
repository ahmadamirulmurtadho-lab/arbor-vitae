import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {
  uploadSharedMusic,
  setGlobalMusicDefault,
  publicAuthMusicDefault,
  readPublicAuthMusicObject
} from "../worker/shared-music-library.js";

const BUILD = "ACMS-LAUNCH-FINALIZATION-008-STAGE5-20260830";

class MockR2Object {
  constructor(key, entry) { this.key=key; this.body=entry.bytes; this.httpMetadata=entry.httpMetadata||{}; this.customMetadata=entry.customMetadata||{}; this.size=entry.bytes.byteLength; }
  async text(){ return new TextDecoder().decode(this.body instanceof ArrayBuffer?new Uint8Array(this.body):this.body); }
  async arrayBuffer(){ const v=this.body instanceof ArrayBuffer?new Uint8Array(this.body):this.body; return v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength); }
  writeHttpMetadata(headers){ if(this.httpMetadata.contentType) headers.set("Content-Type",this.httpMetadata.contentType); }
}
class MockR2 {
  constructor(){ this.map=new Map(); }
  async put(key,value,options={}){
    let bytes;
    if(typeof value==="string") bytes=new TextEncoder().encode(value);
    else if(value instanceof ArrayBuffer) bytes=new Uint8Array(value.slice(0));
    else if(ArrayBuffer.isView(value)) bytes=new Uint8Array(value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength));
    else bytes=new TextEncoder().encode(String(value));
    this.map.set(key,{bytes,httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}});
  }
  async get(key){ const entry=this.map.get(key); return entry?new MockR2Object(key,entry):null; }
  async delete(keys){ for(const key of Array.isArray(keys)?keys:[keys]) this.map.delete(key); }
  async list({prefix="",limit=1000}={}){ const objects=[...this.map.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit).map(key=>({key,customMetadata:this.map.get(key).customMetadata})); return {objects,truncated:false,cursor:null}; }
}

let passed=0;
async function check(name,fn){
  try{ await fn(); passed++; console.log("PASS",name); }
  catch(error){ console.error("FAIL",name,error?.stack||error); process.exitCode=1; }
}

const [html,headers,settings,worker,shared,sw,boot,trusted] = await Promise.all([
  fs.readFile(new URL("../public/index.html",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/_headers",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/settings-music.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/index.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../worker/shared-music-library.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/service-worker.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/acms-boot-experience.js",import.meta.url),"utf8"),
  fs.readFile(new URL("../public/assets/trusted-device-login.js",import.meta.url),"utf8")
]);

await check("canonical Stage-5 build identity is consistent across HTML, Worker, and service worker", async()=>{
  assert((html.match(new RegExp(BUILD,"g"))||[]).length>=5);
  assert(worker.includes(`const ACMS_BUILD_ID = "${BUILD}";`));
  assert(worker.includes('work_package:"LAUNCH-FINALIZATION-008-STAGE5"'));
  assert(sw.includes(`const VERSION="${BUILD}";`));
  assert(!worker.includes('const ACMS_BUILD_ID = "ACMS-LAUNCH-FINALIZATION-008-STAGE2-20260830";'));
});

await check("critical auth/music/app asset URLs carry the Stage-5 build identity", async()=>{
  for(const asset of ["auth-early-startup.js","acms-boot-experience.js","settings-music.js","app.js"]){
    assert(new RegExp(`${asset.replace('.', '\\.') }\\?v=${BUILD}`).test(html),asset);
  }
});

await check("static executable assets revalidate instead of using one-year immutable caching", async()=>{
  assert(/\/assets\/\*\s*\n\s*Cache-Control:\s*public, max-age=0, must-revalidate/.test(headers));
  assert(/\/\s*\n\s*Cache-Control:\s*no-store, no-cache, must-revalidate, max-age=0/.test(headers));
  assert(!/max-age=31536000\s*,?\s*immutable/i.test(headers));
});

await check("version and anonymous music manifest expose Stage-5 build diagnostics", async()=>{
  assert(worker.includes('"X-ACMS-Build":ACMS_BUILD_ID'));
  assert(worker.includes('if (url.pathname === "/api/version")'));
  assert(worker.includes('if (url.pathname === "/api/auth-music/default")'));
});

await check("anonymous registration music stays silent while current Global Default is unresolved", async()=>{
  assert(settings.includes('audio.removeAttribute("src")'));
  assert(settings.includes('anonymousDefault = null;'));
  assert(settings.includes('anonymousCatalogState = "UNRESOLVED";'));
  assert(settings.includes('await loadAnonymousAuthDefault({ force:true });'));
  assert(settings.includes('Menunggu default musik halaman login'));
  assert(settings.includes('ACMS tetap hening'));
});

await check("anonymous music stream URL is revisioned so a changed Global Default cannot reuse the old audio element source", async()=>{
  assert(settings.includes('acms_default_rev'));
  assert(settings.includes('anonymousDefaultRevision'));
  assert(settings.includes('selected.revision||selected.updated_at'));
  assert(settings.includes('if(before!==anonymousDefaultRevision)currentResolvedSource="";'));
});

await check("anonymous Global Default refreshes after focus/visibility instead of remaining permanently stale", async()=>{
  assert(settings.includes('ANONYMOUS_DEFAULT_REFRESH_MS = 30_000'));
  assert(settings.includes('refreshAnonymousMusicIfNeeded'));
  assert(settings.includes('window.addEventListener("focus", retryUnresolvedMusic)'));
  assert(settings.includes('document.addEventListener("visibilitychange"'));
});

await check("broken shared auth default fails closed to silence rather than silently falling back to old builtin music", async()=>{
  assert(shared.includes('async function strictAuthDefault(env)'));
  assert(shared.includes('AUTH_MUSIC_DEFAULT_UNRESOLVED'));
  const env={ACMS_USER_ASSETS:new MockR2()};
  await env.ACMS_USER_ASSETS.put('__shared_music/v1/global-default.json',JSON.stringify({kind:'shared',music_id:'11111111-1111-4111-8111-111111111111',updated_at:'2026-08-30T20:00:00.000Z'}));
  await assert.rejects(()=>publicAuthMusicDefault(env),(error)=>error?.code==='AUTH_MUSIC_DEFAULT_UNRESOLVED');
});

await check("shared Administrator Global Default produces a revisioned public auth manifest and exact active object", async()=>{
  const env={ACMS_USER_ASSETS:new MockR2()};
  const actor={user_id:'11111111-1111-4111-8111-111111111111',role:'FOUNDER',is_founder:true};
  const bytes=Uint8Array.from([0x49,0x44,0x33,0x04,0x00,0x00,0x00,0x00]);
  const uploaded=await uploadSharedMusic(env,{bytes,title:'Launch Default Baru',actor});
  await setGlobalMusicDefault(env,{kind:'shared',music_id:uploaded.music_id,actor});
  const manifest=await publicAuthMusicDefault(env);
  assert.equal(manifest.state,'READY');
  assert.equal(manifest.kind,'shared');
  assert.equal(manifest.title,'Launch Default Baru');
  assert.equal(manifest.stream_path,'/api/auth-music/default/file');
  assert(manifest.revision);
  const object=await readPublicAuthMusicObject(env);
  assert.equal(object.title,'Launch Default Baru');
  assert.equal(object.mime,'audio/mpeg');
});

await check("builtin auth music is used only when Global Default is explicitly/unconfigured builtin", async()=>{
  const env={ACMS_USER_ASSETS:new MockR2()};
  const manifest=await publicAuthMusicDefault(env);
  assert.equal(manifest.kind,'builtin');
  assert.equal(manifest.stream_path,'/assets/audio/a-gloomy-day-default.mp3');
  assert(manifest.revision);
});

await check("legacy boot chime remains a separate opt-in one-shot and is not auto-started by trusted login", async()=>{
  assert(boot.includes('if (playSound) playBootChime();'));
  assert(!trusted.includes('playSound: true'));
});

if(process.exitCode) process.exit(process.exitCode);
console.log(`\nLAUNCH-FINALIZATION-008-STAGE5: ${passed} checks PASS`);
