import { readAdministratorReferralRateOverride } from "./administrator.js";

const REFERRAL_WORK_PACKAGE = "REFERRAL-001C";
const REFERRAL_RECORD_VERSION = "hcms.referral.v2";
const REFERRAL_PREFIX = "HCMS-";
const REFERRAL_CODE_HEX_LENGTH = 12;
const REFERRAL_CODE_RE = /^HCMS-[A-F0-9]{12}$/;
const REFERRAL_REWARD_POLICY_VERSION = "acms.referral-reward-policy.v2";
const REFERRAL_REWARD_EVENT_VERSION = "acms.referral-reward-event.v1";
const REFERRAL_SIGNUP_BONUS_EVENT_VERSION = "acms.referral-signup-bonus-event.v1";
const DEFAULT_REFERRAL_REWARD_BPS = 500; // 5.00%
const MAX_REFERRAL_REWARD_BPS = 10000;
const MAX_CONFIRMED_PAYMENT_IDR = 10_000_000_000;
const MAX_REFERRAL_SIGNUP_BONUS_DAYS = 365;

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }
  });
}

function sameOriginRequest(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(request.url).origin === origin; }
  catch (_) { return false; }
}

function normalizeReferralCode(value) {
  const raw = String(value || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!raw) return "";
  const prefixed = raw.startsWith(REFERRAL_PREFIX) ? raw : `${REFERRAL_PREFIX}${raw}`;
  return REFERRAL_CODE_RE.test(prefixed) ? prefixed : "";
}

function normalizeRewardBps(value, fallback = DEFAULT_REFERRAL_REWARD_BPS) {
  const n = Number(value);
  if (!Number.isFinite(n)) return Math.max(0, Math.min(MAX_REFERRAL_REWARD_BPS, Math.round(Number(fallback) || 0)));
  return Math.max(0, Math.min(MAX_REFERRAL_REWARD_BPS, Math.round(n)));
}

function rewardBpsToPercent(bps) { return normalizeRewardBps(bps, 0) / 100; }

function normalizeConfirmedPaymentIdr(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_CONFIRMED_PAYMENT_IDR) return null;
  return Math.round(n);
}

function calculateReferralRewardIdr(paymentAmountIdr, rewardBps) {
  const amount = normalizeConfirmedPaymentIdr(paymentAmountIdr);
  if (!amount) return 0;
  return Math.max(0, Math.floor((amount * normalizeRewardBps(rewardBps, 0)) / 10000));
}

async function referralCodeForUserId(userId) {
  const id = String(userId || "").trim();
  if (!id) throw Object.assign(new Error("REFERRAL_USER_REQUIRED"), { code: "REFERRAL_USER_REQUIRED" });
  const source = new TextEncoder().encode(`HCMS_REFERRAL_V1:${id}`);
  const digest = await crypto.subtle.digest("SHA-256", source);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `${REFERRAL_PREFIX}${hex.slice(0, REFERRAL_CODE_HEX_LENGTH)}`;
}

function referralIdentityKey(userId) { return `__referral/identity/${String(userId || "").trim()}.json`; }
function referralCodeIndexKey(code) { return `__referral/code/${String(code || "").trim().toUpperCase()}.json`; }
function referralCaptureKey(userId) { return `__referral/capture/${String(userId || "").trim()}.json`; }
function referralRewardPolicyKey() { return "__referral/config/reward-policy.json"; }
function referralRewardLedgerPrefix(referrerUserId) { return `__referral/reward/${String(referrerUserId || "").trim()}/`; }
function referralRewardEventKey(referrerUserId, submissionId) { return `${referralRewardLedgerPrefix(referrerUserId)}${String(submissionId || "").trim()}.json`; }
function referralRewardSubmissionIndexKey(referredUserId, submissionId) { return `__referral/reward-submission/${String(referredUserId || "").trim()}/${String(submissionId || "").trim()}.json`; }
function referralRewardPolicyAuditKey() { return `__system_maintainer/audit/referral-policy/${Date.now()}-${crypto.randomUUID()}.json`; }
function referralSignupBonusKey(userId) { return `__referral/signup-bonus/${String(userId || "").trim()}.json`; }
function accessEntitlementKey(userId) { return `__access/subscription/${String(userId || "").trim()}.json`; }

function normalizeSignupBonusDays(value, fallback = 0) {
  const days = Number(value);
  if (!Number.isFinite(days)) return Math.max(0, Math.min(MAX_REFERRAL_SIGNUP_BONUS_DAYS, Math.round(Number(fallback) || 0)));
  return Math.max(0, Math.min(MAX_REFERRAL_SIGNUP_BONUS_DAYS, Math.round(days)));
}

function addUtcDaysIso(iso, days) {
  const ms = Date.parse(String(iso || ""));
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + normalizeSignupBonusDays(days) * 24 * 60 * 60 * 1000).toISOString();
}

async function readJsonObject(env, key) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("REFERRAL_STORE_UNAVAILABLE"), { code: "REFERRAL_STORE_UNAVAILABLE" });
  const object = await env.ACMS_USER_ASSETS.get(key);
  if (!object) return null;
  try { return JSON.parse(await object.text()); }
  catch { throw Object.assign(new Error("REFERRAL_RECORD_INVALID"), { code: "REFERRAL_RECORD_INVALID" }); }
}

async function putJsonObject(env, key, value, metadata = {}) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("REFERRAL_STORE_UNAVAILABLE"), { code: "REFERRAL_STORE_UNAVAILABLE" });
  await env.ACMS_USER_ASSETS.put(key, JSON.stringify(value, null, 2), {
    httpMetadata: { contentType: "application/json", cacheControl: "private, no-store, max-age=0" },
    customMetadata: metadata
  });
}

async function listJsonObjects(env, prefix, { maxObjects = 5000 } = {}) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("REFERRAL_STORE_UNAVAILABLE"), { code: "REFERRAL_STORE_UNAVAILABLE" });
  const results = [];
  let cursor;
  do {
    const page = await env.ACMS_USER_ASSETS.list({ prefix, limit: Math.min(1000, Math.max(1, maxObjects - results.length)), cursor });
    for (const item of page.objects || []) {
      if (results.length >= maxObjects) break;
      try {
        const object = await env.ACMS_USER_ASSETS.get(item.key);
        if (object) results.push(JSON.parse(await object.text()));
      } catch (_) {}
    }
    cursor = page.truncated && results.length < maxObjects ? page.cursor : undefined;
  } while (cursor);
  return results;
}

async function ensureReferralIdentity(env, user) {
  const userId = String(user?.id || "").trim();
  if (!userId) throw Object.assign(new Error("REFERRAL_USER_REQUIRED"), { code: "REFERRAL_USER_REQUIRED" });
  const existing = await readJsonObject(env, referralIdentityKey(userId));
  if (existing?.code && normalizeReferralCode(existing.code)) return { ...existing, code: normalizeReferralCode(existing.code) };

  const code = await referralCodeForUserId(userId);
  const indexKey = referralCodeIndexKey(code);
  const collision = await readJsonObject(env, indexKey);
  if (collision?.user_id && String(collision.user_id) !== userId) {
    throw Object.assign(new Error("REFERRAL_CODE_COLLISION"), { code: "REFERRAL_CODE_COLLISION" });
  }

  const now = new Date().toISOString();
  const identity = {
    version: REFERRAL_RECORD_VERSION,
    user_id: userId,
    code,
    created_at: now,
    updated_at: now
  };
  const index = {
    version: REFERRAL_RECORD_VERSION,
    code,
    user_id: userId,
    created_at: now
  };
  await putJsonObject(env, indexKey, index, { record_type: "referral_code_index", referral_code: code });
  await putJsonObject(env, referralIdentityKey(userId), identity, { owner_id: userId, record_type: "referral_identity" });
  return identity;
}

async function resolveReferralCode(env, rawCode) {
  const code = normalizeReferralCode(rawCode);
  if (!code) return null;
  const index = await readJsonObject(env, referralCodeIndexKey(code));
  if (!index?.user_id || normalizeReferralCode(index.code) !== code) return null;
  return { code, user_id: String(index.user_id) };
}

async function prepareRegistrationReferral(env, rawCode) {
  const raw = String(rawCode || "").trim();
  if (!raw) return null;
  const code = normalizeReferralCode(raw);
  if (!code) throw Object.assign(new Error("Kode referral tidak valid."), { code: "REFERRAL_CODE_INVALID" });
  const resolved = await resolveReferralCode(env, code);
  if (!resolved) throw Object.assign(new Error("Kode referral tidak ditemukan."), { code: "REFERRAL_CODE_NOT_FOUND" });
  return resolved;
}

async function captureRegistrationReferral(env, user, rawCode) {
  const userId = String(user?.id || "").trim();
  if (!userId) throw Object.assign(new Error("REFERRAL_USER_REQUIRED"), { code: "REFERRAL_USER_REQUIRED" });
  await ensureReferralIdentity(env, user);
  const raw = String(rawCode || "").trim();
  if (!raw) return { captured: false, reason: "NO_REFERRAL_CODE" };
  const resolved = await prepareRegistrationReferral(env, raw);
  if (resolved.user_id === userId) throw Object.assign(new Error("Kode referral milik akun sendiri tidak dapat digunakan."), { code: "REFERRAL_SELF_NOT_ALLOWED" });

  const key = referralCaptureKey(userId);
  const existing = await readJsonObject(env, key);
  if (existing) {
    if (String(existing.referrer_user_id || "") === resolved.user_id && normalizeReferralCode(existing.referral_code) === resolved.code) {
      const signupBonus = await grantRegistrationReferralBonus(env, user, existing);
      return { captured: true, idempotent: true, record: existing, signup_bonus: signupBonus };
    }
    throw Object.assign(new Error("Referral pendaftaran akun ini sudah dikunci."), { code: "REFERRAL_ALREADY_CAPTURED" });
  }

  const now = new Date().toISOString();
  const policy = await readReferralRewardPolicy(env);
  const record = {
    version: REFERRAL_RECORD_VERSION,
    referred_user_id: userId,
    referrer_user_id: resolved.user_id,
    referral_code: resolved.code,
    source: "SELF_REGISTRATION",
    status: "CAPTURED",
    captured_at: now,
    signup_bonus_snapshot: {
      enabled: Boolean(policy.signup_bonus_enabled),
      days: normalizeSignupBonusDays(policy.signup_bonus_days),
      policy_updated_at: policy.updated_at || null
    }
  };
  await putJsonObject(env, key, record, { owner_id: userId, record_type: "referral_capture", referral_code: resolved.code });
  const signupBonus = await grantRegistrationReferralBonus(env, user, record);
  return { captured: true, idempotent: false, record, signup_bonus: signupBonus };
}

function defaultReferralRewardPolicy() {
  return {
    version: REFERRAL_REWARD_POLICY_VERSION,
    reward_bps: DEFAULT_REFERRAL_REWARD_BPS,
    reward_percent: rewardBpsToPercent(DEFAULT_REFERRAL_REWARD_BPS),
    enabled: true,
    signup_bonus_enabled: false,
    signup_bonus_days: 0,
    updated_at: null,
    updated_by: null
  };
}

function cleanReferralRewardPolicy(value) {
  const base = defaultReferralRewardPolicy();
  const bps = normalizeRewardBps(value?.reward_bps, base.reward_bps);
  return {
    version: REFERRAL_REWARD_POLICY_VERSION,
    reward_bps: bps,
    reward_percent: rewardBpsToPercent(bps),
    enabled: value?.enabled !== false,
    signup_bonus_enabled: value?.signup_bonus_enabled === true,
    signup_bonus_days: normalizeSignupBonusDays(value?.signup_bonus_days, base.signup_bonus_days),
    updated_at: value?.updated_at || null,
    updated_by: value?.updated_by || null
  };
}

async function readReferralRewardPolicy(env) {
  try {
    const stored = await readJsonObject(env, referralRewardPolicyKey());
    return cleanReferralRewardPolicy(stored || defaultReferralRewardPolicy());
  } catch (error) {
    if (error?.code === "REFERRAL_STORE_UNAVAILABLE") throw error;
    return defaultReferralRewardPolicy();
  }
}

async function writeReferralRewardPolicy(env, { reward_bps, enabled = true, signup_bonus_enabled = false, signup_bonus_days = 0, actor_user_id = null } = {}) {
  const now = new Date().toISOString();
  const policy = cleanReferralRewardPolicy({ reward_bps, enabled, signup_bonus_enabled, signup_bonus_days, updated_at: now, updated_by: actor_user_id ? String(actor_user_id) : null });
  await putJsonObject(env, referralRewardPolicyKey(), policy, { record_type: "referral_reward_policy" });
  await putJsonObject(env, referralRewardPolicyAuditKey(), {
    schema_version: "acms.referral-reward-policy-audit.v1",
    changed_at: now,
    actor_user_id: actor_user_id ? String(actor_user_id) : null,
    policy
  }, { purpose: "system-maintainer-audit", record_type: "referral_reward_policy_audit" });
  return policy;
}

function isReferralSignupBonusBypassAccess(access) {
  const source = String(access?.source || "").toUpperCase();
  const method = String(access?.activation_method || "").toUpperCase();
  return source === "REFERRAL_001C_SIGNUP_BONUS" || method === "REFERRAL_SIGNUP_BONUS";
}

function isPaymentActivatedAccess(access) {
  const status = String(access?.status || "").toUpperCase();
  const source = String(access?.source || "").toUpperCase();
  const method = String(access?.activation_method || "").toUpperCase();
  const submissionId = String(access?.last_submission_id || "").trim();
  if (!submissionId || !["ACTIVE", "AUTO_ACTIVE_UNVERIFIED", "LIFETIME"].includes(status)) return false;
  return source.startsWith("SUBSCRIPTION_001C_") || ["ADMIN_APPROVED", "AUTO_POLICY", "ADMIN_VERIFIED_AFTER_AUTO"].includes(method);
}

async function repairLegacyReferralSignupBonusBypass(env, user, accessRecord = null) {
  const userId = String(user?.id || accessRecord?.user_id || "").trim();
  if (!userId) throw Object.assign(new Error("Identitas bonus referral tidak lengkap."), { code: "REFERRAL_SIGNUP_BONUS_INVALID_ARGUMENT" });
  const access = accessRecord && typeof accessRecord === "object" ? accessRecord : await readJsonObject(env, accessEntitlementKey(userId));
  if (!isReferralSignupBonusBypassAccess(access)) return { repaired: false, access };

  const now = new Date().toISOString();
  const eventKey = referralSignupBonusKey(userId);
  const event = await readJsonObject(env, eventKey);
  const repairedAccess = {
    ...access,
    version: "hcms.access-entitlement.v1",
    user_id: userId,
    status: "PAYMENT_REQUIRED",
    activated_at: null,
    valid_from: null,
    valid_until: null,
    lifetime: false,
    source: "REFERRAL_SIGNUP_BONUS_PENDING_PAYMENT",
    activation_method: "REFERRAL_SIGNUP_BONUS_PENDING_PAYMENT",
    last_submission_id: null,
    signup_bonus_days: 0,
    signup_bonus_event_id: null,
    signup_bonus_granted_at: null,
    updated_at: now
  };
  await putJsonObject(env, accessEntitlementKey(userId), repairedAccess, { owner_id: userId, record_type: "access_entitlement", version: "hcms.access-entitlement.v1" });

  let repairedEvent = event;
  if (event) {
    repairedEvent = {
      ...event,
      status: "PENDING_PAYMENT",
      target_valid_from: null,
      target_valid_until: null,
      applied_at: null,
      effect: "PAYMENT_REQUIRED_BEFORE_BONUS",
      migrated_from_effect: event.effect || null,
      migrated_at: now
    };
    await putJsonObject(env, eventKey, repairedEvent, { owner_id: userId, record_type: "referral_signup_bonus", event_id: repairedEvent.event_id });
  }

  return { repaired: true, access: repairedAccess, event: repairedEvent };
}

async function grantRegistrationReferralBonus(env, user, capture) {
  const userId = String(user?.id || capture?.referred_user_id || "").trim();
  if (!userId) throw Object.assign(new Error("Identitas bonus referral tidak lengkap."), { code: "REFERRAL_SIGNUP_BONUS_INVALID_ARGUMENT" });
  const snapshot = capture?.signup_bonus_snapshot;
  if (!snapshot || snapshot.enabled !== true || normalizeSignupBonusDays(snapshot.days) <= 0) {
    return { eligible: false, granted: false, pending_payment: false, reason: snapshot ? "SIGNUP_BONUS_DISABLED" : "LEGACY_CAPTURE_NO_BONUS_SNAPSHOT" };
  }

  const days = normalizeSignupBonusDays(snapshot.days);
  const eventKey = referralSignupBonusKey(userId);
  let event = await readJsonObject(env, eventKey);
  const eventWasExisting = Boolean(event);
  const access = await readJsonObject(env, accessEntitlementKey(userId));

  if (event?.status === "APPLIED" && String(event?.effect || "").toUpperCase() === "ACCESS_GRANTED" && isReferralSignupBonusBypassAccess(access)) {
    const repaired = await repairLegacyReferralSignupBonusBypass(env, user, access);
    event = repaired.event || event;
  }

  if (event?.status === "APPLIED") {
    return { eligible: true, granted: true, pending_payment: false, idempotent: true, event };
  }

  const now = new Date().toISOString();
  if (!event) {
    event = {
      version: REFERRAL_SIGNUP_BONUS_EVENT_VERSION,
      event_id: crypto.randomUUID(),
      user_id: userId,
      referral_code: normalizeReferralCode(capture.referral_code),
      referrer_user_id: String(capture.referrer_user_id || ""),
      status: "PENDING_PAYMENT",
      signup_bonus_days: days,
      policy_updated_at_snapshot: snapshot.policy_updated_at || null,
      target_valid_from: null,
      target_valid_until: null,
      created_at: now,
      applied_at: null,
      effect: "PAYMENT_REQUIRED_BEFORE_BONUS"
    };
    await putJsonObject(env, eventKey, event, { owner_id: userId, record_type: "referral_signup_bonus", event_id: event.event_id });
  } else if (event.status !== "PENDING_PAYMENT") {
    event = {
      ...event,
      status: "PENDING_PAYMENT",
      target_valid_from: null,
      target_valid_until: null,
      applied_at: null,
      effect: "PAYMENT_REQUIRED_BEFORE_BONUS"
    };
    await putJsonObject(env, eventKey, event, { owner_id: userId, record_type: "referral_signup_bonus", event_id: event.event_id });
  }

  const paidAccess = await readJsonObject(env, accessEntitlementKey(userId));
  if (isPaymentActivatedAccess(paidAccess)) {
    const applied = await applyRegistrationReferralBonusAfterPayment(env, user, paidAccess, { submissionId: String(paidAccess.last_submission_id || "") });
    return { eligible: true, granted: Boolean(applied?.applied), pending_payment: !applied?.applied, idempotent: Boolean(applied?.idempotent), event: applied?.event || event };
  }

  return { eligible: true, granted: false, pending_payment: true, idempotent: eventWasExisting, event };
}

async function applyRegistrationReferralBonusAfterPayment(env, user, access, { submissionId = "", appliedAt = null } = {}) {
  const userId = String(user?.id || access?.user_id || "").trim();
  if (!userId) throw Object.assign(new Error("Identitas bonus referral tidak lengkap."), { code: "REFERRAL_SIGNUP_BONUS_INVALID_ARGUMENT" });
  const eventKey = referralSignupBonusKey(userId);
  const event = await readJsonObject(env, eventKey);
  if (!event) return { applied: false, eligible: false, reason: "NO_SIGNUP_BONUS_EVENT", access };

  const days = normalizeSignupBonusDays(event.signup_bonus_days);
  if (days <= 0) return { applied: false, eligible: false, reason: "SIGNUP_BONUS_DISABLED", access };

  const now = appliedAt && Number.isFinite(Date.parse(String(appliedAt))) ? new Date(Date.parse(String(appliedAt))).toISOString() : new Date().toISOString();
  const eventId = String(event.event_id || "");
  if (event.status === "APPLIED" && String(access?.signup_bonus_event_id || "") === eventId) {
    return { applied: true, eligible: true, idempotent: true, access, event };
  }

  if (Boolean(access?.lifetime) || String(access?.status || "").toUpperCase() === "LIFETIME") {
    const appliedEvent = {
      ...event,
      status: "APPLIED",
      target_valid_from: access?.valid_from || null,
      target_valid_until: access?.valid_until || null,
      applied_at: now,
      payment_submission_id: String(submissionId || ""),
      effect: "POST_PAYMENT_LIFETIME_NO_EXTENSION"
    };
    await putJsonObject(env, eventKey, appliedEvent, { owner_id: userId, record_type: "referral_signup_bonus", event_id: appliedEvent.event_id });
    return { applied: true, eligible: true, idempotent: false, access, event: appliedEvent };
  }

  const currentUntilMs = Date.parse(String(access?.valid_until || ""));
  if (!Number.isFinite(currentUntilMs)) {
    return { applied: false, eligible: true, pending_payment: true, reason: "PAID_ACCESS_WINDOW_NOT_READY", access, event };
  }

  let updatedAccess = access;
  if (String(access?.signup_bonus_event_id || "") !== eventId) {
    const targetUntil = addUtcDaysIso(new Date(currentUntilMs).toISOString(), days);
    updatedAccess = {
      ...access,
      version: "hcms.access-entitlement.v1",
      user_id: userId,
      valid_until: targetUntil,
      signup_bonus_days: days,
      signup_bonus_event_id: eventId,
      signup_bonus_granted_at: now,
      updated_at: now
    };
    await putJsonObject(env, accessEntitlementKey(userId), updatedAccess, { owner_id: userId, record_type: "access_entitlement", version: "hcms.access-entitlement.v1" });
  }

  const appliedEvent = {
    ...event,
    status: "APPLIED",
    target_valid_from: updatedAccess?.valid_from || null,
    target_valid_until: updatedAccess?.valid_until || null,
    applied_at: now,
    payment_submission_id: String(submissionId || ""),
    effect: "POST_PAYMENT_EXTENSION"
  };
  await putJsonObject(env, eventKey, appliedEvent, { owner_id: userId, record_type: "referral_signup_bonus", event_id: appliedEvent.event_id });
  return { applied: true, eligible: true, idempotent: String(access?.signup_bonus_event_id || "") === eventId, access: updatedAccess, event: appliedEvent };
}

async function referralSignupBonusState(env, userId) {
  const event = await readJsonObject(env, referralSignupBonusKey(userId));
  if (!event) return { granted: false, status: "NOT_GRANTED", days: 0, valid_from: null, valid_until: null, granted_at: null };
  return {
    granted: event.status === "APPLIED",
    status: String(event.status || "NOT_GRANTED"),
    days: normalizeSignupBonusDays(event.signup_bonus_days),
    valid_from: event.target_valid_from || null,
    valid_until: event.target_valid_until || null,
    granted_at: event.applied_at || null
  };
}

async function referralCaptureForUser(env, referredUserId) {
  const capture = await readJsonObject(env, referralCaptureKey(referredUserId));
  if (!capture?.referrer_user_id || !normalizeReferralCode(capture.referral_code)) return null;
  return capture;
}

async function referralRewardEventForSubmission(env, referredUserId, submissionId) {
  const pointer = await readJsonObject(env, referralRewardSubmissionIndexKey(referredUserId, submissionId));
  if (!pointer?.reward_key) return null;
  return await readJsonObject(env, String(pointer.reward_key));
}

async function prepareConfirmedPaymentReward(env, { referred_user_id, submission_id, confirmed_payment_amount_idr } = {}) {
  const referredUserId = String(referred_user_id || "").trim();
  const submissionId = String(submission_id || "").trim();
  if (!referredUserId || !submissionId) throw Object.assign(new Error("Identitas reward tidak lengkap."), { code: "REFERRAL_REWARD_INVALID_ARGUMENT" });
  const capture = await referralCaptureForUser(env, referredUserId);
  if (!capture) return { eligible: false, reason: "NO_REGISTRATION_REFERRAL" };
  const policy = await readReferralRewardPolicy(env);
  const existing = await referralRewardEventForSubmission(env, referredUserId, submissionId);
  if (existing) {
    return { eligible: true, idempotent: true, capture, policy, payment_amount_idr: Number(existing.payment_amount_idr || 0), reward_amount_idr: Number(existing.reward_amount_idr || 0), existing };
  }
  if (!policy.enabled) return { eligible: false, reason: "REWARD_POLICY_DISABLED", capture, policy };
  const adminOverride = await readAdministratorReferralRateOverride(env, String(capture.referrer_user_id || ""));
  const effectiveBps = adminOverride?.reward_bps ?? policy.reward_bps;
  const effectivePolicy = {
    ...policy,
    reward_bps: effectiveBps,
    reward_percent: rewardBpsToPercent(effectiveBps),
    rate_source: adminOverride ? "ADMIN_PERSONAL" : "GLOBAL",
    global_reward_bps: policy.reward_bps,
    global_reward_percent: policy.reward_percent,
    administrator_role_version: adminOverride?.role_version || null
  };
  if (effectiveBps <= 0) return { eligible: false, reason: "REWARD_POLICY_DISABLED", capture, policy: effectivePolicy };
  const amount = normalizeConfirmedPaymentIdr(confirmed_payment_amount_idr);
  if (!amount) throw Object.assign(new Error("Nominal pembayaran terkonfirmasi wajib diisi untuk referral."), { code: "REFERRAL_CONFIRMED_PAYMENT_AMOUNT_REQUIRED" });
  const rewardAmount = calculateReferralRewardIdr(amount, effectiveBps);
  if (rewardAmount <= 0) throw Object.assign(new Error("Nominal pembayaran terlalu kecil untuk menghasilkan reward pada kebijakan saat ini."), { code: "REFERRAL_REWARD_ZERO" });
  return { eligible: true, idempotent: false, capture, policy: effectivePolicy, payment_amount_idr: amount, reward_amount_idr: rewardAmount };
}

async function commitConfirmedPaymentReward(env, prepared, { actor_user_id = null, approved_at = null } = {}) {
  if (!prepared?.eligible) return { awarded: false, reason: prepared?.reason || "NOT_ELIGIBLE" };
  if (prepared.existing) return { awarded: true, idempotent: true, event: prepared.existing };
  const capture = prepared.capture;
  const referrerUserId = String(capture.referrer_user_id || "").trim();
  const referredUserId = String(capture.referred_user_id || "").trim();
  const submissionId = String(prepared.submission_id || prepared?.submission_id || "").trim();
  // submission_id is attached by caller below if not present in prepared.
  const actualSubmissionId = submissionId || String(prepared._submission_id || "").trim();
  if (!referrerUserId || !referredUserId || !actualSubmissionId) throw Object.assign(new Error("Identitas event reward tidak lengkap."), { code: "REFERRAL_REWARD_INVALID_ARGUMENT" });
  const existing = await referralRewardEventForSubmission(env, referredUserId, actualSubmissionId);
  if (existing) return { awarded: true, idempotent: true, event: existing };
  const now = approved_at || new Date().toISOString();
  const event = {
    version: REFERRAL_REWARD_EVENT_VERSION,
    status: "EARNED",
    reward_id: crypto.randomUUID(),
    referrer_user_id: referrerUserId,
    referred_user_id: referredUserId,
    referral_code: normalizeReferralCode(capture.referral_code),
    submission_id: actualSubmissionId,
    payment_amount_idr: Number(prepared.payment_amount_idr || 0),
    reward_bps: Number(prepared.policy?.reward_bps || 0),
    reward_percent: rewardBpsToPercent(prepared.policy?.reward_bps || 0),
    reward_rate_source: String(prepared.policy?.rate_source || "GLOBAL"),
    global_reward_bps_snapshot: Number(prepared.policy?.global_reward_bps ?? prepared.policy?.reward_bps ?? 0),
    global_reward_percent_snapshot: Number(prepared.policy?.global_reward_percent ?? rewardBpsToPercent(prepared.policy?.reward_bps || 0)),
    administrator_role_version: prepared.policy?.administrator_role_version || null,
    reward_amount_idr: Number(prepared.reward_amount_idr || 0),
    trigger: "ADMIN_CONFIRMED_PAYMENT",
    actor_user_id: actor_user_id ? String(actor_user_id) : null,
    earned_at: now,
    created_at: now
  };
  const rewardKey = referralRewardEventKey(referrerUserId, actualSubmissionId);
  await putJsonObject(env, rewardKey, event, { owner_id: referrerUserId, record_type: "referral_reward", submission_id: actualSubmissionId });
  await putJsonObject(env, referralRewardSubmissionIndexKey(referredUserId, actualSubmissionId), {
    version: REFERRAL_REWARD_EVENT_VERSION,
    referred_user_id: referredUserId,
    referrer_user_id: referrerUserId,
    submission_id: actualSubmissionId,
    reward_key: rewardKey,
    created_at: now
  }, { record_type: "referral_reward_submission_index", submission_id: actualSubmissionId });
  return { awarded: true, idempotent: false, event };
}

async function awardConfirmedPaymentReward(env, args = {}) {
  const prepared = await prepareConfirmedPaymentReward(env, args);
  if (!prepared?.eligible) return { awarded: false, eligible: false, reason: prepared?.reason || "NOT_ELIGIBLE" };
  prepared._submission_id = String(args.submission_id || "").trim();
  const result = await commitConfirmedPaymentReward(env, prepared, { actor_user_id: args.actor_user_id, approved_at: args.approved_at });
  return { ...result, eligible: true };
}

async function referralPaymentContext(env, referredUserId, submissionId = "") {
  const capture = await referralCaptureForUser(env, referredUserId);
  const policy = await readReferralRewardPolicy(env);
  if (!capture) return { has_referral: false, reward_policy: { enabled: policy.enabled, reward_percent: policy.reward_percent, reward_bps: policy.reward_bps, rate_source:"GLOBAL" } };
  const adminOverride = await readAdministratorReferralRateOverride(env, String(capture.referrer_user_id || ""));
  const effectiveBps = adminOverride?.reward_bps ?? policy.reward_bps;
  const existing = submissionId ? await referralRewardEventForSubmission(env, referredUserId, submissionId) : null;
  return {
    has_referral: true,
    referral_code: normalizeReferralCode(capture.referral_code),
    reward_policy: { enabled: policy.enabled, reward_percent: rewardBpsToPercent(effectiveBps), reward_bps: effectiveBps, rate_source: adminOverride ? "ADMIN_PERSONAL" : "GLOBAL", global_reward_percent: policy.reward_percent, global_reward_bps: policy.reward_bps },
    reward_recorded: Boolean(existing?.status === "EARNED"),
    reward_amount_idr: existing?.status === "EARNED" ? Number(existing.reward_amount_idr || 0) : 0,
    confirmed_payment_amount_idr: existing?.status === "EARNED" ? Number(existing.payment_amount_idr || 0) : null,
    earned_at: existing?.earned_at || null
  };
}

async function referralRewardSummary(env, referrerUserId) {
  const records = await listJsonObjects(env, referralRewardLedgerPrefix(referrerUserId));
  const earned = records.filter(record => String(record?.status || "").toUpperCase() === "EARNED");
  const total = earned.reduce((sum, record) => sum + Math.max(0, Number(record?.reward_amount_idr || 0)), 0);
  const referred = new Set(earned.map(record => String(record?.referred_user_id || "")).filter(Boolean));
  const recent = earned
    .slice()
    .sort((a, b) => Date.parse(b?.earned_at || 0) - Date.parse(a?.earned_at || 0))
    .slice(0, 12)
    .map(record => ({
      reward_amount_idr: Number(record.reward_amount_idr || 0),
      payment_amount_idr: Number(record.payment_amount_idr || 0),
      reward_percent: Number(record.reward_percent || 0),
      earned_at: record.earned_at || null,
      status: "EARNED"
    }));
  return {
    balance_idr: Math.round(total),
    total_earned_idr: Math.round(total),
    successful_referrals: referred.size,
    reward_events: earned.length,
    recent
  };
}

async function publicReferralState(env, user) {
  const identity = await ensureReferralIdentity(env, user);
  let capture = await readJsonObject(env, referralCaptureKey(user.id));
  const registrationCode = String(user?.app_metadata?.registration_referral_code || "").trim();
  if (!capture && registrationCode) {
    const recovered = await captureRegistrationReferral(env, user, registrationCode);
    if (recovered?.captured) capture = recovered.record || await readJsonObject(env, referralCaptureKey(user.id));
  }
  if (capture?.signup_bonus_snapshot) await grantRegistrationReferralBonus(env, user, capture);
  const [policy, reward, signupBonus, adminOverride] = await Promise.all([readReferralRewardPolicy(env), referralRewardSummary(env, user.id), referralSignupBonusState(env, user.id), readAdministratorReferralRateOverride(env, user.id)]);
  const effectiveBps = adminOverride?.reward_bps ?? policy.reward_bps;
  return {
    work_package: REFERRAL_WORK_PACKAGE,
    code: identity.code,
    registration_referral: capture ? { captured: true, code: normalizeReferralCode(capture.referral_code), captured_at: capture.captured_at || null } : { captured: false, code: null, captured_at: null },
    reward_enabled: Boolean(policy.enabled),
    reward_policy: { reward_percent: rewardBpsToPercent(effectiveBps), reward_bps: effectiveBps, rate_source: adminOverride ? "ADMIN_PERSONAL" : "GLOBAL", global_reward_percent: policy.reward_percent, global_reward_bps: policy.reward_bps, signup_bonus_enabled: policy.signup_bonus_enabled, signup_bonus_days: policy.signup_bonus_days },
    signup_bonus: signupBonus,
    reward
  };
}

async function handleReferralRequest(request, env, authenticate) {
  const url = new URL(request.url);
  if (url.pathname === "/api/referral/validate") {
    if (request.method !== "GET") return jsonResponse(405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "Gunakan GET." });
    if (!sameOriginRequest(request)) return jsonResponse(403, { ok: false, code: "REQUEST_REJECTED", message: "Permintaan ditolak." });
    const raw = url.searchParams.get("code") || "";
    if (!String(raw).trim()) return jsonResponse(200, { ok: true, valid: true, empty: true });
    const code = normalizeReferralCode(raw);
    if (!code) return jsonResponse(200, { ok: true, valid: false, reason: "INVALID_FORMAT" });
    try {
      const resolved = await resolveReferralCode(env, code);
      return jsonResponse(200, { ok: true, valid: Boolean(resolved), code: resolved ? code : null });
    } catch (_) {
      return jsonResponse(503, { ok: false, code: "REFERRAL_STORE_UNAVAILABLE", message: "Validasi referral sementara belum tersedia." });
    }
  }

  if (url.pathname === "/api/referral/me") {
    if (request.method !== "GET") return jsonResponse(405, { ok: false, code: "METHOD_NOT_ALLOWED", message: "Gunakan GET." });
    const auth = await authenticate();
    if (auth?.error) return auth.error;
    try {
      return jsonResponse(200, { ok: true, referral: await publicReferralState(env, auth.user) });
    } catch (error) {
      return jsonResponse(503, { ok: false, code: String(error?.code || "REFERRAL_STORE_UNAVAILABLE"), message: "ACMS Reward sementara belum dapat dimuat." });
    }
  }

  return null;
}

export {
  REFERRAL_WORK_PACKAGE,
  REFERRAL_RECORD_VERSION,
  REFERRAL_REWARD_POLICY_VERSION,
  DEFAULT_REFERRAL_REWARD_BPS,
  normalizeReferralCode,
  normalizeRewardBps,
  rewardBpsToPercent,
  normalizeConfirmedPaymentIdr,
  normalizeSignupBonusDays,
  calculateReferralRewardIdr,
  referralCodeForUserId,
  ensureReferralIdentity,
  resolveReferralCode,
  prepareRegistrationReferral,
  captureRegistrationReferral,
  defaultReferralRewardPolicy,
  cleanReferralRewardPolicy,
  readReferralRewardPolicy,
  writeReferralRewardPolicy,
  grantRegistrationReferralBonus,
  repairLegacyReferralSignupBonusBypass,
  applyRegistrationReferralBonusAfterPayment,
  referralSignupBonusState,
  referralPaymentContext,
  prepareConfirmedPaymentReward,
  commitConfirmedPaymentReward,
  awardConfirmedPaymentReward,
  referralRewardSummary,
  publicReferralState,
  handleReferralRequest
};
