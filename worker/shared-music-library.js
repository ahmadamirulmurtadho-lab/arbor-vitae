"use strict";

export const SHARED_MUSIC_WORK_PACKAGE = "MEDIA-MUSIC-ADMIN-001";
export const SHARED_MUSIC_SCHEMA_VERSION = "acms.shared-music.v1";
export const SHARED_MUSIC_MAX_BYTES = 20 * 1024 * 1024;
export const SHARED_MUSIC_PREFIX = "__shared_music/v1/";

const ITEM_PREFIX = `${SHARED_MUSIC_PREFIX}item/`;
const AUDIO_PREFIX = `${SHARED_MUSIC_PREFIX}audio/`;
const AUDIT_PREFIX = `${SHARED_MUSIC_PREFIX}audit/`;
const DEFAULT_KEY = `${SHARED_MUSIC_PREFIX}global-default.json`;
const BUILTIN_DEFAULT = Object.freeze({kind:"builtin",music_id:"default",title:"A Gloomy Day — Kim Moongo"});
const AUTH_BUILTIN_REVISION = "builtin-default-v1";

function requireStore(env){
  if(!env?.ACMS_USER_ASSETS)throw Object.assign(new Error("SHARED_MUSIC_STORE_UNAVAILABLE"),{code:"SHARED_MUSIC_STORE_UNAVAILABLE"});
  return env.ACMS_USER_ASSETS;
}
function itemKey(id){return `${ITEM_PREFIX}${String(id||"").trim()}.json`;}
function audioKey(id,extension){return `${AUDIO_PREFIX}${String(id||"").trim()}.${String(extension||"bin")}`;}
function auditKey(){return `${AUDIT_PREFIX}${Date.now()}-${crypto.randomUUID()}.json`;}
function validId(value){const id=String(value||"").trim();return /^[0-9a-f-]{36}$/i.test(id)?id:"";}
function safeTitle(value){return String(value||"").replace(/[\r\n\0-\x1f\x7f]/g," ").replace(/\s+/g," ").trim().slice(0,120);}
function actorSnapshot(actor){return Object.freeze({user_id:String(actor?.user_id||"").slice(0,80),role:String(actor?.role||"").slice(0,40),is_founder:Boolean(actor?.is_founder)});}
function bytesView(value){
  if(value instanceof ArrayBuffer)return new Uint8Array(value);
  if(ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
  return null;
}
function ascii(bytes,start,length){return String.fromCharCode(...bytes.slice(start,start+length));}
function detectAudio(bytes){
  const view=bytesView(bytes);if(!view||view.byteLength<4)return null;
  if(ascii(view,0,3)==="ID3"||(view[0]===0xff&&(view[1]&0xe0)===0xe0))return Object.freeze({mime:"audio/mpeg",extension:"mp3"});
  if(view.byteLength>=12&&ascii(view,0,4)==="RIFF"&&ascii(view,8,4)==="WAVE")return Object.freeze({mime:"audio/wav",extension:"wav"});
  if(ascii(view,0,4)==="OggS")return Object.freeze({mime:"audio/ogg",extension:"ogg"});
  if(view[0]===0x1a&&view[1]===0x45&&view[2]===0xdf&&view[3]===0xa3)return Object.freeze({mime:"audio/webm",extension:"webm"});
  if(view.byteLength>=12&&ascii(view,4,4)==="ftyp")return Object.freeze({mime:"audio/mp4",extension:"m4a"});
  if(view[0]===0xff&&(view[1]&0xf6)===0xf0)return Object.freeze({mime:"audio/aac",extension:"aac"});
  return null;
}
async function sha256(bytes){
  const view=bytesView(bytes);if(!view)throw Object.assign(new Error("SHARED_MUSIC_INVALID_BYTES"),{code:"SHARED_MUSIC_INVALID_BYTES"});
  const digest=await crypto.subtle.digest("SHA-256",view);
  const hex=[...new Uint8Array(digest)].map((value)=>value.toString(16).padStart(2,"0")).join("");
  return Object.freeze({digest,hex});
}
async function readJson(env,key){
  const object=await requireStore(env).get(key);if(!object)return null;
  try{return JSON.parse(await object.text());}catch{return null;}
}
async function putJson(env,key,value,metadata={}){
  await requireStore(env).put(key,JSON.stringify(value,null,2),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:metadata});
}
function cleanItem(value){
  if(!value||typeof value!=="object")return null;
  const musicId=validId(value.music_id),status=String(value.status||"").toUpperCase(),objectKey=String(value.object_key||"");
  if(!musicId||!["ACTIVE","DELETED"].includes(status)||!objectKey.startsWith(AUDIO_PREFIX))return null;
  return Object.freeze({
    schema_version:SHARED_MUSIC_SCHEMA_VERSION,music_id:musicId,title:safeTitle(value.title)||"Shared music",object_key:objectKey,
    mime:String(value.mime||"application/octet-stream").slice(0,120),size:Math.max(0,Number(value.size)||0),sha256:String(value.sha256||"").slice(0,64),
    uploader_actor_id:String(value.uploader_actor_id||"").slice(0,80),uploader_role:String(value.uploader_role||"").slice(0,40),created_at:String(value.created_at||"").slice(0,40),
    updated_at:String(value.updated_at||"").slice(0,40),updated_by_actor_id:String(value.updated_by_actor_id||"").slice(0,80)||null,status,
    deleted_at:String(value.deleted_at||"").slice(0,40)||null,deleted_by_actor_id:String(value.deleted_by_actor_id||"").slice(0,80)||null
  });
}
function publicItem(item){
  if(!item)return null;
  const {object_key:_objectKey,...safe}=item;return Object.freeze({...safe,playback_path:`/api/shared-music/file?music_id=${encodeURIComponent(item.music_id)}`});
}
async function writeAudit(env,{actor,action,before=null,after=null,music_id=null}={}){
  const record={schema_version:"acms.shared-music-audit.v1",work_package:SHARED_MUSIC_WORK_PACKAGE,actor:actorSnapshot(actor),timestamp:new Date().toISOString(),action:String(action||"").slice(0,80),music_id:validId(music_id)||null,before,after};
  try{await putJson(env,auditKey(),record,{record_type:"shared_music_audit",action:record.action,music_id:record.music_id||"none"});return true;}catch{return false;}
}
async function currentDefault(env){
  const value=await readJson(env,DEFAULT_KEY);
  if(value?.kind==="shared"&&validId(value.music_id)){
    const item=cleanItem(await readJson(env,itemKey(value.music_id)));if(item?.status==="ACTIVE")return Object.freeze({kind:"shared",music_id:item.music_id,title:item.title,updated_at:String(value.updated_at||"").slice(0,40)});
  }
  return BUILTIN_DEFAULT;
}

async function strictAuthDefault(env){
  const stored=await readJson(env,DEFAULT_KEY);
  if(!stored||stored.kind==="builtin")return Object.freeze({kind:"builtin",music_id:"default",title:BUILTIN_DEFAULT.title,updated_at:String(stored?.updated_at||"").slice(0,40)||null,revision:String(stored?.updated_at||AUTH_BUILTIN_REVISION).slice(0,80)});
  if(stored.kind!=="shared"||!validId(stored.music_id))throw Object.assign(new Error("Default musik auth belum dapat di-resolve."),{code:"AUTH_MUSIC_DEFAULT_UNRESOLVED"});
  const item=cleanItem(await readJson(env,itemKey(stored.music_id)));
  if(!item||item.status!=="ACTIVE")throw Object.assign(new Error("Default musik auth shared sedang tidak tersedia."),{code:"AUTH_MUSIC_DEFAULT_UNRESOLVED"});
  const revision=String(stored.updated_at||item.updated_at||item.sha256||"").slice(0,80);
  return Object.freeze({kind:"shared",music_id:item.music_id,title:item.title,updated_at:String(stored.updated_at||item.updated_at||"").slice(0,40)||null,revision:revision||item.music_id});
}

export async function publicAuthMusicDefault(env){
  const current=await strictAuthDefault(env);
  if(current.kind==="shared")return Object.freeze({state:"READY",kind:"shared",title:safeTitle(current.title)||"Shared music",stream_path:"/api/auth-music/default/file",updated_at:current.updated_at||null,revision:current.revision});
  return Object.freeze({state:"READY",kind:"builtin",title:BUILTIN_DEFAULT.title,stream_path:"/assets/audio/a-gloomy-day-default.mp3",updated_at:current.updated_at||null,revision:current.revision||AUTH_BUILTIN_REVISION});
}

export async function readPublicAuthMusicObject(env){
  const current=await strictAuthDefault(env);
  if(current.kind!=="shared"||!validId(current.music_id))throw Object.assign(new Error("Default auth music uses the built-in asset."),{code:"AUTH_MUSIC_BUILTIN_DEFAULT"});
  const result=await readSharedMusicObject(env,current.music_id);
  return Object.freeze({title:result.item.title,mime:result.item.mime,size:result.item.size,object:result.object});
}

export function validateSharedMusicBytes(bytes){return detectAudio(bytes);}

export async function uploadSharedMusic(env,{bytes,title,actor}={}){
  const store=requireStore(env),view=bytesView(bytes);if(!view||view.byteLength<=0)throw Object.assign(new Error("File musik kosong."),{code:"SHARED_MUSIC_EMPTY"});
  if(view.byteLength>SHARED_MUSIC_MAX_BYTES)throw Object.assign(new Error("Ukuran musik melebihi batas 20 MB."),{code:"SHARED_MUSIC_TOO_LARGE"});
  const detected=detectAudio(view);if(!detected)throw Object.assign(new Error("Isi file bukan format audio yang didukung."),{code:"SHARED_MUSIC_UNSUPPORTED_TYPE"});
  const displayTitle=safeTitle(title);if(!displayTitle)throw Object.assign(new Error("Judul musik wajib diisi."),{code:"SHARED_MUSIC_TITLE_REQUIRED"});
  const musicId=crypto.randomUUID(),objectKey=audioKey(musicId,detected.extension),now=new Date().toISOString(),checksum=await sha256(view);
  const item={schema_version:SHARED_MUSIC_SCHEMA_VERSION,music_id:musicId,title:displayTitle,object_key:objectKey,mime:detected.mime,size:view.byteLength,sha256:checksum.hex,uploader_actor_id:String(actor?.user_id||""),uploader_role:String(actor?.role||""),created_at:now,updated_at:now,updated_by_actor_id:String(actor?.user_id||""),status:"ACTIVE",deleted_at:null,deleted_by_actor_id:null};
  await store.put(objectKey,view,{httpMetadata:{contentType:detected.mime,cacheControl:"private, no-store, max-age=0",contentDisposition:"inline"},customMetadata:{record_type:"shared_music_audio",music_id:musicId,sha256:checksum.hex,uploader_actor_id:String(actor?.user_id||"").slice(0,80)},sha256:checksum.digest});
  try{await putJson(env,itemKey(musicId),item,{record_type:"shared_music_item",music_id:musicId,status:"ACTIVE"});}catch(error){try{await store.delete(objectKey);}catch{}throw error;}
  const cleaned=cleanItem(item);await writeAudit(env,{actor,action:"UPLOAD_SHARED_MUSIC",music_id:musicId,before:null,after:publicItem(cleaned)});return publicItem(cleaned);
}

export async function listSharedMusic(env,{include_deleted=false}={}){
  const store=requireStore(env),rows=[];let cursor=null;
  do{
    const page=await store.list({prefix:ITEM_PREFIX,limit:500,...(cursor?{cursor}:{})});
    for(const entry of page.objects||[]){const item=cleanItem(await readJson(env,entry.key));if(item&&(include_deleted||item.status==="ACTIVE"))rows.push(publicItem(item));}
    cursor=page.truncated?page.cursor:null;
  }while(cursor);
  rows.sort((a,b)=>Date.parse(b.created_at||0)-Date.parse(a.created_at||0));
  return Object.freeze({items:Object.freeze(rows),global_default:await currentDefault(env),builtin_items:Object.freeze([BUILTIN_DEFAULT])});
}

export async function readSharedMusicObject(env,musicId){
  const id=validId(musicId);if(!id)throw Object.assign(new Error("ID musik tidak valid."),{code:"SHARED_MUSIC_INVALID_ID"});
  const item=cleanItem(await readJson(env,itemKey(id)));if(!item||item.status!=="ACTIVE")throw Object.assign(new Error("Musik tidak ditemukan atau sudah dihapus."),{code:"SHARED_MUSIC_NOT_FOUND"});
  const object=await requireStore(env).get(item.object_key);if(!object)throw Object.assign(new Error("Objek musik tidak tersedia."),{code:"SHARED_MUSIC_OBJECT_MISSING"});
  return Object.freeze({item:publicItem(item),object});
}

export async function updateSharedMusicMetadata(env,{music_id,title,actor}={}){
  const id=validId(music_id),before=cleanItem(await readJson(env,itemKey(id)));if(!before||before.status!=="ACTIVE")throw Object.assign(new Error("Musik aktif tidak ditemukan."),{code:"SHARED_MUSIC_NOT_FOUND"});
  const nextTitle=safeTitle(title);if(!nextTitle)throw Object.assign(new Error("Judul musik wajib diisi."),{code:"SHARED_MUSIC_TITLE_REQUIRED"});
  const next=cleanItem({...before,title:nextTitle,updated_at:new Date().toISOString(),updated_by_actor_id:String(actor?.user_id||"")});
  await putJson(env,itemKey(id),next,{record_type:"shared_music_item",music_id:id,status:"ACTIVE"});
  await writeAudit(env,{actor,action:"UPDATE_SHARED_MUSIC_METADATA",music_id:id,before:publicItem(before),after:publicItem(next)});return publicItem(next);
}

export async function setGlobalMusicDefault(env,{kind="shared",music_id="",actor}={}){
  const before=await currentDefault(env);let next;
  if(kind==="builtin")next=BUILTIN_DEFAULT;
  else{
    const id=validId(music_id),item=cleanItem(await readJson(env,itemKey(id)));if(!item||item.status!=="ACTIVE")throw Object.assign(new Error("Musik shared aktif tidak ditemukan."),{code:"SHARED_MUSIC_NOT_FOUND"});
    next=Object.freeze({kind:"shared",music_id:id,title:item.title});
  }
  const record={schema_version:"acms.shared-music-default.v1",...next,updated_at:new Date().toISOString(),updated_by_actor_id:String(actor?.user_id||"")};
  await putJson(env,DEFAULT_KEY,record,{record_type:"shared_music_global_default",kind:record.kind,music_id:record.music_id});
  await writeAudit(env,{actor,action:"SET_GLOBAL_MUSIC_DEFAULT",music_id:record.kind==="shared"?record.music_id:null,before,after:record});return Object.freeze(record);
}

export async function deleteSharedMusic(env,{music_id,actor}={}){
  const id=validId(music_id),before=cleanItem(await readJson(env,itemKey(id)));if(!before)throw Object.assign(new Error("Musik tidak ditemukan."),{code:"SHARED_MUSIC_NOT_FOUND"});
  if(before.status==="DELETED")return Object.freeze({item:publicItem(before),physical_deleted:true,default_replaced:false});
  const current=await currentDefault(env),defaultReplaced=current.kind==="shared"&&current.music_id===id;
  if(defaultReplaced)await setGlobalMusicDefault(env,{kind:"builtin",actor});
  const now=new Date().toISOString(),next=cleanItem({...before,status:"DELETED",deleted_at:now,deleted_by_actor_id:String(actor?.user_id||""),updated_at:now,updated_by_actor_id:String(actor?.user_id||"")});
  await putJson(env,itemKey(id),next,{record_type:"shared_music_item",music_id:id,status:"DELETED"});
  let physicalDeleted=true;try{await requireStore(env).delete(before.object_key);}catch{physicalDeleted=false;}
  await writeAudit(env,{actor,action:"DELETE_SHARED_MUSIC",music_id:id,before:publicItem(before),after:{...publicItem(next),physical_deleted:physicalDeleted,default_replaced:defaultReplaced}});
  return Object.freeze({item:publicItem(next),physical_deleted:physicalDeleted,default_replaced:defaultReplaced});
}
