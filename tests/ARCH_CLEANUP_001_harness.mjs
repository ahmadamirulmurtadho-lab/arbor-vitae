import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const exists=(p)=>fs.existsSync(path.join(root,p));
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const phoneCss=read('public/assets/focus-companion-phone.css');
const phoneJs=read('public/assets/focus-companion-phone.js');
const reminderJs=read('public/assets/acms-reminder.js');
const current=read('CURRENT_RELEASE.md');
const manifest=JSON.parse(read('DEPLOY_MANIFEST.json'));
const pkg=JSON.parse(read('package.json'));
const lock=JSON.parse(read('package-lock.json'));

const checks=[];
async function check(name,fn){try{await fn();checks.push([name,true]);console.log('PASS',name)}catch(e){checks.push([name,false,e.message]);console.error('FAIL',name,e.message)}}

await check('Superseded Companion R7 JS removed',()=>assert(!exists('public/assets/companion-premium-presence-r7.js')));
await check('Superseded Companion R7 CSS removed',()=>assert(!exists('public/assets/companion-premium-presence-r7.css')));
await check('Active Companion R8 assets preserved',()=>assert(exists('public/assets/companion-premium-presence-r8.js')&&exists('public/assets/companion-premium-presence-r8.css')&&html.includes('companion-premium-presence-r8.js')&&html.includes('companion-premium-presence-r8.css')));
await check('Inactive reminder WAV removed',()=>assert(!exists('public/assets/audio/acms-reminder-alarm.wav')));
await check('Reminder runtime uses Web Audio generated tones',()=>assert(reminderJs.includes('createOscillator()')&&reminderJs.includes('AudioContext')&&!reminderJs.includes('acms-reminder-alarm.wav')));
await check('Active global boot audio files preserved',()=>assert(exists('public/assets/audio/companion-boot.wav')&&exists('public/assets/audio/companion-click.wav')));
await check('Companion arrival audio preserved',()=>assert(exists('public/assets/audio/companion-arrival-male.wav')&&phoneJs.includes('companion-arrival-male.wav')));
await check('Audio provenance moved out of public',()=>assert(!exists('public/assets/audio/COMPANION_AUDIO_SOURCE.txt')&&!exists('public/assets/audio/REMINDER_AUDIO_SOURCE.txt')&&!exists('public/assets/rain/AUDIO_SOURCE.txt')));
await check('Historical audio provenance preserved in docs',()=>assert(exists('docs/provenance/audio/COMPANION_AUDIO_SOURCE_RC31.txt')&&exists('docs/provenance/audio/REMINDER_AUDIO_SOURCE_RC32A.txt')&&exists('docs/provenance/audio/RAIN_AUDIO_SOURCE_RC24_1.txt')));
await check('Stale Radio cache tokens removed',()=>assert(!/radio=|corr-radio/i.test(html)));
await check('Dead Companion boot CSS removed',()=>assert(!/companion-boot|data-device-state="booting"/.test(phoneCss)));

await check('Dead Radio action residue removed',()=>{
  const actions=read('public/assets/companion-chat-actions.js');
  const fifi=read('public/assets/companion-fifi-generic-engine.js');
  const music=read('public/assets/settings-music.js');
  const registry=read('public/assets/companion-capability-registry.js');
  assert(!actions.includes('"radio"')&&!actions.includes('RADIO_STREAM_UNAVAILABLE')&&!actions.includes('RADIO_PLAYBACK_TIMEOUT'));
  assert(!fifi.includes('|radio|siaran dakwah')&&!fifi.includes('radio-001'));
  assert(!music.includes('acms:external-audio-state')&&!music.includes('Radio Companion')&&!music.includes('externalAudioActive'));
  assert(!registry.includes('radio-removed'));
});
await check('Shutdown styling preserved after boot CSS cleanup',()=>assert(phoneCss.includes('.companion-shutdown-screen')&&phoneCss.includes('.companion-shutdown-screen.is-active')&&phoneCss.includes('.companion-shutdown-track')));
await check('Immediate Companion power-on behavior preserved',()=>assert(phoneJs.includes('UX-COMP-001: Companion power-on is intentionally immediate.')&&phoneJs.includes('setDeviceState("locked")')&&phoneJs.includes('setActiveScreen("lock")')));
await check('Historical root evidence archived',()=>assert(exists('docs/history/root-artifacts/AI_PROVIDER_ROUTER_001D_QA_2026-08-23.md')&&exists('docs/history/radio/REMOVE_RADIO_001_QA_2026-08-21.md')));
await check('Historical artifacts are no longer at deploy root',()=>assert(!exists('AI_PROVIDER_ROUTER_001D_QA_2026-08-23.md')&&!exists('REMOVE_RADIO_001_QA_2026-08-21.md')));
await check('Canonical current release metadata updated',()=>assert(current.includes('ARCH-CLEANUP-001')&&current.includes('d4f64213-550d-4aea-9ec4-397672e893cb')));
await check('Cleanup lineage remains declared in deploy manifest',()=>assert(manifest.technical_parent==='ARCH-CLEANUP-001' || manifest.work_package==='ARCH-CLEANUP-001'));
await check('Package metadata normalized',()=>assert.equal(pkg.name,'hcms-acms-runtime')&&/^1\.6\.0-alpha5-/.test(pkg.version));
await check('Package-lock metadata synchronized',()=>assert(lock.name===pkg.name&&lock.version===pkg.version&&lock.packages?.['']?.name===pkg.name&&lock.packages?.['']?.version===pkg.version));
await check('Protected Owner Library remains present',()=>assert(exists('public/assets/ami-owner-library-v1')));

const passed=checks.filter(x=>x[1]).length;
console.log(`ARCH-CLEANUP-001 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
