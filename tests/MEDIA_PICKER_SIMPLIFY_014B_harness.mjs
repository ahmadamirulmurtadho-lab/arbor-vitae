import assert from "node:assert/strict";
import fs from "node:fs";

const read=(p)=>fs.readFileSync(new URL(`../${p}`,import.meta.url),"utf8");
const media=read("public/assets/companion-ephemeral-media.js");
const html=read("public/index.html");
const sw=read("public/service-worker.js");
const worker=read("worker/index.js");
const manifest=JSON.parse(read("DEPLOY_MANIFEST.json"));

let pass=0;
function t(name,fn){
  try{fn();pass++;console.log(`PASS ${pass}: ${name}`);}
  catch(error){console.error(`FAIL ${pass+1}: ${name}: ${error?.message||error}`);process.exitCode=1;}
}

const BUILD="ACMS-MEDIA-PICKER-SIMPLIFY-014B-RC1-20260910";

t("014B canonical media owner declares the new package",()=>{
  assert.match(media,/const VERSION = "companion-temp-media-014b"/);
  assert.match(media,/"MEDIA-PICKER-SIMPLIFY-014B"/);
  assert.match(media,/"MEDIA-GALLERY-013A"/);
  assert.match(media,/"VOICE-TRANSCRIPT-PREFERENCE-013B"/);
});

t("Plus menu exposes Camera directly at first level",()=>{
  assert.match(media,/return `<button type="button" data-media-action="vision-camera">📷 <span>Kamera \/ Scan<\/span><\/button>/);
});

t("Plus menu exposes Gallery directly at first level",()=>{
  assert.match(media,/data-media-action="vision-gallery"[^>]*>🖼️ <span>Galeri \/ Foto<\/span>/);
});

t("Intermediate Upload Photo Scan action is removed",()=>{
  assert.doesNotMatch(media,/data-media-action="vision"/);
  assert.doesNotMatch(media,/Unggah Foto \/ Scan/);
});

t("Nested vision back action is removed",()=>{
  assert.doesNotMatch(media,/data-media-action="vision-back"/);
  assert.doesNotMatch(media,/renderMediaMenu\(menu,"vision"\)/);
});

t("Camera input preserves rear-camera capture intent",()=>{
  assert.match(media,/cameraInput=makeFileInput\(\{accept:IMAGE_ACCEPT,captureMode:"environment",source:`\$\{persona\}-vision-camera`,onFile:\(file\)=>processFile\(persona,file,"vision"\)\}\)/);
});

t("Gallery input remains separate without capture mode",()=>{
  assert.match(media,/galleryInput=makeFileInput\(\{accept:IMAGE_ACCEPT,source:`\$\{persona\}-vision-gallery`,onFile:\(file\)=>processFile\(persona,file,"vision"\)\}\)/);
  assert.doesNotMatch(media,/galleryInput=makeFileInput\(\{[^\n}]*captureMode/);
});

t("Direct Camera action immediately invokes camera input",()=>{
  assert.match(media,/action==="vision-camera"\)\{closeMenu\(persona\);cameraInput\.click\(\);\}/);
});

t("Direct Gallery action immediately invokes gallery input",()=>{
  assert.match(media,/action==="vision-gallery"\)\{closeMenu\(persona\);galleryInput\.click\(\);\}/);
});

t("Camera and Gallery still share the same canonical vision processor",()=>{
  assert.equal([...media.matchAll(/onFile:\(file\)=>processFile\(persona,file,"vision"\)/g)].length,2);
});

t("Document and voice actions remain first-level actions",()=>{
  assert.match(media,/data-media-action="document">📎 <span>Unggah Dokumen<\/span>/);
  assert.match(media,/data-media-action="voice">🎙️ <span>Pesan Suara<\/span>/);
});

t("Voice transcript preference remains available",()=>{
  assert.match(media,/Jangan tampilkan lagi sebelum dikirim/);
  assert.match(media,/voice-review-toggle/);
});

t("All three personas still attach the same media owner",()=>{
  for(const persona of ["ami","fifi","fafa"]) assert.match(media,new RegExp(`attachPersona\\("${persona}"\\)`));
});

t("HTML requests 014B media revision token",()=>{
  assert.match(html,/companion-ephemeral-media\.js\?v=media-014b-direct-camera-gallery/);
  assert.doesNotMatch(html,/media-014a-gallery-freshness/);
});

t("Build identity is synchronized across HTML service worker Worker and manifest",()=>{
  assert.match(html,new RegExp(BUILD));
  assert.match(sw,new RegExp(BUILD));
  assert.match(worker,new RegExp(BUILD));
  assert.equal(manifest.build_id,BUILD);
  assert.equal(manifest.work_package,"MEDIA-PICKER-SIMPLIFY-014B");
});

t("014B does not add video getUserMedia capture",()=>{
  assert.doesNotMatch(media,/getUserMedia\s*\(\s*\{\s*video\s*:/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nMEDIA-PICKER-SIMPLIFY-014B: ${pass}/16 PASS`);
