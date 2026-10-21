import { recoveryEligible,readRecoveryKey,recoveryStatus,issueRecoveryKey,acknowledgeRecoveryKey,claimRecoveryKey,completeRecoveryKey,releaseRejectedRecoveryKey } from "./recovery-key.js";
import { normalizeReferralCode, prepareRegistrationReferral, captureRegistrationReferral } from "./referral.js";
import { neon } from "@neondatabase/serverless";

const RECOVERY_PATH = "/api/auth/recover-password";
const CREDENTIAL_CHANGE_PATH = "/api/auth/change-credentials";
const SELF_REGISTER_PATH = "/api/auth/register-self";
const RECOVERY_DB_ROLE = "acms_recovery_bridge_login";
const RECOVERY_LIMIT = Object.freeze({ attempts: 5, windowMs: 15 * 60 * 1000 });
const CREDENTIAL_CHANGE_LIMIT = Object.freeze({ attempts: 6, windowMs: 15 * 60 * 1000 });
const REGISTER_LIMIT = Object.freeze({ attempts: 5, windowMs: 15 * 60 * 1000 });
const REGISTER_IP_LIMIT = Object.freeze({ attempts: 20, windowMs: 15 * 60 * 1000 });
const IP_LIMIT = Object.freeze({ attempts: 30, windowMs: 15 * 60 * 1000 });
const MAX_BODY_BYTES = 16 * 1024;
const MAX_ADMIN_USER_PAGES = 100;
const ADMIN_USERS_PER_PAGE = 1000;
const AUTH_UPSTREAM_TIMEOUT_MS = 12_000;
const AUTH_UPSTREAM_RETRY_DELAY_MS = 400;
const RATE_STATE = new Map();

function jsonResponse(status, payload, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...extraHeaders
  });
  return new Response(JSON.stringify(payload), { status, headers });
}

function genericRecoveryFailure(status = 400, code = "RECOVERY_NOT_VERIFIED") {
  return jsonResponse(status, {
    ok: false,
    code,
    message: "Pemulihan sandi belum dapat diverifikasi. Periksa email, Recovery Key, dan sandi baru lalu coba lagi."
  });
}

async function genericRecoveryFailureAfter(startedAt, status = 400, code = "RECOVERY_NOT_VERIFIED", minimumMs = 220) {
  const elapsed = Math.max(0, Date.now() - Number(startedAt || 0));
  const remaining = Math.max(0, minimumMs - elapsed);
  if (remaining) await new Promise((resolve) => setTimeout(resolve, remaining));
  return genericRecoveryFailure(status, code);
}

function clientIp(request) {
  return String(
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For") ||
    "unknown"
  ).split(",")[0].trim().slice(0, 128) || "unknown";
}

function consumeRateLimit(key, policy, now = Date.now()) {
  const current = RATE_STATE.get(key);
  if (!current || current.resetAt <= now) {
    RATE_STATE.set(key, { count: 1, resetAt: now + policy.windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  current.count += 1;
  RATE_STATE.set(key, current);
  if (current.count <= policy.attempts) return { allowed: true, retryAfter: 0 };
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
}

function resetRateLimit(key) {
  RATE_STATE.delete(key);
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value || "")));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function sameOriginRequest(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  try { return new URL(request.url).origin === origin; }
  catch (_) { return false; }
}

function isJsonRequest(request) {
  return String(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json");
}

async function readJsonBody(request) {
  const rawLength = Number(request.headers.get("Content-Length") || 0);
  if (Number.isFinite(rawLength) && rawLength > MAX_BODY_BYTES) throw Object.assign(new Error("Request too large"), { status: 413 });
  const reader=request.body?.getReader();let length=0,raw="";const decoder=new TextDecoder();
  if(reader)try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BODY_BYTES){await reader.cancel();throw Object.assign(new Error("Request too large"),{status:413});}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
  try { return raw ? JSON.parse(raw) : {}; }
  catch (_) { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase().slice(0, 320);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeRecoveryKey(value) {
  const clean = String(value || "").replace(/[^0-9a-f]/gi, "").toLowerCase();
  if (clean.length !== 64) throw new Error("Recovery key invalid");
  return clean;
}

function hexToBytes(value) {
  const clean = normalizeRecoveryKey(value);
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function base64ToBytes(value) {
  const raw = String(value || "").replace(/\s+/g, "");
  const binary = atob(raw);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

async function verifyRecoveryKeyProof(recoveryText, record, userId) {
  let recoveryRaw = null;
  let dekRaw = null;
  try {
    recoveryRaw = hexToBytes(recoveryText);
    const recoveryKey = await crypto.subtle.importKey("raw", recoveryRaw, { name: "AES-GCM" }, false, ["decrypt"]);
    dekRaw = new Uint8Array(await crypto.subtle.decrypt({
      name: "AES-GCM",
      iv: base64ToBytes(record.recovery_wrap_iv),
      additionalData: new TextEncoder().encode(`ACMS|WRAP-RECOVERY|v1|${userId}`),
      tagLength: 128
    }, recoveryKey, base64ToBytes(record.wrapped_dek_recovery)));
    const dataKey = await crypto.subtle.importKey("raw", dekRaw, { name: "AES-GCM" }, false, ["decrypt"]);
    const verification = await crypto.subtle.decrypt({
      name: "AES-GCM",
      iv: base64ToBytes(record.verification_iv),
      additionalData: new TextEncoder().encode(`ACMS|VAULT-VERIFY|v1|${userId}`),
      tagLength: 128
    }, dataKey, base64ToBytes(record.verification_ciphertext));
    return new TextDecoder().decode(verification) === `ACMS-VAULT-OK:${userId}`;
  } catch (_) {
    return false;
  } finally {
    try { recoveryRaw?.fill(0); } catch (_) {}
    try { dekRaw?.fill(0); } catch (_) {}
  }
}

function cleanSupabaseUrl(value) {
  const raw = String(value || "").trim().replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(raw) ? raw : "";
}

function getSupabaseConfig(env, {requireAdmin=true}={}) {
  const supabaseUrl = cleanSupabaseUrl(env?.ACMS_SUPABASE_URL);
  const adminKey = String(env?.ACMS_SUPABASE_SECRET_KEY || env?.ACMS_SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const publishableKey = String(env?.ACMS_SUPABASE_PUBLISHABLE_KEY || "").trim();
  if (!supabaseUrl || (requireAdmin ? !adminKey : !publishableKey)) throw Object.assign(new Error("Supabase recovery bridge not configured"), { status: 503 });
  return Object.freeze({ supabaseUrl, adminKey, publishableKey });
}

function validateRecoveryDatabaseUrl(value) {
  const raw = String(value || "").trim();
  let parsed;
  try { parsed = new URL(raw); }
  catch (_) { throw Object.assign(new Error("Neon recovery database URL invalid"), { status: 503 }); }
  if (!new Set(["postgres:", "postgresql:"]).has(parsed.protocol)) throw Object.assign(new Error("Neon recovery database protocol invalid"), { status: 503 });
  const username = decodeURIComponent(parsed.username || "");
  if (username !== RECOVERY_DB_ROLE) throw Object.assign(new Error("Neon recovery role is not least-privileged"), { status: 503 });
  const hostname = String(parsed.hostname || "").toLowerCase();
  if (!hostname.endsWith(".neon.tech")) throw Object.assign(new Error("Neon recovery host invalid"), { status: 503 });
  if (!parsed.pathname || parsed.pathname === "/") throw Object.assign(new Error("Neon recovery database missing"), { status: 503 });
  return raw;
}

function getNeonRecoveryConfig(env) {
  return Object.freeze({ databaseUrl: validateRecoveryDatabaseUrl(env?.ACMS_NEON_RECOVERY_DATABASE_URL) });
}

function sanitizedSupabaseError(data, status = 0) {
  const rawCode = String(data?.error_code || data?.code || "").trim().toLowerCase();
  const rawMessage = String(data?.msg || data?.message || data?.error_description || data?.error || "").trim().toLowerCase();
  const knownCodes = new Set([
    "email_exists", "user_already_exists", "weak_password", "over_request_rate_limit",
    "request_timeout", "unexpected_failure", "invalid_credentials", "email_not_confirmed"
  ]);
  const code = knownCodes.has(rawCode) ? rawCode
    : /weak|password.*(?:short|strength|character|policy)/.test(rawMessage) ? "weak_password"
      : /already.*(?:registered|exists)|email.*exists|duplicate/.test(rawMessage) ? "user_already_exists"
        : Number(status) === 429 ? "over_request_rate_limit" : "";
  return Object.freeze({ code, category: code || (Number(status) >= 500 ? "unexpected_failure" : "upstream_rejected") });
}

async function parseResponse(response) {
  let data = null;
  const type = String(response.headers.get("Content-Type") || "").toLowerCase();
  try { data = type.includes("json") ? await response.json() : await response.text(); }
  catch (_) { data = null; }
  if (!response.ok) {
    const safe = sanitizedSupabaseError(data && typeof data === "object" ? data : null, response.status);
    const retryAfter = Math.max(0, Number(response.headers.get("Retry-After") || 0) || 0);
    throw Object.assign(new Error("Upstream Auth request failed"), {
      status: response.status,
      code: safe.code || "AUTH_UPSTREAM_REJECTED",
      upstreamCategory: safe.category,
      retryAfter
    });
  }
  return data;
}

function isTransientAuthUpstreamError(error) {
  const status = Number(error?.status || 0);
  const code = String(error?.code || "").toLowerCase();
  return !status || [408, 429, 500, 502, 503, 504].includes(status)
    || ["auth_upstream_timeout", "request_timeout", "over_request_rate_limit", "unexpected_failure"].includes(code);
}

async function fetchAuthUpstream(url, options = {}, { timeoutMs = AUTH_UPSTREAM_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw Object.assign(new Error("Auth upstream request timed out"), { status: 0, code: "AUTH_UPSTREAM_TIMEOUT" });
    }
    throw Object.assign(new Error("Auth upstream network failure"), { status: 0, code: "AUTH_UPSTREAM_NETWORK", cause: error });
  } finally {
    clearTimeout(timer);
  }
}

async function authJsonRequest(url, options = {}, { retries = 0 } = {}) {
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try { return await parseResponse(await fetchAuthUpstream(url, options)); }
    catch (error) {
      lastError = error;
      if (attempt >= retries || !isTransientAuthUpstreamError(error) || Number(error?.status || 0) === 429) throw error;
      await new Promise((resolve) => setTimeout(resolve, AUTH_UPSTREAM_RETRY_DELAY_MS * (attempt + 1)));
    }
  }
  throw lastError;
}

function adminHeaders(config, extra = {}) {
  const headers = { apikey: config.adminKey, ...extra };
  // sb_secret_* is opaque and must not be sent as a Bearer token.
  // Legacy service_role is JWT-based and remains supported server-side only.
  if (!String(config.adminKey || "").startsWith("sb_secret_")) headers.Authorization = `Bearer ${config.adminKey}`;
  return headers;
}

async function supabaseAdminJson(config, path, { method = "GET", headers = {}, body } = {}) {
  return authJsonRequest(`${config.supabaseUrl}${path}`, {
    method,
    headers: adminHeaders(config, {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers
    }),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

async function lookupUserIdByEmail(config, email) {
  const wanted = normalizeEmail(email);
  let found = null;
  for (let page = 1; page <= MAX_ADMIN_USER_PAGES; page += 1) {
    const data = await supabaseAdminJson(config, `/auth/v1/admin/users?page=${page}&per_page=${ADMIN_USERS_PER_PAGE}`);
    const users = Array.isArray(data?.users) ? data.users : [];
    for (const user of users) {
      if (normalizeEmail(user?.email) !== wanted) continue;
      const id = String(user?.id || "").trim();
      if (!id || found) return null;
      found = id;
    }
    if (users.length < ADMIN_USERS_PER_PAGE) break;
  }
  return found;
}

async function fetchVaultRecoveryRecord(config, userId) {
  const sql = neon(config.databaseUrl, { arrayMode: false, fullResults: false });
  const rows = await sql.query(
    "select * from public.acms_recovery_get_vault_record($1::uuid)",
    [userId]
  );
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  const record = rows[0] || null;
  return record && String(record.user_id || "") === String(userId) ? record : null;
}

async function updatePasswordAsAdmin(config, userId, password) {
  return supabaseAdminJson(config, `/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    body: { password }
  });
}

async function updateCredentialsAsAdmin(config, userId, { email, password, emailChanged = false } = {}) {
  const body = { password };
  if (emailChanged) {
    body.email = email;
    body.email_confirm = true;
  }
  return supabaseAdminJson(config, `/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    body
  });
}

async function signInWithPassword(config, email, password) {
  const apiKey = config.publishableKey || config.adminKey;
  return authJsonRequest(`${config.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email, password })
  }, { retries: 1 });
}

async function revokeAllSessionsAfterRecovery(config, email, password) {
  try {
    const session = await signInWithPassword(config, email, password);
    const accessToken = String(session?.access_token || "");
    if (!accessToken) return false;
    const response = await fetch(`${config.supabaseUrl}/auth/v1/logout?scope=global`, {
      method: "POST",
      headers: {
        apikey: config.publishableKey || config.adminKey,
        Authorization: `Bearer ${accessToken}`
      }
    });
    return response.ok;
  } catch (_) {
    return false;
  }
}

async function handleRecovery(request, env, policy) {
  const ip = clientIp(request);
  const globalLimit = consumeRateLimit(`recovery:ip:${ip}`, IP_LIMIT);
  if (!globalLimit.allowed) return genericRecoveryFailure(429, "RATE_LIMITED");
  if (!sameOriginRequest(request) || !isJsonRequest(request)) return genericRecoveryFailure(403, "REQUEST_REJECTED");

  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return genericRecoveryFailure(error?.status || 400, "INVALID_REQUEST"); }

  const email = normalizeEmail(body?.email);
  const recoveryKey = String(body?.recovery_key || body?.recoveryKey || "");
  const newPassword = String(body?.new_password || body?.newPassword || "");
  const confirmation = String(body?.confirmation || body?.confirm_password || body?.confirmPassword || "");
  const emailHash = await sha256Hex(email || "invalid");
  const rateKey = `recovery:${ip}:${emailHash.slice(0, 24)}`;
  const scopedLimit = consumeRateLimit(rateKey, RECOVERY_LIMIT);
  if (!scopedLimit.allowed) return genericRecoveryFailure(429, "RATE_LIMITED");

  if (!validEmail(email) || newPassword.length < 8 || newPassword.length > 128 || newPassword !== confirmation) {
    return genericRecoveryFailure(400, "RECOVERY_NOT_VERIFIED");
  }
  try { normalizeRecoveryKey(recoveryKey); }
  catch (_) { return genericRecoveryFailure(400, "RECOVERY_NOT_VERIFIED"); }

  let supabaseConfig;
  let neonConfig;
  try {
    supabaseConfig = getSupabaseConfig(env);

  } catch (_) {
    return genericRecoveryFailure(503, "RECOVERY_SERVICE_UNAVAILABLE");
  }

  const verificationStartedAt = Date.now();
  try {
    await durableRecoveryRate(env,`proof-ip:${ip}`,30);
    await durableRecoveryRate(env,`proof:${emailHash}`,5);
    const userId = await lookupUserIdByEmail(supabaseConfig, email);
    if (!userId) return genericRecoveryFailureAfter(verificationStartedAt, 400, "RECOVERY_NOT_VERIFIED");
    const user = await supabaseAdminJson(supabaseConfig, `/auth/v1/admin/users/${userId}`);
    if(!await recoveryAccountAllowed(env,user,policy))return genericRecoveryFailureAfter(verificationStartedAt,400,"RECOVERY_NOT_VERIFIED");
    const current = await readRecoveryKey(env,userId);
    let claim=null;
    if(current.record){claim=await claimRecoveryKey(env,userId,recoveryKey);}
    else {
      if(recoveryEligible(user))return genericRecoveryFailureAfter(verificationStartedAt,400,"RECOVERY_NOT_VERIFIED");
      neonConfig=getNeonRecoveryConfig(env);
      const vault=await fetchVaultRecoveryRecord(neonConfig,userId);
      if(!vault||!(await verifyRecoveryKeyProof(recoveryKey,vault,userId)))return genericRecoveryFailureAfter(verificationStartedAt,400,"RECOVERY_NOT_VERIFIED");
    }
    try{await updatePasswordAsAdmin(supabaseConfig, userId, newPassword);}catch(error){
      if(claim&&[400,401,403,422,429].includes(error.status))await releaseRejectedRecoveryKey(env,userId,claim);
      throw error;
    }
    if(claim)await completeRecoveryKey(env,userId,claim);
    const sessionsRevoked = await revokeAllSessionsAfterRecovery(supabaseConfig, email, newPassword);
    resetRateLimit(rateKey);
    return jsonResponse(200, {
      ok: true,
      password_changed: true,
      sessions_revoked: sessionsRevoked,
      message: "Sandi berhasil dipulihkan. Silakan masuk kembali menggunakan sandi baru."
    });
  } catch (error) {
    const status = Number(error?.status || 0);
    if(error?.code==="RECOVERY_NOT_VERIFIED"||error?.code==="RECOVERY_REVISION_CHANGED")return genericRecoveryFailureAfter(verificationStartedAt,400,"RECOVERY_NOT_VERIFIED");
    if (status === 422) return genericRecoveryFailure(422, "PASSWORD_REJECTED");
    return genericRecoveryFailure(status === 429 ? 429 : 503, status === 429 ? "RATE_LIMITED" : "RECOVERY_SERVICE_UNAVAILABLE");
  }
}


async function handleCredentialChange(request, env) {
  const ip = clientIp(request);
  const globalLimit = consumeRateLimit(`credential-change:ip:${ip}`, IP_LIMIT);
  if (!globalLimit.allowed) return jsonResponse(429, { ok:false, code:"RATE_LIMITED", message:"Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi." });
  if (!sameOriginRequest(request) || !isJsonRequest(request)) return jsonResponse(403, { ok:false, code:"REQUEST_REJECTED", message:"Permintaan perubahan akun ditolak." });

  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return jsonResponse(error?.status || 400, { ok:false, code:"INVALID_REQUEST", message:"Data perubahan akun tidak valid." }); }

  const email = normalizeEmail(body?.email || body?.old_email);
  const currentPassword = String(body?.current_password || body?.old_password || "");
  const requestedEmail = normalizeEmail(body?.new_email || "");
  const nextEmail = requestedEmail || email;
  const newPassword = String(body?.new_password || "");
  const confirmation = String(body?.confirmation || body?.confirm_password || "");

  const emailHash = await sha256Hex(email || "invalid");
  const rateKey = `credential-change:${ip}:${emailHash.slice(0,24)}`;
  const scopedLimit = consumeRateLimit(rateKey, CREDENTIAL_CHANGE_LIMIT);
  if (!scopedLimit.allowed) return jsonResponse(429, { ok:false, code:"RATE_LIMITED", message:"Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.", retry_after:scopedLimit.retryAfter }, { "Retry-After": String(scopedLimit.retryAfter) });

  if (!validEmail(email) || !validEmail(nextEmail) || currentPassword.length < 1 || newPassword.length < 8 || newPassword.length > 128 || newPassword !== confirmation) {
    return jsonResponse(400, { ok:false, code:"CREDENTIAL_CHANGE_INVALID", message:"Periksa email lama, sandi lama, email baru bila diisi, serta sandi baru minimal 8 karakter." });
  }

  let config;
  try { config = getSupabaseConfig(env); }
  catch (_) { return jsonResponse(503, { ok:false, code:"AUTH_SERVICE_UNAVAILABLE", message:"Layanan perubahan akun belum siap." }); }

  try {
    const session = await signInWithPassword(config, email, currentPassword);
    const userId = String(session?.user?.id || "").trim();
    const verifiedEmail = normalizeEmail(session?.user?.email || "");
    if (!userId || verifiedEmail !== email) {
      return jsonResponse(400, { ok:false, code:"CURRENT_CREDENTIALS_NOT_VERIFIED", message:"Email lama atau kata sandi lama tidak dapat diverifikasi." });
    }

    const emailChanged = nextEmail !== email;
    await updateCredentialsAsAdmin(config, userId, { email: nextEmail, password: newPassword, emailChanged });
    const sessionsRevoked = await revokeAllSessionsAfterRecovery(config, nextEmail, newPassword);
    resetRateLimit(rateKey);
    return jsonResponse(200, {
      ok:true,
      credentials_changed:true,
      email_changed:emailChanged,
      email:nextEmail,
      sessions_revoked:sessionsRevoked,
      message:emailChanged
        ? "Email dan kata sandi berhasil diubah. Silakan masuk kembali menggunakan email dan sandi baru."
        : "Kata sandi berhasil diubah. Silakan masuk kembali menggunakan sandi baru."
    });
  } catch (error) {
    const status = Number(error?.status || 0), code = String(error?.code || "").toLowerCase();
    if (code === "invalid_credentials") return jsonResponse(400, { ok:false, code:"CURRENT_CREDENTIALS_NOT_VERIFIED", message:"Email lama atau kata sandi lama tidak dapat diverifikasi." });
    if (code === "weak_password" || status === 422) return jsonResponse(422, { ok:false, code:"CREDENTIAL_CHANGE_REJECTED", message:"Email baru sudah digunakan atau sandi baru belum memenuhi kebijakan keamanan." });
    if (status === 429 || code === "over_request_rate_limit") return jsonResponse(429, { ok:false, code:"RATE_LIMITED", message:"Layanan Auth membatasi percobaan. Tunggu sebentar lalu coba lagi." });
    return jsonResponse(503, { ok:false, code:"CREDENTIAL_CHANGE_UNAVAILABLE", message:"Perubahan akun belum dapat diproses. Kredensial lama tetap berlaku." });
  }
}

async function getUserWithAccessToken(config, accessToken) {
  return authJsonRequest(`${config.supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: config.publishableKey || config.adminKey,
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json"
    }
  }, { retries: 1 });
}

async function createConfirmedSelfRegisteredUser(config, email, password, { referralCode = "" } = {}) {
  const appMetadata = { recovery_key_onboarding: "055", ...(referralCode ? { registration_referral_code: String(referralCode).slice(0, 32) } : {}) };
  return supabaseAdminJson(config, "/auth/v1/admin/users", {
    method: "POST",
    body: {
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: "Pengguna",
        registration_source: "hcms-self-service-access-sub-001a"
      },
      ...(appMetadata ? { app_metadata: appMetadata } : {})
    }
  });
}

function publicRegistrationSession(session, user = session?.user || null) {
  if (!session?.access_token || !session?.refresh_token || !user?.id) return null;
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_in: session.expires_in,
    expires_at: session.expires_at,
    token_type: session.token_type,
    user
  };
}

async function establishRegistrationSession(config, email, password, { expectedUserId = "" } = {}) {
  const session = await signInWithPassword(config, email, password);
  const provisionalUser = session?.user || null;
  const provisional = publicRegistrationSession(session, provisionalUser);
  if (!provisional) throw Object.assign(new Error("Registration session incomplete"), { code: "REGISTRATION_SESSION_INCOMPLETE", status: 503 });
  const expected = String(expectedUserId || "").trim();
  if (expected && String(provisionalUser?.id || "") !== expected) {
    throw Object.assign(new Error("Registration identity mismatch"), { code: "REGISTRATION_IDENTITY_MISMATCH", status: 409 });
  }
  try {
    const verifiedUser = await getUserWithAccessToken(config, session.access_token);
    if (!verifiedUser?.id || String(verifiedUser.id) !== String(provisionalUser.id)
      || (expected && String(verifiedUser.id) !== expected)) {
      throw Object.assign(new Error("Registration identity mismatch"), { code: "REGISTRATION_IDENTITY_MISMATCH", status: 409 });
    }
    if (!verifiedUser.email_confirmed_at && !verifiedUser.confirmed_at) {
      throw Object.assign(new Error("Registration email is not confirmed"), { code: "REGISTRATION_EMAIL_NOT_CONFIRMED", status: 409 });
    }
    return Object.freeze({ ready: true, user: verifiedUser, session: publicRegistrationSession(session, verifiedUser) });
  } catch (error) {
    if (!isTransientAuthUpstreamError(error)) throw error;
    return Object.freeze({ ready: false, user: provisionalUser, session: provisional, error });
  }
}

function registrationRetryHeaders(retryAfter = 0) {
  const seconds = Math.max(0, Math.ceil(Number(retryAfter) || 0));
  return seconds ? { "Retry-After": String(seconds) } : {};
}

function pendingRegistrationResponse({ code, message, accountCreated = true, session = null, referralCode = "", retryAfter = 0, createOutcome = "CREATED" } = {}) {
  return jsonResponse(202, {
    ok: true,
    registered: Boolean(accountCreated),
    account_created: accountCreated,
    create_outcome: createOutcome,
    session_ready: false,
    recovery_pending: true,
    code,
    message,
    referral: { status: referralCode ? "PENDING_RETRY" : "NOT_REQUESTED", captured: false, code: referralCode || null },
    ...(session ? { session: { ...session, verified: false } } : {})
  }, registrationRetryHeaders(retryAfter));
}

async function captureRegistrationReferralSafely(env, user, referralCode, preflightState) {
  if (!referralCode) return Object.freeze({ status: "NOT_REQUESTED", captured: false, code: null, signup_bonus: null });
  try {
    const capture = await captureRegistrationReferral(env, user, referralCode);
    return Object.freeze({
      status: capture?.captured ? "CAPTURED" : "PENDING_RETRY",
      captured: Boolean(capture?.captured),
      code: referralCode,
      signup_bonus: capture?.signup_bonus?.event ? {
        granted: Boolean(capture.signup_bonus.granted),
        days: Number(capture.signup_bonus.event.signup_bonus_days || 0),
        valid_from: capture.signup_bonus.event.target_valid_from || null,
        valid_until: capture.signup_bonus.event.target_valid_until || null
      } : null
    });
  } catch (error) {
    const code = String(error?.code || "");
    if (["REFERRAL_CODE_INVALID", "REFERRAL_CODE_NOT_FOUND", "REFERRAL_SELF_NOT_ALLOWED", "REFERRAL_ALREADY_CAPTURED"].includes(code)) {
      return Object.freeze({ status: "INVALID", captured: false, code: referralCode, error_code: code, signup_bonus: null });
    }
    return Object.freeze({ status: "PENDING_RETRY", captured: false, code: referralCode, error_code: code || "REFERRAL_CAPTURE_UNAVAILABLE", preflight_state: preflightState, signup_bonus: null });
  }
}

async function handleSelfRegistration(request, env) {
  const ip = clientIp(request);
  const ipLimit = consumeRateLimit(`register:ip:${ip}`, REGISTER_IP_LIMIT);
  if (!ipLimit.allowed) return jsonResponse(429, { ok:false, code:"RATE_LIMITED", message:"Terlalu banyak percobaan pendaftaran. Coba kembali setelah waktu tunggu berakhir.", retry_after:ipLimit.retryAfter }, { "Retry-After": String(ipLimit.retryAfter) });
  if (!sameOriginRequest(request) || !isJsonRequest(request)) return jsonResponse(403, { ok:false, code:"REQUEST_REJECTED", message:"Permintaan pendaftaran ditolak." });

  let body;
  try { body = await readJsonBody(request); }
  catch (error) { return jsonResponse(error?.status || 400, { ok:false, code:"INVALID_REQUEST", message:"Data pendaftaran tidak valid." }); }

  const email = normalizeEmail(body?.email);
  const password = String(body?.password || "");
  const confirmation = String(body?.confirmation || body?.confirm_password || "");
  const resumeSession = body?.resume_session === true;
  const emailHash = await sha256Hex(email || "invalid");
  const rateKey = `register:${ip}:${emailHash.slice(0,24)}`;
  const scopedLimit = resumeSession ? { allowed:true, retryAfter:0 } : consumeRateLimit(rateKey, REGISTER_LIMIT);
  if (!scopedLimit.allowed) return jsonResponse(429, { ok:false, code:"RATE_LIMITED", message:"Terlalu banyak percobaan pendaftaran. Coba kembali setelah waktu tunggu berakhir.", retry_after:scopedLimit.retryAfter }, { "Retry-After": String(scopedLimit.retryAfter) });
  if (!validEmail(email) || password.length < 8 || password.length > 128 || password !== confirmation) {
    return jsonResponse(400, { ok:false, code:"REGISTRATION_INVALID", message:"Periksa email dan kata sandi. Kata sandi minimal 8 karakter." });
  }

  let config;
  try { config = getSupabaseConfig(env); }
  catch (_) { return jsonResponse(503, { ok:false, code:"AUTH_SERVICE_UNAVAILABLE", message:"Layanan pendaftaran belum siap." }); }

  const rawReferral = String(body?.referral_code || "").trim();
  const referralCode = rawReferral ? normalizeReferralCode(rawReferral) : "";
  if (rawReferral && !referralCode) return jsonResponse(400, { ok:false, code:"REFERRAL_CODE_INVALID", message:"Format kode referral tidak valid." });
  let referral = null;
  let referralPreflightState = referralCode ? "PENDING_RETRY" : "NOT_REQUESTED";
  if (referralCode && !resumeSession) {
    try { referral = await prepareRegistrationReferral(env, referralCode); referralPreflightState = "VALID"; }
    catch (error) {
      const code = String(error?.code || "");
      if (["REFERRAL_CODE_INVALID", "REFERRAL_CODE_NOT_FOUND"].includes(code)) {
        return jsonResponse(400, { ok:false, code, message:error?.message || "Kode referral tidak valid." });
      }
      // A temporary R2/referral lookup problem is not allowed to block Auth account creation.
      referralPreflightState = "PENDING_RETRY";
    }
  }

  let createdUserId = "";
  let createOutcome = resumeSession ? "RECOVERY_ONLY" : "NOT_ATTEMPTED";
  if (!resumeSession) {
    try {
      const created = await createConfirmedSelfRegisteredUser(config, email, password, { referralCode });
      createdUserId = String(created?.id || created?.user?.id || "").trim();
      if (!createdUserId) return jsonResponse(503, { ok:false, code:"REGISTRATION_NOT_READY", message:"Pendaftaran belum dapat diselesaikan." });
      createOutcome = "CREATED";
    } catch (error) {
      const status = Number(error?.status || 0), code = String(error?.code || "").toLowerCase();
      if (code === "weak_password") return jsonResponse(422, { ok:false, code:"PASSWORD_POLICY_REJECTED", message:"Kata sandi belum memenuhi kebijakan keamanan akun. Gunakan kombinasi yang lebih kuat." });
      if (status === 429 || code === "over_request_rate_limit") {
        return jsonResponse(429, { ok:false, code:"RATE_LIMITED", message:"Layanan Auth membatasi percobaan. Coba kembali setelah waktu tunggu berakhir.", retry_after:Number(error?.retryAfter||0) }, registrationRetryHeaders(error?.retryAfter));
      }
      if (["email_exists", "user_already_exists"].includes(code)) createOutcome = "EXISTING_IDENTITY_RECOVERY";
      else if (isTransientAuthUpstreamError(error)) createOutcome = "UNKNOWN_AFTER_CREATE_REQUEST";
      else if ([400, 422].includes(status)) return jsonResponse(400, { ok:false, code:"REGISTRATION_REJECTED", message:"Data pendaftaran ditolak oleh kebijakan Auth. Periksa email dan kekuatan kata sandi." });
      else return jsonResponse(503, { ok:false, code:"REGISTRATION_SERVICE_UNAVAILABLE", message:"Layanan pendaftaran sementara belum tersedia." });
    }
  }

  let established;
  try {
    established = await establishRegistrationSession(config, email, password, { expectedUserId: createdUserId });
  } catch (error) {
    const status = Number(error?.status || 0), code = String(error?.code || "").toLowerCase();
    if (code === "invalid_credentials" && createOutcome === "EXISTING_IDENTITY_RECOVERY") {
      return jsonResponse(409, { ok:false, code:"REGISTRATION_CONFLICT", message:"Pendaftaran belum dapat dilanjutkan dengan kredensial ini. Gunakan halaman Masuk atau pemulihan sandi." });
    }
    if (code === "invalid_credentials" && createOutcome === "UNKNOWN_AFTER_CREATE_REQUEST") {
      return pendingRegistrationResponse({ code:"REGISTRATION_CREATE_OUTCOME_UNKNOWN", message:"Hasil pembuatan akun belum dapat dikonfirmasi. Tunggu koneksi stabil lalu coba lagi; ACMS tidak akan membuat user kedua bila akun sudah ada.", accountCreated:null, referralCode, createOutcome });
    }
    if (["registration_identity_mismatch", "registration_email_not_confirmed"].includes(code)) {
      return jsonResponse(409, { ok:false, code:"REGISTRATION_CONFLICT", message:"Identitas sesi pendaftaran tidak dapat diverifikasi." });
    }
    resetRateLimit(rateKey);
    return pendingRegistrationResponse({
      code:"REGISTRATION_SESSION_PENDING",
      message:"Akun sudah tersedia, tetapi sesi login masih menunggu koneksi Auth. Tekan Daftar lagi untuk menyelesaikan sesi tanpa membuat akun baru.",
      accountCreated:createOutcome !== "UNKNOWN_AFTER_CREATE_REQUEST" ? true : null,
      referralCode,
      retryAfter:error?.retryAfter,
      createOutcome
    });
  }

  if (!established.ready) {
    resetRateLimit(rateKey);
    return pendingRegistrationResponse({
      code:"REGISTRATION_VERIFICATION_PENDING",
      message:"Akun sudah dibuat dan sesi sementara tersimpan. Verifikasi akan dilanjutkan saat koneksi kembali stabil.",
      accountCreated:true,
      session:established.session,
      referralCode,
      retryAfter:established.error?.retryAfter,
      createOutcome
    });
  }

  const referralResult = await captureRegistrationReferralSafely(env, established.user, referralCode, referralPreflightState);
  resetRateLimit(rateKey);
  return jsonResponse(201, {
    ok:true,
    registered:true,
    account_created:true,
    create_outcome:createOutcome,
    auto_confirmed:true,
    session_ready:true,
    referral:referralResult,
    user:{ id:established.user.id, email:established.user.email, email_confirmed_at:established.user.email_confirmed_at || established.user.confirmed_at || null, user_metadata:established.user.user_metadata || {} },
    session:{ ...established.session, verified:true }
  });
}

async function handleCredentialChangeRequest(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== CREDENTIAL_CHANGE_PATH) return null;
  if (request.method === "OPTIONS") return sameOriginRequest(request) ? new Response(null,{status:204,headers:{"Cache-Control":"no-store"}}) : jsonResponse(403,{ok:false,code:"REQUEST_REJECTED"});
  if (request.method !== "POST") return jsonResponse(405,{ok:false,code:"METHOD_NOT_ALLOWED",message:"Metode tidak diizinkan."});
  return handleCredentialChange(request, env);
}

async function handleSelfRegistrationRequest(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== SELF_REGISTER_PATH) return null;
  if (request.method === "OPTIONS") return sameOriginRequest(request) ? new Response(null,{status:204,headers:{"Cache-Control":"no-store"}}) : jsonResponse(403,{ok:false,code:"REQUEST_REJECTED"});
  if (request.method !== "POST") return jsonResponse(405,{ok:false,code:"METHOD_NOT_ALLOWED",message:"Metode tidak diizinkan."});
  return handleSelfRegistration(request, env);
}

async function handleRecoveryRequest(request, env, policy) {
  const url = new URL(request.url);
  if (url.pathname !== RECOVERY_PATH) return null;
  if (request.method === "OPTIONS") {
    if (!sameOriginRequest(request)) return genericRecoveryFailure(403, "REQUEST_REJECTED");
    return new Response(null, {
      status: 204,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
  if (request.method !== "POST") return genericRecoveryFailure(405, "METHOD_NOT_ALLOWED");
  return handleRecovery(request, env, policy);
}


async function durableRecoveryRate(env,identity,limit=12){
  if(!env.ACMS_USER_ASSETS)throw Object.assign(Error('RECOVERY_STORE_UNAVAILABLE'),{status:503});
  const path='__auth/recovery-rate/'+await sha256Hex(identity)+'.json',object=await env.ACMS_USER_ASSETS.get(path),previous=object?await object.json():null;
  const now=Date.now(),record=previous&&previous.until>now?{...previous,count:previous.count+1}:{count:1,until:now+15*60*1000};
  if(record.count>limit)throw Object.assign(Error('RATE_LIMITED'),{status:429});
  const saved=await env.ACMS_USER_ASSETS.put(path,JSON.stringify(record),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
  if(!saved)throw Object.assign(Error('RATE_LIMITED'),{status:429});
}
async function recoveryAccountAllowed(env,user,policy){
  if(!user?.id||user.deleted_at||(user.banned_until&&Date.parse(user.banned_until)>Date.now())||user.app_metadata?.account_disabled===true)return false;
  if(typeof policy==='function')return await policy(user);
  // Standalone bridge deployments fail closed on the same native suspension record.
  if(!env.ACMS_USER_ASSETS)return false;
  const object=await env.ACMS_USER_ASSETS.get(`__access/subscription/${user.id}.json`);
  return !object||String((await object.json()).status).toUpperCase()!=='SUSPENDED';
}
export async function recoveryPaymentReady(env,user){
  if(!recoveryEligible(user))return true;
  const {record}=await readRecoveryKey(env,user.id);return record?.state==='ISSUED'&&Boolean(record.acknowledged_at);
}
export async function handleRecoveryKeyRequest(request,env,policy){
  if(new URL(request.url).pathname!=='/api/auth/recovery-key')return null;
  if(!sameOriginRequest(request))return jsonResponse(403,{ok:false,code:'REQUEST_REJECTED'});
  if(!['GET','POST'].includes(request.method))return jsonResponse(405,{ok:false,code:'METHOD_NOT_ALLOWED'});
  try{
    const token=(request.headers.get('Authorization')||'').match(/^Bearer (.+)$/)?.[1];if(!token)return jsonResponse(401,{ok:false,code:'AUTH_REQUIRED'});
    const config=getSupabaseConfig(env,{requireAdmin:false}),user=await getUserWithAccessToken(config,token);
    if(!await recoveryAccountAllowed(env,user,policy))return jsonResponse(403,{ok:false,code:'ACCOUNT_RESTRICTED'});
    if(request.method==='GET'){const {record}=await readRecoveryKey(env,user.id);return jsonResponse(200,{ok:true,...recoveryStatus(user,record)});}
    if(!isJsonRequest(request))return jsonResponse(415,{ok:false,code:'INVALID_REQUEST'});
    const body=await readJsonBody(request);await durableRecoveryRate(env,'issue:'+user.id,20);
    let result;
    if(body.action==='acknowledge'){
      if(body.saved!==true)return jsonResponse(400,{ok:false,code:'RECOVERY_CONFIRM_REQUIRED'});
      result=await acknowledgeRecoveryKey(env,user,body.revision);
    }else if(body.action==='issue'&&recoveryEligible(user))result=await issueRecoveryKey(env,user);
    else if(body.action==='regenerate'||body.action==='issue'){
      if(typeof body.current_password!=='string'||body.current_password.length>128)return jsonResponse(400,{ok:false,code:'RECOVERY_REAUTH_REQUIRED'});
      const session=await signInWithPassword(config,user.email,body.current_password);
      const verified=await getUserWithAccessToken(config,session.access_token);
      if(verified?.id!==user.id)return jsonResponse(403,{ok:false,code:'RECOVERY_REAUTH_REQUIRED'});
      // Reauthentication's temporary refresh session is never returned to the client.
      try{await fetch(`${config.supabaseUrl}/auth/v1/logout?scope=local`,{method:'POST',signal:AbortSignal.timeout(6000),headers:{apikey:config.publishableKey||config.adminKey,Authorization:`Bearer ${session.access_token}`}});}catch{}
      result=await issueRecoveryKey(env,user,{regenerate:body.action==='regenerate',expectedRevision:body.revision,reauthenticated:true});
    }else return jsonResponse(400,{ok:false,code:'INVALID_ACTION'});
    return jsonResponse(200,{ok:true,...result});
  }catch(error){const status=[400,401,403,409,429].includes(error.status)?error.status:503;return jsonResponse(status,{ok:false,code:status===503?'RECOVERY_SERVICE_UNAVAILABLE':error.code||'RECOVERY_REAUTH_REQUIRED'});}
}

export {
  RECOVERY_PATH,
  CREDENTIAL_CHANGE_PATH,
  SELF_REGISTER_PATH,
  RECOVERY_DB_ROLE,
  handleRecoveryRequest,
  handleCredentialChangeRequest,
  handleSelfRegistrationRequest,
  verifyRecoveryKeyProof,
  validateRecoveryDatabaseUrl,
  normalizeRecoveryKey,
  lookupUserIdByEmail
};
