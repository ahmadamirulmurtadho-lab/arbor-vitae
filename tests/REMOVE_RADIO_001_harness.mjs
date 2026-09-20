import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const exists=(p)=>fs.existsSync(path.join(root,p));
const html=read('public/index.html');
const registry=read('public/assets/companion-capability-registry.js');
const actions=read('public/assets/companion-chat-actions.js');
const fifi=read('public/assets/companion-fifi-generic-engine.js');
const language=read('public/assets/companion-language-engine.js');
const phone=read('public/assets/focus-companion-phone.js');
const worker=read('worker/index.js');
const invite=fs.readFileSync(path.join(root,'public/assets/invite-password.js'));

const checks=[];
async function check(name,fn){try{await fn();checks.push([name,true]);console.log('PASS',name)}catch(e){checks.push([name,false,e.message]);console.error('FAIL',name,e.message)}}

await check('Radio home icon removed',()=>assert(!html.includes('openCompanionRadioApp')));
await check('Radio screen removed',()=>assert(!html.includes('companionAppRadio')&&!html.includes('data-companion-screen="radio"')));
await check('Radio client assets not loaded',()=>assert(!html.includes('companion-radio.js')&&!html.includes('companion-radio.css')));
await check('Radio production files deleted',()=>assert(!exists('public/assets/companion-radio.js')&&!exists('public/assets/companion-radio.css')));
await check('Radio Worker directory module deleted',()=>assert(!exists('worker/radio-directory.js')));
await check('Radio capabilities removed from registry',()=>assert(!/radio\.(state|stations|play|stop|next)/.test(registry)&&!registry.includes('ACMS_RADIO')));
await check('Radio canonical action routes removed',()=>assert(!actions.includes('case "radio.')&&!actions.includes('ACMS_RADIO')));
await check('Fifi radio parser and local radio tools removed',()=>assert(!fifi.includes('function radioCommand')&&!fifi.includes('answerRadioCommand')&&!fifi.includes('radio_control')&&!fifi.includes('tool("radio.')));
await check('Language engine no longer routes Radio domain',()=>assert(!language.includes('RADIO:"RADIO"')&&!language.includes('DOMAIN.RADIO')&&!language.includes('"radio"],')));
await check('Companion phone no longer opens radio view',()=>assert(!phone.includes('openCompanionRadioApp')&&!phone.includes("view === 'radio'")&&!phone.includes("'radio','ami'")));
await check('Worker no longer exposes radio provider tools',()=>assert(!worker.includes('radio_get_state')&&!worker.includes('radio_list_stations')&&!worker.includes('radio_play')&&!worker.includes('radio_stop')&&!worker.includes('radio_next')));
await check('Worker no longer imports/routes radio directory',()=>assert(!worker.includes('handleRadioDirectoryRequest')&&!worker.includes('radio-directory.js')));
await check('Worker navigation enum no longer includes radio',()=>assert(!worker.includes('"calendar","radio","settings"')));
await check('Music capability preserved',()=>assert(registry.includes('music.get_state')&&registry.includes('music.set_enabled')&&worker.includes('music_get_state')&&worker.includes('music_set_enabled')));
await check('Ami app preserved',()=>assert(html.includes('openCompanionAmiApp')&&html.includes('amiChatDoctorButton')&&html.includes('data-character-draggable="true"')));
await check('Capability unblock focus bridge preserved',()=>assert(registry.includes('focus.note.list')&&read('public/assets/focus-board.js').includes('listNotes')));
await check('Invitation remains byte-identical',()=>assert.equal(crypto.createHash('sha256').update(invite).digest('hex'),'9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5'));

const passed=checks.filter(x=>x[1]).length;
console.log(`REMOVE-RADIO-001 ${passed}/${checks.length} PASS`);
if(passed!==checks.length)process.exitCode=1;
