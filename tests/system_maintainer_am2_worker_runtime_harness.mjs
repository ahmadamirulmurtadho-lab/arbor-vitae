import assert from "node:assert/strict";
import worker from "../worker/index.js";

function b64url(obj){return Buffer.from(JSON.stringify(obj)).toString("base64url");}
function tokenWithAmr(method="password",age=0){const now=Math.floor(Date.now()/1000);return `${b64url({alg:"none",typ:"JWT"})}.${b64url({sub:"founder-1",session_id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",amr:[{method,timestamp:now-age}],iat:now-age})}.sig`;}
class R2Object {constructor(body){this.body=body;} async text(){return this.body;} writeHttpMetadata(){} get httpEtag(){return 'etag';}}
class R2 {constructor(){this.map=new Map();} async put(k,v){this.map.set(k,typeof v==="string"?v:String(v));} async get(k){return this.map.has(k)?new R2Object(this.map.get(k)):null;} async delete(k){if(Array.isArray(k))k.forEach(x=>this.map.delete(x));else this.map.delete(k);}}
const r2=new R2();
const env={ACMS_FOUNDER_USER_ID:"founder-1",ACMS_SUPABASE_URL:"https://test.supabase.co",ACMS_SUPABASE_PUBLISHABLE_KEY:"publishable-key-1234567890",ACMS_USER_ASSETS:r2,GEMINI_API_KEY:"x",ASSETS:{fetch:()=>new Response("asset")}};
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url)=>{
  if(String(url).includes('/auth/v1/user'))return Response.json({id:"founder-1",email:"founder@example.test"});
  return Response.json({output_text:"ok",steps:[],status:"completed"});
};
async function call(path,{method="POST",token=tokenWithAmr(),body,unlock=""}={}){
  const headers={Origin:"https://example.test",Authorization:`Bearer ${token}`,Accept:"application/json"};
  if(unlock)headers["X-ACMS-Maintainer-Unlock"]=unlock;
  if(body!==undefined)headers["Content-Type"]="application/json";
  return worker.fetch(new Request(`https://example.test${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
}
try{
  let r=await call('/api/maintainer-status',{method:'GET'});let j=await r.json();assert.equal(r.status,200);assert.equal(j.version,'am3-tab-unlock');assert.equal(j.unlocked,false);
  r=await call('/api/maintainer-unlock',{token:tokenWithAmr('password',700)});assert.equal(r.status,403);j=await r.json();assert.equal(j.error.code,'STEP_UP_REQUIRED');
  r=await call('/api/maintainer-unlock');assert.equal(r.status,200);j=await r.json();assert.match(j.unlock_token,/^[0-9a-f]{64}$/);const unlock=j.unlock_token;
  r=await call('/api/maintainer-action-authorize',{unlock,body:{action:{tool:'transaction.delete',args:{transaction_id:'x'}}}});assert.equal(r.status,403);j=await r.json();assert.equal(j.error.code,'ACTION_NOT_ALLOWED');
  const action={tool:'category.update',args:{category_id:'cat-1',name:'SM test'}};
  r=await call('/api/maintainer-action-authorize',{unlock,body:{action}});assert.equal(r.status,200);j=await r.json();assert.ok(j.permit_id);const permit=j.permit_id;
  r=await call('/api/maintainer-action-consume',{unlock,body:{permit_id:permit,action}});assert.equal(r.status,200);j=await r.json();assert.equal(j.authorized,true);assert.equal(j.permit_consumed,true);
  r=await call('/api/maintainer-action-consume',{unlock,body:{permit_id:permit,action}});assert.equal(r.status,403);j=await r.json();assert.equal(j.error.code,'PERMIT_NOT_FOUND');
  console.log(JSON.stringify({ok:true,tests:7,one_password_tab_unlock:true,risk_d_blocked:true,one_time_permit:true,replay_blocked:true},null,2));
} finally {globalThis.fetch=originalFetch;}
