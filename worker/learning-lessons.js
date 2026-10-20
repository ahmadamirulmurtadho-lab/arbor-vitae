import {extractLibraryDriveFileId,writeLibrarySource,readLibrarySource,proxyLibraryPdf} from './learning-library-source.js';
import {inspectCoverImage} from './learning-library-cover-image.js';

export const LESSON_VERSION='learning-lessons-052';
export const LESSON_HTML_LIMIT=2*1024*1024;
export const LESSON_PDF_LIMIT=100*1024*1024;
export const LESSON_HTML_CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const PRIVATE={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const META={contentType:'application/json',cacheControl:'private, no-store'};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const error=(code,status=400)=>Object.assign(Error(code),{code,status});
const hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',typeof value==='string'?new TextEncoder().encode(value):value))].map(b=>b.toString(16).padStart(2,'0')).join('');
const text=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';

export function lessonRoute(path){
  const match=path.match(/^\/api\/learning\/lessons\/([a-z0-9-]{1,80})\/([a-z0-9-]{1,80})\/(catalog|consent|materials)(?:\/([0-9a-f-]{36})\/(content|cover|view-ticket|view))?$/);
  if(!match||match[4]&&!UUID.test(match[4])||match[4]&&match[3]!=='materials')return null;
  return {blockId:match[1],subjectId:match[2],action:match[5]||match[3],id:match[4]||''};
}
const prefix=route=>`__learning/lessons/${route.blockId}/${route.subjectId}/`;
const initialConsent=()=>({version:'lesson-consent-052-v1',updated_at:null,text:'Materi internal di ruang pelajaran ini merupakan milik Arbor Vitae dan disediakan untuk pembelajaran pribadi pengguna yang berhak. Dilarang membagikan file, tautan sumber, atau salinan materi kepada pihak lain tanpa izin tertulis Arbor Vitae. Hak atas materi pihak ketiga tetap milik pemegang hak masing-masing. Jangan mengunggah atau menyebarkan ulang materi tanpa kewenangan. Materi pendidikan tidak menggantikan penilaian klinis profesional.'});
export async function readLessonManifest(bucket,route){
  const object=await bucket.get(prefix(route)+'catalog.json');
  if(!object)return {value:{version:LESSON_VERSION,revision:'',materials:[],consent:initialConsent()},etag:null};
  const value=JSON.parse(await object.text());
  if(value.version!==LESSON_VERSION||!Array.isArray(value.materials)||!value.consent?.version)throw error('LESSON_CATALOG_INVALID',503);
  return {value,etag:object.etag};
}
async function save(bucket,route,previous,next,actor,action){
  const now=new Date().toISOString(),revision=crypto.randomUUID();
  const value={...next,version:LESSON_VERSION,revision,updated_at:now};
  await bucket.put(prefix(route)+`audit/${revision}-intent.json`,JSON.stringify({action,actor_user_id:actor,changed_at:now,previous_revision:previous.value.revision,next_revision:revision}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:META});
  const result=await bucket.put(prefix(route)+'catalog.json',JSON.stringify(value),{onlyIf:previous.etag?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'},httpMetadata:META});
  if(!result)throw error('LESSON_REVISION_CONFLICT',409);
  const readback=await readLessonManifest(bucket,route);
  if(readback.value.revision!==revision)throw error('LESSON_READBACK_CHANGED',409);
  await bucket.put(prefix(route)+`audit/${revision}-committed.json`,JSON.stringify({action,actor_user_id:actor,changed_at:now,revision}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:META});
  return readback;
}
const publicMaterial=item=>({id:item.id,title:item.title,kind:item.kind,source_revision:item.source_revision,created_at:item.created_at,cover_status:item.cover?'COVER_READY':'COVER_MISSING',cover_revision:item.cover?.hash||null});
async function consentDocument(value){return {...value,content_hash:await hash(JSON.stringify(value))};}
async function acceptanceKey(route,user,document){return prefix(route)+`consents/${await hash(user.toLowerCase())}/${document.content_hash}.json`;}
async function accepted(bucket,route,user,document){
  const object=await bucket.get(await acceptanceKey(route,user,document));
  if(!object)return null;
  const record=JSON.parse(await object.text());
  return record.content_hash===document.content_hash&&record.version===document.version&&record.agreed===true?record:null;
}
export async function handleLessonRequest(request,env,route,deps){
  const {authenticate,authorizeAdmin,access,readCatalog,sameOrigin,readJson,json,fail,decodeWebp}=deps;
  const method=request.method;
  if(!['GET','HEAD','POST'].includes(method))return fail('METHOD_NOT_ALLOWED','Gunakan GET, HEAD, atau POST.',405);
  if(method==='POST'&&!sameOrigin(request))return fail('FORBIDDEN','Origin tidak diizinkan.',403);
  let auth;
  try{
    if(route.action==='view'){
      if(method!=='GET')throw error('METHOD_NOT_ALLOWED',405);
      const ticket=new URL(request.url).searchParams.get('ticket')||'';
      if(!/^[0-9a-f]{64}$/.test(ticket))throw error('LESSON_VIEW_EXPIRED',403);
      const key=prefix(route)+`view-tickets/${route.id}/${await hash(ticket)}.json`,object=await env.ACMS_USER_ASSETS?.get(key);
      if(!object)throw error('LESSON_VIEW_EXPIRED',403);
      const record=JSON.parse(await object.text());
      const cookieName='__Secure-avlesson_'+(await hash(ticket)).slice(0,24);
      const cookie=String(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
      if(!cookie||await hash(cookie)!==record.cookie_hash)throw error('LESSON_VIEW_EXPIRED',403);
      if(record.used||record.expires_at<Date.now()||!record.user?.id)throw error('LESSON_VIEW_EXPIRED',403);
      const claimed=await env.ACMS_USER_ASSETS.put(key,JSON.stringify({...record,used:true}),{onlyIf:{etagMatches:object.etag},httpMetadata:META});
      if(!claimed)throw error('LESSON_VIEW_EXPIRED',403);
      auth={user:record.user,viewConsentHash:record.content_hash,viewSourceRevision:record.source_revision,viewCookie:cookieName};
    }else{auth=await authenticate(request,env);if(auth.error)return auth.error;}

    const canManage=await authorizeAdmin(auth.user,env);
    const entitlement=await access(auth.user,env);
    if(!canManage&&entitlement?.allowed!==true)throw error('LEARNING_ACCESS_REQUIRED',403);
    const catalog=await readCatalog(env),block=catalog.blocks.find(item=>item.id===route.blockId&&item.active!==false);
    if(!block?.subjects.some(item=>item.id===route.subjectId&&item.active!==false))throw error('LESSON_NOT_FOUND',404);
    const bucket=env.ACMS_USER_ASSETS;if(!bucket)throw error('LESSON_STORE_UNAVAILABLE',503);
    const current=await readLessonManifest(bucket,route),manifest=current.value;
    const document=await consentDocument(manifest.consent);
    if(auth.viewConsentHash&&auth.viewConsentHash!==document.content_hash)throw error('LESSON_CONSENT_REQUIRED',403);
    if(route.action==='catalog'){
      if(method!=='GET')throw error('METHOD_NOT_ALLOWED',405);
      return json({ok:true,version:LESSON_VERSION,revision:manifest.revision,can_manage:canManage,materials:manifest.materials.map(publicMaterial)},200,PRIVATE);
    }
    if(route.action==='consent'){
      if(method==='HEAD')throw error('METHOD_NOT_ALLOWED',405);
      let acceptance=await accepted(bucket,route,auth.user.id,document);
      if(method==='POST'){
        const body=await readJson(request,80000);
        if(body.action==='edit'){
          if(!canManage)throw error('ADMIN_PERMISSION_DENIED',403);
          if(body.expected_revision!==manifest.revision)throw error('LESSON_REVISION_CONFLICT',409);
          const content=typeof body.text==='string'?body.text.trim():'';
          if(!content||content.length>12000)throw error('INVALID_CONSENT',400);
          if(content===manifest.consent.text)return json({ok:true,unchanged:true,document,revision:manifest.revision},200,PRIVATE);
          const nextConsent={version:crypto.randomUUID(),text:content,updated_at:new Date().toISOString(),updated_by:auth.user.id};
          await bucket.put(prefix(route)+`consent-versions/${nextConsent.version}.json`,JSON.stringify({before:manifest.consent,after:nextConsent}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:META});
          const saved=await save(bucket,route,current,{...manifest,consent:nextConsent},auth.user.id,'EDIT_CONSENT');
          return json({ok:true,document:await consentDocument(saved.value.consent),revision:saved.value.revision,accepted:false},200,PRIVATE);
        }
        if(body.agreed!==true||body.version!==document.version||body.content_hash!==document.content_hash)throw error('CONSENT_VERSION_CHANGED',409);
        acceptance={version:document.version,content_hash:document.content_hash,agreed:true,accepted_at:new Date().toISOString(),user_id:auth.user.id};
        await bucket.put(await acceptanceKey(route,auth.user.id,document),JSON.stringify(acceptance),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:META});
        acceptance=await accepted(bucket,route,auth.user.id,document);if(!acceptance)throw error('LESSON_STORAGE_READBACK_FAILED',503);
        const latest=await readLessonManifest(bucket,route);
        if((await consentDocument(latest.value.consent)).content_hash!==document.content_hash)throw error('CONSENT_VERSION_CHANGED',409);
      }
      return json({ok:true,document,accepted:Boolean(acceptance),acceptance,can_manage:canManage,revision:manifest.revision},200,PRIVATE);
    }
    if(!await accepted(bucket,route,auth.user.id,document))throw error('LESSON_CONSENT_REQUIRED',403);
    if(route.action==='materials'){
      if(method!=='POST')throw error('METHOD_NOT_ALLOWED',405);
      if(!canManage)throw error('ADMIN_PERMISSION_DENIED',403);
      const body=await readJson(request,LESSON_HTML_LIMIT*6+20000);
      if(!UUID.test(String(body.id||''))||!['pdf','html'].includes(body.kind)||!text(body.title,160))throw error('INVALID_LESSON_MATERIAL',400);
      const title=text(body.title,160),id=body.id.toLowerCase(),kind=body.kind;
      const html=typeof body.html==='string'?body.html:'';
      const driveId=kind==='pdf'?extractLibraryDriveFileId(body.source):'';
      if(kind==='pdf'&&!driveId)throw error('LESSON_DRIVE_LINK_INVALID',400);
      if(kind==='html'&&(!/<(?:!doctype\s+html|html|body|main|section)\b/i.test(html)||new TextEncoder().encode(html).length>LESSON_HTML_LIMIT))throw error('LESSON_HTML_INVALID',400);
      const digest=await hash(JSON.stringify({title,kind,content:kind==='html'?html:driveId}));
      const existing=manifest.materials.find(item=>item.id===id);
      if(existing){if(existing.digest!==digest)throw error('IDEMPOTENCY_CONFLICT',409);return json({ok:true,material:publicMaterial(existing),revision:manifest.revision,replayed:true},200,PRIVATE);}
      const duplicate=manifest.materials.find(item=>item.source_identity===(kind==='pdf'?'drive:'+driveId:'html:'+digest));
      if(duplicate)return json({ok:true,material:publicMaterial(duplicate),revision:manifest.revision,duplicate:true},200,PRIVATE);
      if(body.expected_revision!==manifest.revision)throw error('LESSON_REVISION_CONFLICT',409);
      if(manifest.materials.length>=500)throw error('LESSON_MATERIAL_LIMIT',409);
      const item={id,title,kind,digest,source_identity:kind==='pdf'?'drive:'+driveId:'html:'+digest,source_revision:id,created_at:new Date().toISOString(),created_by:auth.user.id};
      if(kind==='html'){
        item.storage_key=prefix(route)+`materials/${id}/${digest}.html`;
        await bucket.put(item.storage_key,html,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'text/html; charset=utf-8',cacheControl:'private, no-store'}});
        const readback=await bucket.get(item.storage_key);if(!readback||await hash(await readback.text())!==await hash(html))throw error('LESSON_STORAGE_READBACK_FAILED',503);
      }else{
        const stored=await readLibrarySource(env,id,id);
        if(stored&&stored.locator!==driveId)throw error('IDEMPOTENCY_CONFLICT',409);
        const source=stored||await writeLibrarySource(env,{bookId:id,sourceInput:body.source,actorUserId:auth.user.id,sourceRevision:id});
        if(source.total_bytes>LESSON_PDF_LIMIT)throw error('LESSON_PDF_TOO_LARGE',413);
      }
      const saved=await save(bucket,route,current,{...manifest,materials:[...manifest.materials,item]},auth.user.id,'ADD_MATERIAL');
      return json({ok:true,material:publicMaterial(saved.value.materials.find(x=>x.id===id)),revision:saved.value.revision,readback:true},201,PRIVATE);
    }
    const item=manifest.materials.find(material=>material.id===route.id);
    if(!item)throw error('LESSON_MATERIAL_NOT_FOUND',404);
    if(route.action==='view-ticket'){
      if(method!=='POST'||item.kind!=='html')throw error('METHOD_NOT_ALLOWED',405);
      const token=[...crypto.getRandomValues(new Uint8Array(32))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
      const cookieToken=[...crypto.getRandomValues(new Uint8Array(32))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
      const ticketHash=await hash(token),key=prefix(route)+`view-tickets/${item.id}/${ticketHash}.json`;
      await bucket.put(key,JSON.stringify({cookie_hash:await hash(cookieToken),user:{id:auth.user.id,email:auth.user.email,created_at:auth.user.created_at},expires_at:Date.now()+60000,content_hash:document.content_hash,source_revision:item.source_revision,used:false}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:META});
      const url=new URL(request.url);url.pathname=url.pathname.replace(/view-ticket$/,'view');url.search='';url.searchParams.set('ticket',token);
      return json({ok:true,view_path:url.pathname+url.search,expires_in:60},200,{...PRIVATE,'Set-Cookie':`__Secure-avlesson_${ticketHash.slice(0,24)}=${cookieToken}; Path=${url.pathname}; Max-Age=60; HttpOnly; Secure; SameSite=Strict`});
    }
    if(route.action==='content'||route.action==='view'){
      if(route.action==='view'&&(item.kind!=='html'||item.source_revision!==auth.viewSourceRevision))throw error('LESSON_VIEW_EXPIRED',403);
      if(!['GET','HEAD'].includes(method))throw error('METHOD_NOT_ALLOWED',405);
      if(item.kind==='html'){
        const object=await bucket.get(item.storage_key);if(!object)throw error('LESSON_FILE_NOT_FOUND',404);
        return new Response(method==='HEAD'?null:await object.text(),{headers:{...PRIVATE,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'SAMEORIGIN','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','Content-Security-Policy':LESSON_HTML_CSP+"; sandbox allow-scripts allow-modals; frame-ancestors 'self'",...(auth.viewCookie?{'Set-Cookie':`${auth.viewCookie}=; Path=${new URL(request.url).pathname}; Max-Age=0; HttpOnly; Secure; SameSite=Strict`}:{})}});
      }
      const source=await readLibrarySource(env,item.id,item.source_revision);if(!source)throw error('LESSON_FILE_NOT_FOUND',404);
      return proxyLibraryPdf(request,source,env);
    }
    if(route.action==='cover'){
      if(method==='POST'){
        if(!canManage)throw error('ADMIN_PERMISSION_DENIED',403);
        const body=await readJson(request,3*1024*1024);
        if(body.expected_revision!==manifest.revision||body.source_revision!==item.source_revision)throw error('LESSON_REVISION_CONFLICT',409);
        if(item.kind!=='pdf'||body.source!=='pdf_page_1'||typeof body.base64!=='string'||body.base64.length>2800000)throw error('INVALID_COVER',400);
        let bytes;try{bytes=Uint8Array.from(atob(body.base64),c=>c.charCodeAt(0));}catch{throw error('INVALID_COVER',400);}
        const image=await inspectCoverImage(bytes,body.content_type,{decodeWebp});if(!image.verified)throw error('COVER_UNVERIFIED',422);
        const digest=await hash(bytes),key=prefix(route)+`covers/${item.id}/${digest}`;
        await bucket.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:body.content_type,cacheControl:'private, no-store'}});
        const readback=await bucket.get(key);if(!readback||await hash(await readback.arrayBuffer())!==digest)throw error('LESSON_STORAGE_READBACK_FAILED',503);
        const cover={key,hash:digest,source:'pdf_page_1',source_revision:item.source_revision,verified_at:new Date().toISOString(),content_type:body.content_type,...image};
        const saved=await save(bucket,route,current,{...manifest,materials:manifest.materials.map(x=>x.id===item.id?{...x,cover}:x)},auth.user.id,'SAVE_COVER');
        return json({ok:true,material:publicMaterial(saved.value.materials.find(x=>x.id===item.id)),revision:saved.value.revision,readback:true},200,PRIVATE);
      }
      if(!['GET','HEAD'].includes(method))throw error('METHOD_NOT_ALLOWED',405);
      if(!item.cover)throw error('COVER_MISSING',404);
      const object=await bucket.get(item.cover.key);if(!object)throw error('COVER_MISSING',404);
      return new Response(method==='HEAD'?null:object.body,{headers:{...PRIVATE,'Content-Type':item.cover.content_type}});
    }
    throw error('NOT_FOUND',404);
  }catch(cause){
    const code=cause.code||'LESSON_UNAVAILABLE',status=Number(cause.status)||(code==='REQUEST_TOO_LARGE'?413:code==='INVALID_ARGUMENT'?400:503);
    const messages={LESSON_CONSENT_REQUIRED:'Baca dan setujui consent terbaru sebelum membuka materi.',CONSENT_VERSION_CHANGED:'Consent telah berubah. Baca dan setujui versi terbaru.',LESSON_REVISION_CONFLICT:'Materi berubah. Muat ulang sebelum menyimpan.',ADMIN_PERMISSION_DENIED:'Hanya administrator dengan izin Learning yang dapat mengubah materi.',LESSON_PDF_TOO_LARGE:'Tahap awal mendukung PDF sampai 100 MiB.',LIBRARY_SOURCE_NOT_PUBLIC:'Tautan Drive belum dapat dibaca sebagai PDF. Periksa izin sumber; materi belum diterbitkan.',LIBRARY_SOURCE_UPSTREAM_FAILED:'Google Drive belum dapat dihubungi. Materi belum diterbitkan.',IDEMPOTENCY_CONFLICT:'ID permintaan sudah digunakan untuk isi yang berbeda.'};
    return fail(code,messages[code]||'Materi belum dapat diproses. Muat ulang lalu coba lagi.',status);
  }
}
