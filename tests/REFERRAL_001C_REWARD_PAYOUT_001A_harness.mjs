import assert from "node:assert/strict";
import fs from "node:fs";
import {
  ensureReferralIdentity,
  referralCodeForUserId,
  captureRegistrationReferral,
  writeReferralRewardPolicy,
  readReferralRewardPolicy,
  referralSignupBonusState,
  awardConfirmedPaymentReward
} from "../worker/referral.js";
import {
  defaultRewardPayoutPolicy,
  writeRewardPayoutPolicy,
  rewardPayoutSummary,
  requestRewardPayout,
  cancelRewardPayoutByUser,
  adminTransitionRewardPayout,
  listRewardPayoutsForAdministrator,
  payoutProofKey,
  deleteRewardPayoutProof,
  cleanupRewardPayoutProofs
} from "../worker/reward-payout.js";

class MemoryObject {
  constructor(record) { this.record = record; this.etag = record.etag; this.body = record.value; }
  async text() { return typeof this.record.value === "string" ? this.record.value : new TextDecoder().decode(this.record.value); }
  writeHttpMetadata(headers) { if (this.record.contentType) headers.set("Content-Type", this.record.contentType); }
}
class MemoryR2 {
  constructor() { this.map = new Map(); this.sequence = 0; }
  async get(key) { const record = this.map.get(key); return record ? new MemoryObject(record) : null; }
  async put(key, value, options = {}) {
    const existing = this.map.get(key);
    const match = options.onlyIf?.etagMatches;
    const none = options.onlyIf?.etagDoesNotMatch;
    if (match && existing?.etag !== match) return null;
    if (none === "*" && existing) return null;
    const etag = `etag-${++this.sequence}`;
    this.map.set(key, { value: typeof value === "string" ? value : new Uint8Array(value), etag, contentType: options.httpMetadata?.contentType || null });
    return { etag };
  }
  async delete(key) { this.map.delete(key); }
  async list({ prefix = "", limit = 1000, cursor } = {}) {
    const keys = [...this.map.keys()].filter(key => key.startsWith(prefix)).sort();
    const start = cursor ? Number(cursor) : 0;
    const slice = keys.slice(start, start + limit);
    return { objects: slice.map(key => ({ key })), truncated: start + slice.length < keys.length, cursor: start + slice.length < keys.length ? String(start + slice.length) : undefined };
  }
}

let assertions = 0;
const ok = (value, message) => { assert.ok(value, message); assertions += 1; };
const eq = (actual, expected, message) => { assert.equal(actual, expected, message); assertions += 1; };
async function rejectsCode(operation, code, message) {
  let actual = null;
  try { await operation(); } catch (error) { actual = error?.code; }
  eq(actual, code, message);
}

const env = { ACMS_USER_ASSETS: new MemoryR2() };
const referrer = { id: "11111111-1111-4111-8111-111111111111", email: "owner@example.test", user_metadata: {} };
const newUser = { id: "22222222-2222-4222-8222-222222222222", email: "new@example.test", user_metadata: {} };
const payer = { id: "33333333-3333-4333-8333-333333333333", email: "payer@example.test", user_metadata: {} };
await ensureReferralIdentity(env, referrer);
const code = await referralCodeForUserId(referrer.id);

await writeReferralRewardPolicy(env, { reward_bps: 500, enabled: true, signup_bonus_enabled: true, signup_bonus_days: 7, actor_user_id: "founder" });
const policy = await readReferralRewardPolicy(env);
eq(policy.reward_percent, 5, "existing default reward rate remains 5 percent");
ok(policy.signup_bonus_enabled, "Founder can enable signup bonus");
eq(policy.signup_bonus_days, 7, "Founder can set personalized signup bonus days");

const capture = await captureRegistrationReferral(env, newUser, code);
ok(capture.captured, "referral is captured after successful registration");
eq(capture.signup_bonus.event.signup_bonus_days, 7, "capture grants snapshotted signup bonus");
const bonusBefore = await referralSignupBonusState(env, newUser.id);
ok(bonusBefore.granted, "signup bonus is applied immediately after registration capture");
eq(bonusBefore.days, 7, "signup bonus state reports seven days");
const accessKey = `__access/subscription/${newUser.id}.json`;
const accessBefore = JSON.parse(await (await env.ACMS_USER_ASSETS.get(accessKey)).text());
eq(accessBefore.signup_bonus_days, 7, "access entitlement records bonus days");

await writeReferralRewardPolicy(env, { reward_bps: 500, enabled: true, signup_bonus_enabled: true, signup_bonus_days: 30, actor_user_id: "founder" });
const replay = await captureRegistrationReferral(env, newUser, code);
ok(replay.signup_bonus.idempotent, "signup bonus replay is idempotent");
const accessAfter = JSON.parse(await (await env.ACMS_USER_ASSETS.get(accessKey)).text());
eq(accessAfter.valid_until, accessBefore.valid_until, "replay and later policy changes do not extend bonus twice");
eq((await referralSignupBonusState(env, newUser.id)).days, 7, "signup bonus snapshot remains immutable");

await captureRegistrationReferral(env, payer, code);
await awardConfirmedPaymentReward(env, { referred_user_id: payer.id, submission_id: "payment-001", confirmed_payment_amount_idr: 100000, actor_user_id: "founder" });
const payoutDefault = defaultRewardPayoutPolicy();
eq(payoutDefault.minimum_payout_idr, 0, "payout default has no minimum");
eq(payoutDefault.admin_fee_idr, 0, "payout has no admin fee");
ok(payoutDefault.partial_allowed && payoutDefault.manual_processing, "partial and manual payout are fixed policy");
eq(payoutDefault.methods.join(","), "BANK,EWALLET", "both approved payout methods are present");
await writeRewardPayoutPolicy(env, { enabled: true, minimum_payout_idr: 0, methods: ["BANK", "EWALLET"] }, "founder");

const firstId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const first = await requestRewardPayout(env, referrer, { request_id: firstId, amount_idr: 2000, method: "BANK", provider_name: "BCA", account_holder: "Founder Test", destination: "1234567890" });
ok(first.created, "user can request a partial payout");
let summary = await rewardPayoutSummary(env, referrer.id);
eq(summary.total_earned_idr, 5000, "payout is backed by earned referral reward");
eq(summary.held_idr, 2000, "pending payout reserves balance");
eq(summary.available_idr, 3000, "available balance excludes held amount");
const duplicate = await requestRewardPayout(env, referrer, { request_id: firstId, amount_idr: 999, method: "EWALLET", provider_name: "DANA", account_holder: "Different", destination: "9999999999" });
ok(duplicate.idempotent, "same request id cannot reserve balance twice");
await cancelRewardPayoutByUser(env, referrer.id, firstId);
summary = await rewardPayoutSummary(env, referrer.id);
eq(summary.held_idr, 0, "user cancellation releases pending hold");
eq(summary.available_idr, 5000, "user cancellation restores available reward");

const paidId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
await requestRewardPayout(env, referrer, { request_id: paidId, amount_idr: 3000, method: "EWALLET", provider_name: "GoPay", account_holder: "Founder Test", destination: "+628123456789" });
await adminTransitionRewardPayout(env, { user_id: referrer.id, request_id: paidId, action: "APPROVE", actor_user_id: "administrator" });
await rejectsCode(() => adminTransitionRewardPayout(env, { user_id: referrer.id, request_id: paidId, action: "PAID", actor_user_id: "administrator", actual_paid_idr: 2999, transaction_reference: "TX-1", proof: { proof_key: "proof", proof_content_type: "image/png", proof_size: 8 } }), "REWARD_PAYOUT_ACTUAL_AMOUNT_MISMATCH", "no-fee payout rejects mismatched actual amount");
const proofKey = payoutProofKey(referrer.id, paidId, "png");
await env.ACMS_USER_ASSETS.put(proofKey, new Uint8Array([137,80,78,71,13,10,26,10]), { httpMetadata: { contentType: "image/png" } });
await adminTransitionRewardPayout(env, { user_id: referrer.id, request_id: paidId, action: "PAID", actor_user_id: "administrator", actual_paid_idr: 3000, transaction_reference: "TX-PAID-001", proof: { proof_key: proofKey, proof_content_type: "image/png", proof_size: 8 } });
summary = await rewardPayoutSummary(env, referrer.id);
eq(summary.paid_idr, 3000, "manual paid transition records exact payout");
eq(summary.available_idr, 2000, "paid payout reduces available earned balance");
ok(summary.requests.find(item => item.request_id === paidId).destination.endsWith("6789"), "user payout history masks destination");
const administratorList = await listRewardPayoutsForAdministrator(env);
eq(administratorList.requests.find(item => item.request_id === paidId).destination, "+628123456789", "authorized Administrator sees exact payout destination");
await deleteRewardPayoutProof(env, referrer.id, paidId, { actorUserId: "founder", allowBeforeRetention: true });
ok(!(await env.ACMS_USER_ASSETS.get(proofKey)), "Founder can delete payout proof before 30 days");
ok(!(await rewardPayoutSummary(env, referrer.id)).requests.find(item => item.request_id === paidId).proof_available, "proof deletion preserves history but removes availability");

const concurrentA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const concurrentB = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const concurrent = await Promise.allSettled([
  requestRewardPayout(env, referrer, { request_id: concurrentA, amount_idr: 1500, method: "BANK", provider_name: "BCA", account_holder: "Founder Test", destination: "1234567890" }),
  requestRewardPayout(env, referrer, { request_id: concurrentB, amount_idr: 1500, method: "BANK", provider_name: "BCA", account_holder: "Founder Test", destination: "1234567890" })
]);
eq(concurrent.filter(result => result.status === "fulfilled").length, 1, "conditional R2 write prevents concurrent over-reservation");
summary = await rewardPayoutSummary(env, referrer.id);
eq(summary.held_idr, 1500, "only one concurrent payout reserves balance");
eq(summary.available_idr, 500, "concurrent reserve cannot overspend earned reward");

const retention = await cleanupRewardPayoutProofs(env, { actorUserId: "founder", nowMs: Date.now() });
eq(retention.retention_days, 30, "automatic payout proof retention is 30 days");

const html = fs.readFileSync("public/index.html", "utf8");
const userUi = fs.readFileSync("public/assets/hcms-reward.js", "utf8");
const adminUi = fs.readFileSync("public/assets/reward-payout-maintainer.js", "utf8");
const paymentUi = fs.readFileSync("public/assets/system-maintainer-payment.js", "utf8");
const worker = fs.readFileSync("worker/index.js", "utf8");
eq((html.match(/⭐ ACMS Reward/g) || []).length, 1, "only one star is rendered for ACMS Reward");
ok(html.includes('id="systemMaintainerReferralSignupBonusDays"'), "Founder has a signup bonus-days control");
ok(html.includes('id="hcmsRewardPayoutForm"'), "user payout form is present in ACMS Reward");
ok(userUi.includes('"/api/reward/payout"'), "user payout endpoint is wired");
ok(adminUi.includes('"/api/maintainer-reward-payout-action"'), "Administrator payout action is wired");
ok(paymentUi.includes("Nominal aktual pembayaran terkonfirmasi"), "actual payment field is visibly mandatory");
ok(!paymentUi.includes("suggested>0)amount.value"), "configured amount is not auto-filled as actual payment");
ok(worker.includes('if(action==="APPROVE"&&!confirmedAmount)'), "server requires actual amount for every approval");
for (const route of ["/api/reward/payout", "/api/maintainer-reward-payout-policy", "/api/maintainer-reward-payouts", "/api/maintainer-reward-payout-action", "/api/maintainer-reward-payout-proof", "/api/maintainer-reward-payout-retention"]) ok(worker.includes(route), `route ${route} is registered`);
ok(!worker.includes("ADMIN_FEE"), "payout implementation does not introduce an admin fee");

console.log(`REFERRAL-001C + REWARD-PAYOUT-001A PASS — ${assertions} assertions`);
