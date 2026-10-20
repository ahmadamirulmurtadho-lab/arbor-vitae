import DOCUMENT from '../public/assets/learning-consent-v1.json' with {type:'json'};

const KEY='__learning/library/presentation/current.json';
const PREFIX='__learning/library/presentation/history/';
const PRIVATE={contentType:'application/json',cacheControl:'private, no-store'};
const problem=(code,status)=>Object.assign(Error(code),{code,status});
export async function readLibraryPresentation(bucket){
  if(!bucket)throw problem('PRESENTATION_STORE_UNAVAILABLE',503);
  const object=await bucket.get(KEY);
  if(!object)return {etag:null,value:{revision:'',title:'General Library',description:'Koleksi referensi medis untuk mendukung perjalanan belajarmu.',consent_label:'Informed Consent',document:DOCUMENT}};
  const value=JSON.parse(await object.text());
  if(typeof value.revision!=='string'||!value.document?.version||typeof value.title!=='string'||typeof value.description!=='string'||typeof value.consent_label!=='string')throw problem('PRESENTATION_STORE_INVALID',503);
  return {etag:object.etag,value};
}
export async function saveLibraryPresentation(bucket,actor,body){
  if(!body||Object.keys(body).some(key=>!['expected_revision','fields'].includes(key)))throw problem('INVALID_PRESENTATION',400);
  const previous=await readLibraryPresentation(bucket);
  if(body?.expected_revision!==previous.value.revision)throw problem('PRESENTATION_CONFLICT',409);
  const fields=body?.fields;
  const limits={title:160,description:1200,consent_label:80,consent_title:240,consent_text:24000};
  if(!fields||typeof fields!=='object'||Array.isArray(fields)||!Object.keys(fields).length||Object.keys(fields).some(key=>!Object.hasOwn(limits,key)||typeof fields[key]!=='string'||!fields[key].trim()||fields[key].length>limits[key]))throw problem('INVALID_PRESENTATION',400);
  const now=new Date().toISOString(),revision=crypto.randomUUID(),next={...previous.value,document:{...previous.value.document},revision,updated_at:now,updated_by:actor};
  for(const key of ['title','description','consent_label'])if(Object.hasOwn(fields,key))next[key]=fields[key].trim();
  let changedConsent=next.consent_label!==previous.value.consent_label;
  for(const [key,target] of [['consent_title','title'],['consent_text','text']])if(Object.hasOwn(fields,key)&&fields[key].trim()!==next.document[target]){next.document[target]=fields[key].trim();changedConsent=true;}
  const changedHeader=next.title!==previous.value.title||next.description!==previous.value.description;
  if(!changedConsent&&!changedHeader)return {...previous.value,unchanged:true};
  if(changedConsent){
    next.document.version='learning-general-consent-053-'+revision;
    next.document.updated_at=now;
    next.document.date=new Date(Date.parse(now)+7*3600000).toISOString().slice(0,10);
  }
  const history={actor_user_id:actor,changed_at:now,consent_changed:changedConsent,before:previous.value,after:next};
  await bucket.put(PREFIX+revision+'-intent.json',JSON.stringify(history),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:PRIVATE});
  const result=await bucket.put(KEY,JSON.stringify(next),{onlyIf:previous.etag?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'},httpMetadata:PRIVATE});
  if(!result)throw problem('PRESENTATION_CONFLICT',409);
  const saved=await readLibraryPresentation(bucket);if(saved.value.revision!==revision)throw problem('PRESENTATION_READBACK_CHANGED',409);
  await bucket.put(PREFIX+revision+'-committed.json',JSON.stringify({revision,actor_user_id:actor,changed_at:now}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:PRIVATE});
  return saved.value;
}
export async function handleLibraryPresentation(request,env,{authenticate,authorizeAdmin,access,sameOrigin,readJson,json,fail}){
  if(!['GET','POST'].includes(request.method))return fail('METHOD_NOT_ALLOWED','Gunakan GET atau POST.',405);
  if(request.method==='POST'&&!sameOrigin(request))return fail('FORBIDDEN','Origin tidak diizinkan.',403);
  const auth=await authenticate(request,env);if(auth.error)return auth.error;
  try{
    const canManage=await authorizeAdmin(auth.user,env);
    if(request.method==='POST'&&!canManage)return fail('ADMIN_PERMISSION_DENIED','Hanya administrator dengan izin Learning yang dapat mengedit.',403);
    if(!canManage&&(await access(auth.user,env))?.allowed!==true)return fail('ACCESS_REQUIRED','Aktivasi Arbor Vitae diperlukan.',403);
    const value=request.method==='POST'?await saveLibraryPresentation(env.ACMS_USER_ASSETS,auth.user.id,await readJson(request,180000)):(await readLibraryPresentation(env.ACMS_USER_ASSETS)).value;
    const {updated_by,...publicValue}=value;
    return json({ok:true,presentation:canManage?value:publicValue,can_manage:canManage},200,{'Cache-Control':'private, no-store'});
  }catch(error){return fail(error.code||'PRESENTATION_UNAVAILABLE',error.status===409?'Teks telah berubah. Muat ulang sebelum menyimpan.':'Teks belum dapat disimpan atau dimuat.',error.status||503);}
}
