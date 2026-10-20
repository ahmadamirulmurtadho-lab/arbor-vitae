import {readLibraryPresentation} from './learning-library-presentation.js';
import DOCUMENT from '../public/assets/learning-consent-v1.json' with {type:'json'};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVATE = {contentType:'application/json',cacheControl:'private, no-store'};
const KEYS = ['C1','C2','C3','C4'];
const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('');
let documentPromise;
export async function learningConsentDocument(bucket){
  if(bucket){const {value}=await readLibraryPresentation(bucket);return {...value.document,content_hash:await digest(JSON.stringify(value.document))};}
  return documentPromise ||= digest(JSON.stringify(DOCUMENT)).then(content_hash=>({...DOCUMENT,content_hash}));
}
async function acceptanceKey(subject,version=DOCUMENT.version){
  if(!UUID.test(String(subject||'')))throw Error('INVALID_SUBJECT');
  return `__learning/general-consent/${await digest(subject.toLowerCase())}/${version}.json`;
}
export async function readLearningConsent(bucket,subject,documentData=null){
  if(!bucket)throw Error('CONSENT_STORE_UNAVAILABLE');
  const document=documentData||await learningConsentDocument(bucket),object=await bucket.get(await acceptanceKey(subject,document.version));
  if(!object)return null;
  const record=JSON.parse(await object.text());
  return record.version===document.version&&record.content_hash===document.content_hash&&Number.isFinite(Date.parse(record.accepted_at))&&KEYS.every(key=>record.affirmations?.[key]===true)?record:null;
}
export async function acceptLearningConsent(bucket,subject,body){
  const document=await learningConsentDocument(bucket);
  if(body?.version!==document.version||body?.content_hash!==document.content_hash)throw Object.assign(Error('CONSENT_VERSION_CHANGED'),{status:409});
  if(!body||Object.keys(body).some(key=>!['version','content_hash','affirmations','entry_point'].includes(key))||!KEYS.every(key=>body.affirmations?.[key]===true)||Object.keys(body.affirmations).some(key=>!KEYS.includes(key))||!document.scope.includes(body.entry_point))throw Object.assign(Error('INVALID_CONSENT'),{status:400});
  const previous=await readLearningConsent(bucket,subject,document);if(previous){if((await learningConsentDocument(bucket)).content_hash!==document.content_hash)throw Object.assign(Error('CONSENT_VERSION_CHANGED'),{status:409});return previous;}
  const record={version:document.version,content_hash:document.content_hash,accepted_at:new Date().toISOString(),affirmations:Object.fromEntries(KEYS.map(key=>[key,true])),entry_point:body.entry_point,scope:document.scope};
  const result=await bucket.put(await acceptanceKey(subject,document.version),JSON.stringify(record),{onlyIf:new Headers({'If-None-Match':'*'}),httpMetadata:PRIVATE});
  if(!result){if((await learningConsentDocument(bucket)).content_hash!==document.content_hash)throw Object.assign(Error('CONSENT_VERSION_CHANGED'),{status:409});const existing=await readLearningConsent(bucket,subject,document);if(!existing)throw Error('CONSENT_STORE_UNAVAILABLE');return existing;}
  const latest=await learningConsentDocument(bucket);if(latest.content_hash!==document.content_hash)throw Object.assign(Error('CONSENT_VERSION_CHANGED'),{status:409});
  return record;
}
export async function requireLearningConsent(bucket,subject){
  if(!await readLearningConsent(bucket,subject))throw Object.assign(Error('LEARNING_CONSENT_REQUIRED'),{status:403});
}
export async function handleLearningConsent(request,env,{authenticate,sameOrigin,readJson,json,fail}){
  if(!['GET','POST'].includes(request.method))return fail('METHOD_NOT_ALLOWED','Gunakan GET atau POST.',405);
  if(request.method==='POST'&&!sameOrigin(request))return fail('FORBIDDEN','Origin tidak diizinkan.',403);
  const auth=await authenticate(request,env);if(auth.error)return auth.error;
  try{
    let document=await learningConsentDocument(env.ACMS_USER_ASSETS);
    const acceptance=request.method==='POST'?await acceptLearningConsent(env.ACMS_USER_ASSETS,auth.user.id,await readJson(request,3000)):await readLearningConsent(env.ACMS_USER_ASSETS,auth.user.id,document);
    if(request.method==='POST'){document=await learningConsentDocument(env.ACMS_USER_ASSETS);if(acceptance.content_hash!==document.content_hash)throw Object.assign(Error('CONSENT_VERSION_CHANGED'),{status:409});}
    return json({ok:true,document,accepted:Boolean(acceptance),acceptance},200,{'Cache-Control':'private, no-store'});
  }catch(error){
    const code=['CONSENT_VERSION_CHANGED','INVALID_CONSENT'].includes(error.message)?error.message:'CONSENT_STORE_UNAVAILABLE';
    return fail(code,code==='CONSENT_VERSION_CHANGED'?'Ketentuan telah diperbarui. Silakan baca versi terbaru dan berikan persetujuan kembali.':'Persetujuan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.',Number(error.status)||503);
  }
}

function reportField(value,max){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';}
export async function submitCopyrightReport(bucket,body){
  if(!bucket)throw Error('REPORT_UNAVAILABLE');
  const report={name:reportField(body?.name,120),contact:reportField(body?.contact,240),authority:reportField(body?.authority,800),document:reportField(body?.document,1000),request:reportField(body?.request,2500)};
  if(!Object.values(report).every(Boolean)||body?.truthful!==true||body?.website)throw Object.assign(Error('INVALID_REPORT'),{status:400});
  const hour=new Date().toISOString().slice(0,13),prefix=`__learning/copyright-reports/${hour}/`;
  const id=await digest(JSON.stringify(report)),key=prefix+id+'.json';
  if(await bucket.get(key))return {reference:id.slice(0,16)};
  const count=await bucket.list({prefix,limit:101});
  if(count.truncated||count.objects.length>=100)throw Object.assign(Error('REPORT_RATE_LIMIT'),{status:429});
  await bucket.put(key,JSON.stringify({...report,reference:id.slice(0,16),submitted_at:new Date().toISOString(),status:'pending_review'}),{onlyIf:new Headers({'If-None-Match':'*'}),httpMetadata:PRIVATE});
  return {reference:id.slice(0,16)};
}
export async function listCopyrightReports(bucket,cursor){
  if(!bucket)throw Error('REPORT_UNAVAILABLE');
  const page=await bucket.list({prefix:'__learning/copyright-reports/',limit:50,...(cursor?{cursor}:{} )});
  const reports=await Promise.all(page.objects.map(async object=>{const value=await bucket.get(object.key);return value?JSON.parse(await value.text()):null;}));
  return {reports:reports.filter(Boolean),cursor:page.truncated?page.cursor:null};
}
