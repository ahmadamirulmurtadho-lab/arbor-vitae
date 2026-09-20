import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { handleSelfRegistrationRequest } from "../worker/recovery-auth.js";
import { referralCodeForUserId } from "../worker/referral.js";

const ROOT = new URL("../", import.meta.url);
const results = [];
let sequence = 0;

function pass(name) {
  results.push({ name, ok: true });
  console.log(`PASS ${name}`);
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });
}

class MemoryR2 {
  constructor(entries = {}, { fail = false } = {}) {
    this.values = new Map(Object.entries(entries));
    this.fail = fail;
  }
  async get(key) {
    if (this.fail) throw Object.assign(new Error("R2 transient"), { code: "R2_TRANSIENT" });
    if (!this.values.has(key)) return null;
    const value = this.values.get(key);
    return { text: async () => value };
  }
  async put(key, value) {
    if (this.fail) throw Object.assign(new Error("R2 transient"), { code: "R2_TRANSIENT" });
    this.values.set(key, String(value));
  }
  async list({ prefix = "" } = {}) {
    if (this.fail) throw Object.assign(new Error("R2 transient"), { code: "R2_TRANSIENT" });
    return { objects: [...this.values.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })), truncated: false };
  }
  async delete(key) { this.values.delete(key); }
}

function authFixture({ create = "ok", tokenFailures = 0, userFailures = 0, userId } = {}) {
  const id = userId || `00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`;
  const counters = { create: 0, token: 0, user: 0 };
  const emailConfirmedAt = "2026-08-30T00:00:00.000Z";
  const userFor = (email) => ({ id, email, email_confirmed_at: emailConfirmedAt, user_metadata: {} });
  const fetchMock = async (url, options = {}) => {
    const parsed = new URL(String(url));
    const body = options.body ? JSON.parse(options.body) : {};
    if (parsed.pathname === "/auth/v1/admin/users" && options.method === "POST") {
      counters.create += 1;
      if (create === "duplicate") return json({ code: "user_already_exists", message: "already registered" }, 422);
      if (create === "weak") return json({ code: "weak_password", message: "weak password" }, 422);
      if (create === "network") throw new TypeError("network interrupted after request");
      return json(userFor(body.email), 201);
    }
    if (parsed.pathname === "/auth/v1/token") {
      counters.token += 1;
      if (counters.token <= tokenFailures) throw new TypeError("token network unavailable");
      const email = body.email || "qa@example.test";
      const user = userFor(email);
      return json({ access_token: `access-${id}`, refresh_token: `refresh-${id}`, expires_in: 3600, token_type: "bearer", user });
    }
    if (parsed.pathname === "/auth/v1/user") {
      counters.user += 1;
      if (counters.user <= userFailures) throw new TypeError("user verification unavailable");
      return json(userFor("qa@example.test"));
    }
    throw new Error(`Unexpected Auth request: ${options.method || "GET"} ${parsed.pathname}`);
  };
  return { id, counters, fetchMock };
}

function env(store = new MemoryR2()) {
  return {
    ACMS_SUPABASE_URL: "https://acms-qa.supabase.co",
    ACMS_SUPABASE_SECRET_KEY: "sb_secret_qa_server_only_value",
    ACMS_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_qa_browser_value",
    ACMS_USER_ASSETS: store
  };
}

function registrationRequest(email, extra = {}, ip = `198.51.100.${++sequence}`) {
  const body = { email, password: "Strong-Password-007!", confirmation: "Strong-Password-007!", ...extra };
  return new Request("https://acms.example/api/auth/register-self", {
    method: "POST",
    headers: { Origin: "https://acms.example", "Content-Type": "application/json", "CF-Connecting-IP": ip },
    body: JSON.stringify(body)
  });
}

async function runRegistration(name, options, verify) {
  const fixture = authFixture(options.fixture);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fixture.fetchMock;
  try {
    const response = await handleSelfRegistrationRequest(registrationRequest(options.email, options.body, options.ip), env(options.store));
    const payload = await response.json();
    await verify({ response, payload, fixture });
    pass(name);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

await runRegistration("registration without referral creates exactly one user and a verified session", {
  email: "plain-007@example.test"
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 201);
  assert.equal(payload.account_created, true);
  assert.equal(payload.session_ready, true);
  assert.equal(payload.referral.status, "NOT_REQUESTED");
  assert.deepEqual(fixture.counters, { create: 1, token: 1, user: 1 });
});

const referrerId = "10000000-0000-4000-8000-000000000007";
const referralCode = await referralCodeForUserId(referrerId);
const referralStore = new MemoryR2({
  [`__referral/code/${referralCode}.json`]: JSON.stringify({ code: referralCode, user_id: referrerId })
});
await runRegistration("valid referral is captured inside the successful Auth transaction", {
  email: "referral-007@example.test",
  body: { referral_code: referralCode },
  store: referralStore
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 201);
  assert.equal(payload.referral.status, "CAPTURED");
  assert.equal(payload.referral.captured, true);
  assert.equal(fixture.counters.create, 1);
  assert.ok([...referralStore.values.keys()].some((key) => key.startsWith("__referral/capture/")));
});

await runRegistration("transient referral storage failure does not block account creation", {
  email: "referral-transient-007@example.test",
  body: { referral_code: referralCode },
  store: new MemoryR2({}, { fail: true })
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 201);
  assert.equal(payload.account_created, true);
  assert.equal(payload.session_ready, true);
  assert.equal(payload.referral.status, "PENDING_RETRY");
  assert.equal(fixture.counters.create, 1);
});

{
  const fixture = authFixture({ tokenFailures: 2 });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fixture.fetchMock;
  try {
    const email = "resume-session-007@example.test";
    const first = await handleSelfRegistrationRequest(registrationRequest(email, {}, "198.51.100.70"), env());
    const pending = await first.json();
    assert.equal(first.status, 202);
    assert.equal(pending.account_created, true);
    assert.equal(pending.session_ready, false);
    assert.equal(fixture.counters.create, 1);
    const resumed = await handleSelfRegistrationRequest(registrationRequest(email, { resume_session: true }, "198.51.100.70"), env());
    const ready = await resumed.json();
    assert.equal(resumed.status, 201);
    assert.equal(ready.create_outcome, "RECOVERY_ONLY");
    assert.equal(ready.session_ready, true);
    assert.equal(fixture.counters.create, 1, "resume_session must never call create again");
    pass("post-create sign-in recovery resumes without a second create call");
  } finally { globalThis.fetch = originalFetch; }
}

await runRegistration("transient user verification returns a truthful provisional session", {
  email: "verify-pending-007@example.test",
  fixture: { userFailures: 2 }
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 202);
  assert.equal(payload.account_created, true);
  assert.equal(payload.session_ready, false);
  assert.equal(payload.session.verified, false);
  assert.equal(fixture.counters.create, 1);
  assert.equal(fixture.counters.token, 1);
  assert.equal(fixture.counters.user, 2);
});

await runRegistration("existing identity with correct password recovers safely", {
  email: "existing-007@example.test",
  fixture: { create: "duplicate" }
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 201);
  assert.equal(payload.create_outcome, "EXISTING_IDENTITY_RECOVERY");
  assert.equal(payload.session_ready, true);
  assert.deepEqual(fixture.counters, { create: 1, token: 1, user: 1 });
});

await runRegistration("Supabase password policy rejection is explicit and sanitized", {
  email: "weak-policy-007@example.test",
  fixture: { create: "weak" }
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 422);
  assert.equal(payload.code, "PASSWORD_POLICY_REJECTED");
  assert.equal(fixture.counters.create, 1);
  assert.equal(fixture.counters.token, 0);
  assert.doesNotMatch(JSON.stringify(payload), /supabase|sb_secret|stack/i);
});

await runRegistration("unknown create outcome is reconciled by sign-in without retrying create", {
  email: "unknown-outcome-007@example.test",
  fixture: { create: "network" }
}, ({ response, payload, fixture }) => {
  assert.equal(response.status, 201);
  assert.equal(payload.create_outcome, "UNKNOWN_AFTER_CREATE_REQUEST");
  assert.equal(payload.session_ready, true);
  assert.deepEqual(fixture.counters, { create: 1, token: 1, user: 1 });
});

function makeControl(id) {
  return {
    id, disabled: false, dataset: {}, attributes: new Map(), textContent: "",
    classList: { values: new Set(["hidden"]), remove(value) { this.values.delete(value); } },
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); }
  };
}

{
  const ids = ["loginView", "loginButton", "openRegistrationButton", "registrationButton", "registrationBackToLoginButton", "loginNotice", "registrationNotice"];
  const controls = Object.fromEntries(ids.map((id) => [id, makeControl(id)]));
  const documentListeners = new Map();
  const windowListeners = new Map();
  const documentElement = { dataset: {} };
  const document = {
    readyState: "interactive", documentElement,
    getElementById: (id) => controls[id] || null,
    addEventListener: (type, fn) => documentListeners.set(type, fn)
  };
  const window = {
    ACMS_CONFIG: { supabaseUrl: "https://acms-qa.supabase.co", supabasePublishableKey: "sb_publishable_qa_browser_value" },
    localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null },
    addEventListener: (type, fn) => windowListeners.set(type, fn),
    dispatchEvent: () => true
  };
  const context = { window, document, CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options?.detail; } }, Set, Object, String, JSON };
  vm.runInNewContext(fs.readFileSync(new URL("public/assets/auth-early-startup.js", ROOT), "utf8"), context);
  assert.equal(documentElement.dataset.acmsEarlyStartup, "anonymous");
  assert.equal(documentElement.dataset.acmsAuthRuntime, "booting");
  assert.equal(controls.loginButton.disabled, true);
  assert.equal(controls.registrationButton.disabled, true);
  windowListeners.get("acms:auth-ready")({ detail: { version: "007" } });
  assert.equal(documentElement.dataset.acmsAuthRuntime, "ready");
  assert.equal(controls.loginButton.disabled, false);
  assert.equal(controls.registrationButton.disabled, false);
  pass("desktop/mobile anonymous startup remains gated until Auth handlers are ready");
}

{
  const headers = fs.readFileSync(new URL("public/_headers", ROOT), "utf8");
  const index = fs.readFileSync(new URL("public/index.html", ROOT), "utf8");
  const app = fs.readFileSync(new URL("public/assets/app.js", ROOT), "utf8");
  const music = fs.readFileSync(new URL("public/assets/settings-music.js", ROOT), "utf8");
  assert.doesNotMatch(headers, /\/assets\/\*[\s\S]*immutable/i);
  assert.match(headers, /\/assets\/\*[\s\S]*must-revalidate/i);
  assert.match(index, /ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830/);
  assert.match(app, /registrationAttemptPromise/);
  assert.match(app, /resume_session/);
  assert.match(music, /let catalogState\s*=\s*"UNRESOLVED"/);
  assert.match(music, /catalogState\s*=\s*"LOADING"/);
  assert.match(music, /catalogState\s*=\s*"READY"/);
  assert.match(music, /catalogState\s*=\s*"ERROR"/);
  assert.match(music, /Musik default siap dan akan dimulai setelah interaksi pertama/);
  assert.match(music, /setStatus\("Musik default siap[^\n]+\n\s*armGestureResume\(\)/);
  assert.doesNotMatch(music, /catch[\s\S]{0,160}builtin:default[\s\S]{0,80}play/i);
  pass("cache, canonical build, single-flight recovery, and silent music fallback guards are present");
}

console.log(JSON.stringify({ ok: results.every((result) => result.ok), passed: results.length, results }, null, 2));
