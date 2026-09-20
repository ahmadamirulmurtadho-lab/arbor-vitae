import assert from "node:assert/strict";
import worker from "../worker/index.js";

const encode=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
const now=Math.floor(Date.now()/1000);
const administrator={id:"22222222-2222-4222-8222-222222222222",email:"admin@example.test",user_metadata:{}};
const other={id:"33333333-3333-4333-8333-333333333333",email:"other@example.test",user_metadata:{}};
const SESSION_A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",SESSION_B="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
function tokenFor(account,{stepUp=false,sessionId=SESSION_A}={}){return `${encode({alg:"none",typ:"JWT"})}.${encode({sub:account.id,email:account.email,session_id:sessionId,amr:stepUp?[{method:"password",timestamp:now}]:[]})}.test`;}

class MemoryObject{constructor(record){this.record=record;this.etag=record.etag;this.body=new Blob([record.bytes]).stream();}async text(){return Buffer.from(this.record.bytes).toString("utf8");}writeHttpMetadata() {}}
class StrictR2{
  constructor(){this.map=new Map();this.sequence=0;}
  async get(key){const value=this.map.get(String(key));return value?new MemoryObject(value):null;}
  async put(key,value,options={}){
    if(options.onlyIf instanceof Headers)throw new TypeError("Invalid ETag in if-match header");
    const target=String(key),existing=this.map.get(target),condition=options.onlyIf||{};
    if(condition.etagMatches&&existing?.etag!==condition.etagMatches)return null;
    if(condition.etagDoesNotMatch==="*"&&existing)return null;
    const bytes=Buffer.from(typeof value==="string"?value:String(value)),etag=`etag-${++this.sequence}`;this.map.set(target,{bytes,etag});return {etag};
  }
  async delete(key){for(const item of Array.isArray(key)?key:[key])this.map.delete(String(item));}
  async list({prefix="",limit=1000,cursor}={}){const keys=[...this.map.keys()].filter(key=>key.startsWith(prefix)).sort(),start=cursor?Number(cursor):0,slice=keys.slice(start,start+limit);return {objects:slice.map(key=>({key})),truncated:start+slice.length<keys.length,cursor:start+slice.length<keys.length?String(start+slice.length):undefined};}
}

const r2=new StrictR2();
const env={ACMS_USER_ASSETS:r2,ACMS_SUPABASE_URL:"https://testproject.supabase.co",ACMS_SUPABASE_PUBLISHABLE_KEY:"public-test",ACMS_FOUNDER_USER_ID:administrator.id,ASSETS:{fetch:()=>new Response("not found",{status:404})}};
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,init={})=>{
  if(String(url).startsWith("https://testproject.supabase.co/auth/v1/user")){
    const token=String(new Headers(init.headers||{}).get("Authorization")||"").replace(/^Bearer\s+/,"");
    const account=token.includes(encode({sub:administrator.id}))?administrator:null;
    const payload=token.split(".")[1];let claims={};try{claims=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));}catch{}
    const resolved=claims.sub===administrator.id?administrator:claims.sub===other.id?other:null;
    return resolved?new Response(JSON.stringify(resolved),{status:200,headers:{"Content-Type":"application/json"}}):new Response("{}",{status:401});
  }
  throw new Error(`Unexpected fetch: ${url}`);
};
function request(path,{account=administrator,stepUp=false,sessionId=SESSION_A,method="GET",body=null,unlock=""}={}){
  const headers=new Headers({Authorization:`Bearer ${tokenFor(account,{stepUp,sessionId})}`,Origin:"https://acms.test",Accept:"application/json"});if(unlock)headers.set("X-ACMS-Maintainer-Unlock",unlock);let payload;
  if(body!==null){headers.set("Content-Type","application/json");payload=JSON.stringify(body);}return new Request(`https://acms.test${path}`,{method,headers,body:payload});
}
async function call(path,options={}){const response=await worker.fetch(request(path,options),env,{waitUntil(){}});const data=await response.json();return {response,data};}
let pass=0;function check(value,label){assert.ok(value,label);pass++;console.log(`PASS — ${label}`);}

try{
  let result=await call("/api/maintainer-status");check(result.response.status===200&&result.data.authorized===true&&result.data.unlocked===false,"Administrator is authorized but tab starts locked");
  result=await call("/api/maintainer-reward-payout-policy",{method:"POST",body:{policy:{enabled:true,minimum_payout_idr:0}}});check(result.response.status===403&&result.data.error.code==="MAINTAINER_UNLOCK_REQUIRED","mutation without tab unlock fails closed");
  result=await call("/api/maintainer-unlock",{method:"POST"});check(result.response.status===403&&result.data.error.code==="STEP_UP_REQUIRED","unlock requires one recent password verification");
  result=await call("/api/maintainer-unlock",{method:"POST",stepUp:true});const unlock=result.data.unlock_token;check(result.response.status===200&&/^[0-9a-f]{64}$/.test(unlock),"recent password creates one tab-memory unlock token");
  result=await call("/api/maintainer-status",{stepUp:true,unlock});check(result.data.unlocked===true,"same token unlocks Maintainer status");
  result=await call("/api/maintainer-reward-payout-policy",{method:"POST",stepUp:true,unlock,body:{policy:{enabled:true,minimum_payout_idr:2500}}});check(result.response.status===200&&result.data.policy.minimum_payout_idr===2500,"same unlock authorizes payout policy mutation without another password or ACC phrase");
  result=await call("/api/maintainer-referral-policy",{method:"POST",stepUp:true,unlock,body:{policy:{reward_percent:5,signup_bonus_days:7,signup_bonus_enabled:true}}});check(result.response.status===200,"same unlock authorizes a second Maintainer action");
  result=await call("/api/maintainer-status",{stepUp:true,sessionId:SESSION_B,unlock});check(result.data.unlocked===false,"unlock token is bound to exact Supabase session_id");
  const serialized=[...r2.map.values()].map(record=>Buffer.from(record.bytes).toString("utf8")).join("\n");check(!serialized.includes(unlock),"raw unlock token is never persisted in R2 records");
  result=await call("/api/maintainer-unlock",{method:"DELETE",stepUp:true,unlock});check(result.response.status===200&&result.data.locked===true,"logout/tab lock can revoke the server unlock record");
  result=await call("/api/maintainer-reward-payout-policy",{method:"POST",stepUp:true,unlock,body:{policy:{enabled:true,minimum_payout_idr:0}}});check(result.response.status===403&&result.data.error.code==="MAINTAINER_UNLOCK_REQUIRED","revoked token cannot authorize later actions");
}finally{globalThis.fetch=originalFetch;}
console.log(`SYSTEM-MAINTAINER-UNLOCK-001A runtime ${pass}/${pass} PASS`);
