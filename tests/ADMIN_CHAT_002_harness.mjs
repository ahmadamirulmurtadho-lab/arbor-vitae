import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(new URL('..',import.meta.url).pathname);
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const worker=read('worker/index.js');
const html=read('public/index.html');
const userJs=read('public/assets/companion-admin-chat.js');
const maintJs=read('public/assets/system-maintainer-admin-chat.js');
const amiCss=read('public/assets/companion-ami.css');
const styles=read('public/assets/styles.css');
const profile=read('public/assets/companion-ami-profile.js');

const checks=[];
function ok(name,cond){assert.ok(cond,name);checks.push(name);}

ok('worker defines ADMIN-CHAT-002',worker.includes('const ADMIN_CHAT_WORK_PACKAGE="ADMIN-CHAT-002"'));
ok('successor build marker preserves ADMIN-CHAT-002',html.includes('data-acms-build="A10S1"'));
ok('old brown privacy paragraph removed from Chat Ami header',!html.includes('class="ami-admin-chat-privacy"')&&!amiCss.includes('.ami-admin-chat-privacy'));
ok('user Chat Ami keeps clean header actions',html.includes('id="amiAdminChatRefreshButton"')&&html.includes('id="amiAdminChatBackButton"'));

for(const id of ['amiAdminChatWellnessToggle','amiAdminChatWellnessState','amiAdminChatWellnessConsent','amiAdminChatWellnessPreview','amiAdminChatWellnessAllow','amiAdminChatWellnessCancel']) ok(`wellness consent UI contains ${id}`,html.includes(`id="${id}"`));
ok('wellness option defaults OFF and session-only',html.includes('OFF • hanya sesi ini')&&!/id="amiAdminChatWellnessToggle"[^>]*checked/.test(html));
ok('consent copy discloses server persistence and exclusions',html.includes('Data yang sudah dikirim akan tersimpan bersama percakapan')&&html.includes('Treasury, transaksi, PIN, kata sandi, Personal Key'));
ok('user chat version and cache marker updated',userJs.includes('const VERSION="admin-chat-002"')&&html.includes('./assets/companion-admin-chat.js?v=admin-chat-002'));
ok('user wellness source reads encrypted local Health Profile',userJs.includes('ACMSCompanionAmiProfile')&&userJs.includes('ACMSCompanionAmiWellnessEngine'));
ok('source Health Profile contract remains local-only encrypted',profile.includes('encrypted:true')&&profile.includes('local_only:true')&&profile.includes('server_copy:false'));
ok('wellness consent is in-memory session state, not localStorage',userJs.includes('wellnessEnabled=false')&&!userJs.includes('localStorage')&&!userJs.includes('sessionStorage'));
ok('session change resets wellness auto-share',userJs.includes('window.addEventListener("acms:session-change",resetSession)')&&userJs.includes('setWellnessEnabled(false)'));
ok('message POST attaches wellness only with consent flag',userJs.includes('wellness_consent:Boolean(snapshot)')&&userJs.includes('wellness_snapshot:snapshot'));
ok('server requires explicit wellness consent before accepting snapshot',worker.includes('parsed.body?.wellness_consent===true')&&worker.includes('INVALID_WELLNESS_SNAPSHOT'));
ok('server sanitizes wellness snapshot fields',worker.includes('cleanAdminChatWellnessSnapshot')&&worker.includes('ADMIN_CHAT_ACTIVITY_LEVELS'));
ok('server privacy contract marks wellness consent required',worker.includes('wellness_attachment_requires_explicit_session_consent:true'));
ok('server still marks automatic health attachment false',worker.includes('automatic_health_attachment:false'));
ok('user and maintainer renderers use textContent, not innerHTML',userJs.includes('.textContent=')&&!userJs.includes('innerHTML')&&maintJs.includes('.textContent=')&&!maintJs.includes('innerHTML'));
ok('wellness cards have scoped user styling',amiCss.includes('.ami-admin-chat-wellness-card')&&amiCss.includes('.ami-admin-chat-wellness-toggle'));

ok('Maintainer has disabled-until-selection clear button',html.includes('id="systemMaintainerAdminChatClear"')&&/id="systemMaintainerAdminChatClear"[^>]*disabled/.test(html));
ok('Maintainer script exposes clearThread',maintJs.includes('async function clearThread()')&&maintJs.includes('clearThread,getState'));
ok('cleanup requires typed destructive confirmation',maintJs.includes('HAPUS CHAT AMI')&&worker.includes('CONFIRMATION_REQUIRED'));
ok('server cleanup deletes messages and thread index only',worker.includes('clearAdminChatThread')&&worker.includes('adminChatMessagePrefix(target)')&&worker.includes('adminChatThreadKey(target)'));
ok('Maintainer wellness snapshot has dedicated responsive styles',styles.includes('.system-maintainer-admin-chat-wellness')&&styles.includes('.system-maintainer-admin-chat-wellness-grid'));
ok('Maintainer script shows consented wellness snapshots',maintJs.includes('Data Wellness — dibagikan pengguna')&&maintJs.includes('message.wellness_snapshot'));
ok('cleanup text explicitly preserves unrelated user data',maintJs.includes('Health Profile lokal pengguna, akun, Treasury, transaksi, dan Chat Dokter Ami tidak diubah.'));

const adminSegment=worker.slice(worker.indexOf('const ADMIN_CHAT_WORK_PACKAGE="ADMIN-CHAT-002"'),worker.indexOf('const ACCESS_ENTITLEMENT_VERSION'));
ok('ADMIN-CHAT-002 server segment does not invoke AI providers',!/(runGemini|runMistral|runCloudflareWorkersAI|executeProviderRoute|MedlinePlus)/.test(adminSegment));
ok('ADMIN-CHAT-002 does not reference SQL/database migration',!/(database\/|\.sql)/.test(adminSegment+userJs+maintJs));

console.log(`ADMIN-CHAT-002 targeted static contract: ${checks.length}/${checks.length} PASS`);
for(const name of checks) console.log(`PASS — ${name}`);
