import assert from "node:assert/strict";
import fs from "node:fs";
import {
  ensureReferralIdentity,
  referralCodeForUserId,
  captureRegistrationReferral,
  writeReferralRewardPolicy,
  referralSignupBonusState,
  applyRegistrationReferralBonusAfterPayment,
  repairLegacyReferralSignupBonusBypass
} from "../worker/referral.js";

class MemoryObject {
  constructor(record) { this.record = record; this.etag = record.etag; }
  async text() { return typeof this.record.value === "string" ? this.record.value : new TextDecoder().decode(this.record.value); }
}
class MemoryR2 {
  constructor() { this.map = new Map(); this.sequence = 0; }
  async get(key) { const record = this.map.get(key); return record ? new MemoryObject(record) : null; }
  async put(key, value, options = {}) {
    const etag = `etag-${++this.sequence}`;
    this.map.set(key, { value: typeof value === "string" ? value : new Uint8Array(value), etag, options });
    return { etag };
  }
  async delete(key) { this.map.delete(key); }
  async list({ prefix = "", limit = 1000 } = {}) {
    const keys = [...this.map.keys()].filter(key => key.startsWith(prefix)).slice(0, limit);
    return { objects: keys.map(key => ({ key })), truncated: false };
  }
}

let checks = 0;
function ok(value, message) { assert.ok(value, message); checks += 1; }
function eq(actual, expected, message) { assert.equal(actual, expected, message); checks += 1; }

const env = { ACMS_USER_ASSETS: new MemoryR2() };
const referrer = { id: "11111111-1111-4111-8111-111111111111", email: "referrer@example.test", user_metadata: {} };
const user = { id: "22222222-2222-4222-8222-222222222222", email: "new@example.test", created_at: "2026-08-31T00:00:00.000Z", user_metadata: {} };

await ensureReferralIdentity(env, referrer);
const code = await referralCodeForUserId(referrer.id);
await writeReferralRewardPolicy(env, { reward_bps: 500, enabled: true, signup_bonus_enabled: true, signup_bonus_days: 7, actor_user_id: "founder" });

const capture = await captureRegistrationReferral(env, user, code);
ok(capture.captured, "valid referral remains captured");
ok(capture.signup_bonus.eligible, "signup bonus remains eligible");
eq(capture.signup_bonus.granted, false, "signup bonus is not granted before payment");
eq(capture.signup_bonus.pending_payment, true, "signup bonus waits for payment");
eq(capture.signup_bonus.event.status, "PENDING_PAYMENT", "signup bonus event is payment-pending");
eq(await env.ACMS_USER_ASSETS.get(`__access/subscription/${user.id}.json`), null, "referral capture alone creates no active access entitlement");

const pending = await referralSignupBonusState(env, user.id);
eq(pending.granted, false, "public bonus state is not granted before payment");
eq(pending.status, "PENDING_PAYMENT", "public bonus state exposes payment-pending");
eq(pending.days, 7, "seven-day snapshot is preserved while pending");

const baseUntil = "2026-10-01T00:00:00.000Z";
const paidAccess = {
  version: "hcms.access-entitlement.v1",
  user_id: user.id,
  status: "ACTIVE",
  registered_at: user.created_at,
  activated_at: "2026-09-01T00:00:00.000Z",
  valid_from: "2026-09-01T00:00:00.000Z",
  valid_until: baseUntil,
  lifetime: false,
  source: "SUBSCRIPTION_001C_ADMIN",
  activation_method: "ADMIN_APPROVED",
  last_submission_id: "payment-001",
  display_name: "",
  email: user.email,
  signup_bonus_days: 0
};
await env.ACMS_USER_ASSETS.put(`__access/subscription/${user.id}.json`, JSON.stringify(paidAccess));

const applied = await applyRegistrationReferralBonusAfterPayment(env, user, paidAccess, { submissionId: "payment-001", appliedAt: "2026-09-01T00:00:00.000Z" });
ok(applied.applied, "bonus applies after paid access exists");
eq(applied.access.status, "ACTIVE", "paid access remains active");
eq(applied.access.source, "SUBSCRIPTION_001C_ADMIN", "bonus does not replace payment source");
eq(applied.access.activation_method, "ADMIN_APPROVED", "bonus does not replace payment activation method");
eq(applied.access.signup_bonus_days, 7, "paid entitlement records seven bonus days");
eq(applied.access.valid_until, "2026-10-08T00:00:00.000Z", "seven days extend the paid access window");
eq(applied.event.effect, "POST_PAYMENT_EXTENSION", "event records post-payment extension");
eq(applied.event.payment_submission_id, "payment-001", "bonus is tied to the payment submission");

const replay = await applyRegistrationReferralBonusAfterPayment(env, user, applied.access, { submissionId: "payment-001", appliedAt: "2026-09-01T00:05:00.000Z" });
ok(replay.idempotent, "post-payment bonus replay is idempotent");
eq(replay.access.valid_until, applied.access.valid_until, "replay does not add another seven days");

const lateUser = { id: "44444444-4444-4444-8444-444444444444", email: "late@example.test", created_at: user.created_at, user_metadata: {} };
const latePaidAccess = {
  version: "hcms.access-entitlement.v1",
  user_id: lateUser.id,
  status: "ACTIVE",
  registered_at: lateUser.created_at,
  activated_at: "2026-09-02T00:00:00.000Z",
  valid_from: "2026-09-02T00:00:00.000Z",
  valid_until: "2026-10-02T00:00:00.000Z",
  lifetime: false,
  source: "SUBSCRIPTION_001C_ADMIN",
  activation_method: "ADMIN_APPROVED",
  last_submission_id: "payment-late-001",
  email: lateUser.email,
  signup_bonus_days: 0
};
await env.ACMS_USER_ASSETS.put(`__access/subscription/${lateUser.id}.json`, JSON.stringify(latePaidAccess));
const lateCapture = await captureRegistrationReferral(env, lateUser, code);
ok(lateCapture.signup_bonus.granted, "delayed referral capture applies bonus if payment is already active");
const lateAccessAfter = JSON.parse(await (await env.ACMS_USER_ASSETS.get(`__access/subscription/${lateUser.id}.json`)).text());
eq(lateAccessAfter.valid_until, "2026-10-09T00:00:00.000Z", "delayed capture still grants exactly seven post-payment days");

const legacyUser = { id: "33333333-3333-4333-8333-333333333333", email: "legacy@example.test", created_at: user.created_at, user_metadata: {} };
const legacyEvent = {
  version: "acms.referral-signup-bonus-event.v1",
  event_id: "legacy-event-001",
  user_id: legacyUser.id,
  referral_code: code,
  referrer_user_id: referrer.id,
  status: "APPLIED",
  signup_bonus_days: 7,
  created_at: "2026-08-31T00:00:00.000Z",
  applied_at: "2026-08-31T00:00:00.000Z",
  target_valid_from: "2026-08-31T00:00:00.000Z",
  target_valid_until: "2026-09-07T00:00:00.000Z",
  effect: "ACCESS_GRANTED"
};
const legacyAccess = {
  version: "hcms.access-entitlement.v1",
  user_id: legacyUser.id,
  status: "ACTIVE",
  registered_at: legacyUser.created_at,
  activated_at: "2026-08-31T00:00:00.000Z",
  valid_from: "2026-08-31T00:00:00.000Z",
  valid_until: "2026-09-07T00:00:00.000Z",
  lifetime: false,
  source: "REFERRAL_001C_SIGNUP_BONUS",
  activation_method: "REFERRAL_SIGNUP_BONUS",
  signup_bonus_days: 7,
  signup_bonus_event_id: legacyEvent.event_id,
  signup_bonus_granted_at: legacyEvent.applied_at,
  email: legacyUser.email
};
await env.ACMS_USER_ASSETS.put(`__referral/signup-bonus/${legacyUser.id}.json`, JSON.stringify(legacyEvent));
await env.ACMS_USER_ASSETS.put(`__access/subscription/${legacyUser.id}.json`, JSON.stringify(legacyAccess));

const repaired = await repairLegacyReferralSignupBonusBypass(env, legacyUser, legacyAccess);
ok(repaired.repaired, "legacy referral-only active access is repaired");
eq(repaired.access.status, "PAYMENT_REQUIRED", "legacy bypass is demoted to payment required");
eq(repaired.access.valid_until, null, "legacy referral-only access window is cleared before payment");
eq(repaired.access.signup_bonus_days, 0, "legacy active bonus is removed until payment");
eq(repaired.event.status, "PENDING_PAYMENT", "legacy bonus event is re-queued for payment");
eq(repaired.event.effect, "PAYMENT_REQUIRED_BEFORE_BONUS", "legacy event records corrected business rule");

const index = fs.readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
const maint = fs.readFileSync(new URL("../public/assets/system-maintainer-payment.js", import.meta.url), "utf8");
ok(index.includes("repairLegacyReferralSignupBonusBypass(env,user,existing)"), "access resolver repairs legacy bypass before allowing access");
ok(index.includes("applyRegistrationReferralBonusAfterPayment(env,user,saved"), "subscription activation applies bonus only after payment activation");
ok(maint.includes("setelah pembayaran/aktivasi berhasil"), "Administrator copy states the corrected post-payment bonus timing");
ok(!maint.includes("hari sekali setelah pendaftaran berhasil"), "old misleading signup-bonus copy is removed");

console.log(`REFERRAL_PAYWALL_BYPASS_009 PASS: ${checks}/${checks}`);
