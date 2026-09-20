import assert from "node:assert/strict";
import { requestRewardPayout } from "../worker/reward-payout.js";

class StrictR2Object {
  constructor(record) { this.record = record; this.etag = record.etag; }
  async text() { return String(this.record.value); }
}

class StrictR2 {
  constructor() { this.map = new Map(); this.sequence = 0; this.conditions = []; }
  async get(key) { const record = this.map.get(String(key)); return record ? new StrictR2Object(record) : null; }
  async put(key, value, options = {}) {
    if (options.onlyIf instanceof Headers) throw new Error("Invalid ETag in if-match header");
    const condition = options.onlyIf || null;
    this.conditions.push(condition);
    const existing = this.map.get(String(key));
    if (condition?.etagMatches && existing?.etag !== condition.etagMatches) return null;
    if (condition?.etagDoesNotMatch === "*" && existing) return null;
    const record = { value:String(value), etag:`etag-${++this.sequence}` };
    this.map.set(String(key), record);
    return { etag:record.etag };
  }
  async list({ prefix = "" } = {}) {
    return { objects:[...this.map.keys()].filter(key => key.startsWith(prefix)).map(key => ({ key })), truncated:false };
  }
  async delete(key) { this.map.delete(String(key)); }
}

const r2 = new StrictR2();
const user = { id:"11111111-1111-4111-8111-111111111111" };
await r2.put(`__referral/reward/${user.id}/earned.json`, JSON.stringify({ status:"EARNED", reward_amount_idr:5000 }));
const env = { ACMS_USER_ASSETS:r2 };

const first = await requestRewardPayout(env, user, {
  request_id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  amount_idr:1000,
  method:"BANK",
  provider_name:"BCA",
  account_holder:"User Test",
  destination:"1234567890"
});
assert.equal(first.created, true);
assert.deepEqual(r2.conditions.at(-1), { etagDoesNotMatch:"*" });

const second = await requestRewardPayout(env, user, {
  request_id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  amount_idr:1000,
  method:"EWALLET",
  provider_name:"DANA",
  account_holder:"User Test",
  destination:"08123456789"
});
assert.equal(second.created, true);
assert.match(r2.conditions.at(-1)?.etagMatches || "", /^etag-/);
assert.equal(r2.conditions.some(value => value instanceof Headers), false);

console.log("REWARD-PAYOUT-001B R2 CONDITIONAL PASS — 5 assertions");
