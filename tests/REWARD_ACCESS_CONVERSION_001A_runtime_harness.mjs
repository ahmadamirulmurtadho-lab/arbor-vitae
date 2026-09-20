import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker from "../worker/index.js";

const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const nowSeconds = Math.floor(Date.now() / 1000);
const user = { id:"11111111-1111-4111-8111-111111111111", email:"user@example.test", user_metadata:{ full_name:"User Test" } };
const administrator = { id:"22222222-2222-4222-8222-222222222222", email:"admin@example.test", user_metadata:{ full_name:"Administrator" } };
function tokenFor(account, stepUp = false) {
  const sessionId = account === administrator ? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" : "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  return `${encode({ alg:"none", typ:"JWT" })}.${encode({ sub:account.id, email:account.email, session_id:sessionId, amr:stepUp ? [{ method:"password", timestamp:nowSeconds }] : [] })}.test`;
}

class MemoryObject {
  constructor(record) { this.record=record; this.etag=record.etag; this.body=new Blob([record.bytes],{type:record.contentType||"application/octet-stream"}).stream(); }
  async text() { return Buffer.from(this.record.bytes).toString("utf8"); }
  writeHttpMetadata(headers) { if(this.record.contentType) headers.set("Content-Type",this.record.contentType); }
}
class MemoryR2 {
  constructor() { this.map=new Map(); this.sequence=0; this.conditions=[]; }
  async get(key) { const record=this.map.get(String(key)); return record ? new MemoryObject(record) : null; }
  async put(key,value,options={}) {
    if(options.onlyIf instanceof Headers) throw new Error("Invalid ETag in if-match header");
    const target=String(key),existing=this.map.get(target),condition=options.onlyIf||null; this.conditions.push(condition);
    if(condition?.etagMatches&&existing?.etag!==condition.etagMatches)return null;
    if(condition?.etagDoesNotMatch==="*"&&existing)return null;
    let bytes;if(typeof value==="string")bytes=Buffer.from(value);else if(value instanceof ArrayBuffer)bytes=Buffer.from(value);else if(ArrayBuffer.isView(value))bytes=Buffer.from(value.buffer,value.byteOffset,value.byteLength);else if(value instanceof Blob)bytes=Buffer.from(await value.arrayBuffer());else bytes=Buffer.from(String(value));
    const etag=`etag-${++this.sequence}`;this.map.set(target,{bytes,etag,contentType:options.httpMetadata?.contentType||null});return {etag};
  }
  async delete(key) { for(const item of Array.isArray(key)?key:[key])this.map.delete(String(item)); }
  async list({prefix="",limit=1000,cursor}={}) { const keys=[...this.map.keys()].filter(key=>key.startsWith(prefix)).sort(),start=cursor?Number(cursor):0,slice=keys.slice(start,start+limit);return {objects:slice.map(key=>({key})),truncated:start+slice.length<keys.length,cursor:start+slice.length<keys.length?String(start+slice.length):undefined}; }
}

const r2=new MemoryR2();
const initialValidUntil=new Date(Date.now()+10*86400000).toISOString();
await r2.put(`__referral/reward/${user.id}/earned.json`,JSON.stringify({status:"EARNED",reward_amount_idr:10000,payment_amount_idr:200000,reward_percent:5,referred_user_id:"33333333-3333-4333-8333-333333333333",earned_at:new Date().toISOString()}));
await r2.put(`__access/subscription/${user.id}.json`,JSON.stringify({version:"hcms.access-entitlement.v1",user_id:user.id,status:"ACTIVE",registered_at:new Date(Date.now()-30*86400000).toISOString(),activated_at:new Date(Date.now()-20*86400000).toISOString(),valid_from:new Date(Date.now()-20*86400000).toISOString(),valid_until:initialValidUntil,lifetime:false,source:"TEST",activation_method:"ADMIN_APPROVED",display_name:"User Test",email:user.email,signup_bonus_days:7,package_duration_months:1,reward_conversion_days:0,reward_conversion_applied_ids:[]}));
const env={ACMS_USER_ASSETS:r2,ACMS_SUPABASE_URL:"https://testproject.supabase.co",ACMS_SUPABASE_PUBLISHABLE_KEY:"public-test",ACMS_FOUNDER_USER_ID:administrator.id,ASSETS:{fetch:()=>new Response("not found",{status:404})}};
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,init={})=>{
  if(String(url).startsWith("https://testproject.supabase.co/auth/v1/user")){
    const token=String(new Headers(init.headers||{}).get("Authorization")||"").replace(/^Bearer\s+/,""),claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8")),account=claims.sub===administrator.id?administrator:claims.sub===user.id?user:null;
    return account?new Response(JSON.stringify(account),{status:200,headers:{"Content-Type":"application/json"}}):new Response("{}",{status:401});
  }
  throw new Error(`Unexpected fetch: ${url}`);
};
function request(path,{account=user,stepUp=false,method="GET",body=null,unlock=""}={}) { const headers=new Headers({Authorization:`Bearer ${tokenFor(account,stepUp)}`,Origin:"https://acms.test"});if(unlock)headers.set("X-ACMS-Maintainer-Unlock",unlock);let payload;if(body!==null){headers.set("Content-Type","application/json");payload=JSON.stringify(body);}return new Request(`https://acms.test${path}`,{method,headers,body:payload}); }
async function call(path,options={}) { const response=await worker.fetch(request(path,options),env,{waitUntil(){}}),data=response.headers.get("Content-Type")?.includes("application/json")?await response.json():null;return {response,data}; }
let pass=0;const check=(condition,label,detail="")=>{assert.ok(condition,`${label}${detail?` — ${detail}`:""}`);pass++;console.log(`PASS — ${label}`);};

try{
  let result=await call("/api/reward/payout");check(result.data?.payout?.available_idr===10000,"full earned reward starts available");
  const conversionId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  result=await call("/api/reward/conversion",{method:"POST",body:{action:"REQUEST",request_id:conversionId,amount_idr:6000}});check(result.response.status===200&&result.data?.payout?.conversion_held_idr===6000&&result.data?.payout?.available_idr===4000,"conversion request reserves the shared reward balance",JSON.stringify(result.data));
  result=await call("/api/reward/payout",{method:"POST",body:{action:"REQUEST",request_id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",amount_idr:5000,method:"BANK",provider_name:"BCA",account_holder:"User Test",destination:"1234567890"}});check(result.response.status===409&&result.data?.error?.code==="REWARD_PAYOUT_INSUFFICIENT_BALANCE","payout cannot exceed balance remaining after conversion hold");
  const payoutId="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  result=await call("/api/reward/payout",{method:"POST",body:{action:"REQUEST",request_id:payoutId,amount_idr:4000,method:"EWALLET",provider_name:"DANA",account_holder:"User Test",destination:"08123456789"}});check(result.response.status===200&&result.data?.payout?.available_idr===0,"payout may use exactly the remaining reward");
  result=await call("/api/reward/conversion",{method:"POST",body:{action:"REQUEST",request_id:"dddddddd-dddd-4ddd-8ddd-dddddddddddd",amount_idr:1}});check(result.response.status===409&&result.data?.error?.code==="REWARD_CONVERSION_INSUFFICIENT_BALANCE","conversion cannot exceed zero available reward");
  result=await call("/api/reward/payout",{method:"POST",body:{action:"CANCEL",request_id:payoutId}});check(result.data?.payout?.available_idr===4000,"cancelling pending payout releases only its hold");
  const approval={action:"APPROVE",user_id:user.id,request_id:conversionId,approved_days:17};
  result=await call("/api/maintainer-reward-conversion-action",{account:administrator,stepUp:true,method:"POST",body:approval});check(result.response.status===403&&result.data?.error?.code==="MAINTAINER_UNLOCK_REQUIRED","conversion approval fails closed before the one-password unlock");
  result=await call("/api/maintainer-unlock",{account:administrator,stepUp:true,method:"POST"});const unlock=result.data?.unlock_token;check(result.response.status===200&&/^[0-9a-f]{64}$/.test(unlock||""),"Administrator password unlocks the tab once");
  result=await call("/api/maintainer-reward-conversion-action",{account:administrator,stepUp:true,unlock,method:"POST",body:approval});check(result.response.status===200&&result.data?.result?.conversion?.status==="APPLIED"&&result.data?.access?.reward_conversion_days===17,"Administrator chooses days and applies the conversion",JSON.stringify(result.data));
  const firstAppliedUntil=result.data.access.valid_until;check(Math.abs(Date.parse(firstAppliedUntil)-Date.parse(initialValidUntil)-17*86400000)<1000,"approved days extend the existing active-period end");
  result=await call("/api/maintainer-reward-conversion-action",{account:administrator,stepUp:true,unlock,method:"POST",body:approval});check(result.response.status===200&&result.data?.result?.conversion?.status==="APPLIED"&&result.data?.access?.valid_until===firstAppliedUntil,"approval retry is idempotent and does not add days twice");
  result=await call("/api/access/status");check(result.data?.access?.reward_conversion_days===17&&result.data?.access?.signup_bonus_days===7,"subscription detail separates converted days from signup bonus");
  result=await call("/api/reward/payout");check(result.data?.payout?.converted_idr===6000&&result.data?.payout?.available_idr===4000,"applied conversion permanently deducts its reward amount");
  result=await call("/api/reward/payout",{method:"POST",body:{action:"REQUEST",request_id:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",amount_idr:4001,method:"BANK",provider_name:"BRI",account_holder:"User Test",destination:"9876543210"}});check(result.response.status===409&&result.data?.error?.code==="REWARD_PAYOUT_INSUFFICIENT_BALANCE","payout remains server-bounded by post-conversion reward");
  const accessStored=JSON.parse(Buffer.from(r2.map.get(`__access/subscription/${user.id}.json`).bytes).toString("utf8"));check(accessStored.reward_conversion_applied_ids.filter(id=>id===conversionId).length===1,"entitlement stores one idempotency marker for the exact conversion");
  check(r2.conditions.some(value=>value?.etagMatches)&&r2.conditions.every(value=>!(value instanceof Headers)),"all shared-ledger and entitlement conditional writes use native R2 conditions");
  const rewardUi=await readFile(new URL("../public/assets/hcms-reward.js",import.meta.url),"utf8"),maintainerUi=await readFile(new URL("../public/assets/reward-payout-maintainer.js",import.meta.url),"utf8"),html=await readFile(new URL("../public/index.html",import.meta.url),"utf8");
  check(rewardUi.includes("updateConversionAvailability")&&html.includes('id="hcmsRewardConversionStatus"'),"conversion UI exposes an explicit eligible, zero-balance, or Lifetime reason");
  check(maintainerUi.includes('card_id === "systemMaintainerCardPayment"')&&maintainerUi.includes("void loadConversions()"),"opening the Maintainer payment card automatically loads conversion actions");
}finally{globalThis.fetch=originalFetch;}
console.log(`REWARD-ACCESS-CONVERSION-001A runtime ${pass}/${pass} PASS`);
