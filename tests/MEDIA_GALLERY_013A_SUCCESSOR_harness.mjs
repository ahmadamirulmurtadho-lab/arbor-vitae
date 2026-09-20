import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

let pass=0;
async function check(name,fn){
  try{await fn();pass+=1;console.log(`PASS ${name}`);}
  catch(error){console.error(`FAIL ${name}:`,error?.message||error);process.exitCode=1;}
}

const media=await fs.readFile(new URL('../public/assets/companion-ephemeral-media.js',import.meta.url),'utf8');
const worker=await fs.readFile(new URL('../worker/index.js',import.meta.url),'utf8');

await check('013A behavior is retained by the current 013B media owner',()=>{
  assert.match(media,/const VERSION = "companion-temp-media-013b"/);
  assert.match(media,/"MEDIA-GALLERY-013A"/);
  assert.match(media,/"VOICE-TRANSCRIPT-PREFERENCE-013B"/);
});
await check('Foto Scan remains one top-level Companion action',()=>assert.match(media,/data-media-action="vision">🖼️ <span>Unggah Foto \/ Scan<\/span>/));
await check('Foto Scan opens explicit Camera or Gallery chooser',()=>{
  assert.match(media,/data-media-action="vision-camera">📷 <span>Kamera \/ Scan<\/span>/);
  assert.match(media,/data-media-action="vision-gallery">🖼️ <span>Pilih dari Galeri<\/span>/);
  assert.match(media,/data-media-action="vision-back">← <span>Kembali<\/span>/);
  assert.match(media,/else if\(action==="vision"\)\{renderMediaMenu\(menu,"vision"\)/);
});
await check('Camera input keeps rear-camera capture intent',()=>assert.match(media,/cameraInput=makeFileInput\(\{accept:IMAGE_ACCEPT,captureMode:"environment",source:`\$\{persona\}-vision-camera`/));
await check('Gallery input deliberately has no capture attribute',()=>{
  assert.match(media,/galleryInput=makeFileInput\(\{accept:IMAGE_ACCEPT,source:`\$\{persona\}-vision-gallery`/);
  assert.doesNotMatch(media,/galleryInput=makeFileInput\(\{[^\n}]*captureMode/);
});
await check('Camera and Gallery feed the same canonical vision pipeline',()=>{
  assert.equal([...media.matchAll(/onFile:\(file\)=>processFile\(persona,file,"vision"\)/g)].length,2);
  assert.match(media,/vision-camera"\)\{closeMenu\(persona\);cameraInput\.click\(\)/);
  assert.match(media,/vision-gallery"\)\{closeMenu\(persona\);galleryInput\.click\(\)/);
});
await check('Image MIME contract remains JPG PNG WEBP',()=>{
  assert.match(media,/const IMAGE_ACCEPT = "image\/jpeg,image\/png,image\/webp"/);
  assert.match(worker,/MEDIA_IMAGE_MIME/);
  assert.match(worker,/Foto\/Scan mendukung JPG, PNG, dan WEBP/);
});
await check('50 MB media cap is unchanged',()=>{
  assert.match(media,/const MAX_MEDIA_UPLOAD_BYTES = 50 \* 1024 \* 1024/);
  assert.match(media,/Ukuran media maksimal 50 MB/);
});
await check('013A does not add in-page video getUserMedia camera capture',()=>assert.doesNotMatch(media,/getUserMedia\s*\(\s*\{\s*video\s*:/));
await check('All three personas receive identical Camera Gallery behavior',()=>{for(const persona of ['ami','fifi','fafa'])assert.match(media,new RegExp(`attachPersona\\("${persona}"\\)`));});
await check('Document and voice actions remain present',()=>{
  assert.match(media,/Unggah Dokumen/); assert.match(media,/Pesan Suara/); assert.match(media,/startRecording\(persona,plus\)/);
});
await check('Menu resets to main view when closed',()=>assert.match(media,/if\(menu\)\{menu\.hidden=true;renderMediaMenu\(menu,"main"\);\}/));

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nMEDIA-GALLERY-013A successor: ${pass}/12 PASS`);
