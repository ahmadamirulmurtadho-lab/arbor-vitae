import assert from "node:assert/strict";
import fs from "node:fs";
import {
  normalizeReferralCode,
  referralCodeForUserId,
  ensureReferralIdentity,
  resolveReferralCode,
  prepareRegistrationReferral,
  captureRegistrationReferral,
  publicReferralState
} from "../worker/referral.js";

class MemoryObject {
  constructor(value){ this.value=value; }
  async text(){ return this.value; }
}
class MemoryR2 {
  constructor(){ this.map=new Map(); }
  async get(key){ return this.map.has(key)?new MemoryObject(this.map.get(key)):null; }
  async put(key,value){ this.map.set(key,String(value)); }
  async delete(key){ this.map.delete(key); }
  async list({prefix="",limit=1000,cursor}={}){const keys=[...this.map.keys()].filter(key=>key.startsWith(prefix)).sort();const start=cursor?Number(cursor):0;const slice=keys.slice(start,start+limit);return {objects:slice.map(key=>({key})),truncated:start+slice.length<keys.length,cursor:start+slice.length<keys.length?String(start+slice.length):undefined};}
}

let assertions=0;
const ok=(condition,message)=>{assert.ok(condition,message);assertions+=1;};
const eq=(actual,expected,message)=>{assert.equal(actual,expected,message);assertions+=1;};

const env={ACMS_USER_ASSETS:new MemoryR2()};
const userA={id:"11111111-1111-4111-8111-111111111111",user_metadata:{}};
const userB={id:"22222222-2222-4222-8222-222222222222",user_metadata:{}};

// normalization
const codeA=await referralCodeForUserId(userA.id);
ok(/^HCMS-[A-F0-9]{12}$/.test(codeA),"code format");
eq(normalizeReferralCode(codeA.toLowerCase()),codeA,"normalizes lowercase");
eq(normalizeReferralCode(codeA.replace("HCMS-","")),codeA,"accepts short entry without prefix");
eq(normalizeReferralCode("bad-code"),"","rejects malformed code");

// identity + index
const identityA=await ensureReferralIdentity(env,userA);
eq(identityA.code,codeA,"identity uses deterministic code");
const identityA2=await ensureReferralIdentity(env,userA);
eq(identityA2.code,codeA,"identity idempotent");
const resolved=await resolveReferralCode(env,codeA);
eq(resolved.user_id,userA.id,"code resolves to server-side user id");

// registration validation
const prepared=await prepareRegistrationReferral(env,codeA);
eq(prepared.code,codeA,"valid code prepared");
let bad=false;try{await prepareRegistrationReferral(env,"HCMS-FFFFFFFFFFFF");}catch(error){bad=error.code==="REFERRAL_CODE_NOT_FOUND";}ok(bad,"unknown code rejected");

// capture + immutability
const capture=await captureRegistrationReferral(env,userB,codeA);
ok(capture.captured,"capture succeeds");
eq(capture.record.referrer_user_id,userA.id,"capture stores referrer id privately");
eq(capture.record.referred_user_id,userB.id,"capture stores referred id");
const capture2=await captureRegistrationReferral(env,userB,codeA);
ok(capture2.idempotent,"same capture is idempotent");

const ownCodeB=await referralCodeForUserId(userB.id);
let selfBlocked=false;try{await captureRegistrationReferral(env,userB,ownCodeB);}catch(error){selfBlocked=error.code==="REFERRAL_SELF_NOT_ALLOWED"||error.code==="REFERRAL_ALREADY_CAPTURED";}ok(selfBlocked,"self/change attempt blocked");

// public state never exposes referrer UUID/email
const publicState=await publicReferralState(env,userB);
eq(publicState.code,ownCodeB,"public state returns own code");
ok(publicState.registration_referral.captured,"public state shows capture status");
ok(!("referrer_user_id" in publicState.registration_referral),"public state hides referrer UUID");
ok(publicState.reward_enabled,"001A identity remains compatible after 001B reward activation");

// trusted app_metadata recovery if post-create R2 capture needs reconciliation
const userC={id:"33333333-3333-4333-8333-333333333333",app_metadata:{registration_referral_code:codeA},user_metadata:{}};
const recoveredState=await publicReferralState(env,userC);
ok(recoveredState.registration_referral.captured,"trusted app_metadata recovers registration capture");
eq(recoveredState.registration_referral.code,codeA,"recovered capture keeps original code");

// source wiring guards
const html=fs.readFileSync("public/index.html","utf8");
ok(html.includes('id="registrationReferralCode"'),"registration referral field present");
ok(html.includes('id="hcmsRewardPanel"'),"ACMS Reward panel present");
ok(html.includes('assets/hcms-reward.js?v=referral-001c-reward-payout-001b-admin-chat-003'),"ACMS Reward script loaded");
const app=fs.readFileSync("public/assets/app.js","utf8");
ok(app.includes("validateRegistrationReferralCode"),"client validates code before registration");
ok(app.includes("referral_code:referral.empty"),"client sends referral code to server");
const recovery=fs.readFileSync("worker/recovery-auth.js","utf8");
ok(recovery.includes("prepareRegistrationReferral"),"server validates referral again");
ok(recovery.includes("captureRegistrationReferral"),"server captures referral after verified account");
ok(recovery.includes("app_metadata"),"registration referral recovery marker is server-controlled app_metadata");
ok(!recovery.includes("userMetadata.registration_referral_code"),"referral integrity marker is not mutable user_metadata");
const worker=fs.readFileSync("worker/index.js","utf8");
ok(worker.includes("handleReferralRequest"),"referral route wired");

console.log(`REFERRAL-001A PASS — ${assertions} assertions`);
