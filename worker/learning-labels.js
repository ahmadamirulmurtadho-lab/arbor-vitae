import {neon} from '@neondatabase/serverless';
import {resolveLibraryDbUrl} from './learning-library-direct-admin.js';
export async function handleLearningLabels(request,env,deps){
  const {authorize,unlock,sameOrigin,readJson,json,fail}=deps;
  if(!['GET','POST'].includes(request.method))return fail('METHOD_NOT_ALLOWED','Gunakan GET atau POST.',405);
  if(!sameOrigin(request))return fail('FORBIDDEN','Origin tidak diizinkan.',403);
  const auth=await authorize(request,env,{permission:'learning.manage'});if(auth.error)return auth.error;
  if(request.method==='POST'){const step=await unlock(request,env,auth);if(!step.ok)return step.error;}
  try{
    const database=await resolveLibraryDbUrl(env);if(!database)throw Error('LABEL_STORE_UNAVAILABLE');
    const sql=neon(database),body=request.method==='POST'?await readJson(request,4000):{},action=request.method==='GET'?'list':body.action;
    if(!['list','create','update','delete'].includes(action)||request.method==='POST'&&action==='list')return fail('INVALID_ARGUMENT','Tindakan kategori tidak valid.',400);
    const id=action==='list'?null:action==='create'?(body.label_id||crypto.randomUUID()):body.label_id;
    if(id!==null&&!/^[0-9a-f-]{36}$/i.test(id||''))return fail('INVALID_ARGUMENT','ID kategori tidak valid.',400);
    const auditKey=`__system_maintainer/audit/library-labels/${crypto.randomUUID()}.json`,audit={actor_user_id:auth.user.id,action,label_id:id,at:new Date().toISOString()};
    if(action!=='list'){if(!env.ACMS_USER_ASSETS)throw Error('AUDIT_STORE_UNAVAILABLE');await env.ACMS_USER_ASSETS.put(auditKey,JSON.stringify({...audit,state:'prepared'}),{httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});}
    const rows=await sql`select av_internal.library_manage_label_v1(${auth.user.id}::uuid,${action},${id}::uuid,${JSON.stringify(body.changes||{})}::jsonb,${body.expected_updated_at||null}::timestamptz) as result`;
    if(action!=='list')await env.ACMS_USER_ASSETS.put(auditKey,JSON.stringify({...audit,state:'applied'}),{httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
    return json({ok:true,...rows[0].result,...(action!=='list'?{audit_logged:true}:{})});
  }catch(error){
    const code=String(error.message||'');
    if(code.includes('LABEL_CONFLICT'))return fail('LABEL_CONFLICT','Kategori berubah. Muat ulang sebelum menyimpan.',409);
    if(code.includes('LABEL_NOT_FOUND'))return fail('LABEL_NOT_FOUND','Kategori tidak ditemukan.',404);
    if(error.code==='23505')return fail('LABEL_EXISTS','Nama kategori sudah digunakan.',409);
    if(error.code==='22023')return fail('INVALID_ARGUMENT','Data kategori tidak valid.',400);
    return fail('LABEL_STORE_UNAVAILABLE','Kategori belum dapat diproses. Periksa migrasi database.',503);
  }
}
