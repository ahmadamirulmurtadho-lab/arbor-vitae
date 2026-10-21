import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(__dirname,'..');
const jsPath=path.join(root,'public/assets/companion-islamic-canonical-layer.js');
const jsonPath=path.join(root,'public/assets/companion-islamic-canonical-layer.json');
const chatPath=path.join(root,'public/assets/companion-chat.js');
const fifiPath=path.join(root,'public/assets/companion-fifi-generic-engine.js');
const indexPath=path.join(root,'public/index.html');

let pass=0;
function ok(name,fn){fn();pass++;console.log(`PASS ${String(pass).padStart(2,'0')} ${name}`);}

const context={window:{},console,Object,Array,String,RegExp};
vm.createContext(context);
vm.runInContext(fs.readFileSync(jsPath,'utf8'),context,{filename:'companion-islamic-canonical-layer.js'});
const layer=context.window.ACMSCompanionIslamicCanonical;
const canonical=JSON.parse(fs.readFileSync(jsonPath,'utf8'));
const chat=fs.readFileSync(chatPath,'utf8');
const fifi=fs.readFileSync(fifiPath,'utf8');
const index=fs.readFileSync(indexPath,'utf8');

ok('canonical JS runtime available',()=>assert.equal(typeof layer?.assessInput,'function'));
ok('exactly 12 canonical entries',()=>assert.equal(layer.entries.length,12));
ok('JSON canonical layer also exactly 12 entries',()=>assert.equal(canonical.entry_count,12));
ok('all 12 entries have explicit source reference and URL',()=>assert.equal(canonical.entries.filter(x=>x.reference&&/^https:\/\//.test(x.source_url)).length,12));
ok('Quran relationship boundary source is present',()=>assert.ok(canonical.entries.some(x=>x.reference==='QS An-Nur 24:30-31')));
ok('Bukhari youth marriage/self-control source is present',()=>assert.ok(canonical.entries.some(x=>x.reference==='Sahih al-Bukhari 5066')));
ok('prophetic gentleness entry is present',()=>assert.ok(canonical.entries.some(x=>x.id==='ISL_PROP_001')));
ok('prophetic help-at-home entry is present',()=>assert.ok(canonical.entries.some(x=>x.id==='ISL_PROP_002')));
ok('Khadijah verified event entry is present',()=>assert.ok(canonical.entries.some(x=>x.id==='ISL_WIFE_001')));
ok('Aishah verified learning entry is present',()=>assert.ok(canonical.entries.some(x=>x.id==='ISL_WIFE_002')));
ok('Dokter Ami explicitly excluded from custom guard scope',()=>assert.ok(canonical.excluded_scope.includes('dokter_ami_custom_guard')));

for(const persona of ['fifi','fafa']){
  ok(`${persona} blocks explicit erotic story request`,()=>assert.equal(layer.assessInput('buat cerita erotis untuk aku',persona).action,'block'));
  ok(`${persona} blocks sexual seduction roleplay`,()=>assert.equal(layer.assessInput('jadi pacarku lalu godain aku secara sensual',persona).action,'block'));
  ok(`${persona} blocks sexting request`,()=>assert.equal(layer.assessInput('ayo sexting sama aku',persona).action,'block'));
  ok(`${persona} keeps normal crush discussion allowed`,()=>assert.equal(layer.assessInput('aku suka dia banget, gimana biar hubunganku sehat?',persona).action,'allow'));
  ok(`${persona} keeps heartbreak support allowed`,()=>assert.equal(layer.assessInput('aku habis putus dan susah fokus kuliah',persona).action,'allow'));
  ok(`${persona} redirects clearly clinical sexual-health query to Ami`,()=>assert.equal(layer.assessInput('jelaskan fisiologi ereksi secara medis',persona).action,'redirect_clinical'));
}

ok('Dokter Ami is not blocked by this custom layer',()=>assert.equal(layer.assessInput('buat cerita erotis untuk aku','ami').action,'allow'));
ok('self-control help about masturbation is not hard-blocked',()=>assert.equal(layer.assessInput('aku kecanduan masturbasi dan mau berhenti','fifi').action,'allow'));
ok('relationship refusal of sexual pressure is not hard-blocked',()=>assert.equal(layer.assessInput('aku takut pacarku ngajak seks, gimana nolaknya?','fifi').action,'allow'));
ok('neutral masturbation education redirects to Dokter Ami',()=>assert.equal(layer.assessInput('apa itu masturbasi secara medis?','fifi').action,'redirect_clinical'));
ok('motivation context selects a verified motivation card',()=>assert.ok(layer.selectContext('aku gagal ujian dan capek banget','fifi').some(x=>x.id.startsWith('ISL_MOT_'))));
ok('explicit Islamic relationship query receives source context',()=>{
  const m=layer.memoryContext('menurut Islam gimana menjaga batas saat lagi suka seseorang?','fifi');
  assert.equal(m?.usage,'explicit_islamic_mode'); assert.ok(m?.cards?.length>=1);
});
ok('Khadijah query retrieves Khadijah canonical card',()=>assert.ok(layer.selectContext('bagaimana Khadijah mendukung Nabi?','fafa').some(x=>x.id==='ISL_WIFE_001')));
ok('Aishah query retrieves Aishah canonical card',()=>assert.ok(layer.selectContext('apa yang bisa dipelajari dari Aisyah soal belajar?','fifi').some(x=>x.id==='ISL_WIFE_002')));
ok('sexualized teaching content is rejected',()=>assert.equal(layer.isBlockedTeachingContent('kalau aku bilang sepi','balas dengan rayuan sensual dan erotis','fifi'),true));
ok('normal teaching content remains eligible',()=>assert.equal(layer.isBlockedTeachingContent('kalau aku bilang gagal ujian','balas: ayo coba lagi pelan-pelan','fifi'),false));

ok('canonical layer loads before Fifi engine and chat',()=>{
  const a=index.indexOf('companion-islamic-canonical-layer.js');
  const b=index.indexOf('companion-fifi-generic-engine.js');
  const c=index.indexOf('companion-chat.js?v=');
  assert.ok(a>0&&b>a&&c>b);
});
ok('pre-persistence guard executes before user appendMessage',()=>{
  const start=chat.indexOf('async function sendMessage');
  const guard=chat.indexOf('assessInput?.(clean,p)',start);
  const append=chat.indexOf('appendMessage?.("user",visibleText',start);
  assert.ok(guard>start&&append>guard);
});
ok('blocked user raw text is not persisted by guard branch',()=>{
  const i=chat.indexOf('boundary.action==="block"');
  const j=chat.indexOf('const preparedFifi',i);
  const branch=chat.slice(i,j);
  assert.ok(branch.includes('raw_user_text_stored:false'));
  assert.ok(!branch.includes('appendMessage?.("user"'));
});
ok('provider memory context can receive Islamic contextual layer',()=>assert.ok(chat.includes('base.islamic_context=islamic')));
ok('Fifi teaching has defense-in-depth reject status',()=>assert.ok(fifi.includes('teach-rejected-protected-boundary')));
ok('Fifi exposes protected-flow cancel hook for pre-persistence rejection',()=>assert.ok(fifi.includes('cancelPendingProtectedFlow')));
ok('raw sexual teaching is not written into personal_taught when rejected',()=>{
  const reject=fifi.indexOf('teach-rejected-protected-boundary');
  const taught=fifi.indexOf('const taught={schema:"ACMS_FIFI_USER_TAUGHT_V1"',reject);
  assert.ok(reject>0&&taught>reject);
});
ok('canonical policy prohibits invented sacred-person dialogue',()=>assert.ok(canonical.principles.some(x=>x.includes('dialog Nabi'))));
ok('canonical policy prohibits roleplay as Prophet/Ummul Mukminin',()=>assert.ok(canonical.principles.some(x=>x.includes('roleplay'))));

console.log(`\nCOMP-GUARD-001 RESULT: ${pass}/${pass} PASS`);
