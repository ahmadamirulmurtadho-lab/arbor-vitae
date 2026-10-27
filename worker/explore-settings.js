export const DEFAULT_EXPLORE_MINUTES=5;
export const MAX_EXPLORE_MINUTES=1440;
const key=env=>'__system_maintainer/explore/'+(String(env.AV_CONNECTOR_ORIGIN||'').includes('mahasiswa-explore-preview.')?'preview':'production')+'/settings.v1.json';
const issue=(code,status,message)=>Object.assign(Error(message),{code,status});
const validMinutes=value=>Number.isSafeInteger(value)&&value>=1&&value<=MAX_EXPLORE_MINUTES;
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function readBody(request){
  const reader=request.body?.getReader();if(!reader)throw issue('INVALID_INPUT',400,'Pengaturan tidak valid.');
  const chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000)throw issue('INVALID_INPUT',413,'Pengaturan terlalu besar.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw issue('INVALID_INPUT',400,'Pengaturan tidak valid.');}
}
export async function readExploreSettings(env){
  if(!env.ACMS_USER_ASSETS)throw issue('DEMO_SETTINGS_UNAVAILABLE',503,'Pengaturan demo belum dapat dibaca.');
  const object=await env.ACMS_USER_ASSETS.get(key(env));
  if(!object)return {duration_minutes:DEFAULT_EXPLORE_MINUTES,revision:'initial',updated_at:null,audit:[]};
  let value;try{value=await object.json();}catch{throw issue('DEMO_SETTINGS_UNAVAILABLE',503,'Pengaturan demo belum dapat dibaca.');}
  if(value?.version!==1||!validMinutes(value.duration_minutes)||typeof value.revision!=='string'||!value.revision||!Array.isArray(value.audit))throw issue('DEMO_SETTINGS_UNAVAILABLE',503,'Pengaturan demo belum dapat diverifikasi.');
  return {...value,etag:object.etag};
}
export function publicExploreSettings(value){return {duration_minutes:value.duration_minutes,duration_seconds:value.duration_minutes*60};}
export async function handleMaintainerExploreSettings(request,env,{authorize,unlock,sameOrigin}){
  try{
    if(!sameOrigin(request))throw issue('ORIGIN_DENIED',403,'Origin tidak diizinkan.');
    const auth=await authorize(request,env);if(auth.error)return auth.error;
    if(!auth.maintainer?.is_founder)throw issue('FOUNDER_ONLY',403,'Hanya Administrator Utama yang dapat mengatur durasi demo global.');
    if(!['GET','POST'].includes(request.method))throw issue('METHOD_NOT_ALLOWED',405,'Gunakan GET atau POST.');
    const current=await readExploreSettings(env);
    const view=value=>({settings:{...publicExploreSettings(value),revision:value.revision,updated_at:value.updated_at},limits:{min_minutes:1,max_minutes:MAX_EXPLORE_MINUTES},applies_to:'new_sessions'});
    if(request.method==='GET')return response({ok:true,...view(current)});
    const access=await unlock(request,env,auth);if(!access.ok)return access.error;
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))throw issue('INVALID_INPUT',415,'Gunakan JSON.');
    const body=await readBody(request);
    if(!body||Array.isArray(body)||Object.keys(body).some(k=>!['duration_minutes','expected_revision'].includes(k))||!validMinutes(body.duration_minutes))throw issue('INVALID_DURATION',400,'Pilih durasi 1 menit sampai 24 jam, dalam menit bulat.');
    if(body.expected_revision!==current.revision)throw issue('DEMO_SETTINGS_CONFLICT',409,'Pengaturan berubah di tab lain. Muat ulang sebelum menyimpan.');
    const changed={revision:crypto.randomUUID(),changed_at:new Date().toISOString(),actor_user_id:auth.user.id,before_minutes:current.duration_minutes,after_minutes:body.duration_minutes};
    const next={version:1,duration_minutes:body.duration_minutes,revision:changed.revision,updated_at:changed.changed_at,audit:[...current.audit,changed].slice(-100)};
    const saved=await env.ACMS_USER_ASSETS.put(key(env),JSON.stringify(next),{onlyIf:current.etag?{etagMatches:current.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
    if(!saved)throw issue('DEMO_SETTINGS_CONFLICT',409,'Pengaturan berubah di tab lain. Muat ulang sebelum menyimpan.');
    return response({ok:true,...view(next),audit_logged:true});
  }catch(error){return response({ok:false,error:{code:error.code||'DEMO_SETTINGS_UNAVAILABLE',message:error.status?error.message:'Pengaturan demo belum dapat diproses.'}},error.status||503);}
}
