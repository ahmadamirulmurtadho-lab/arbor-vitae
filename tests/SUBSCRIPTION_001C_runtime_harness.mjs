import worker from '../worker/index.js';

const enc=(obj)=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const STEP_TS=Math.floor(Date.now()/1000);
function tokenFor(user,{stepUp=false}={}){
  const payload={sub:user.id,email:user.email,session_id:user===founder?'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',amr:stepUp?[{method:'password',timestamp:STEP_TS}]:[]};
  return `${enc({alg:'none',typ:'JWT'})}.${enc(payload)}.sig-${user.id}-${stepUp?'step':'plain'}`;
}

class FakeR2Object {
  constructor(key,entry){this.key=key;this.entry=entry;this.httpEtag='"fake-etag"';this.httpMetadata=entry.httpMetadata||{};this.customMetadata=entry.customMetadata||{};}
  async text(){return Buffer.from(this.entry.bytes).toString('utf8');}
  get body(){return new Blob([this.entry.bytes],{type:this.httpMetadata.contentType||'application/octet-stream'}).stream();}
  writeHttpMetadata(headers){if(this.httpMetadata.contentType)headers.set('Content-Type',this.httpMetadata.contentType);if(this.httpMetadata.cacheControl)headers.set('Cache-Control',this.httpMetadata.cacheControl);}
}
class FakeR2 {
  constructor(){this.map=new Map();}
  async get(key){const entry=this.map.get(String(key));return entry?new FakeR2Object(String(key),entry):null;}
  async put(key,value,options={}){let bytes;if(typeof value==='string')bytes=Buffer.from(value);else if(value instanceof ArrayBuffer)bytes=Buffer.from(value);else if(ArrayBuffer.isView(value))bytes=Buffer.from(value.buffer,value.byteOffset,value.byteLength);else if(value instanceof Blob)bytes=Buffer.from(await value.arrayBuffer());else bytes=Buffer.from(String(value));this.map.set(String(key),{bytes,httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}});}
  async delete(keys){if(Array.isArray(keys)){for(const key of keys)this.map.delete(String(key));}else this.map.delete(String(keys));}
  async list({prefix='',limit=1000}={}){const keys=[...this.map.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit);return {objects:keys.map(key=>({key})),truncated:[...this.map.keys()].filter(k=>k.startsWith(prefix)).length>keys.length};}
  async json(key){const obj=await this.get(key);return obj?JSON.parse(await obj.text()):null;}
}

const founder={id:'11111111-1111-4111-8111-111111111111',email:'admin@example.com',created_at:'2026-01-01T00:00:00.000Z',user_metadata:{full_name:'Administrator'}};
const userA={id:'22222222-2222-4222-8222-222222222222',email:'new@example.com',created_at:'2026-08-24T15:10:00.000Z',user_metadata:{full_name:'User Baru'}};
const userB={id:'33333333-3333-4333-8333-333333333333',email:'hold@example.com',created_at:'2026-08-24T15:11:00.000Z',user_metadata:{full_name:'User Hold'}};
const userC={id:'44444444-4444-4444-8444-444444444444',email:'queue@example.com',created_at:'2026-08-24T15:12:00.000Z',user_metadata:{full_name:'User Queue'}};
const users=new Map();
for(const u of [founder,userA,userB,userC]){users.set(tokenFor(u),u);users.set(tokenFor(u,{stepUp:true}),u);}
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,init={})=>{
  if(String(url).startsWith('https://testproject.supabase.co/auth/v1/user')){
    const auth=new Headers(init.headers||{}).get('Authorization')||'';const token=auth.replace(/^Bearer\s+/,'');const user=users.get(token);return user?new Response(JSON.stringify(user),{status:200,headers:{'Content-Type':'application/json'}}):new Response('{}',{status:401});
  }
  throw new Error(`Unexpected external fetch in runtime harness: ${url}`);
};

const r2=new FakeR2();
const env={ACMS_USER_ASSETS:r2,ACMS_SUPABASE_URL:'https://testproject.supabase.co',ACMS_SUPABASE_PUBLISHABLE_KEY:'public-test-key',ACMS_FOUNDER_USER_ID:founder.id,ACMS_ACCESS_GATE_CUTOFF_ISO:'2026-08-24T14:55:00.000Z',ASSETS:{fetch:()=>new Response('not found',{status:404})}};
let maintainerUnlock='';
const req=(path,{user=userA,stepUp=false,method='GET',body=null,unlock=maintainerUnlock}={})=>{const headers=new Headers({Authorization:`Bearer ${tokenFor(user,{stepUp})}`,Accept:'application/json'});if(unlock)headers.set('X-ACMS-Maintainer-Unlock',unlock);let payload=body;if(body&&!(body instanceof FormData)){headers.set('Content-Type','application/json');payload=JSON.stringify(body);}return new Request(`https://acms.test${path}`,{method,headers,body:payload});};
const call=async(path,opts={})=>{const res=await worker.fetch(req(path,opts),env,{waitUntil(){}});let data=null;const ct=res.headers.get('content-type')||'';if(ct.includes('application/json'))data=await res.json();return {res,data};};
const checks=[];function ok(name,condition,detail=''){if(!condition){console.error('FAIL',name,detail);process.exitCode=1}else console.log('PASS',name);checks.push(Boolean(condition));}
async function latest(user){const ptr=await r2.json(`__payment/latest/${user.id}.json`);return ptr?await r2.json(ptr.submission_key):null;}
async function entitlement(user){return r2.json(`__access/subscription/${user.id}.json`);}
async function setLatestDeadlinePast(user){const item=await latest(user);item.auto_activate_at=new Date(Date.now()-60_000).toISOString();await r2.put(`__payment/submission/${user.id}/${item.submission_id}.json`,JSON.stringify(item),{httpMetadata:{contentType:'application/json'}});return item;}
function pngFile(){const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0,73,72,68,82]);return new File([bytes],'proof.png',{type:'image/png'});}
async function uploadProof(user){const form=new FormData();form.set('display_name',user.user_metadata.full_name);form.set('proof',pngFile());return call('/api/payment/proof',{user,method:'POST',body:form});}
async function maintainerAction(item,action,extra={}){return call('/api/maintainer-subscription-action',{user:founder,stepUp:true,method:'POST',body:{action,user_id:item.user_id,submission_id:item.submission_id,...((action==='APPROVE'||action==='REWARD')?{confirmed_payment_amount_idr:75000}:{}),...extra}});}

try{
  const unlocked=await call('/api/maintainer-unlock',{user:founder,stepUp:true,method:'POST',unlock:''});maintainerUnlock=String(unlocked.data?.unlock_token||'');ok('Administrator verifies password once for all subscription actions',unlocked.res.status===200&&/^[0-9a-f]{64}$/.test(maintainerUnlock));
  let x=await call('/api/access/status',{user:userA});ok('new account is payment required',x.res.status===200&&x.data?.access?.status==='PAYMENT_REQUIRED'&&!x.data.access.allowed,JSON.stringify(x.data));
  x=await uploadProof(userA);ok('proof upload creates pending review',x.res.status===201&&x.data?.submission?.status==='PENDING_REVIEW');
  x=await uploadProof(userA);ok('duplicate proof blocked while pending',x.res.status===409&&x.data?.error?.code==='ACCESS_REVIEW_REQUIRED',JSON.stringify(x.data));
  const aPending=await setLatestDeadlinePast(userA);x=await call('/api/access/status',{user:userA});const aAuto=await entitlement(userA),aSubAuto=await latest(userA);ok('past deadline auto activates on authenticated status check',x.data?.access?.status==='AUTO_ACTIVE_UNVERIFIED'&&x.data?.access?.allowed===true);ok('auto activation persists one-month finite window',aAuto?.valid_from&&aAuto?.valid_until&&!aAuto?.lifetime&&Date.parse(aAuto.valid_until)>Date.parse(aAuto.valid_from));
  const originalFrom=aAuto.valid_from,originalUntil=aAuto.valid_until;x=await maintainerAction({...aSubAuto,user_id:userA.id},'APPROVE');const aVerified=await entitlement(userA),aSubVerified=await latest(userA);ok('admin verification after auto does not extend subscription',x.res.status===200&&aVerified.valid_from===originalFrom&&aVerified.valid_until===originalUntil);ok('admin verification converts unverified access to active',aVerified.status==='ACTIVE'&&aVerified.activation_method==='ADMIN_VERIFIED_AFTER_AUTO'&&aSubVerified.status==='APPROVED');

  x=await call('/api/access/status',{user:userB});x=await uploadProof(userB);let b=await latest(userB);x=await maintainerAction({...b,user_id:userB.id},'HOLD');ok('hold moves access and proof to on-hold',x.res.status===200&&(await entitlement(userB)).status==='ON_HOLD'&&(await latest(userB)).status==='ON_HOLD');x=await maintainerAction({...await latest(userB),user_id:userB.id},'HOLD');ok('invalid repeated hold is rejected by transition guard',x.res.status===409&&x.data?.error?.code==='INVALID_SUBSCRIPTION_TRANSITION');x=await maintainerAction({...await latest(userB),user_id:userB.id},'REJECT');ok('reject returns user to payment required',x.res.status===200&&(await entitlement(userB)).status==='PAYMENT_REQUIRED'&&(await latest(userB)).status==='REJECTED');

  x=await uploadProof(userB);b=await latest(userB);x=await maintainerAction({...b,user_id:userB.id},'APPROVE',{access_mode:'LIFETIME'});ok('administrator can approve lifetime access',x.res.status===200&&(await entitlement(userB)).status==='LIFETIME'&&(await entitlement(userB)).lifetime===true);x=await maintainerAction({...await latest(userB),user_id:userB.id},'SUSPEND');ok('administrator can suspend active lifetime access',x.res.status===200&&(await entitlement(userB)).status==='SUSPENDED');

  x=await call('/api/access/status',{user:userC});x=await uploadProof(userC);await setLatestDeadlinePast(userC);x=await call('/api/maintainer-payment-submissions',{user:founder});const queueItem=x.data?.submissions?.find(i=>i.user_id===userC.id);ok('maintainer queue reconciles overdue auto activation without user refresh',x.res.status===200&&queueItem?.status==='AUTO_ACTIVE_UNVERIFIED'&&queueItem?.access_status==='AUTO_ACTIVE_UNVERIFIED',JSON.stringify(queueItem));

  const expired={...(await entitlement(userA)),status:'ACTIVE',lifetime:false,valid_until:new Date(Date.now()-1000).toISOString()};await r2.put(`__access/subscription/${userA.id}.json`,JSON.stringify(expired),{httpMetadata:{contentType:'application/json'}});x=await call('/api/access/status',{user:userA});ok('finite active entitlement reconciles to expired',x.data?.access?.status==='EXPIRED'&&!x.data?.access?.allowed);x=await uploadProof(userA);ok('expired account can submit renewal proof',x.res.status===201&&x.data?.submission?.status==='PENDING_REVIEW');
} finally {globalThis.fetch=originalFetch;}

const passed=checks.filter(Boolean).length;console.log(`SUBSCRIPTION-001C runtime ${passed}/${checks.length} PASS`);if(passed!==checks.length)process.exit(1);
