import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(new URL('..',import.meta.url).pathname);
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const worker=read('worker/index.js');
const html=read('public/index.html');
const app=read('public/assets/app.js');
const userJs=read('public/assets/companion-admin-chat.js');
const maintJs=read('public/assets/system-maintainer-admin-chat.js');
const amiUi=read('public/assets/companion-ami-ui.js');
const amiChat=read('public/assets/companion-ami-chat.js');
const amiCss=read('public/assets/companion-ami.css');
const styles=read('public/assets/styles.css');
const checks=[];function ok(name,cond){assert.ok(cond,name);checks.push(name);}

ok('ADMIN-CHAT family remains active',/const ADMIN_CHAT_WORK_PACKAGE="ADMIN-CHAT-00[12]"/.test(worker));
ok('worker exposes authenticated user endpoint',worker.includes('url.pathname === "/api/admin-chat"')&&worker.includes('handleAdminChat(request,env)'));
ok('worker exposes administrator endpoint',worker.includes('url.pathname === "/api/maintainer-admin-chat"')&&worker.includes('handleMaintainerAdminChat(request,env)'));
ok('user endpoint requires authenticated Supabase user',/async function handleAdminChat[\s\S]*?authenticatedRequestUser\(request,env\)/.test(worker));
ok('administrator endpoint uses strict maintainer authorization',/async function handleMaintainerAdminChat[\s\S]*?authorizedMaintainerUser\(request,env\)/.test(worker));
ok('user POST has same-origin guard',/handleAdminChat[\s\S]*?request\.method==="POST"&&!sameOriginAllowed\(request\)/.test(worker));
ok('message maximum remains 2000 chars',worker.includes('const ADMIN_CHAT_MAX_MESSAGE_CHARS=2000'));
ok('server storage remains isolated R2 namespace',worker.includes('__admin_chat/messages/')&&worker.includes('__admin_chat/thread-index/'));
ok('administrator cannot create arbitrary new thread before user starts one',worker.includes('Percakapan Chat Ami untuk akun ini belum ada.'));
ok('server contract still marks no AI and no automatic finance/health attachment',worker.includes('ai_processing:false')&&worker.includes('automatic_finance_attachment:false')&&worker.includes('automatic_health_attachment:false'));
const start=worker.indexOf('const ADMIN_CHAT_WORK_PACKAGE=');const adminSegment=worker.slice(start,worker.indexOf('const ACCESS_ENTITLEMENT_VERSION'));
ok('ADMIN-CHAT server segment does not invoke AI provider',!/(runGemini|runMistral|runCloudflareWorkersAI|executeProviderRoute)/.test(adminSegment));
for(const id of ['amiAdminChatButton','amiAdminChatShell','amiAdminChatMessages','amiAdminChatForm','amiAdminChatInput','amiAdminChatSendButton']) ok(`user UI preserves ${id}`,html.includes(`id="${id}"`));
ok('Clinic keeps existing Dokter Ami entry',html.includes('id="amiChatDoctorButton"')&&html.includes('Chat Dokter Ami'));
ok('empty-state copy still explains direct Administrator readability',userJs.includes('dibaca langsung oleh Administrator')&&userJs.includes('tidak diproses oleh AI'));
ok('user renderer still uses textContent instead of innerHTML',userJs.includes('.textContent=')&&!userJs.includes('innerHTML'));
ok('user script still uses authenticated bridge',userJs.includes('requestAdminChat'));
ok('Ami UI still wires Chat Ami button',amiUi.includes('amiAdminChatButton')&&amiUi.includes('ACMSCompanionAdminChat'));
ok('Dokter Ami opening still hides Admin Chat shell',amiChat.includes('amiAdminChatShell'));
ok('Admin Chat opening still hides Dokter Ami shell',userJs.includes('$("amiChatShell")?.setAttribute("hidden","")'));
ok('user shell retains dedicated styling',amiCss.includes('.ami-admin-chat-shell'));
for(const id of ['systemMaintainerCardAdminChat','systemMaintainerAdminChatThreadList','systemMaintainerAdminChatMessages','systemMaintainerAdminChatReply','systemMaintainerAdminChatReplyButton']) ok(`maintainer UI preserves ${id}`,html.includes(`id="${id}"`));
ok('System Maintainer retains Chat Ami navigation card',html.includes('data-system-maintainer-card-target="systemMaintainerCardAdminChat"'));
ok('maintainer renderer still uses textContent instead of innerHTML',maintJs.includes('.textContent=')&&!maintJs.includes('innerHTML'));
ok('maintainer replies remain selected-thread scoped',maintJs.includes('target_user_id:selectedUserId'));
ok('maintainer inbox retains responsive styles',styles.includes('.system-maintainer-admin-chat-layout')&&styles.includes('@media(max-width:980px){.system-maintainer-admin-chat-layout'));
ok('app bridge still exposes requestAdminChat',app.includes('async function requestAdminChat')&&/requestAdminChat,\n\s*stepUpSystemMaintainer/.test(app));
ok('no database SQL file is referenced by ADMIN-CHAT implementation',!/(database\/|\.sql)/.test(adminSegment+userJs+maintJs));

console.log(`ADMIN-CHAT-001 preservation contract: ${checks.length}/${checks.length} PASS`);for(const name of checks)console.log(`PASS — ${name}`);
