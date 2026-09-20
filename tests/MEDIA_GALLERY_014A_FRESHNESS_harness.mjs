import assert from "node:assert/strict";
import fs from "node:fs";

const read=(p)=>fs.readFileSync(new URL(`../${p}`,import.meta.url),"utf8");
const html=read("public/index.html");
const media=read("public/assets/companion-ephemeral-media.js");
const sw=read("public/service-worker.js");
const worker=read("worker/index.js");

let pass=0;
function t(name,fn){fn();pass++;console.log(`PASS ${pass}: ${name}`);}

t("HTML requests media asset with 014A freshness revision",()=>assert.match(html,/companion-ephemeral-media\.js\?v=media-014a-gallery-freshness/));
t("Historical media-006 revision is no longer used by HTML",()=>assert.doesNotMatch(html,/companion-ephemeral-media\.js\?v=media-006-attach-audio-trace/));
t("Canonical media module remains the proven 013B owner",()=>assert.match(media,/const VERSION = "companion-temp-media-013b"/));
t("013A Gallery marker remains in the unchanged canonical media module",()=>assert.match(media,/MEDIA-GALLERY-013A/));
t("Main media action opens vision submenu",()=>assert.match(media,/action==="vision"\)\{renderMediaMenu\(menu,"vision"\)/));
t("Vision submenu contains Camera and Gallery actions",()=>{assert.match(media,/data-media-action="vision-camera"/);assert.match(media,/data-media-action="vision-gallery"/);});
t("Camera input retains environment capture",()=>assert.match(media,/cameraInput=makeFileInput\(\{accept:IMAGE_ACCEPT,captureMode:"environment"/));
t("Gallery input remains separate and has no captureMode",()=>assert.match(media,/galleryInput=makeFileInput\(\{accept:IMAGE_ACCEPT,source:`\$\{persona\}-vision-gallery`/));
t("Camera and Gallery both use canonical vision processing",()=>{assert.match(media,/cameraInput=makeFileInput[\s\S]*onFile:\(file\)=>processFile\(persona,file,"vision"\)/);assert.match(media,/galleryInput=makeFileInput[\s\S]*onFile:\(file\)=>processFile\(persona,file,"vision"\)/);});
t("014A candidate build identity is synchronized in HTML",()=>{assert.match(html,/ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910/);});
t("014A candidate build identity is synchronized in service worker",()=>assert.match(sw,/ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910/));
t("014A candidate build identity is synchronized in Worker",()=>assert.match(worker,/ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910/));

console.log(`MEDIA-GALLERY-014A-FRESHNESS: ${pass}/12 PASS`);
