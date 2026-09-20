import assert from "node:assert/strict";
import fs from "node:fs/promises";

const BUILD = "ACMS-LAUNCH-FINALIZATION-008-STAGE6A-20260831";
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed += 1; console.log("PASS", name); }
  catch (error) { console.error("FAIL", name, error?.stack || error); process.exitCode = 1; }
}

const [headers, html, sw, worker, media] = await Promise.all([
  fs.readFile(new URL("../public/_headers", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/index.html", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/service-worker.js", import.meta.url), "utf8"),
  fs.readFile(new URL("../worker/index.js", import.meta.url), "utf8"),
  fs.readFile(new URL("../public/assets/companion-ephemeral-media.js", import.meta.url), "utf8")
]);

await check("microphone is allowed only for the ACMS top-level same origin", () => {
  assert(/Permissions-Policy:\s*camera=\(\), microphone=\(self\), geolocation=\(\), payment=\(\), usb=\(\), fullscreen=\(self\)/.test(headers));
});

await check("deny-all and wildcard microphone policies are absent", () => {
  assert(!headers.includes("microphone=()"));
  assert(!/microphone=\(\s*\*\s*\)/.test(headers));
  assert(!/microphone=\*/.test(headers));
});

await check("unrelated sensitive capabilities remain restricted", () => {
  assert(headers.includes("camera=()"));
  assert(headers.includes("geolocation=()"));
  assert(headers.includes("payment=()"));
  assert(headers.includes("usb=()"));
  assert(headers.includes("fullscreen=(self)"));
});

await check("existing baseline security headers remain present", () => {
  for (const required of [
    "X-Content-Type-Options: nosniff",
    "Referrer-Policy: strict-origin-when-cross-origin",
    "X-Frame-Options: DENY",
    "Strict-Transport-Security: max-age=31536000; includeSubDomains",
    "Content-Security-Policy:"
  ]) assert(headers.includes(required), required);
});

await check("ACMS voice capture still requests audio only", () => {
  assert(media.includes("navigator.mediaDevices.getUserMedia({audio:true})"));
  assert(!media.includes("getUserMedia({video:true"));
});

await check("Stage-6A build identity is synchronized across HTML Worker and service worker", () => {
  assert((html.match(new RegExp(BUILD, "g")) || []).length >= 5);
  assert(worker.includes(`const ACMS_BUILD_ID = "${BUILD}";`));
  assert(worker.includes('work_package:"LAUNCH-FINALIZATION-008-STAGE6A"'));
  assert(sw.includes(`const VERSION="${BUILD}";`));
});

await check("critical auth/app/music asset URLs carry the Stage-6A build token", () => {
  for (const asset of ["auth-early-startup.js", "acms-boot-experience.js", "settings-music.js", "app.js"]) {
    assert(new RegExp(`${asset.replace('.', '\\.') }\\?v=${BUILD}`).test(html), asset);
  }
});

await check("freshness contract remains revalidating rather than immutable", () => {
  assert(/\/assets\/\*\s*\n\s*Cache-Control:\s*public, max-age=0, must-revalidate/.test(headers));
  assert(!/max-age=31536000\s*,?\s*immutable/i.test(headers));
});

if (process.exitCode) process.exit(process.exitCode);
console.log(`\nLAUNCH-FINALIZATION-008-STAGE6A: ${passed}/8 PASS`);
