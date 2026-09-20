const DEVICE_ID_RE=/^[0-9a-f-]{36}$/i;
const TRIGGER_KEY_RE=/^[0-9a-f]{64}$/i;
const MAX_TRIGGERS_PER_DEVICE=250;
const MAX_ENDPOINT_CHARS=4096;
const RETRY_LIMIT=3;
const RETRY_BASE_MS=60_000;
const DEAD_PUSH_STATUS=new Set([404,410]);
const TRANSIENT_PUSH_STATUS=new Set([408,425,429,500,502,503,504]);
const ALLOWED_PUSH_HOSTS=[
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com"
];
const ALLOWED_PUSH_SUFFIXES=[".push.services.mozilla.com",".notify.windows.com",".push.apple.com"];

function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});}
function fail(code,message,status=400){return json({ok:false,error:{code,message}},status);}
function b64urlToBytes(value){
  const raw=String(value||"").replace(/-/g,"+").replace(/_/g,"/");
  const padded=raw+"=".repeat((4-raw.length%4)%4);
  const binary=atob(padded);const out=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)out[i]=binary.charCodeAt(i);
  return out;
}
function bytesToB64url(bytes){
  let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function textB64url(value){return bytesToB64url(new TextEncoder().encode(String(value)));}
function parseDerEcdsa(signature){
  const bytes=signature instanceof Uint8Array?signature:new Uint8Array(signature);
  if(bytes.length===64)return bytes;
  if(bytes[0]!==0x30)throw new Error("VAPID_SIGNATURE_FORMAT_UNSUPPORTED");
  let offset=2;if(bytes[1]&0x80)offset=2+(bytes[1]&0x7f);
  if(bytes[offset++]!==0x02)throw new Error("VAPID_SIGNATURE_FORMAT_UNSUPPORTED");
  const rLen=bytes[offset++],r=bytes.slice(offset,offset+rLen);offset+=rLen;
  if(bytes[offset++]!==0x02)throw new Error("VAPID_SIGNATURE_FORMAT_UNSUPPORTED");
  const sLen=bytes[offset++],s=bytes.slice(offset,offset+sLen);
  const out=new Uint8Array(64);
  out.set(r.slice(Math.max(0,r.length-32)),32-Math.min(32,r.length));
  out.set(s.slice(Math.max(0,s.length-32)),64-Math.min(32,s.length));
  return out;
}
function pushEndpointAllowed(endpoint){
  try{
    const url=new URL(String(endpoint||""));
    if(url.protocol!=="https:")return false;
    const host=url.hostname.toLowerCase();
    if(!host||host==="localhost"||host.endsWith(".local")||/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)||host.includes(":"))return false;
    return ALLOWED_PUSH_HOSTS.includes(host)||ALLOWED_PUSH_SUFFIXES.some((suffix)=>host.endsWith(suffix));
  }catch{return false;}
}
function vapidConfigured(env){
  return Boolean(String(env.ACMS_VAPID_PUBLIC_KEY||"").trim()&&String(env.ACMS_VAPID_PRIVATE_KEY||"").trim()&&String(env.ACMS_VAPID_SUBJECT||"").trim());
}
async function vapidAuthorization(endpoint,env,now=Date.now()){
  const publicKey=String(env.ACMS_VAPID_PUBLIC_KEY||"").trim();
  const privateKey=String(env.ACMS_VAPID_PRIVATE_KEY||"").trim();
  const subject=String(env.ACMS_VAPID_SUBJECT||"").trim();
  if(!publicKey||!privateKey||!subject)throw new Error("VAPID_NOT_CONFIGURED");
  const pub=b64urlToBytes(publicKey),priv=b64urlToBytes(privateKey);
  if(pub.length!==65||pub[0]!==4||priv.length!==32)throw new Error("VAPID_KEY_INVALID");
  const jwk={kty:"EC",crv:"P-256",x:bytesToB64url(pub.slice(1,33)),y:bytesToB64url(pub.slice(33,65)),d:bytesToB64url(priv),ext:true,key_ops:["sign"]};
  const key=await crypto.subtle.importKey("jwk",jwk,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const header=textB64url(JSON.stringify({typ:"JWT",alg:"ES256"}));
  const payload=textB64url(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+(12*60*60),sub:subject}));
  const unsigned=`${header}.${payload}`;
  const signed=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(unsigned));
  const signature=bytesToB64url(parseDerEcdsa(new Uint8Array(signed)));
  return {authorization:`vapid t=${unsigned}.${signature}, k=${publicKey}`,publicKey};
}
async function sendEmptyPush(endpoint,env){
  const vapid=await vapidAuthorization(endpoint,env);
  let response;
  try{
    response=await fetch(endpoint,{method:"POST",headers:{TTL:"300",Urgency:"high",Authorization:vapid.authorization,"Crypto-Key":`p256ecdsa=${vapid.publicKey}`}});
  }catch(error){return {ok:false,transient:true,status:0,error:String(error?.message||"PUSH_NETWORK_ERROR")};}
  if(response.ok)return {ok:true,status:response.status};
  return {ok:false,status:response.status,dead:DEAD_PUSH_STATUS.has(response.status),transient:TRANSIENT_PUSH_STATUS.has(response.status)};
}
function deviceKey(deviceId){return `device:${deviceId}`;}
function triggerKey(deviceId,triggerId){return `trigger:${deviceId}:${triggerId}`;}
function safeDeviceId(value){const id=String(value||"").trim();return DEVICE_ID_RE.test(id)?id:"";}
function cleanTrigger(row){
  const key=String(row?.trigger_key||"").trim().toLowerCase(),dueAt=Math.trunc(Number(row?.due_at));
  if(!TRIGGER_KEY_RE.test(key)||!Number.isFinite(dueAt)||dueAt<0)return null;
  return {trigger_key:key,due_at:dueAt};
}

export class ACMSBackgroundReminderScheduler {
  constructor(state,env){this.state=state;this.storage=state.storage;this.env=env;}
  async reschedule(){
    const rows=await this.storage.list({prefix:"trigger:"});
    let next=Infinity;
    for(const row of rows.values()){const due=Number(row?.due_at);if(Number.isFinite(due)&&due<next)next=due;}
    if(Number.isFinite(next))await this.storage.setAlarm(Math.max(Date.now()+1000,next));
    else await this.storage.deleteAlarm();
  }
  async subscribe(body){
    const deviceId=safeDeviceId(body?.device_id),endpoint=String(body?.subscription?.endpoint||"").trim();
    if(!deviceId)return fail("INVALID_DEVICE","Device ID tidak valid.",400);
    if(!endpoint||endpoint.length>MAX_ENDPOINT_CHARS||!pushEndpointAllowed(endpoint))return fail("PUSH_ENDPOINT_UNSUPPORTED","Push endpoint browser tidak didukung.",400);
    await this.storage.put(deviceKey(deviceId),{device_id:deviceId,endpoint,expiration_time:Number(body?.subscription?.expirationTime)||null,updated_at:Date.now(),active:true});
    return json({ok:true,device_id:deviceId});
  }
  async sync(body){
    const deviceId=safeDeviceId(body?.device_id);if(!deviceId)return fail("INVALID_DEVICE","Device ID tidak valid.",400);
    const device=await this.storage.get(deviceKey(deviceId));if(!device?.active)return fail("PUSH_SUBSCRIPTION_REQUIRED","Perangkat belum terdaftar untuk background notification.",409);
    const input=Array.isArray(body?.triggers)?body.triggers:[];if(input.length>MAX_TRIGGERS_PER_DEVICE)return fail("TOO_MANY_TRIGGERS",`Maksimal ${MAX_TRIGGERS_PER_DEVICE} trigger per perangkat.`,413);
    const cleaned=[];for(const row of input){const trigger=cleanTrigger(row);if(!trigger)return fail("INVALID_TRIGGER","Metadata trigger tidak valid.",400);cleaned.push(trigger);}
    const existing=await this.storage.list({prefix:`trigger:${deviceId}:`});
    for(const key of existing.keys())await this.storage.delete(key);
    for(const trigger of cleaned)await this.storage.put(triggerKey(deviceId,trigger.trigger_key),{device_id:deviceId,...trigger,attempts:0,updated_at:Date.now()});
    await this.reschedule();
    return json({ok:true,device_id:deviceId,trigger_count:cleaned.length});
  }
  async disable(body){
    const deviceId=safeDeviceId(body?.device_id);if(!deviceId)return fail("INVALID_DEVICE","Device ID tidak valid.",400);
    const rows=await this.storage.list({prefix:`trigger:${deviceId}:`});for(const key of rows.keys())await this.storage.delete(key);
    await this.storage.delete(deviceKey(deviceId));await this.reschedule();return json({ok:true,device_id:deviceId,disabled:true});
  }
  async status(body){
    const deviceId=safeDeviceId(body?.device_id);if(!deviceId)return fail("INVALID_DEVICE","Device ID tidak valid.",400);
    const device=await this.storage.get(deviceKey(deviceId));const rows=await this.storage.list({prefix:`trigger:${deviceId}:`});
    return json({ok:true,device_id:deviceId,subscribed:Boolean(device?.active),trigger_count:rows.size});
  }
  async fetch(request){
    const url=new URL(request.url);let body={};if(request.method!=="GET"){try{body=await request.json();}catch{return fail("INVALID_ARGUMENT","Payload JSON tidak valid.",400);}}
    if(url.pathname.endsWith("/subscribe")&&request.method==="POST")return this.subscribe(body);
    if(url.pathname.endsWith("/sync")&&request.method==="POST")return this.sync(body);
    if(url.pathname.endsWith("/disable")&&request.method==="POST")return this.disable(body);
    if(url.pathname.endsWith("/status")&&request.method==="POST")return this.status(body);
    return fail("NOT_FOUND","Operasi background reminder tidak ditemukan.",404);
  }
  async alarm(){
    const now=Date.now();const rows=await this.storage.list({prefix:"trigger:"});const due=[];
    for(const [key,row] of rows){if(Number(row?.due_at)<=now+1500)due.push([key,row]);}
    due.sort((a,b)=>Number(a[1]?.due_at)-Number(b[1]?.due_at));
    for(const [key,row] of due){
      const device=await this.storage.get(deviceKey(row.device_id));
      if(!device?.active||!device.endpoint){await this.storage.delete(key);continue;}
      let result;
      try{result=await sendEmptyPush(device.endpoint,this.env);}catch(error){result={ok:false,transient:true,status:0,error:String(error?.message||error)};}
      if(result.ok){await this.storage.delete(key);continue;}
      if(result.dead){await this.storage.delete(deviceKey(row.device_id));const deviceRows=await this.storage.list({prefix:`trigger:${row.device_id}:`});for(const deviceTriggerKey of deviceRows.keys())await this.storage.delete(deviceTriggerKey);continue;}
      const attempts=Math.max(0,Number(row.attempts)||0)+1;
      if(result.transient&&attempts<=RETRY_LIMIT){await this.storage.put(key,{...row,attempts,due_at:Date.now()+Math.min(10*60_000,RETRY_BASE_MS*(2**(attempts-1))),updated_at:Date.now()});}
      else await this.storage.delete(key);
    }
    await this.reschedule();
  }
}

export async function handleBackgroundReminderRequest(request,env,authenticate){
  const url=new URL(request.url);if(!url.pathname.startsWith("/api/background-reminder/"))return null;
  if(url.pathname==="/api/background-reminder/config"){
    if(request.method!=="GET")return fail("METHOD_NOT_ALLOWED","Gunakan GET.",405);
    const origin=request.headers.get("Origin");if(origin&&origin!==url.origin)return fail("FORBIDDEN","Origin tidak diizinkan.",403);
    return json({ok:true,contract:"BG-ALARM-PUSH-001",available:Boolean(env.ACMS_BG_REMINDER&&vapidConfigured(env)),vapid_public_key:vapidConfigured(env)?String(env.ACMS_VAPID_PUBLIC_KEY):null});
  }
  if(!env.ACMS_BG_REMINDER)return fail("BACKGROUND_PUSH_UNAVAILABLE","Background scheduler belum dikonfigurasi.",503);
  if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED","Gunakan POST.",405);
  const origin=request.headers.get("Origin");if(origin&&origin!==url.origin)return fail("FORBIDDEN","Origin tidak diizinkan.",403);
  const auth=await authenticate();if(auth?.error)return auth.error;const user=auth?.user;if(!user?.id)return fail("AUTH_REQUIRED","Sesi login diperlukan.",401);
  const stub=env.ACMS_BG_REMINDER.get(env.ACMS_BG_REMINDER.idFromName(String(user.id)));
  let bodyText="";try{bodyText=await request.text();}catch{return fail("INVALID_ARGUMENT","Payload tidak dapat dibaca.",400);}if(bodyText.length>128000)return fail("REQUEST_TOO_LARGE","Payload background reminder terlalu besar.",413);
  return stub.fetch(`https://acms.internal${url.pathname}`,{method:"POST",headers:{"Content-Type":"application/json"},body:bodyText||"{}"});
}

export const __test=Object.freeze({pushEndpointAllowed,cleanTrigger,safeDeviceId,vapidConfigured,vapidAuthorization});
