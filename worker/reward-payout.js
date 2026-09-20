import { referralRewardSummary } from "./referral.js";

const REWARD_PAYOUT_WORK_PACKAGE = "REWARD-PAYOUT-001C";
const REWARD_PAYOUT_POLICY_VERSION = "acms.reward-payout-policy.v1";
const REWARD_PAYOUT_ACCOUNT_VERSION = "acms.reward-payout-account.v2";
const REWARD_PAYOUT_REQUEST_VERSION = "acms.reward-payout-request.v2";
const REWARD_CONVERSION_REQUEST_VERSION = "acms.reward-access-conversion-request.v1";
const REWARD_PAYOUT_PROOF_RETENTION_DAYS = 30;
const REWARD_PAYOUT_PROOF_RETENTION_MS = REWARD_PAYOUT_PROOF_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const REWARD_PAYOUT_MAX_IDR = 10_000_000_000;
const REWARD_PAYOUT_MAX_REQUESTS = 500;
const REWARD_CONVERSION_MAX_REQUESTS = 500;
const REWARD_CONVERSION_MAX_DAYS = 36_500;
const REWARD_PAYOUT_PROOF_MAX_BYTES = 3 * 1024 * 1024;
const REWARD_PAYOUT_METHODS = Object.freeze(new Set(["BANK", "EWALLET"]));
const REWARD_PAYOUT_PROOF_TYPES = Object.freeze(new Set(["image/jpeg", "image/png", "image/webp"]));
const REWARD_PAYOUT_ACTIVE_STATUSES = Object.freeze(new Set(["PENDING_REVIEW", "APPROVED"]));
const REWARD_PAYOUT_FINAL_STATUSES = Object.freeze(new Set(["PAID", "REJECTED", "CANCELLED"]));
const REWARD_CONVERSION_ACTIVE_STATUSES = Object.freeze(new Set(["PENDING_REVIEW", "APPROVED"]));
const REWARD_CONVERSION_FINAL_STATUSES = Object.freeze(new Set(["APPLIED", "REJECTED", "CANCELLED"]));
const REWARD_PAYOUT_REQUEST_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function payoutPolicyKey() { return "__referral/config/payout-policy.json"; }
function payoutAccountKey(userId) { return `__referral/payout-account/${String(userId || "").trim()}.json`; }
function payoutProofKey(userId, requestId, ext) { return `__referral/payout-proof/${String(userId || "").trim()}/${String(requestId || "").trim()}.${ext}`; }
function payoutAuditKey(kind) { return `__system_maintainer/audit/reward-payout/${Date.now()}-${String(kind || "event").slice(0, 32)}-${crypto.randomUUID()}.json`; }

function normalizePayoutAmount(value, { allowZero = false } = {}) {
  if (value === null || value === undefined || value === "") return allowZero ? 0 : null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < (allowZero ? 0 : 1) || amount > REWARD_PAYOUT_MAX_IDR) return null;
  return amount;
}

function normalizeConversionDays(value) {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= REWARD_CONVERSION_MAX_DAYS ? days : null;
}

function normalizePayoutMethod(value) {
  const method = String(value || "").trim().toUpperCase();
  return REWARD_PAYOUT_METHODS.has(method) ? method : "";
}

function normalizePayoutProviderName(value) {
  const name = cleanText(value, 80);
  return /^[\p{L}\p{N}][\p{L}\p{N} .&'()+/_-]{1,79}$/u.test(name) ? name : "";
}

function normalizeRequestId(value) {
  const id = String(value || "").trim().toLowerCase();
  return REWARD_PAYOUT_REQUEST_ID_RE.test(id) ? id : "";
}

function cleanText(value, max) { return String(value || "").trim().replace(/\s+/g, " ").slice(0, max); }

function cleanDestination(value) {
  const destination = cleanText(value, 64);
  return /^(?=.*[0-9])[A-Za-z0-9+][A-Za-z0-9 ._+\-]{4,63}$/.test(destination) ? destination : "";
}

function maskDestination(value) {
  const text = String(value || "");
  if (text.length <= 4) return "••••";
  return `${"•".repeat(Math.min(8, Math.max(4, text.length - 4)))}${text.slice(-4)}`;
}

function defaultRewardPayoutPolicy() {
  return {
    version: REWARD_PAYOUT_POLICY_VERSION,
    enabled: true,
    minimum_payout_idr: 0,
    methods: ["BANK", "EWALLET"],
    partial_allowed: true,
    manual_processing: true,
    admin_fee_idr: 0,
    proof_retention_days: REWARD_PAYOUT_PROOF_RETENTION_DAYS,
    updated_at: null,
    updated_by: null
  };
}

function cleanRewardPayoutPolicy(value) {
  const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const base = defaultRewardPayoutPolicy();
  const minimum = normalizePayoutAmount(src.minimum_payout_idr, { allowZero: true });
  const methods = Array.from(new Set((Array.isArray(src.methods) ? src.methods : base.methods).map(normalizePayoutMethod).filter(Boolean)));
  return {
    version: REWARD_PAYOUT_POLICY_VERSION,
    enabled: src.enabled === undefined ? base.enabled : Boolean(src.enabled),
    minimum_payout_idr: minimum === null ? base.minimum_payout_idr : minimum,
    methods: methods.length ? methods : base.methods,
    partial_allowed: true,
    manual_processing: true,
    admin_fee_idr: 0,
    proof_retention_days: REWARD_PAYOUT_PROOF_RETENTION_DAYS,
    updated_at: typeof src.updated_at === "string" ? src.updated_at.slice(0, 40) : null,
    updated_by: typeof src.updated_by === "string" ? src.updated_by.slice(0, 80) : null
  };
}

async function readJson(env, key) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("Payout storage tidak tersedia."), { code: "REWARD_PAYOUT_STORE_UNAVAILABLE" });
  const object = await env.ACMS_USER_ASSETS.get(key);
  if (!object) return null;
  try { return JSON.parse(await object.text()); }
  catch { throw Object.assign(new Error("Record payout tidak valid."), { code: "REWARD_PAYOUT_RECORD_INVALID" }); }
}

async function putJson(env, key, value, metadata = {}) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("Payout storage tidak tersedia."), { code: "REWARD_PAYOUT_STORE_UNAVAILABLE" });
  await env.ACMS_USER_ASSETS.put(key, JSON.stringify(value, null, 2), {
    httpMetadata: { contentType: "application/json", cacheControl: "private, no-store, max-age=0" },
    customMetadata: metadata
  });
}

async function readRewardPayoutPolicy(env) {
  try { return cleanRewardPayoutPolicy(await readJson(env, payoutPolicyKey()) || defaultRewardPayoutPolicy()); }
  catch (error) {
    if (error?.code === "REWARD_PAYOUT_STORE_UNAVAILABLE") throw error;
    return defaultRewardPayoutPolicy();
  }
}

async function writeRewardPayoutPolicy(env, value, actorUserId = null) {
  const before = await readRewardPayoutPolicy(env);
  const after = cleanRewardPayoutPolicy({ ...value, updated_at: new Date().toISOString(), updated_by: actorUserId ? String(actorUserId) : null });
  await putJson(env, payoutPolicyKey(), after, { record_type: "reward_payout_policy" });
  await putJson(env, payoutAuditKey("policy"), {
    schema_version: "acms.reward-payout-policy-audit.v1",
    changed_at: after.updated_at,
    actor_user_id: actorUserId ? String(actorUserId) : null,
    before,
    after
  }, { purpose: "system-maintainer-audit", record_type: "reward_payout_policy_audit" });
  return after;
}

function cleanPayoutRequest(value) {
  const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const status = String(src.status || "").trim().toUpperCase();
  const requestId = normalizeRequestId(src.request_id);
  const amount = normalizePayoutAmount(src.amount_idr);
  const method = normalizePayoutMethod(src.method);
  if (!requestId || !amount || !method || !new Set([...REWARD_PAYOUT_ACTIVE_STATUSES, ...REWARD_PAYOUT_FINAL_STATUSES]).has(status)) return null;
  return {
    version: REWARD_PAYOUT_REQUEST_VERSION,
    request_id: requestId,
    status,
    amount_idr: amount,
    actual_paid_idr: status === "PAID" ? normalizePayoutAmount(src.actual_paid_idr) || amount : null,
    method,
    provider_name: normalizePayoutProviderName(src.provider_name),
    account_holder: cleanText(src.account_holder, 100),
    destination: cleanDestination(src.destination),
    requested_at: typeof src.requested_at === "string" ? src.requested_at.slice(0, 40) : null,
    reviewed_at: typeof src.reviewed_at === "string" ? src.reviewed_at.slice(0, 40) : null,
    paid_at: typeof src.paid_at === "string" ? src.paid_at.slice(0, 40) : null,
    cancelled_at: typeof src.cancelled_at === "string" ? src.cancelled_at.slice(0, 40) : null,
    rejected_at: typeof src.rejected_at === "string" ? src.rejected_at.slice(0, 40) : null,
    actor_user_id: typeof src.actor_user_id === "string" ? src.actor_user_id.slice(0, 80) : null,
    cancel_actor: typeof src.cancel_actor === "string" ? src.cancel_actor.slice(0, 24) : null,
    reason: cleanText(src.reason, 300),
    transaction_reference: cleanText(src.transaction_reference, 120),
    proof_key: typeof src.proof_key === "string" ? src.proof_key.slice(0, 300) : null,
    proof_content_type: REWARD_PAYOUT_PROOF_TYPES.has(String(src.proof_content_type || "")) ? String(src.proof_content_type) : null,
    proof_size: Number.isSafeInteger(Number(src.proof_size)) && Number(src.proof_size) > 0 ? Number(src.proof_size) : null,
    proof_uploaded_at: typeof src.proof_uploaded_at === "string" ? src.proof_uploaded_at.slice(0, 40) : null,
    proof_delete_after: typeof src.proof_delete_after === "string" ? src.proof_delete_after.slice(0, 40) : null,
    proof_deleted_at: typeof src.proof_deleted_at === "string" ? src.proof_deleted_at.slice(0, 40) : null
  };
}

function cleanRewardConversion(value) {
  const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const status = String(src.status || "").trim().toUpperCase();
  const requestId = normalizeRequestId(src.request_id);
  const amount = normalizePayoutAmount(src.amount_idr);
  const approvedDays = ["APPROVED", "APPLIED"].includes(status) ? normalizeConversionDays(src.approved_days) : null;
  if (!requestId || !amount || !new Set([...REWARD_CONVERSION_ACTIVE_STATUSES, ...REWARD_CONVERSION_FINAL_STATUSES]).has(status)) return null;
  if (["APPROVED", "APPLIED"].includes(status) && !approvedDays) return null;
  return {
    version: REWARD_CONVERSION_REQUEST_VERSION,
    request_id: requestId,
    status,
    amount_idr: amount,
    approved_days: approvedDays,
    requested_at: typeof src.requested_at === "string" ? src.requested_at.slice(0, 40) : null,
    reviewed_at: typeof src.reviewed_at === "string" ? src.reviewed_at.slice(0, 40) : null,
    applied_at: typeof src.applied_at === "string" ? src.applied_at.slice(0, 40) : null,
    cancelled_at: typeof src.cancelled_at === "string" ? src.cancelled_at.slice(0, 40) : null,
    rejected_at: typeof src.rejected_at === "string" ? src.rejected_at.slice(0, 40) : null,
    actor_user_id: typeof src.actor_user_id === "string" ? src.actor_user_id.slice(0, 80) : null,
    cancel_actor: typeof src.cancel_actor === "string" ? src.cancel_actor.slice(0, 24) : null,
    reason: cleanText(src.reason, 300)
  };
}

function cleanPayoutAccount(value, userId) {
  const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const requests = (Array.isArray(src.requests) ? src.requests : []).map(cleanPayoutRequest).filter(Boolean).slice(-REWARD_PAYOUT_MAX_REQUESTS);
  const conversions = (Array.isArray(src.conversions) ? src.conversions : []).map(cleanRewardConversion).filter(Boolean).slice(-REWARD_CONVERSION_MAX_REQUESTS);
  return {
    version: REWARD_PAYOUT_ACCOUNT_VERSION,
    user_id: String(userId || src.user_id || "").trim(),
    requests,
    conversions,
    updated_at: typeof src.updated_at === "string" ? src.updated_at.slice(0, 40) : null
  };
}

function payoutTotals(account) {
  let payoutHeld = 0;
  let paid = 0;
  for (const request of account.requests || []) {
    if (REWARD_PAYOUT_ACTIVE_STATUSES.has(request.status)) payoutHeld += request.amount_idr;
    if (request.status === "PAID") paid += request.actual_paid_idr || request.amount_idr;
  }
  let conversionHeld = 0;
  let converted = 0;
  for (const conversion of account.conversions || []) {
    if (REWARD_CONVERSION_ACTIVE_STATUSES.has(conversion.status)) conversionHeld += conversion.amount_idr;
    if (conversion.status === "APPLIED") converted += conversion.amount_idr;
  }
  return {
    held_idr: Math.round(payoutHeld),
    paid_idr: Math.round(paid),
    conversion_held_idr: Math.round(conversionHeld),
    converted_idr: Math.round(converted),
    committed_idr: Math.round(payoutHeld + paid + conversionHeld + converted)
  };
}

async function mutatePayoutAccount(env, userId, mutate, { maxRetries = 6 } = {}) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("Payout storage tidak tersedia."), { code: "REWARD_PAYOUT_STORE_UNAVAILABLE" });
  const key = payoutAccountKey(userId);
  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    const stored = await env.ACMS_USER_ASSETS.get(key);
    let parsed = null;
    if (stored) {
      try { parsed = JSON.parse(await stored.text()); }
      catch { throw Object.assign(new Error("Account payout tidak valid."), { code: "REWARD_PAYOUT_RECORD_INVALID" }); }
    }
    const current = cleanPayoutAccount(parsed, userId);
    const outcome = await mutate(current);
    if (outcome?.no_write) return outcome.result;
    const next = cleanPayoutAccount(outcome?.account || current, userId);
    next.updated_at = new Date().toISOString();
    const onlyIf = stored?.etag ? { etagMatches: stored.etag } : { etagDoesNotMatch: "*" };
    const written = await env.ACMS_USER_ASSETS.put(key, JSON.stringify(next, null, 2), {
      onlyIf,
      httpMetadata: { contentType: "application/json", cacheControl: "private, no-store, max-age=0" },
      customMetadata: { owner_id: String(userId), record_type: "reward_payout_account", version: REWARD_PAYOUT_ACCOUNT_VERSION }
    });
    if (written) return typeof outcome?.result === "function" ? outcome.result(next) : outcome?.result;
  }
  throw Object.assign(new Error("Payout sedang diperbarui oleh permintaan lain. Coba kembali."), { code: "REWARD_PAYOUT_CONFLICT_RETRY" });
}

function publicPayoutRequest(request, { administrator = false } = {}) {
  return {
    request_id: request.request_id,
    status: request.status,
    amount_idr: request.amount_idr,
    actual_paid_idr: request.actual_paid_idr,
    method: request.method,
    provider_name: request.provider_name,
    account_holder: administrator ? request.account_holder : cleanText(request.account_holder, 1) ? `${request.account_holder.slice(0, 1)}•••` : "",
    destination: administrator ? request.destination : maskDestination(request.destination),
    requested_at: request.requested_at,
    reviewed_at: request.reviewed_at,
    paid_at: request.paid_at,
    cancelled_at: request.cancelled_at,
    rejected_at: request.rejected_at,
    cancel_actor: request.cancel_actor,
    reason: request.reason,
    transaction_reference: administrator ? request.transaction_reference : request.transaction_reference ? `••••${request.transaction_reference.slice(-4)}` : "",
    proof_available: Boolean(request.proof_key && !request.proof_deleted_at),
    proof_delete_after: request.proof_delete_after,
    proof_deleted_at: request.proof_deleted_at
  };
}

function publicRewardConversion(conversion, { administrator = false } = {}) {
  return {
    request_id: conversion.request_id,
    status: conversion.status,
    amount_idr: conversion.amount_idr,
    approved_days: conversion.approved_days,
    requested_at: conversion.requested_at,
    reviewed_at: conversion.reviewed_at,
    applied_at: conversion.applied_at,
    cancelled_at: conversion.cancelled_at,
    rejected_at: conversion.rejected_at,
    cancel_actor: conversion.cancel_actor,
    reason: conversion.reason,
    ...(administrator ? { actor_user_id: conversion.actor_user_id } : {})
  };
}

async function rewardPayoutSummary(env, userId, { administrator = false } = {}) {
  const [policy, earned, stored] = await Promise.all([
    readRewardPayoutPolicy(env),
    referralRewardSummary(env, userId),
    readJson(env, payoutAccountKey(userId))
  ]);
  const account = cleanPayoutAccount(stored, userId);
  const totals = payoutTotals(account);
  const totalEarned = Math.max(0, Number(earned.total_earned_idr || 0));
  return {
    work_package: REWARD_PAYOUT_WORK_PACKAGE,
    policy,
    total_earned_idr: totalEarned,
    held_idr: totals.held_idr,
    paid_idr: totals.paid_idr,
    conversion_held_idr: totals.conversion_held_idr,
    converted_idr: totals.converted_idr,
    available_idr: Math.max(0, totalEarned - totals.committed_idr),
    requests: account.requests.slice().sort((a, b) => String(b.requested_at || "").localeCompare(String(a.requested_at || ""))).map(item => publicPayoutRequest(item, { administrator })),
    conversions: account.conversions.slice().sort((a, b) => String(b.requested_at || "").localeCompare(String(a.requested_at || ""))).map(item => publicRewardConversion(item, { administrator }))
  };
}

async function requestRewardPayout(env, user, input = {}) {
  const userId = String(user?.id || "").trim();
  if (!userId) throw Object.assign(new Error("Sesi user payout tidak valid."), { code: "REWARD_PAYOUT_USER_REQUIRED" });
  const policy = await readRewardPayoutPolicy(env);
  if (!policy.enabled) throw Object.assign(new Error("Pencairan reward sedang dinonaktifkan Founder."), { code: "REWARD_PAYOUT_DISABLED" });
  const requestId = normalizeRequestId(input.request_id);
  const amount = normalizePayoutAmount(input.amount_idr);
  const method = normalizePayoutMethod(input.method);
  const providerName = normalizePayoutProviderName(input.provider_name);
  const accountHolder = cleanText(input.account_holder, 100);
  const destination = cleanDestination(input.destination);
  if (!requestId || !amount || !method || !providerName || !accountHolder || !destination) throw Object.assign(new Error("Data pengajuan pencairan tidak lengkap atau tidak valid."), { code: "REWARD_PAYOUT_INVALID_ARGUMENT" });
  if (!policy.methods.includes(method)) throw Object.assign(new Error("Metode pencairan tidak diizinkan."), { code: "REWARD_PAYOUT_METHOD_NOT_ALLOWED" });
  if (policy.minimum_payout_idr > 0 && amount < policy.minimum_payout_idr) throw Object.assign(new Error("Nominal berada di bawah minimum pencairan."), { code: "REWARD_PAYOUT_BELOW_MINIMUM" });
  const earned = await referralRewardSummary(env, userId);
  const totalEarned = Math.max(0, Number(earned.total_earned_idr || 0));
  const now = new Date().toISOString();
  return mutatePayoutAccount(env, userId, account => {
    const existing = account.requests.find(item => item.request_id === requestId);
    if (existing) return { no_write: true, result: { created: false, idempotent: true, request: publicPayoutRequest(existing), summary: payoutTotals(account) } };
    if (account.requests.length >= REWARD_PAYOUT_MAX_REQUESTS) throw Object.assign(new Error("Riwayat payout mencapai batas operasional dan memerlukan arsip Founder."), { code: "REWARD_PAYOUT_HISTORY_LIMIT" });
    const totals = payoutTotals(account);
    const available = Math.max(0, totalEarned - totals.committed_idr);
    if (amount > available) throw Object.assign(new Error("Saldo reward tersedia tidak mencukupi."), { code: "REWARD_PAYOUT_INSUFFICIENT_BALANCE" });
    const request = cleanPayoutRequest({ version: REWARD_PAYOUT_REQUEST_VERSION, request_id: requestId, status: "PENDING_REVIEW", amount_idr: amount, method, provider_name: providerName, account_holder: accountHolder, destination, requested_at: now });
    account.requests.push(request);
    return { account, result: next => ({ created: true, idempotent: false, request: publicPayoutRequest(next.requests.find(item => item.request_id === requestId)), summary: payoutTotals(next) }) };
  });
}

async function cancelRewardPayoutByUser(env, userId, requestId) {
  const id = normalizeRequestId(requestId);
  if (!id) throw Object.assign(new Error("Identitas payout tidak valid."), { code: "REWARD_PAYOUT_INVALID_ARGUMENT" });
  const now = new Date().toISOString();
  return mutatePayoutAccount(env, userId, account => {
    const index = account.requests.findIndex(item => item.request_id === id);
    if (index < 0) throw Object.assign(new Error("Permintaan pencairan tidak ditemukan."), { code: "REWARD_PAYOUT_NOT_FOUND" });
    const current = account.requests[index];
    if (current.status === "CANCELLED" && current.cancel_actor === "USER") return { no_write: true, result: { cancelled: true, idempotent: true, request: publicPayoutRequest(current) } };
    if (current.status !== "PENDING_REVIEW") throw Object.assign(new Error("User hanya dapat membatalkan payout yang masih menunggu review."), { code: "REWARD_PAYOUT_INVALID_TRANSITION" });
    account.requests[index] = cleanPayoutRequest({ ...current, status: "CANCELLED", cancelled_at: now, cancel_actor: "USER", reason: "Dibatalkan user." });
    return { account, result: next => ({ cancelled: true, idempotent: false, request: publicPayoutRequest(next.requests[index]) }) };
  });
}

async function requestRewardConversion(env, user, input = {}) {
  const userId = String(user?.id || "").trim();
  if (!userId) throw Object.assign(new Error("Sesi user konversi reward tidak valid."), { code: "REWARD_CONVERSION_USER_REQUIRED" });
  const requestId = normalizeRequestId(input.request_id);
  const amount = normalizePayoutAmount(input.amount_idr);
  if (!requestId || !amount) throw Object.assign(new Error("Nominal atau identitas konversi reward tidak valid."), { code: "REWARD_CONVERSION_INVALID_ARGUMENT" });
  const earned = await referralRewardSummary(env, userId);
  const totalEarned = Math.max(0, Number(earned.total_earned_idr || 0));
  const now = new Date().toISOString();
  return mutatePayoutAccount(env, userId, account => {
    const existing = account.conversions.find(item => item.request_id === requestId);
    if (existing) return { no_write: true, result: { created: false, idempotent: true, conversion: publicRewardConversion(existing), summary: payoutTotals(account) } };
    if (account.conversions.length >= REWARD_CONVERSION_MAX_REQUESTS) throw Object.assign(new Error("Riwayat konversi reward mencapai batas operasional dan memerlukan arsip Founder."), { code: "REWARD_CONVERSION_HISTORY_LIMIT" });
    const totals = payoutTotals(account);
    const available = Math.max(0, totalEarned - totals.committed_idr);
    if (amount > available) throw Object.assign(new Error("Nominal konversi melebihi reward tersedia."), { code: "REWARD_CONVERSION_INSUFFICIENT_BALANCE" });
    const conversion = cleanRewardConversion({ version: REWARD_CONVERSION_REQUEST_VERSION, request_id: requestId, status: "PENDING_REVIEW", amount_idr: amount, requested_at: now });
    account.conversions.push(conversion);
    return { account, result: next => ({ created: true, idempotent: false, conversion: publicRewardConversion(next.conversions.find(item => item.request_id === requestId)), summary: payoutTotals(next) }) };
  });
}

async function cancelRewardConversionByUser(env, userId, requestId) {
  const id = normalizeRequestId(requestId);
  if (!id) throw Object.assign(new Error("Identitas konversi reward tidak valid."), { code: "REWARD_CONVERSION_INVALID_ARGUMENT" });
  const now = new Date().toISOString();
  return mutatePayoutAccount(env, userId, account => {
    const index = account.conversions.findIndex(item => item.request_id === id);
    if (index < 0) throw Object.assign(new Error("Permintaan konversi reward tidak ditemukan."), { code: "REWARD_CONVERSION_NOT_FOUND" });
    const current = account.conversions[index];
    if (current.status === "CANCELLED" && current.cancel_actor === "USER") return { no_write: true, result: { cancelled: true, idempotent: true, conversion: publicRewardConversion(current) } };
    if (current.status !== "PENDING_REVIEW") throw Object.assign(new Error("User hanya dapat membatalkan konversi yang masih menunggu persetujuan."), { code: "REWARD_CONVERSION_INVALID_TRANSITION" });
    account.conversions[index] = cleanRewardConversion({ ...current, status: "CANCELLED", cancelled_at: now, cancel_actor: "USER", reason: "Dibatalkan user." });
    return { account, result: next => ({ cancelled: true, idempotent: false, conversion: publicRewardConversion(next.conversions[index]) }) };
  });
}

async function adminReviewRewardConversion(env, { user_id, request_id, action, actor_user_id, approved_days = null, reason = "" } = {}) {
  const userId = String(user_id || "").trim();
  const requestId = normalizeRequestId(request_id);
  const nextAction = String(action || "").trim().toUpperCase();
  if (!userId || !requestId || !new Set(["APPROVE", "REJECT", "CANCEL"]).has(nextAction)) throw Object.assign(new Error("Tindakan konversi reward tidak valid."), { code: "REWARD_CONVERSION_INVALID_ARGUMENT" });
  const days = nextAction === "APPROVE" ? normalizeConversionDays(approved_days) : null;
  if (nextAction === "APPROVE" && !days) throw Object.assign(new Error(`Masa aktif hasil konversi harus 1–${REWARD_CONVERSION_MAX_DAYS.toLocaleString("id-ID")} hari.`), { code: "REWARD_CONVERSION_DAYS_INVALID" });
  const now = new Date().toISOString();
  const result = await mutatePayoutAccount(env, userId, account => {
    const index = account.conversions.findIndex(item => item.request_id === requestId);
    if (index < 0) throw Object.assign(new Error("Permintaan konversi reward tidak ditemukan."), { code: "REWARD_CONVERSION_NOT_FOUND" });
    const current = account.conversions[index];
    let updated;
    if (nextAction === "APPROVE") {
      if (["APPROVED", "APPLIED"].includes(current.status)) {
        if (current.approved_days !== days) throw Object.assign(new Error("Jumlah hari tidak boleh diubah setelah konversi disetujui."), { code: "REWARD_CONVERSION_DAYS_LOCKED" });
        return { no_write: true, result: { changed: false, idempotent: true, conversion: publicRewardConversion(current, { administrator: true }) } };
      }
      if (current.status !== "PENDING_REVIEW") throw Object.assign(new Error("Hanya konversi Pending yang dapat disetujui."), { code: "REWARD_CONVERSION_INVALID_TRANSITION" });
      updated = { ...current, status: "APPROVED", approved_days: days, reviewed_at: now, actor_user_id: String(actor_user_id || "") };
    } else if (nextAction === "REJECT") {
      if (current.status !== "PENDING_REVIEW") throw Object.assign(new Error("Hanya konversi Pending yang dapat ditolak."), { code: "REWARD_CONVERSION_INVALID_TRANSITION" });
      updated = { ...current, status: "REJECTED", rejected_at: now, actor_user_id: String(actor_user_id || ""), reason: cleanText(reason, 300) || "Ditolak Administrator." };
    } else {
      if (current.status !== "PENDING_REVIEW") throw Object.assign(new Error("Hanya konversi Pending yang dapat dibatalkan."), { code: "REWARD_CONVERSION_INVALID_TRANSITION" });
      updated = { ...current, status: "CANCELLED", cancelled_at: now, cancel_actor: "ADMINISTRATOR", actor_user_id: String(actor_user_id || ""), reason: cleanText(reason, 300) || "Dibatalkan Administrator." };
    }
    account.conversions[index] = cleanRewardConversion(updated);
    return { account, result: next => ({ changed: true, idempotent: false, conversion: publicRewardConversion(next.conversions[index], { administrator: true }) }) };
  });
  await putJson(env, payoutAuditKey(`conversion-${nextAction.toLowerCase()}`), {
    schema_version: "acms.reward-access-conversion-review-audit.v1",
    changed_at: now,
    actor_user_id: String(actor_user_id || ""),
    user_id: userId,
    request_id: requestId,
    action: nextAction,
    approved_days: days,
    reason: cleanText(reason, 300)
  }, { purpose: "system-maintainer-audit", record_type: "reward_access_conversion_review_audit" });
  return result;
}

async function completeRewardConversion(env, { user_id, request_id, actor_user_id } = {}) {
  const userId = String(user_id || "").trim();
  const requestId = normalizeRequestId(request_id);
  if (!userId || !requestId) throw Object.assign(new Error("Identitas konversi reward tidak valid."), { code: "REWARD_CONVERSION_INVALID_ARGUMENT" });
  const now = new Date().toISOString();
  const result = await mutatePayoutAccount(env, userId, account => {
    const index = account.conversions.findIndex(item => item.request_id === requestId);
    if (index < 0) throw Object.assign(new Error("Permintaan konversi reward tidak ditemukan."), { code: "REWARD_CONVERSION_NOT_FOUND" });
    const current = account.conversions[index];
    if (current.status === "APPLIED") return { no_write: true, result: { changed: false, idempotent: true, conversion: publicRewardConversion(current, { administrator: true }) } };
    if (current.status !== "APPROVED" || !normalizeConversionDays(current.approved_days)) throw Object.assign(new Error("Konversi harus disetujui sebelum diterapkan ke masa aktif."), { code: "REWARD_CONVERSION_INVALID_TRANSITION" });
    account.conversions[index] = cleanRewardConversion({ ...current, status: "APPLIED", applied_at: now, actor_user_id: String(actor_user_id || current.actor_user_id || "") });
    return { account, result: next => ({ changed: true, idempotent: false, conversion: publicRewardConversion(next.conversions[index], { administrator: true }) }) };
  });
  if (result.changed) await putJson(env, payoutAuditKey("conversion-applied"), {
    schema_version: "acms.reward-access-conversion-application-audit.v1",
    changed_at: now,
    actor_user_id: String(actor_user_id || ""),
    user_id: userId,
    request_id: requestId,
    amount_idr: result.conversion.amount_idr,
    approved_days: result.conversion.approved_days
  }, { purpose: "system-maintainer-audit", record_type: "reward_access_conversion_application_audit" });
  return result;
}

async function adminTransitionRewardPayout(env, { user_id, request_id, action, actor_user_id, reason = "", transaction_reference = "", actual_paid_idr = null, proof = null } = {}) {
  const userId = String(user_id || "").trim();
  const requestId = normalizeRequestId(request_id);
  const nextAction = String(action || "").trim().toUpperCase();
  if (!userId || !requestId || !new Set(["APPROVE", "REJECT", "CANCEL", "PAID"]).has(nextAction)) throw Object.assign(new Error("Tindakan payout tidak valid."), { code: "REWARD_PAYOUT_INVALID_ARGUMENT" });
  const now = new Date().toISOString();
  const result = await mutatePayoutAccount(env, userId, account => {
    const index = account.requests.findIndex(item => item.request_id === requestId);
    if (index < 0) throw Object.assign(new Error("Permintaan pencairan tidak ditemukan."), { code: "REWARD_PAYOUT_NOT_FOUND" });
    const current = account.requests[index];
    let updated;
    if (nextAction === "APPROVE") {
      if (current.status === "APPROVED") return { no_write: true, result: { changed: false, idempotent: true, request: publicPayoutRequest(current, { administrator: true }) } };
      if (current.status !== "PENDING_REVIEW") throw Object.assign(new Error("Hanya payout Pending yang dapat disetujui."), { code: "REWARD_PAYOUT_INVALID_TRANSITION" });
      updated = { ...current, status: "APPROVED", reviewed_at: now, actor_user_id: String(actor_user_id || "") };
    } else if (nextAction === "REJECT") {
      if (!REWARD_PAYOUT_ACTIVE_STATUSES.has(current.status)) throw Object.assign(new Error("Payout final tidak dapat ditolak ulang."), { code: "REWARD_PAYOUT_INVALID_TRANSITION" });
      const cleanReason = cleanText(reason, 300);
      if (!cleanReason) throw Object.assign(new Error("Alasan penolakan wajib diisi."), { code: "REWARD_PAYOUT_REASON_REQUIRED" });
      updated = { ...current, status: "REJECTED", rejected_at: now, actor_user_id: String(actor_user_id || ""), reason: cleanReason };
    } else if (nextAction === "CANCEL") {
      if (!REWARD_PAYOUT_ACTIVE_STATUSES.has(current.status)) throw Object.assign(new Error("Payout final tidak dapat dibatalkan."), { code: "REWARD_PAYOUT_INVALID_TRANSITION" });
      updated = { ...current, status: "CANCELLED", cancelled_at: now, cancel_actor: "ADMINISTRATOR", actor_user_id: String(actor_user_id || ""), reason: cleanText(reason, 300) || "Dibatalkan Administrator." };
    } else {
      if (current.status === "PAID") return { no_write: true, result: { changed: false, idempotent: true, request: publicPayoutRequest(current, { administrator: true }) } };
      if (current.status !== "APPROVED") throw Object.assign(new Error("Payout harus disetujui sebelum ditandai dibayar."), { code: "REWARD_PAYOUT_INVALID_TRANSITION" });
      const actual = normalizePayoutAmount(actual_paid_idr);
      if (!actual || actual !== current.amount_idr) throw Object.assign(new Error("Nominal aktual harus sama dengan nominal permintaan karena tidak ada biaya admin."), { code: "REWARD_PAYOUT_ACTUAL_AMOUNT_MISMATCH" });
      const reference = cleanText(transaction_reference, 120);
      if (!reference || !proof?.proof_key) throw Object.assign(new Error("Referensi transaksi dan bukti pencairan wajib diisi."), { code: "REWARD_PAYOUT_PROOF_REQUIRED" });
      updated = { ...current, status: "PAID", actual_paid_idr: actual, paid_at: now, actor_user_id: String(actor_user_id || ""), transaction_reference: reference, proof_key: proof.proof_key, proof_content_type: proof.proof_content_type, proof_size: proof.proof_size, proof_uploaded_at: now, proof_delete_after: new Date(Date.parse(now) + REWARD_PAYOUT_PROOF_RETENTION_MS).toISOString(), proof_deleted_at: null };
    }
    account.requests[index] = cleanPayoutRequest(updated);
    return { account, result: next => ({ changed: true, idempotent: false, request: publicPayoutRequest(next.requests[index], { administrator: true }), summary: payoutTotals(next) }) };
  });
  await putJson(env, payoutAuditKey(nextAction.toLowerCase()), {
    schema_version: "acms.reward-payout-action-audit.v1",
    changed_at: now,
    actor_user_id: actor_user_id ? String(actor_user_id) : null,
    user_id: userId,
    request_id: requestId,
    action: nextAction,
    status: result.request?.status || null,
    amount_idr: result.request?.amount_idr || null,
    actual_paid_idr: result.request?.actual_paid_idr || null
  }, { purpose: "system-maintainer-audit", record_type: "reward_payout_action_audit" });
  return result;
}

async function listRewardPayoutsForAdministrator(env, { maxAccounts = 5000 } = {}) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("Payout storage tidak tersedia."), { code: "REWARD_PAYOUT_STORE_UNAVAILABLE" });
  const requests = [];
  let cursor;
  let scanned = 0;
  do {
    const page = await env.ACMS_USER_ASSETS.list({ prefix: "__referral/payout-account/", limit: Math.min(1000, Math.max(1, maxAccounts - scanned)), ...(cursor ? { cursor } : {}) });
    for (const item of page.objects || []) {
      if (scanned >= maxAccounts) break;
      scanned += 1;
      try {
        const object = await env.ACMS_USER_ASSETS.get(item.key);
        if (!object) continue;
        const userId = item.key.slice("__referral/payout-account/".length).replace(/\.json$/, "");
        const account = cleanPayoutAccount(JSON.parse(await object.text()), userId);
        for (const request of account.requests) requests.push({ user_id: userId, ...publicPayoutRequest(request, { administrator: true }) });
      } catch (_) {}
    }
    cursor = page.truncated && scanned < maxAccounts ? page.cursor : undefined;
  } while (cursor);
  requests.sort((a, b) => String(b.requested_at || "").localeCompare(String(a.requested_at || "")));
  return { requests, scanned_accounts: scanned, truncated: Boolean(cursor) };
}

async function listRewardConversionsForAdministrator(env, { maxAccounts = 5000 } = {}) {
  if (!env.ACMS_USER_ASSETS) throw Object.assign(new Error("Payout storage tidak tersedia."), { code: "REWARD_PAYOUT_STORE_UNAVAILABLE" });
  const conversions = [];
  let cursor;
  let scanned = 0;
  do {
    const page = await env.ACMS_USER_ASSETS.list({ prefix: "__referral/payout-account/", limit: Math.min(1000, Math.max(1, maxAccounts - scanned)), ...(cursor ? { cursor } : {}) });
    for (const item of page.objects || []) {
      if (scanned >= maxAccounts) break;
      scanned += 1;
      try {
        const object = await env.ACMS_USER_ASSETS.get(item.key);
        if (!object) continue;
        const userId = item.key.slice("__referral/payout-account/".length).replace(/\.json$/, "");
        const account = cleanPayoutAccount(JSON.parse(await object.text()), userId);
        for (const conversion of account.conversions) conversions.push({ user_id: userId, ...publicRewardConversion(conversion, { administrator: true }) });
      } catch (_) {}
    }
    cursor = page.truncated && scanned < maxAccounts ? page.cursor : undefined;
  } while (cursor);
  conversions.sort((a, b) => String(b.requested_at || "").localeCompare(String(a.requested_at || "")));
  return { conversions, scanned_accounts: scanned, truncated: Boolean(cursor) };
}

function payoutProofExt(type) { return type === "image/jpeg" ? "jpg" : type === "image/png" ? "png" : "webp"; }

function validPayoutProofMagic(bytes, type) {
  const b = new Uint8Array(bytes.slice(0, 16));
  if (type === "image/jpeg") return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => b[index] === value);
  if (type === "image/webp") return b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  return false;
}

async function rewardPayoutProofRecord(env, userId, requestId) {
  const stored = await readJson(env, payoutAccountKey(userId));
  const account = cleanPayoutAccount(stored, userId);
  const request = account.requests.find(item => item.request_id === normalizeRequestId(requestId));
  return request?.proof_key && !request.proof_deleted_at ? request : null;
}

async function deleteRewardPayoutProof(env, userId, requestId, { actorUserId = null, method = "FOUNDER_MANUAL_DELETE", nowIso = new Date().toISOString(), allowBeforeRetention = true } = {}) {
  const id = normalizeRequestId(requestId);
  const existing = await rewardPayoutProofRecord(env, userId, id);
  if (!existing) return { deleted: false, idempotent: true };
  if (!allowBeforeRetention && (!existing.proof_delete_after || Date.parse(nowIso) < Date.parse(existing.proof_delete_after))) throw Object.assign(new Error("Bukti payout belum mencapai retensi 30 hari."), { code: "REWARD_PAYOUT_RETENTION_NOT_DUE" });
  const result = await mutatePayoutAccount(env, userId, account => {
    const index = account.requests.findIndex(item => item.request_id === id);
    if (index < 0 || !account.requests[index].proof_key || account.requests[index].proof_deleted_at) return { no_write: true, result: { deleted: false, idempotent: true } };
    account.requests[index] = cleanPayoutRequest({ ...account.requests[index], proof_key: null, proof_content_type: null, proof_size: null, proof_deleted_at: nowIso });
    return { account, result: { deleted: true, idempotent: false } };
  });
  if (result.deleted) await env.ACMS_USER_ASSETS.delete(existing.proof_key);
  await putJson(env, payoutAuditKey("proof-delete"), { schema_version: "acms.reward-payout-proof-retention-audit.v1", changed_at: nowIso, actor_user_id: actorUserId ? String(actorUserId) : null, method, user_id: String(userId), request_id: id, retention_days: REWARD_PAYOUT_PROOF_RETENTION_DAYS }, { purpose: "system-maintainer-audit", record_type: "reward_payout_proof_retention_audit" });
  return result;
}

async function cleanupRewardPayoutProofs(env, { actorUserId = null, nowMs = Date.now(), maxAccounts = 5000 } = {}) {
  const listed = await listRewardPayoutsForAdministrator(env, { maxAccounts });
  let eligible = 0;
  let deleted = 0;
  let failed = 0;
  for (const request of listed.requests) {
    if (!request.proof_available || !request.proof_delete_after || nowMs < Date.parse(request.proof_delete_after)) continue;
    eligible += 1;
    try { const result = await deleteRewardPayoutProof(env, request.user_id, request.request_id, { actorUserId, method: "RETENTION_30D", nowIso: new Date(nowMs).toISOString(), allowBeforeRetention: false }); if (result.deleted) deleted += 1; }
    catch (_) { failed += 1; }
  }
  return { retention_days: REWARD_PAYOUT_PROOF_RETENTION_DAYS, scanned_accounts: listed.scanned_accounts, scanned_requests: listed.requests.length, eligible, deleted, failed, truncated: listed.truncated };
}

export {
  REWARD_PAYOUT_WORK_PACKAGE,
  REWARD_PAYOUT_POLICY_VERSION,
  REWARD_PAYOUT_PROOF_RETENTION_DAYS,
  REWARD_PAYOUT_PROOF_MAX_BYTES,
  REWARD_PAYOUT_PROOF_TYPES,
  normalizePayoutAmount,
  normalizeConversionDays,
  normalizePayoutMethod,
  normalizePayoutProviderName,
  normalizeRequestId,
  defaultRewardPayoutPolicy,
  cleanRewardPayoutPolicy,
  readRewardPayoutPolicy,
  writeRewardPayoutPolicy,
  rewardPayoutSummary,
  requestRewardPayout,
  cancelRewardPayoutByUser,
  requestRewardConversion,
  cancelRewardConversionByUser,
  adminReviewRewardConversion,
  completeRewardConversion,
  adminTransitionRewardPayout,
  listRewardPayoutsForAdministrator,
  listRewardConversionsForAdministrator,
  payoutProofKey,
  payoutProofExt,
  validPayoutProofMagic,
  rewardPayoutProofRecord,
  deleteRewardPayoutProof,
  cleanupRewardPayoutProofs
};
