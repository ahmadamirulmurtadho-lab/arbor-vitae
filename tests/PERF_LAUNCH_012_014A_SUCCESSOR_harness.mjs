import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const stat=(p)=>fs.statSync(path.join(root,p));
const index=read('public/index.html');
const staging=read('public/assets/auth-resource-staging.js');
const early=read('public/assets/auth-early-startup.js');
const app=read('public/assets/app.js');
const rotation=read('public/assets/anime-rotation-core-hotfix7e.js');
const interaction=read('public/assets/login-character-interaction-hotfix7e.js');
const controller=read('public/assets/anime-controller-hotfix7f.js');
const isolation=read('public/assets/anime-theme-isolation-corrective3.css');
const worker=read('worker/index.js');
const sw=read('public/service-worker.js');
const results=[];
const pass=(name)=>{results.push(name);console.log(`PASS ${name}`);};

const BUILD='ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910';
for (const source of [index,worker,sw]) assert.ok(source.includes(BUILD));
pass('014A build identity is synchronized across HTML Worker and service worker');
assert.ok(worker.includes("work_package:\"MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS\""));
pass("version endpoint reports current 014A corrective work package");

assert.match(index,/auth-early-startup\.js\?v=ACMS-LAUNCH-FINALIZATION-012-PERF-AUTH-FIRST-20260902[\s\S]*?auth-resource-staging\.js\?v=ACMS-LAUNCH-FINALIZATION-012-PERF-AUTH-FIRST-20260902/);
assert.match(early,/GATED_CONTROL_IDS/);
assert.match(early,/blockPrematureAuthSubmit/);
assert.match(app,/acms:auth-ready/);
pass('existing auth boot gate remains canonical and staging is additive after it');

for (const required of [
  './assets/styles.css', './assets/auth-experience.css', './assets/access-subscription.css',
  './assets/login-background-viewport-r4.css', './assets/login-premium-r6a.css',
  './assets/login-identity-r6b.css', './assets/login-geometry-r7a.css',
  './assets/login-rebuild-hotfix7c.css', './assets/responsive-layout-hotfix7f.css',
  './assets/comp-ux-006-auth-cleanup.css', './assets/comp-ux-006a-corrective.css',
  './assets/comp-ux-007-pay-ux-002.css', './assets/comp-ux-008-pay-ux-003.css'
]) {
  assert.match(index,new RegExp(`<link href="${required.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}[^\"]*" rel="stylesheet"/>`));
}
pass('login registration payment and recovery CSS remain render-critical');

const deferred=[...index.matchAll(/<link data-acms-deferred-style="app" data-href="([^"]+)" rel="stylesheet"\/>/g)].map(m=>m[1]);
assert.equal(deferred.length,25);
assert.ok(deferred.some(x=>x.includes('companion-chat.css')));
assert.ok(deferred.some(x=>x.includes('dashboard-cashflow-hotfix7h.css')));
assert.ok(deferred.some(x=>x.includes('focus-companion-phone.css')));
assert.ok(!deferred.some(x=>x.includes('auth-experience.css')));
assert.ok(!deferred.some(x=>x.includes('access-subscription.css')));
pass('25 app-only styles are removed from anonymous critical path without deferring auth/payment CSS');

assert.match(staging,/pointerdown/);
assert.match(staging,/keydown/);
assert.match(staging,/submit/);
assert.match(staging,/startup === 'session' \|\| startup === 'trusted'/);
assert.match(staging,/acms:session-change/);
assert.match(staging,/acms:app-render/);
assert.doesNotMatch(staging,/disabled\s*=|preventDefault\(|stopImmediatePropagation\(/);
pass('deferred styling preloads on real auth intent/restored sessions and never gates auth controls');

assert.match(index,/rel="preload" type="image\/webp"/);
assert.match(index,/masculina_turn_0000_front_neutral-640\.webp\?v=perf-launch-012/);
assert.doesNotMatch(index,/fetchpriority="high" href="\.\/assets\/acms-background\.jpg"/);
assert.match(controller,/image\.fetchPriority = context === 'login' \? 'high'/);
pass('LCP character is early-discovered and explicitly high priority');

assert.match(index,/feminina_front-640\.webp[^>]+loading="lazy"[^>]+fetchpriority="low"/);
const staticMasculina=(index.match(/masculina_turn_0000_front_neutral-640\.webp[^>]+loading="lazy"[^>]+fetchpriority="low"/g)||[]).length;
assert.ok(staticMasculina>=2);
pass('hidden app companion characters use optimized native-lazy assets');

const prepare=interaction.match(/function prepareCharacter\(\) \{([\s\S]*?)\n  \}\n\n  function bindFields/);
assert.ok(prepare);
assert.doesNotMatch(prepare[1],/core\.preload/);
assert.ok((interaction.match(/core\.preload\(|CORE\(\)\?\.preload\(/g)||[]).length>=2);
pass('four-frame rotation preload is removed from startup but retained for actual interaction/state transitions');

for (const f of [
'public/assets/anime/masculina/experience-background-founder-20260810-1448.webp',
'public/assets/anime/masculina/experience-background-founder-20260810-900.webp',
'public/assets/anime/feminina/experience-background-founder-20260810-1448.webp',
'public/assets/anime/feminina/experience-background-founder-20260810-900.webp',
'public/assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral-640.webp',
'public/assets/anime/masculina/turnaround/masculina_turn_0900_side_right-640.webp',
'public/assets/anime/masculina/turnaround/masculina_turn_1800_back-640.webp',
'public/assets/anime/masculina/turnaround/masculina_turn_2700_side_left-640.webp',
'public/assets/anime/feminina/founder-rc30-canonical/feminina_front-640.webp',
'public/assets/anime/feminina/founder-rc30-canonical/feminina_right-640.webp',
'public/assets/anime/feminina/founder-rc30-canonical/feminina_back-640.webp',
'public/assets/anime/feminina/founder-rc30-canonical/feminina_left-640.webp'
]) assert.ok(stat(f).size>1000,`${f} must be non-empty`);
assert.ok(stat('public/assets/anime/masculina/experience-background-founder-20260810-1448.webp').size < stat('public/assets/anime/masculina/experience-background-founder-20260810.png').size*0.1);
assert.ok(stat('public/assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral-640.webp').size < stat('public/assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral.png').size*0.2);
pass('modern image derivatives exist and materially reduce source bytes while originals remain available for rollback');

assert.match(isolation,/experience-background-founder-20260810-1448\.webp/);
assert.match(isolation,/experience-background-founder-20260810-900\.webp/);
assert.match(isolation,/@media screen and \(max-width:899px\)/);
pass('login/app anime backgrounds use responsive modern-format derivatives');

for (const key of ['loginForm','registrationForm','paymentGateView','forgotPasswordView']) assert.ok(index.includes(`id="${key}"`));
assert.match(app,/let loginAttemptPromise=null;/);
assert.match(app,/let registrationAttemptPromise=null;/);
assert.match(app,/REGISTRATION_OFFLINE/);
assert.match(app,/Perangkat sedang offline\. Login belum dikirim/);
pass('login and account-creation reliability contracts remain present');

assert.match(worker,/repairLegacyReferralSignupBonusBypass/);
assert.match(worker,/applyRegistrationReferralBonusAfterPayment/);
pass('Referral Paywall 009 server contract remains present');

assert.doesNotMatch(index,/experience-background-founder-20260810\.png/);
assert.doesNotMatch(rotation,/turnaround\/masculina_turn_\d+_[^'\"]+\.png/);
pass('initial anime runtime no longer references heavyweight canonical PNG frames directly');

console.log(`RESULT ${results.length}/${results.length} PASS`);
