import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const worker=read('worker/index.js');
const html=read('public/index.html');
const admin=read('public/assets/system-maintainer-payment.js');
const css=read('public/assets/access-subscription.css');
const wrangler=read('wrangler.jsonc');
let pass=0; const check=(cond,msg)=>{assert.ok(cond,msg);pass+=1}; const has=(text,needle,msg=needle)=>check(text.includes(needle),`missing ${msg}`);

// Fixed, scoped retention contract.
has(worker,'const PAYMENT_RETENTION_DAYS=30;','30-day retention constant');
has(worker,'PAYMENT_RETENTION_RESOLVED_STATUSES=Object.freeze(new Set(["APPROVED","REJECTED","AUTO_ACTIVE_UNVERIFIED"]))','resolved-only retention statuses');
has(worker,'function paymentRetentionResolvedAt','resolved-at helper');
has(worker,'function paymentRetentionState','retention eligibility helper');
has(worker,'if(!PAYMENT_RETENTION_RESOLVED_STATUSES.has(status))return null;','pending/hold are not retention-resolved');
has(worker,'new Date(resolvedMs+PAYMENT_RETENTION_MS).toISOString()','retention starts from resolution anchor');

// Automatic cleanup is daily and only touches the payment namespaces.
has(wrangler,'"crons"','Cloudflare scheduled trigger configured');
has(wrangler,'"17 2 * * *"','daily cleanup cron');
has(worker,'async scheduled(controller,env,ctx)','Worker scheduled handler');
has(worker,'runPaymentRetentionCleanup(env,{method:"AUTO_RETENTION_30D"})','scheduled cleanup action');
has(worker,'prefix:"__payment/submission/"','cleanup lists only payment submissions');
has(worker,'if(item.proof_key)await env.ACMS_USER_ASSETS.delete(String(item.proof_key));','proof object deletion');
has(worker,'await env.ACMS_USER_ASSETS.delete(paymentSubmissionKey(userId,submissionId));','submission metadata deletion');
has(worker,'await env.ACMS_USER_ASSETS.delete(paymentLatestKey(userId));','latest pointer cleanup when it points to deleted submission');
check(!worker.includes('ACMS_USER_ASSETS.list({prefix:"__access/"'), 'retention cleanup does not enumerate access entitlement namespace');

// Entitlement remains persistent and a minimal audit tombstone remains.
has(worker,'hcms.payment-retention-audit.v1','minimal cleanup audit schema');
has(worker,'__system_maintainer/audit/payment-retention/','retention audit namespace');
has(worker,'submission_deleted:true','audit records submission deletion');
check(!/payment-retention-audit[\s\S]{0,600}(email|phone|note|display_name)/.test(worker),'retention audit does not preserve form PII fields');
check(!/deleteResolvedPaymentSubmission[\s\S]{0,2600}delete\(accessEntitlementKey/.test(worker),'cleanup does not delete entitlement');

// Manual administrator controls are protected by the central tab unlock.
check(!worker.includes('PAYMENT_RETENTION_ACC_PHRASE'),'cleanup no longer asks for a repeated Founder ACC phrase');
has(worker,'async function handleMaintainerPaymentRetention','maintainer retention endpoint');
has(worker,'/api/maintainer-payment-retention','retention route');
has(worker,'validateMaintainerUnlock(request,env,auth)','server-side tab unlock remains required');
has(worker,'action==="CLEAN_ELIGIBLE"','bulk eligible cleanup action');
has(worker,'action==="DELETE_SUBMISSION"','single submission manual delete action');
has(worker,'allowBeforeRetention:true','administrator may manually delete resolved proof before 30 days');
has(worker,'PAYMENT_NOT_RESOLVED','unresolved manual delete is rejected');

// System Maintainer UI.
for(const id of ['systemMaintainerUnlockPassword','systemMaintainerUnlockButton','loadSystemMaintainerPaymentRetentionButton','cleanSystemMaintainerExpiredPaymentProofsButton']) has(html,`id="${id}"`,id);
has(html,'Bukti dan formulir pembayaran yang sudah selesai diproses dibersihkan otomatis setelah 30 hari','visible retention explanation');
has(html,'Pending atau Hold tidak dihapus otomatis','unresolved safeguard copy');
has(html,'system-maintainer-payment.js?v=pay-retention-001d','payment UI cache marker');
has(css,'.system-maintainer-payment-retention','retention section style');
has(admin,'const VERSION="pay-retention-001d"','retention UI version');
has(admin,'function cleanupEligible()','retention cleanup helper');
has(admin,'requestAIMaintainer','client uses unlocked Maintainer bridge');
check(!admin.includes('ACC PAYMENT CLEANUP'),'client does not request repeated Founder ACC');
has(admin,'Hapus data bukti','per-submission manual delete button');
has(admin,'remove.disabled=!item.retention_resolved_at','manual delete disabled until resolved');
has(admin,'item.retention_delete_after','retention due date shown in queue');
has(admin,'cleanupEligible','bulk cleanup UI action');

// Existing subscription/payment truth remains explicit.
has(html,'AUTO_ACTIVE_UNVERIFIED','unverified auto activation disclaimer remains');
has(worker,'AUTO_ACTIVE_UNVERIFIED','unverified activation state remains');
check(!/(service[_-]?role|SUPABASE_SERVICE_ROLE)/i.test(admin),'retention UI adds no service role secret');

console.log(`PAY-RETENTION-001D: ${pass}/${pass} PASS`);
