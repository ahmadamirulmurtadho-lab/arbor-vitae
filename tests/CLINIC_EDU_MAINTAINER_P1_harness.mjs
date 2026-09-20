import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const root=process.cwd();
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const sha=(p)=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const results=[];
async function check(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS',name);}catch(e){results.push({name,status:'FAIL',error:String(e?.message||e)});console.log('FAIL',name, String(e?.message||e));}}
const worker=read('worker/index.js');
const html=read('public/index.html');
const amiChat=read('public/assets/companion-ami-chat.js');
const phone=read('public/assets/focus-companion-phone.js');
const music=read('public/assets/settings-music.js');
const policyClient=read('public/assets/account-feature-policy.js');
const policyAdmin=read('public/assets/system-maintainer-account-policy.js');
const publicKb=read('public/assets/ami-clinic-kb/knowledge-cardiovascular-001.json');

await check('Clinic role expanded to medical education',()=>assert.match(worker,/pendamping belajar kedokteran|pembelajaran kedokteran/));
await check('Education depth explicitly allows physiology and pathophysiology',()=>{assert.match(worker,/fisiologi/);assert.match(worker,/patofisiologi/);assert.match(worker,/diagnosis banding/);});
await check('Local source is first but no longer exclusive',()=>assert.match(worker,/SOURCE-FIRST, NOT SOURCE-ONLY/));
await check('Ami Google Search is routed on-demand',()=>{assert.match(worker,/amiSearchPolicy\(body\.input,memoryContext\)/);assert.match(worker,/useSearch \? \{tools:\[\{type:"google_search"\}\]\}/);assert.doesNotMatch(worker,/personaId === \"ami\" \? \{tools:\[\{type:\"google_search\"\}\]\}/);});
await check('Search provenance only marks actual google_search_call',()=>assert.match(worker,/step\?\.type==="google_search_call"/));
await check('Old no-source hard refusal removed from request path',()=>assert.doesNotMatch(worker,/fixedAmiNoSourceResponse\(body\.input/));
await check('Personal urgent safety override remains narrow',()=>{assert.match(worker,/fixedAmiUrgentResponse/);assert.match(worker,/personal&&hasAmiUrgentRedFlag/);});
await check('Generic citation is deterministic and one-lead capable',()=>assert.match(worker,/Berdasarkan bahan rujukan Ami dan penelusuran tambahan/));
await check('Citation policy supports generic transparent hybrid off',()=>assert.match(worker,/\["generic","transparent","hybrid","off"\]/));
await check('Default citation mode remains generic',()=>assert.match(worker,/clinic_citation_mode:"generic"/));
await check('Transparent lecture identities stay server-side, not public KB',()=>{assert.match(worker,/dr\. Diana Agustini/);assert.doesNotMatch(publicKb,/Diana Agustini|Tuty Rizkianti|Afifa Radhina|Wardaya|Edwina R\. Monayo|Sakta Suryaguna/);});
await check('Account policy features are non-core only',()=>{assert.match(worker,/\["fifi","fafa","dokter_ami","clinic","music"\]/);assert.doesNotMatch(worker,/ACCOUNT_POLICY_FEATURE_KEYS[^\n]*treasury/);});
await check('Own account feature policy endpoint exists',()=>assert.match(worker,/\/api\/account-feature-policy/));
await check('Administrator account policy endpoint exists',()=>assert.match(worker,/\/api\/maintainer-account-policy/));
await check('Account policy apply requires step-up',()=>assert.match(worker,/STEP_UP_REQUIRED","Verifikasi ulang sandi Administrator diperlukan sebelum mengubah kebijakan akun/));
await check('Account policy apply requires exact Founder ACC',()=>assert.match(worker,/ACC ACCOUNT POLICY/));
await check('Account policy mutation writes audit log',()=>{assert.match(worker,/accountPolicyAuditKey/);assert.match(worker,/audit_logged:true/);});
await check('System Maintainer remains administrator gated',()=>assert.match(html,/ONLY FOR ADMINISTRATOR\./));
await check('System Maintainer UI includes preview before apply',()=>{assert.match(html,/previewSystemMaintainerAccountPolicyButton/);assert.match(policyAdmin,/mode:"preview"/);assert.match(policyAdmin,/mode:"apply"/);});
await check('System Maintainer citation control is present',()=>assert.match(html,/systemMaintainerClinicCitationMode/));
await check('Runtime policy client loaded after app bridge',()=>assert.ok(html.indexOf('app.js?v=')<html.indexOf('account-feature-policy.js?v=')));
await check('Fifi Fafa and Ami are server-side feature gated',()=>{assert.match(worker,/featureKey=personaId==="fifi"\?"fifi":personaId==="fafa"\?"fafa":"dokter_ami"/);assert.match(worker,/features\?\.clinic/);});
await check('Companion phone is client-side feature gated',()=>{assert.match(phone,/canOpenView/);assert.match(phone,/ACMSAccountFeaturePolicy/);});
await check('Ami chat is client-side clinic gated',()=>{assert.match(amiChat,/allows\?\.\("clinic"\)/);assert.match(amiChat,/allows\?\.\("dokter_ami"\)/);});
await check('Music playback is policy gated',()=>{assert.match(music,/featureAllowed/);assert.match(music,/FEATURE_UNAVAILABLE/);});
await check('Feature policy client preserves last known restriction on read outage',()=>{assert.match(policyClient,/if\(!loaded\)policy=clean\(DEFAULT\)/);assert.match(policyClient,/server tetap memverifikasi secara strict/);});
await check('Server feature policy read fails closed on store uncertainty',()=>{assert.match(worker,/readAccountPolicy\(env,String\(user\.id\),\{strict:true\}\)/);assert.match(worker,/Companion ditahan sementara agar pembatasan akun tidak terlewati/);});
await check('No service-role credential introduced',()=>assert.doesNotMatch(worker+policyClient+policyAdmin,/SUPABASE_SERVICE_ROLE|SERVICE_ROLE_KEY|service_role_key/i));
await check('Invitation implementation hash preserved',()=>assert.equal(sha('public/assets/invite-password.js'),'9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5'));
const dbFiles=fs.readdirSync(path.join(root,'database')).sort().map(f=>path.join(root,'database',f));
const dbAggregate=crypto.createHash('sha256');for(const f of dbFiles){const h=crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');dbAggregate.update(`${h}  ${path.basename(f)}\n`);} 
await check('Database files remain untouched',()=>assert.equal(dbAggregate.digest('hex'),'d44b1ebdee9642fa344ecac3b2bb4d5182ca4487b71757963c11d02eaf79d745'));

const failed=results.filter(r=>r.status==='FAIL');
console.log(`RESULT ${results.length-failed.length}/${results.length} PASS`);
if(failed.length)process.exitCode=1;
