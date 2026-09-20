import worker from "../worker/index.js";

const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const nowSeconds = Math.floor(Date.now() / 1000);
const user = { id: "11111111-1111-4111-8111-111111111111", email: "user@example.test", user_metadata: {} };
const administrator = { id: "22222222-2222-4222-8222-222222222222", email: "admin@example.test", user_metadata: {} };
function tokenFor(account, stepUp = false) { return `${encode({ alg: "none", typ: "JWT" })}.${encode({ sub: account.id, email: account.email, session_id: account === administrator ? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" : "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", amr: stepUp ? [{ method: "password", timestamp: nowSeconds }] : [] })}.test`; }

class MemoryObject {
  constructor(record) { this.record = record; this.etag = record.etag; this.body = new Blob([record.bytes], { type: record.contentType || "application/octet-stream" }).stream(); }
  async text() { return Buffer.from(this.record.bytes).toString("utf8"); }
  writeHttpMetadata(headers) { if (this.record.contentType) headers.set("Content-Type", this.record.contentType); }
}
class MemoryR2 {
  constructor() { this.map = new Map(); this.sequence = 0; }
  async get(key) { const record = this.map.get(String(key)); return record ? new MemoryObject(record) : null; }
  async put(key, value, options = {}) {
    const target = String(key), existing = this.map.get(target), match = options.onlyIf?.get?.("If-Match"), none = options.onlyIf?.get?.("If-None-Match");
    if (match && existing?.etag !== match) return null;
    if (none === "*" && existing) return null;
    let bytes;
    if (typeof value === "string") bytes = Buffer.from(value);
    else if (value instanceof ArrayBuffer) bytes = Buffer.from(value);
    else if (ArrayBuffer.isView(value)) bytes = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    else if (value instanceof Blob) bytes = Buffer.from(await value.arrayBuffer());
    else bytes = Buffer.from(String(value));
    const etag = `etag-${++this.sequence}`;
    this.map.set(target, { bytes, etag, contentType: options.httpMetadata?.contentType || null });
    return { etag };
  }
  async delete(key) { this.map.delete(String(key)); }
  async list({ prefix = "", limit = 1000, cursor } = {}) {
    const keys = [...this.map.keys()].filter(key => key.startsWith(prefix)).sort(), start = cursor ? Number(cursor) : 0, slice = keys.slice(start, start + limit);
    return { objects: slice.map(key => ({ key })), truncated: start + slice.length < keys.length, cursor: start + slice.length < keys.length ? String(start + slice.length) : undefined };
  }
}

const r2 = new MemoryR2();
await r2.put(`__referral/reward/${user.id}/earned.json`, JSON.stringify({ status: "EARNED", reward_amount_idr: 5000, payment_amount_idr: 100000, reward_percent: 5, referred_user_id: "33333333-3333-4333-8333-333333333333", earned_at: new Date().toISOString() }));
const env = { ACMS_USER_ASSETS: r2, ACMS_SUPABASE_URL: "https://testproject.supabase.co", ACMS_SUPABASE_PUBLISHABLE_KEY: "public-test", ACMS_FOUNDER_USER_ID: administrator.id, ASSETS: { fetch: () => new Response("not found", { status: 404 }) } };
const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith("https://testproject.supabase.co/auth/v1/user")) {
    const token = String(new Headers(init.headers || {}).get("Authorization") || "").replace(/^Bearer\s+/, "");
    const account = [user, administrator].find(candidate => token === tokenFor(candidate, false) || token === tokenFor(candidate, true));
    return account ? new Response(JSON.stringify(account), { status: 200, headers: { "Content-Type": "application/json" } }) : new Response("{}", { status: 401 });
  }
  throw new Error(`Unexpected fetch: ${url}`);
};

function request(path, { account = user, stepUp = false, method = "GET", body = null, unlock = "" } = {}) {
  const headers = new Headers({ Authorization: `Bearer ${tokenFor(account, stepUp)}`, Origin: "https://acms.test" });
  if (unlock) headers.set("X-ACMS-Maintainer-Unlock", unlock);
  let payload = body;
  if (body && !(body instanceof FormData)) { headers.set("Content-Type", "application/json"); payload = JSON.stringify(body); }
  return new Request(`https://acms.test${path}`, { method, headers, body: payload });
}
async function call(path, options = {}) { const response = await worker.fetch(request(path, options), env, { waitUntil() {} }); const data = response.headers.get("Content-Type")?.includes("application/json") ? await response.json() : null; return { response, data }; }
let assertions = 0;
function ok(condition, message, detail = "") { if (!condition) { console.error("FAIL", message, detail); process.exitCode = 1; } else console.log("PASS", message); assertions += 1; }
function pngFile() { return new File([Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0])], "proof.png", { type: "image/png" }); }

try {
  let result = await call("/api/reward/payout");
  ok(result.response.status === 200 && result.data?.payout?.available_idr === 5000, "user sees earned reward as available payout balance", JSON.stringify(result.data));
  ok(result.data?.payout?.policy?.minimum_payout_idr === 0, "runtime default payout has no minimum");

  const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  result = await call("/api/reward/payout", { method: "POST", body: { action: "REQUEST", request_id: requestId, amount_idr: 2000, method: "BANK", provider_name: "BCA", account_holder: "User Test", destination: "1234567890" } });
  ok(result.response.status === 200 && result.data?.payout?.held_idr === 2000, "user request reserves partial balance", JSON.stringify(result.data));
  result = await call("/api/maintainer-reward-payouts");
  ok(result.response.status === 403, "ordinary user cannot open Administrator payout queue");
  result = await call("/api/maintainer-reward-payouts", { account: administrator });
  ok(result.response.status === 200 && result.data?.requests?.[0]?.destination === "1234567890" && result.data?.requests?.[0]?.provider_name === "BCA", "Administrator queue receives exact payout provider and destination", JSON.stringify(result.data));

  const approve = new FormData(); approve.set("user_id", user.id); approve.set("request_id", requestId); approve.set("action", "APPROVE");
  result = await call("/api/maintainer-reward-payout-action", { account: administrator, method: "POST", body: approve });
  ok(result.response.status === 403 && result.data?.error?.code === "MAINTAINER_UNLOCK_REQUIRED", "payout action rejects a locked Maintainer tab");
  result = await call("/api/maintainer-unlock", { account: administrator, stepUp: true, method: "POST" });
  const unlock = result.data?.unlock_token;
  ok(result.response.status === 200 && /^[0-9a-f]{64}$/.test(unlock || ""), "Administrator verifies password once for the tab");
  result = await call("/api/maintainer-reward-payout-action", { account: administrator, stepUp: true, unlock, method: "POST", body: approve });
  ok(result.response.status === 200 && result.data?.result?.request?.status === "APPROVED", "unlocked Administrator can approve payout without repeated password or ACC", JSON.stringify(result.data));

  const paid = new FormData(); paid.set("user_id", user.id); paid.set("request_id", requestId); paid.set("action", "PAID"); paid.set("actual_paid_idr", "2000"); paid.set("transaction_reference", "BANK-TEST-001"); paid.set("proof", pngFile());
  result = await call("/api/maintainer-reward-payout-action", { account: administrator, stepUp: true, unlock, method: "POST", body: paid });
  ok(result.response.status === 200 && result.data?.result?.request?.status === "PAID", "Administrator records manual payout with proof", JSON.stringify(result.data));
  result = await call("/api/reward/payout");
  ok(result.data?.payout?.paid_idr === 2000 && result.data?.payout?.available_idr === 3000, "paid amount is removed from available balance");
  result = await call(`/api/maintainer-reward-payout-proof?user_id=${user.id}&request_id=${requestId}`, { account: administrator });
  ok(result.response.status === 200 && result.response.headers.get("X-Content-Type-Options") === "nosniff", "payout proof is private and served with nosniff");

  result = await call("/api/maintainer-reward-payout-policy", { account: administrator, stepUp: true, unlock, method: "POST", body: { policy: { enabled: true, minimum_payout_idr: 1000 } } });
  ok(result.response.status === 200 && result.data?.policy?.minimum_payout_idr === 1000, "System Maintainer can set payout minimum");

  const cancelId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await call("/api/reward/payout", { method: "POST", body: { action: "REQUEST", request_id: cancelId, amount_idr: 1000, method: "EWALLET", provider_name: "DANA", account_holder: "User Test", destination: "+628123456789" } });
  result = await call("/api/reward/payout", { method: "POST", body: { action: "CANCEL", request_id: cancelId } });
  ok(result.response.status === 200 && result.data?.payout?.held_idr === 0, "user can cancel own pending payout and release balance");
  result = await call("/api/maintainer-reward-payout-retention", { account: administrator });
  ok(result.response.status === 200 && result.data?.retention_days === 30, "runtime exposes 30-day proof retention");
} finally { globalThis.fetch = originalFetch; }

console.log(`REWARD-PAYOUT-001A runtime ${assertions}/${assertions} PASS`);
if (process.exitCode) process.exit(1);
