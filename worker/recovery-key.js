// Account recovery v2 shares the existing recovery bridge; legacy Vault proof stays readable.
const PREFIX = '__auth/recovery-key/';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (code, status=409) => Object.assign(Error(code), {code,status});
const keyPath = id => { if(!uuid.test(id))throw fail('RECOVERY_ID_INVALID',400); return PREFIX+id+'.json'; };
export const recoveryEligible = user => user?.app_metadata?.recovery_key_onboarding === '055';
export async function readRecoveryKey(env,id){
  if(!env.ACMS_USER_ASSETS)throw fail('RECOVERY_STORE_UNAVAILABLE',503);
  const object=await env.ACMS_USER_ASSETS.get(keyPath(id));
  return object ? {record:await object.json(),etag:object.etag} : {record:null,etag:null};
}
async function cas(env,id,value,etag){
  const result=await env.ACMS_USER_ASSETS.put(keyPath(id),JSON.stringify(value),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'no-store'}});
  if(!result)throw fail('RECOVERY_REVISION_CHANGED');
  return result;
}
export async function recoveryDigest(id,salt,key){
  const raw=String(key||'').replace(/[\s-]/g,'').toLowerCase();
  if(!/^[a-f0-9]{64}$/.test(raw))throw fail('RECOVERY_NOT_VERIFIED',400);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`ARBOR-RECOVERY-v2|${id}|${salt}|${raw}`));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
function constantEqual(a,b){let mismatch=a.length^b.length;for(let i=0;i<64;i++)mismatch|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return mismatch===0;}
export function recoveryStatus(user,record){
  return {required:recoveryEligible(user),issued:Boolean(record),acknowledged:Boolean(record?.acknowledged_at),revision:record?.revision||null,state:record?.state||'MISSING',issued_at:record?.issued_at||null};
}
export async function issueRecoveryKey(env,user,{regenerate=false,expectedRevision=null,reauthenticated=false}={}){
  const current=await readRecoveryKey(env,user.id);
  if(!recoveryEligible(user)&&!current.record&&!reauthenticated)throw fail('RECOVERY_REAUTH_REQUIRED',403);
  if(current.record&&!regenerate)throw fail('RECOVERY_ALREADY_ISSUED');
  if(regenerate&&(!reauthenticated||!current.record||current.record.revision!==expectedRevision))throw fail('RECOVERY_REAUTH_REQUIRED',403);
  // A password mutation may still be in flight. Never release this fence by timeout.
  if(current.record?.state==='RECOVERING')throw fail('RECOVERY_OPERATION_UNCERTAIN');
  const raw=crypto.getRandomValues(new Uint8Array(32));
  const key=Array.from(raw,b=>b.toString(16).padStart(2,'0')).join('');raw.fill(0);
  const salt=crypto.randomUUID(),record={version:2,revision:crypto.randomUUID(),salt,verifier:await recoveryDigest(user.id,salt,key),state:'ISSUED',issued_at:new Date().toISOString(),acknowledged_at:null};
  await cas(env,user.id,record,current.etag);
  return {...recoveryStatus(user,record),recovery_key:key.match(/.{1,8}/g).join('-')};
}
export async function acknowledgeRecoveryKey(env,user,revision){
  const current=await readRecoveryKey(env,user.id);
  if(!current.record||current.record.revision!==revision||current.record.state!=='ISSUED')throw fail('RECOVERY_REVISION_CHANGED');
  if(!current.record.acknowledged_at){current.record.acknowledged_at=new Date().toISOString();await cas(env,user.id,current.record,current.etag);}
  return recoveryStatus(user,current.record);
}
export async function claimRecoveryKey(env,id,key){
  const current=await readRecoveryKey(env,id);
  if(!current.record)return null;
  if(current.record.state!=='ISSUED'||!constantEqual(await recoveryDigest(id,current.record.salt,key),current.record.verifier))throw fail('RECOVERY_NOT_VERIFIED',400);
  const next={...current.record,state:'RECOVERING',operation_id:crypto.randomUUID(),started_at:new Date().toISOString()};
  const result=await cas(env,id,next,current.etag);
  return {record:next,etag:result.etag};
}
export async function completeRecoveryKey(env,id,claim){
  await cas(env,id,{...claim.record,state:'CONSUMED',verifier:null,consumed_at:new Date().toISOString(),acknowledged_at:null},claim.etag);
}

export async function releaseRejectedRecoveryKey(env,id,claim){
  const {operation_id,started_at,...record}=claim.record;
  await cas(env,id,{...record,state:'ISSUED'},claim.etag);
}
