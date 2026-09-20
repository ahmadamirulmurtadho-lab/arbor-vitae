import assert from "node:assert/strict";
import fs from "node:fs";
import {
  referralCodeForUserId,
  ensureReferralIdentity,
  captureRegistrationReferral,
  readReferralRewardPolicy,
  writeReferralRewardPolicy,
  prepareConfirmedPaymentReward,
  awardConfirmedPaymentReward,
  referralRewardSummary,
  referralPaymentContext,
  publicReferralState,
  calculateReferralRewardIdr
} from "../worker/referral.js";

class MemoryObject { constructor(value){ this.value=String(value); } async text(){ return this.value; } }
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
const referrer={id:"11111111-1111-4111-8111-111111111111",user_metadata:{}};
const referred={id:"22222222-2222-4222-8222-222222222222",user_metadata:{}};
const referred2={id:"33333333-3333-4333-8333-333333333333",user_metadata:{}};
await ensureReferralIdentity(env,referrer);
const code=await referralCodeForUserId(referrer.id);
await captureRegistrationReferral(env,referred,code);
await captureRegistrationReferral(env,referred2,code);

const defaultPolicy=await readReferralRewardPolicy(env);
eq(defaultPolicy.reward_bps,500,"default reward is 500 bps");
eq(defaultPolicy.reward_percent,5,"default reward is 5 percent");
ok(defaultPolicy.enabled,"default reward enabled");
eq(calculateReferralRewardIdr(100000,500),5000,"5 percent integer reward");

const before=await referralRewardSummary(env,referrer.id);
eq(before.balance_idr,0,"captured referral alone does not create money");
eq(before.successful_referrals,0,"captured referral alone is not confirmed referral");
const beforeContext=await referralPaymentContext(env,referred.id,"sub-a");
ok(beforeContext.has_referral,"payment context sees referral capture");
ok(!beforeContext.reward_recorded,"reward absent before manual confirmation");

let amountRequired=false;
try{await prepareConfirmedPaymentReward(env,{referred_user_id:referred.id,submission_id:"sub-a"});}catch(error){amountRequired=error.code==="REFERRAL_CONFIRMED_PAYMENT_AMOUNT_REQUIRED";}
ok(amountRequired,"manual confirmed amount required for referred payment");

const grant=await awardConfirmedPaymentReward(env,{referred_user_id:referred.id,submission_id:"sub-a",confirmed_payment_amount_idr:75000,actor_user_id:"founder",approved_at:"2026-08-27T12:00:00.000Z"});
ok(grant.awarded,"manual confirmed payment awards reward");
eq(grant.event.reward_amount_idr,3750,"reward amount uses default 5 percent");
eq(grant.event.payment_amount_idr,75000,"confirmed payment amount snapshotted");
eq(grant.event.reward_percent,5,"rate snapshot persisted");
eq(grant.event.trigger,"ADMIN_CONFIRMED_PAYMENT","manual confirmation trigger explicit");

const duplicate=await awardConfirmedPaymentReward(env,{referred_user_id:referred.id,submission_id:"sub-a",confirmed_payment_amount_idr:999999,actor_user_id:"founder"});
ok(duplicate.awarded&&duplicate.idempotent,"same submission cannot double award");
eq(duplicate.event.reward_amount_idr,3750,"idempotent replay cannot mutate reward amount");

const summary=await referralRewardSummary(env,referrer.id);
eq(summary.balance_idr,3750,"reward balance recorded");
eq(summary.total_earned_idr,3750,"total earned recorded");
eq(summary.successful_referrals,1,"one confirmed referred user counted");
eq(summary.reward_events,1,"one reward event counted");

await writeReferralRewardPolicy(env,{reward_bps:3000,enabled:true,actor_user_id:"founder"});
const updatedPolicy=await readReferralRewardPolicy(env);
eq(updatedPolicy.reward_percent,30,"administrator can change global rate");
const second=await awardConfirmedPaymentReward(env,{referred_user_id:referred2.id,submission_id:"sub-b",confirmed_payment_amount_idr:100000,actor_user_id:"founder"});
eq(second.event.reward_amount_idr,30000,"new payment uses new 30 percent rate");
eq(second.event.reward_percent,30,"new rate snapshot recorded");
const firstAfterPolicy=await awardConfirmedPaymentReward(env,{referred_user_id:referred.id,submission_id:"sub-a",confirmed_payment_amount_idr:100000,actor_user_id:"founder"});
eq(firstAfterPolicy.event.reward_percent,5,"existing reward is not retroactively repriced");

const after=await referralRewardSummary(env,referrer.id);
eq(after.balance_idr,33750,"balance sums immutable reward events");
eq(after.successful_referrals,2,"unique confirmed referred users counted");
const publicState=await publicReferralState(env,referrer);
eq(publicState.reward.balance_idr,33750,"ACMS Reward public state exposes own balance");
eq(publicState.reward_policy.reward_percent,30,"public state exposes current rate");
ok(!JSON.stringify(publicState).includes(referred.id),"public reward state hides referred UUIDs");

const html=fs.readFileSync("public/index.html","utf8");
ok(html.includes("⭐ ACMS Reward"),"ACMS Reward title uses star and ACMS name");
ok(!html.includes(">HCMS Reward<"),"old HCMS Reward visible title removed");
ok(html.includes('id="systemMaintainerReferralPercent"'),"maintainer reward rate control present");
ok(html.includes('id="systemMaintainerUnlockPassword"'),"referral policy is protected by central Maintainer unlock");
const maintainer=fs.readFileSync("public/assets/system-maintainer-payment.js","utf8");
ok(maintainer.includes('"/api/maintainer-referral-policy"'),"maintainer referral policy endpoint wired");
ok(fs.readFileSync("worker/index.js","utf8").includes("validateMaintainerUnlock(request,env,auth)"),"referral policy mutation validates tab unlock server-side");
ok(maintainer.includes("confirmed_payment_amount_idr"),"manual confirmed amount sent by maintainer UI");
ok(maintainer.includes("Catat Reward"),"approved historical payment can reconcile reward");
const worker=fs.readFileSync("worker/index.js","utf8");
ok(worker.includes("if(!/^[0-9.,]+$/.test(compact))return null"),"configured payment suggestion rejects shorthand or prose such as 75k");
ok(worker.includes("ADMIN_CONFIRMED_PAYMENT")||fs.readFileSync("worker/referral.js","utf8").includes("ADMIN_CONFIRMED_PAYMENT"),"reward trigger is manual confirmation only");
ok(maintainer.includes('applyAction(item,"REWARD"'),"reward reconciliation is explicit admin action");
ok(!worker.includes("AUTO_POLICY\",actor_user_id"),"auto activation is not wired to reward award");

console.log(`REFERRAL-001B PASS — ${assertions} assertions`);
