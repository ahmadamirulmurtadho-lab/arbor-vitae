"use strict";

export const TEMP_MEDIA_WORK_PACKAGE = "PRIV-TEMP-MEDIA-002";
export const TEMP_MEDIA_PURGE_WORK_PACKAGE = "MEDIA-PURGE-001";
export const TEMP_MEDIA_TTL_SECONDS = 30 * 60;
export const TEMP_MEDIA_TTL_MS = TEMP_MEDIA_TTL_SECONDS * 1000;
export const TEMP_MEDIA_PREFIX = "__ephemeral_media/v2/";

function mediaId(){return crypto.randomUUID();}
function key(userId,id){return `${TEMP_MEDIA_PREFIX}${String(userId||"").trim()}/${String(id||"").trim()}`;}
function safeName(value){return String(value||"upload").replace(/[\r\n\0]/g,"").slice(0,160)||"upload";}
function safeMime(value){return String(value||"application/octet-stream").split(";")[0].trim().toLowerCase().slice(0,120)||"application/octet-stream";}
function safeCapability(value){return ["document","vision","transcription"].includes(String(value||""))?String(value):"";}
function safePersona(value){return ["ami","fifi","fafa"].includes(String(value||""))?String(value):"";}
function expiredAtMs(meta){const n=Number(meta?.expires_at_ms||0);if(Number.isFinite(n)&&n>0)return n;const parsed=Date.parse(String(meta?.expires_at||""));return Number.isFinite(parsed)?parsed:0;}
function publicRef(meta){return Object.freeze({media_id:String(meta.media_id||""),capability:String(meta.capability||""),persona_id:String(meta.persona_id||""),display_name:String(meta.display_name||""),mime:String(meta.mime||""),size:Number(meta.size||0),created_at:String(meta.created_at||""),expires_at:String(meta.expires_at||""),ttl_seconds:TEMP_MEDIA_TTL_SECONDS,temporary_cloudflare_storage:true});}

function requireStore(env){if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("TEMP_MEDIA_STORE_UNAVAILABLE"),{code:"TEMP_MEDIA_STORE_UNAVAILABLE"});return env.ACMS_USER_ASSETS;}

export async function storeTemporaryMedia(env,{user_id,bytes,mime,name,capability,persona_id}={}){
  const store=requireStore(env),uid=String(user_id||"").trim(),cap=safeCapability(capability),persona=safePersona(persona_id);if(!uid||!cap||!persona)throw Object.assign(new Error("TEMP_MEDIA_INVALID_ARGUMENT"),{code:"TEMP_MEDIA_INVALID_ARGUMENT"});
  const buffer=bytes instanceof ArrayBuffer?bytes:bytes?.buffer instanceof ArrayBuffer?bytes.buffer:null;if(!buffer||buffer.byteLength<=0)throw Object.assign(new Error("TEMP_MEDIA_INVALID_ARGUMENT"),{code:"TEMP_MEDIA_INVALID_ARGUMENT"});
  const id=mediaId(),createdMs=Date.now(),expiresMs=createdMs+TEMP_MEDIA_TTL_MS,meta={media_id:id,user_id:uid,capability:cap,persona_id:persona,display_name:safeName(name),mime:safeMime(mime),size:buffer.byteLength,created_at:new Date(createdMs).toISOString(),expires_at:new Date(expiresMs).toISOString(),expires_at_ms:String(expiresMs),schema_version:"acms.ephemeral-media.v2"};
  await store.put(key(uid,id),buffer,{httpMetadata:{contentType:meta.mime,cacheControl:"private, no-store, max-age=0"},customMetadata:{media_id:id,owner_id:uid,capability:cap,persona_id:persona,display_name:encodeURIComponent(meta.display_name).slice(0,500),expires_at:meta.expires_at,expires_at_ms:String(expiresMs),record_type:"ephemeral_media_v2",work_package:TEMP_MEDIA_WORK_PACKAGE}});
  return publicRef(meta);
}

function metaFromObject(object,userId,id){
  const m=object?.customMetadata||{};return {media_id:String(m.media_id||id||""),user_id:String(m.owner_id||userId||""),capability:String(m.capability||""),persona_id:String(m.persona_id||""),display_name:(()=>{try{return decodeURIComponent(String(m.display_name||"upload"));}catch{return String(m.display_name||"upload");}})(),mime:String(object?.httpMetadata?.contentType||object?.httpMetadata?.content_type||"application/octet-stream"),size:Number(object?.size||0),created_at:null,expires_at:String(m.expires_at||""),expires_at_ms:String(m.expires_at_ms||"")};
}

export async function readTemporaryMedia(env,{user_id,media_id,capability=null,persona_id=null}={}){
  const store=requireStore(env),uid=String(user_id||"").trim(),id=String(media_id||"").trim();if(!uid||!/^[0-9a-f-]{36}$/i.test(id))throw Object.assign(new Error("TEMP_MEDIA_INVALID_ARGUMENT"),{code:"TEMP_MEDIA_INVALID_ARGUMENT"});
  const object=await store.get(key(uid,id));if(!object)throw Object.assign(new Error("TEMP_MEDIA_NOT_FOUND"),{code:"TEMP_MEDIA_NOT_FOUND"});
  const meta=metaFromObject(object,uid,id),expiry=expiredAtMs(meta);
  if(!expiry||Date.now()>=expiry){try{await store.delete(key(uid,id));}catch{}throw Object.assign(new Error("TEMP_MEDIA_EXPIRED"),{code:"TEMP_MEDIA_EXPIRED"});}
  if(capability&&String(capability)!==meta.capability)throw Object.assign(new Error("TEMP_MEDIA_SCOPE_MISMATCH"),{code:"TEMP_MEDIA_SCOPE_MISMATCH"});
  if(persona_id&&String(persona_id)!==meta.persona_id)throw Object.assign(new Error("TEMP_MEDIA_SCOPE_MISMATCH"),{code:"TEMP_MEDIA_SCOPE_MISMATCH"});
  const bytes=await object.arrayBuffer();return Object.freeze({ref:publicRef({...meta,size:bytes.byteLength}),bytes,mime:meta.mime,name:meta.display_name});
}

export async function deleteTemporaryMedia(env,{user_id,media_id,reason="USER_DELETE"}={}){
  const store=requireStore(env),uid=String(user_id||"").trim(),id=String(media_id||"").trim();if(!uid||!/^[0-9a-f-]{36}$/i.test(id))return Object.freeze({deleted:false,reason:"INVALID_ID"});
  const object=await store.head(key(uid,id));if(!object)return Object.freeze({deleted:false,reason:"NOT_FOUND"});
  await store.delete(key(uid,id));return Object.freeze({deleted:true,reason:String(reason||"USER_DELETE"),media_id:id});
}

export async function purgeExpiredTemporaryMedia(env,{now_ms=Date.now(),max_objects=1500}={}){
  const store=requireStore(env),now=Number(now_ms)||Date.now(),deleted=[],scanned=[];let cursor=null;
  do{
    const options={prefix:TEMP_MEDIA_PREFIX,limit:Math.min(1000,Math.max(1,max_objects-scanned.length)),...(cursor?{cursor}:{})};
    let page;try{page=await store.list({...options,include:["customMetadata"]});}catch{page=await store.list(options);}
    for(const item of page.objects||[]){if(scanned.length>=max_objects)break;scanned.push(item.key);let meta=item.customMetadata||null;if(!meta){try{meta=(await store.head(item.key))?.customMetadata||null;}catch{}}
      const expiry=Number(meta?.expires_at_ms||0)||Date.parse(String(meta?.expires_at||""));if(Number.isFinite(expiry)&&expiry>0&&expiry<=now)deleted.push(item.key);
    }
    cursor=page.truncated&&scanned.length<max_objects?page.cursor:null;
  }while(cursor);
  if(deleted.length)await store.delete(deleted);
  return Object.freeze({ok:true,work_package:TEMP_MEDIA_PURGE_WORK_PACKAGE,scanned:scanned.length,deleted:deleted.length,run_at:new Date(now).toISOString(),hard_access_ttl_seconds:TEMP_MEDIA_TTL_SECONDS,physical_purge_sweep_seconds:60});
}
