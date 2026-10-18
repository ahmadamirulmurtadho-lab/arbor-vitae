"use strict";

export const ADMINISTRATOR_WORK_PACKAGE = "ADMIN-INVITE-001";
export const ADMINISTRATOR_AUTHZ_WORK_PACKAGE = "AUTHZ-ADMIN-001";
export const ADMINISTRATOR_AUDIT_WORK_PACKAGE = "ADMIN-AUDIT-001";
export const ADMINISTRATOR_ROLE_VERSION = "acms.administrator-role.v1";
export const ADMINISTRATOR_INVITE_VERSION = "acms.administrator-invite.v2";
export const ADMINISTRATOR_INVITE_TTL_DAYS = 7;
export const ADMINISTRATOR_MAX_REFERRAL_BPS = 10000;

const ACTIVE_DELEGATED_PERMISSIONS = Object.freeze([
  "system.status",
  "system.unlock",
  "payment.review",
  "payment.action",
  "learning.manage",
  "reward.review",
  "reward.action",
  "admin_chat.manage",
  "account.manage",
  "ami_chat.manage",
  "storage.read",
  "music.manage",
  "provider.observability.read"
]);
const ACTIVE_DELEGATED_PERMISSION_SET = new Set(ACTIVE_DELEGATED_PERMISSIONS);
function checkedPermissions(value){const permissions=value===undefined?[...ACTIVE_DELEGATED_PERMISSIONS]:value;if(!Array.isArray(permissions)||permissions.some(item=>!ACTIVE_DELEGATED_PERMISSION_SET.has(item)))return null;return [...new Set(permissions)];}

function founderId(env){ return String(env?.ACMS_FOUNDER_USER_ID || "").trim(); }
function normalizeEmail(value){ return String(value || "").trim().toLowerCase().slice(0,320); }
function normalizeReferralBps(value,{allowNull=true}={}){
  if((value===null||value===undefined||value==="")&&allowNull)return null;
  const n=Number(value);
  if(!Number.isFinite(n))return null;
  return Math.max(0,Math.min(ADMINISTRATOR_MAX_REFERRAL_BPS,Math.round(n)));
}
function referralPercent(bps){ return bps===null||bps===undefined?null:Number(bps)/100; }
function roleKey(userId){ return `__administrator/role/${String(userId||"").trim()}.json`; }
function inviteKey(inviteId){ return `__administrator/invite/${String(inviteId||"").trim()}.json`; }
function emailIndexKey(emailHash){ return `__administrator/invite-email/${emailHash}.json`; }
function auditKey(){ return `__system_maintainer/audit/administrator/${Date.now()}-${crypto.randomUUID()}.json`; }

async function sha256Hex(value){
  const bytes=new TextEncoder().encode(String(value||""));
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
async function emailHash(email){ return sha256Hex(`ACMS_ADMIN_INVITE_V1:${normalizeEmail(email)}`); }
async function readJson(env,key){
  if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("ADMIN_STORE_UNAVAILABLE"),{code:"ADMIN_STORE_UNAVAILABLE"});
  const object=await env.ACMS_USER_ASSETS.get(key);if(!object)return null;
  try{return JSON.parse(await object.text());}catch{throw Object.assign(new Error("ADMIN_RECORD_INVALID"),{code:"ADMIN_RECORD_INVALID"});}
}
async function putJson(env,key,value,metadata={}){
  if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("ADMIN_STORE_UNAVAILABLE"),{code:"ADMIN_STORE_UNAVAILABLE"});
  await env.ACMS_USER_ASSETS.put(key,JSON.stringify(value,null,2),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:metadata});
}
async function writeAudit(env,record){
  try{await putJson(env,auditKey(),{schema_version:"acms.administrator-audit.v1",work_package:ADMINISTRATOR_AUDIT_WORK_PACKAGE,...record},{purpose:"system-maintainer-audit",record_type:"administrator_audit"});return true;}catch{return false;}
}
function cleanRole(value){
  if(!value||typeof value!=="object")return null;
  const userId=String(value.user_id||"").trim();if(!userId)return null;
  const status=String(value.status||"").toUpperCase();if(!["ACTIVE","REVOKED"].includes(status))return null;
  const bps=normalizeReferralBps(value.referral_reward_bps,{allowNull:true});
  const permissions=checkedPermissions(value.permissions);if(!permissions)return null;
  return Object.freeze({
    version:ADMINISTRATOR_ROLE_VERSION,
    user_id:userId,
    email:normalizeEmail(value.email),
    display_name:String(value.display_name||"").slice(0,120),
    role:"DELEGATED_ADMIN",
    status,
    permissions:Object.freeze([...new Set(permissions)]),
    referral_reward_bps:bps,
    referral_reward_percent:referralPercent(bps),
    invited_by_user_id:String(value.invited_by_user_id||"").slice(0,80)||null,
    invite_id:String(value.invite_id||"").slice(0,80)||null,
    activated_at:typeof value.activated_at==="string"?value.activated_at.slice(0,40):null,
    revoked_at:typeof value.revoked_at==="string"?value.revoked_at.slice(0,40):null,
    revoked_by_user_id:String(value.revoked_by_user_id||"").slice(0,80)||null,
    updated_at:typeof value.updated_at==="string"?value.updated_at.slice(0,40):null
  });
}
function publicRole(role){
  if(!role)return null;
  return {role:role.role,status:role.status,user_id:role.user_id,email:role.email,display_name:role.display_name,permissions:[...role.permissions],referral_reward_bps:role.referral_reward_bps,referral_reward_percent:role.referral_reward_percent,activated_at:role.activated_at,revoked_at:role.revoked_at,updated_at:role.updated_at};
}
function cleanInvite(value){
  if(!value||typeof value!=="object")return null;
  const inviteId=String(value.invite_id||"").trim(),email=normalizeEmail(value.email),hash=String(value.email_hash||"").trim();
  if(!inviteId||!email||!hash)return null;
  const status=String(value.status||"").toUpperCase();if(!["PENDING","ACCEPTED","REJECTED","CANCELLED","EXPIRED"].includes(status))return null;
  const bps=normalizeReferralBps(value.referral_reward_bps,{allowNull:false}),permissions=checkedPermissions(value.permissions);if(!permissions)return null;
  return Object.freeze({
    version:ADMINISTRATOR_INVITE_VERSION,invite_id:inviteId,email,email_hash:hash,status,permissions:Object.freeze(permissions),
    referral_reward_bps:bps===null?0:bps,referral_reward_percent:referralPercent(bps===null?0:bps),
    created_at:typeof value.created_at==="string"?value.created_at.slice(0,40):null,
    expires_at:typeof value.expires_at==="string"?value.expires_at.slice(0,40):null,
    created_by_user_id:String(value.created_by_user_id||"").slice(0,80)||null,
    accepted_at:typeof value.accepted_at==="string"?value.accepted_at.slice(0,40):null,
    accepted_by_user_id:String(value.accepted_by_user_id||"").slice(0,80)||null,
    rejected_at:typeof value.rejected_at==="string"?value.rejected_at.slice(0,40):null,
    rejected_by_user_id:String(value.rejected_by_user_id||"").slice(0,80)||null,
    cancelled_at:typeof value.cancelled_at==="string"?value.cancelled_at.slice(0,40):null,
    cancelled_by_user_id:String(value.cancelled_by_user_id||"").slice(0,80)||null,
    notification_sequence:Math.max(1,Math.min(1000000,Number(value.notification_sequence)||1)),
    last_notification_at:typeof value.last_notification_at==="string"?value.last_notification_at.slice(0,40):null,
    in_app_delivery_status:"AVAILABLE",
    email_delivery_status:"NOT_CONFIGURED",
    updated_at:typeof value.updated_at==="string"?value.updated_at.slice(0,40):null
  });
}
function publicInvite(invite){
  if(!invite)return null;
  return {invite_id:invite.invite_id,email:invite.email,status:invite.status,permissions:[...invite.permissions],referral_reward_bps:invite.referral_reward_bps,referral_reward_percent:invite.referral_reward_percent,created_at:invite.created_at,expires_at:invite.expires_at,accepted_at:invite.accepted_at,rejected_at:invite.rejected_at,cancelled_at:invite.cancelled_at,notification_sequence:invite.notification_sequence,last_notification_at:invite.last_notification_at,in_app_delivery_status:invite.in_app_delivery_status,email_delivery_status:invite.email_delivery_status};
}
function expired(invite,now=Date.now()){
  const ms=Date.parse(String(invite?.expires_at||""));return Number.isFinite(ms)&&ms<=now;
}
async function persistInvite(env,invite){
  await putJson(env,inviteKey(invite.invite_id),invite,{record_type:"administrator_invite",invite_id:invite.invite_id,status:invite.status});
  await putJson(env,emailIndexKey(invite.email_hash),{version:ADMINISTRATOR_INVITE_VERSION,email_hash:invite.email_hash,invite_id:invite.invite_id,status:invite.status,updated_at:invite.updated_at||new Date().toISOString()},{record_type:"administrator_invite_email_index",status:invite.status});
}

export async function readDelegatedAdministrator(env,userId){
  try{return cleanRole(await readJson(env,roleKey(userId)));}catch(error){if(error?.code==="ADMIN_STORE_UNAVAILABLE")throw error;return null;}
}
export async function resolveAdministratorActor(env,user){
  const uid=String(user?.id||"").trim();if(!uid)return Object.freeze({authorized:false,role:"USER",status:"NONE",user_id:"",permissions:Object.freeze([]),is_founder:false,is_delegated:false});
  if(founderId(env)&&uid===founderId(env))return Object.freeze({authorized:true,role:"FOUNDER_ADMIN",status:"ACTIVE",user_id:uid,email:normalizeEmail(user?.email),permissions:Object.freeze(["*"]),is_founder:true,is_delegated:false,referral_reward_bps:null,referral_reward_percent:null});
  const role=await readDelegatedAdministrator(env,uid);
  if(role?.status==="ACTIVE")return Object.freeze({authorized:true,role:"DELEGATED_ADMIN",status:"ACTIVE",user_id:uid,email:role.email||normalizeEmail(user?.email),display_name:role.display_name||String(user?.user_metadata?.full_name||user?.user_metadata?.name||"").slice(0,120),permissions:role.permissions,is_founder:false,is_delegated:true,referral_reward_bps:role.referral_reward_bps,referral_reward_percent:role.referral_reward_percent});
  return Object.freeze({authorized:false,role:"USER",status:role?.status||"NONE",user_id:uid,email:normalizeEmail(user?.email),permissions:Object.freeze([]),is_founder:false,is_delegated:false,referral_reward_bps:null,referral_reward_percent:null});
}
export function administratorHasPermission(actor,permission){
  if(!actor?.authorized)return false;
  if(actor.is_founder)return true;
  return ACTIVE_DELEGATED_PERMISSION_SET.has(String(permission||""))&&actor.permissions?.includes(String(permission))===true;
}
export function delegatedAdministratorPermissions(){ return Object.freeze([...ACTIVE_DELEGATED_PERMISSIONS]); }
export async function readAdministratorReferralRateOverride(env,userId){
  const role=await readDelegatedAdministrator(env,userId);
  if(role?.status!=="ACTIVE"||role.referral_reward_bps===null)return null;
  return Object.freeze({reward_bps:role.referral_reward_bps,reward_percent:role.referral_reward_percent,rate_source:"ADMIN_PERSONAL",role_version:role.version});
}

export async function findPendingAdministratorInviteForUser(env,user){
  const email=normalizeEmail(user?.email);if(!email)return null;
  const hash=await emailHash(email),index=await readJson(env,emailIndexKey(hash));if(!index?.invite_id)return null;
  const invite=cleanInvite(await readJson(env,inviteKey(index.invite_id)));if(!invite||invite.email!==email||invite.status!=="PENDING")return null;
  if(expired(invite)){
    const now=new Date().toISOString(),next={...invite,status:"EXPIRED",updated_at:now};await persistInvite(env,next);return null;
  }
  return invite;
}
export async function createAdministratorInvite(env,{email,referral_reward_bps,actor_user_id,permissions:requestedPermissions}={}){
  const permissions=checkedPermissions(requestedPermissions);if(!permissions)throw Object.assign(new Error('ADMIN_PERMISSIONS_INVALID'),{code:'ADMIN_PERMISSIONS_INVALID',status:400});
  const normalized=normalizeEmail(email);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized))throw Object.assign(new Error("Email Administrator tidak valid."),{code:"ADMIN_INVITE_EMAIL_INVALID"});
  const bps=normalizeReferralBps(referral_reward_bps,{allowNull:false});if(bps===null)throw Object.assign(new Error("Komisi referral Administrator tidak valid."),{code:"ADMIN_COMMISSION_INVALID"});
  const hash=await emailHash(normalized),existingIndex=await readJson(env,emailIndexKey(hash));
  if(existingIndex?.invite_id){const existing=cleanInvite(await readJson(env,inviteKey(existingIndex.invite_id)));if(existing?.status==="PENDING"&&!expired(existing))throw Object.assign(new Error("Undangan untuk email ini masih aktif."),{code:"ADMIN_INVITE_ALREADY_PENDING"});}
  const now=new Date(),inviteId=crypto.randomUUID(),invite={version:ADMINISTRATOR_INVITE_VERSION,invite_id:inviteId,email:normalized,email_hash:hash,status:"PENDING",permissions,referral_reward_bps:bps,created_at:now.toISOString(),expires_at:new Date(now.getTime()+ADMINISTRATOR_INVITE_TTL_DAYS*86400000).toISOString(),created_by_user_id:String(actor_user_id||"").trim(),accepted_at:null,accepted_by_user_id:null,rejected_at:null,rejected_by_user_id:null,cancelled_at:null,cancelled_by_user_id:null,notification_sequence:1,last_notification_at:now.toISOString(),in_app_delivery_status:"AVAILABLE",email_delivery_status:"NOT_CONFIGURED",updated_at:now.toISOString()};
  await persistInvite(env,invite);await writeAudit(env,{changed_at:now.toISOString(),actor_user_id:String(actor_user_id||""),action:"INVITE_ADMINISTRATOR",target_email:normalized,before:null,after:publicInvite(cleanInvite(invite))});return cleanInvite(invite);
}
export async function cancelAdministratorInvite(env,{invite_id,actor_user_id}={}){
  const invite=cleanInvite(await readJson(env,inviteKey(invite_id)));if(!invite)throw Object.assign(new Error("Undangan Administrator tidak ditemukan."),{code:"ADMIN_INVITE_NOT_FOUND"});
  if(invite.status!=="PENDING")return invite;
  const now=new Date().toISOString(),next={...invite,status:"CANCELLED",cancelled_at:now,cancelled_by_user_id:String(actor_user_id||""),updated_at:now};await persistInvite(env,next);await writeAudit(env,{changed_at:now,actor_user_id:String(actor_user_id||""),action:"CANCEL_ADMINISTRATOR_INVITE",target_email:invite.email,before:publicInvite(invite),after:publicInvite(cleanInvite(next))});return cleanInvite(next);
}
export async function resendAdministratorInviteNotification(env,{invite_id,actor_user_id}={}){
  const invite=cleanInvite(await readJson(env,inviteKey(invite_id)));if(!invite)throw Object.assign(new Error("Undangan Administrator tidak ditemukan."),{code:"ADMIN_INVITE_NOT_FOUND"});
  if(invite.status!=="PENDING"||expired(invite))throw Object.assign(new Error("Hanya undangan aktif yang dapat dikirim ulang."),{code:"ADMIN_INVITE_NOT_PENDING"});
  const now=new Date().toISOString(),next={...invite,notification_sequence:invite.notification_sequence+1,last_notification_at:now,in_app_delivery_status:"AVAILABLE",email_delivery_status:"NOT_CONFIGURED",updated_at:now};
  await persistInvite(env,next);await writeAudit(env,{changed_at:now,actor_user_id:String(actor_user_id||""),action:"RESEND_ADMINISTRATOR_INVITE_NOTIFICATION",target_email:invite.email,before:publicInvite(invite),after:publicInvite(cleanInvite(next))});return cleanInvite(next);
}
export async function acceptAdministratorInvite(env,user){
  const invite=await findPendingAdministratorInviteForUser(env,user);if(!invite)throw Object.assign(new Error("Tidak ada undangan Administrator aktif untuk akun ini."),{code:"ADMIN_INVITE_NOT_FOUND"});
  const uid=String(user?.id||"").trim(),now=new Date().toISOString();if(!uid)throw Object.assign(new Error("Akun tidak valid."),{code:"ADMIN_INVITE_USER_INVALID"});
  const prior=await readDelegatedAdministrator(env,uid);
  const role={version:ADMINISTRATOR_ROLE_VERSION,user_id:uid,email:normalizeEmail(user.email),display_name:String(user?.user_metadata?.full_name||user?.user_metadata?.name||"").slice(0,120),role:"DELEGATED_ADMIN",status:"ACTIVE",permissions:[...invite.permissions],referral_reward_bps:invite.referral_reward_bps,invited_by_user_id:invite.created_by_user_id,invite_id:invite.invite_id,activated_at:prior?.activated_at||now,revoked_at:null,revoked_by_user_id:null,updated_at:now};
  await putJson(env,roleKey(uid),role,{record_type:"administrator_role",owner_id:uid,status:"ACTIVE"});
  const accepted={...invite,status:"ACCEPTED",accepted_at:now,accepted_by_user_id:uid,updated_at:now};await persistInvite(env,accepted);
  await writeAudit(env,{changed_at:now,actor_user_id:uid,action:"ACCEPT_ADMINISTRATOR_INVITE",target_user_id:uid,target_email:role.email,before:publicRole(prior),after:publicRole(cleanRole(role)),invite:publicInvite(cleanInvite(accepted))});
  return Object.freeze({role:cleanRole(role),invite:cleanInvite(accepted)});
}
export async function rejectAdministratorInvite(env,user){
  const invite=await findPendingAdministratorInviteForUser(env,user);if(!invite)throw Object.assign(new Error("Tidak ada undangan Administrator aktif untuk akun ini."),{code:"ADMIN_INVITE_NOT_FOUND"});
  const uid=String(user?.id||"").trim(),email=normalizeEmail(user?.email);if(!uid||email!==invite.email)throw Object.assign(new Error("Akun ini tidak cocok dengan undangan Administrator."),{code:"ADMIN_INVITE_EMAIL_MISMATCH"});
  const now=new Date().toISOString(),next={...invite,status:"REJECTED",rejected_at:now,rejected_by_user_id:uid,updated_at:now};
  await persistInvite(env,next);await writeAudit(env,{changed_at:now,actor_user_id:uid,action:"REJECT_ADMINISTRATOR_INVITE",target_user_id:uid,target_email:email,before:publicInvite(invite),after:publicInvite(cleanInvite(next))});return cleanInvite(next);
}
export async function revokeDelegatedAdministrator(env,{user_id,actor_user_id}={}){
  const uid=String(user_id||"").trim(),role=await readDelegatedAdministrator(env,uid);if(!role)throw Object.assign(new Error("Administrator tidak ditemukan."),{code:"ADMINISTRATOR_NOT_FOUND"});
  if(role.status==="REVOKED")return role;
  const now=new Date().toISOString(),next={...role,status:"REVOKED",revoked_at:now,revoked_by_user_id:String(actor_user_id||""),updated_at:now};await putJson(env,roleKey(uid),next,{record_type:"administrator_role",owner_id:uid,status:"REVOKED"});await writeAudit(env,{changed_at:now,actor_user_id:String(actor_user_id||""),action:"REVOKE_ADMINISTRATOR",target_user_id:uid,target_email:role.email,before:publicRole(role),after:publicRole(cleanRole(next))});return cleanRole(next);
}
export async function updateAdministratorReferralCommission(env,{user_id,referral_reward_bps,actor_user_id}={}){
  const uid=String(user_id||"").trim(),role=await readDelegatedAdministrator(env,uid);if(!role||role.status!=="ACTIVE")throw Object.assign(new Error("Administrator aktif tidak ditemukan."),{code:"ADMINISTRATOR_NOT_FOUND"});
  const bps=normalizeReferralBps(referral_reward_bps,{allowNull:false});if(bps===null)throw Object.assign(new Error("Komisi referral Administrator tidak valid."),{code:"ADMIN_COMMISSION_INVALID"});
  const now=new Date().toISOString(),next={...role,referral_reward_bps:bps,updated_at:now};await putJson(env,roleKey(uid),next,{record_type:"administrator_role",owner_id:uid,status:"ACTIVE"});await writeAudit(env,{changed_at:now,actor_user_id:String(actor_user_id||""),action:"UPDATE_ADMIN_REFERRAL_COMMISSION",target_user_id:uid,target_email:role.email,before:publicRole(role),after:publicRole(cleanRole(next))});return cleanRole(next);
}
async function listPrefix(env,prefix,{limit=1000}={}){
  if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("ADMIN_STORE_UNAVAILABLE"),{code:"ADMIN_STORE_UNAVAILABLE"});
  const out=[];let cursor;
  do{const page=await env.ACMS_USER_ASSETS.list({prefix,limit:Math.min(1000,Math.max(1,limit-out.length)),...(cursor?{cursor}:{})});for(const item of page.objects||[]){if(out.length>=limit)break;try{const object=await env.ACMS_USER_ASSETS.get(item.key);if(object)out.push(JSON.parse(await object.text()));}catch{}}cursor=page.truncated&&out.length<limit?page.cursor:null;}while(cursor);
  return out;
}
export async function listAdministrators(env){
  const rows=(await listPrefix(env,"__administrator/role/",{limit:500})).map(cleanRole).filter(Boolean).sort((a,b)=>String(a.display_name||a.email).localeCompare(String(b.display_name||b.email),"id"));
  return Object.freeze(rows.map(publicRole));
}
export async function listAdministratorInvites(env){
  const rows=(await listPrefix(env,"__administrator/invite/",{limit:500})).map(cleanInvite).filter(Boolean).sort((a,b)=>Date.parse(b.created_at||0)-Date.parse(a.created_at||0));
  return Object.freeze(rows.map(publicInvite));
}
export function publicAdministratorActor(actor){
  if(!actor)return null;
  return Object.freeze({authorized:Boolean(actor.authorized),role:String(actor.role||"USER"),status:String(actor.status||"NONE"),user_id:String(actor.user_id||""),email:String(actor.email||""),display_name:String(actor.display_name||""),is_founder:Boolean(actor.is_founder),is_delegated:Boolean(actor.is_delegated),permissions:Object.freeze(Array.isArray(actor.permissions)?[...actor.permissions]:[]),referral_reward_bps:actor.referral_reward_bps??null,referral_reward_percent:actor.referral_reward_percent??null});
}
