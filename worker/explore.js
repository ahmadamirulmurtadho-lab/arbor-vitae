import {readExploreSettings,publicExploreSettings} from './explore-settings.js';
import {handleStudentTools} from './student-tools.js';
import {publishedBooks,publishedBook,publishedLessons,lessonSessionBucket} from './explore-published.js';
import {runCompatibleChat,probeAccountProvider} from './ai/providers/compatible-chat.js';
import {runMistral} from './ai/providers/mistral.js';
import {runCloudflareWorkersAI} from './ai/providers/cloudflare-workers-ai.js';
import {readLibraryPresentation} from './learning-library-presentation.js';
import {publicProviderRegistry,createCanonicalProviderRequest} from './ai/provider-contract.js';
import {publicAuthMusicDefault,readPublicAuthMusicObject,listSharedMusic} from './shared-music-library.js';
import {demoSamplePdf} from './explore-sample.js';
import {learningConsentDocument} from './learning-consent.js';
import {handleLessonRequest,lessonRoute} from './learning-lessons.js';
import { FinanceStore } from './connector/finance-store.js';
import { hash, canonical } from './connector/security.js';
import { recordId } from '../public/assets/finance-server-domain.js';
import {handleAccountProvider,resolveAccountRoute,resolveChatEnvironment } from './ai/account-provider.js';

const COOKIE='__Host-av-explore', ID=/^[0-9a-f-]{36}$/, TOKEN=/^[0-9a-f]{64}$/;
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra}});
const problem=(code,status=400,message=code)=>Object.assign(Error(message),{code,status});
const cookie=request=>{const raw=request.headers.get('Cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)||'';return raw;};
function credential(request){const raw=request.headers.get('Authorization')?.replace(/^Bearer explore:/,'')||cookie(request);const [id,token]=raw.split('.');return ID.test(id||'')&&TOKEN.test(token||'')?{id,token}:null;}
const cookieHeader=value=>COOKIE+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400';
const namespace=env=>{if(!env.AV_EXPLORE)throw problem('DEMO_UNAVAILABLE',503);return env.AV_EXPLORE;};
const stub=(env,id)=>namespace(env).get(namespace(env).idFromName('session:'+id));
function assertConsent(value){
 const expected=['gemini','gemini_premium','cloudflare_workers_ai','mistral','groq','openrouter','openai_premium','nvidia','grok'].sort(),ids=[...new Set(Array.isArray(value.consent_provider_ids)?value.consent_provider_ids:[])].sort();
 if(value.consent_version!=='2026-10-23.v5-provider-choice-byok'||value.consent_scope!=='external_ai_provider_neutral_multimodal_v2'||ids.length!==expected.length||!ids.every((id,i)=>id===expected[i]))throw problem('CONSENT_REQUIRED',403,'Baca dan setujui izin AI eksternal sebelum mengirim data demo.');
}
async function boundedJson(request,max=100000){const bytes=await limitedBytes(request,max);try{const value=JSON.parse(new TextDecoder().decode(bytes));if(!value||typeof value!=='object'||Array.isArray(value))throw Error('object required');return value;}catch{throw problem('INVALID_JSON');}}
async function limitedBytes(request,max){const reader=request.body?.getReader();if(!reader)return new Uint8Array();const chunks=[];let length=0;try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>max)throw problem('DEMO_UPLOAD_TOO_LARGE',413);chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}const out=new Uint8Array(length);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.length;}return out;}
function sameOrigin(request){const origin=request.headers.get('Origin');if(origin&&origin!==new URL(request.url).origin||request.headers.get('Sec-Fetch-Site')==='cross-site')throw problem('ORIGIN_DENIED',403);}
function internalRequest(request,path,token){const headers=new Headers(request.headers);headers.set('X-Explore-Token',token);headers.delete('Authorization');const lessonCookies=(headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>/^__Secure-avlesson_[0-9a-f]{24}=/.test(x));headers.delete('Cookie');if(lessonCookies.length)headers.set('Cookie',lessonCookies.join('; '));return new Request(new URL(path,request.url),{method:request.method,headers,body:['GET','HEAD'].includes(request.method)?undefined:request.body,duplex:'half'});}
export async function handleExplore(request,env,ctx){
 const url=new URL(request.url),isPage=['/explore','/explore/','/explore-ended'].includes(url.pathname),isAPI=url.pathname.startsWith('/api/explore/'),isDemo=request.headers.get('Authorization')?.startsWith('Bearer explore:')||(/^\/api\/learning\/lessons\/[a-z0-9-]+\/[a-z0-9-]+\/materials\/[0-9a-f-]+\/view$/.test(url.pathname)&&Boolean(cookie(request))); 
 if(!isPage&&!isAPI&&!isDemo)return null;
 try{
  sameOrigin(request);
  if(url.pathname==='/explore-ended')return endPage(env,request);
  if(url.pathname==='/api/explore/config'){if(request.method!=='GET')throw problem('METHOD_NOT_ALLOWED',405);return json({ok:true,...publicExploreSettings(await readExploreSettings(env))});}
  if(url.pathname==='/api/explore/start'){
   if(request.method!=='POST')throw problem('METHOD_NOT_ALLOWED',405);
   const existing=credential(request);
   if(existing){const current=await stub(env,existing.id).fetch(internalRequest(new Request(request.url,{headers:request.headers}),'/status',existing.token));if(current.ok)return json({...await current.json(),location:'/explore'});}
   const ip=await hash(request.headers.get('CF-Connecting-IP')||'local-preview');
   const guard=namespace(env).get(namespace(env).idFromName('rate:'+ip));
   const allowed=await guard.fetch(new Request('https://internal/rate',{method:'POST'}));if(!allowed.ok)return allowed;
   const id=crypto.randomUUID(),token=[...crypto.getRandomValues(new Uint8Array(32))].map(n=>n.toString(16).padStart(2,'0')).join('');
   const result=await stub(env,id).fetch(new Request('https://internal/create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,token})}));
   if(!result.ok)return result;return json({...await result.json(),location:'/explore'},200,{'Set-Cookie':cookieHeader(id+'.'+token)});
  }
  if(isAPI&&!['/api/explore/status','/api/explore/end','/api/explore/rest'].includes(url.pathname))throw problem('DEMO_ROUTE_DENIED',403);
  const auth=credential(request);
  if(!auth){if(isPage)return Response.redirect(url.origin+'/',302);throw problem('DEMO_AUTH_REQUIRED',401);}
  if(isPage){
   const response=await stub(env,auth.id).fetch(new Request('https://internal/status',{headers:{'X-Explore-Token':auth.token}}));
   if(!response.ok)return Response.redirect(url.origin+'/explore-ended?partition='+auth.id,302);
   const session=await response.json(),asset=await env.ASSETS.fetch(new Request(url.origin+'/index.html'));
   const html=(await asset.text()).replace('<head>','<head>\n<base href="/"/><script type="application/json" id="exploreBootstrap">'+JSON.stringify(session).replace(/</g,'\\u003c')+'</script><script src="/assets/explore-isolation.js?v=074"></script>').replace('<body ','<body data-explore="true" ');
   const headers=new Headers(asset.headers);headers.set('Cache-Control','no-store');headers.set('Permissions-Policy','camera=(self), microphone=(self), geolocation=(), payment=(), usb=()');return new Response(html,{headers});
  }
  const path=isAPI?url.pathname.replace('/api/explore','')+url.search:url.pathname+url.search;
  return stub(env,auth.id).fetch(internalRequest(request,path,auth.token));
 }catch(error){return json({ok:false,error:{code:error.code||'DEMO_UNAVAILABLE',message:error.status?error.message:'Demo belum dapat dihubungi.'}},error.status||503);}
}
async function endPage(env,request){
 const asset=await env.ASSETS.fetch(new Request(new URL('/index.html',request.url))),source=await asset.text();
 const head=(source.match(/<head>[\s\S]*?<\/head>/)?.[0]||'<head></head>').replace(/<script[\s\S]*?<\/script>/g,'');
 return new Response('<!doctype html><html lang="id">'+head+'<body data-acms-theme="senja" class="explore-end-page"><main class="explore-ended"><img src="/assets/logos/arbor-vitae-founder-20260917-640.webp" width="64" height="64" alt="Arbor Vitae"/><h1>Waktu jelajah selesai</h1><p>Terima kasih telah menjelajahi Arbor Vitae. Sesi Anda telah berakhir dan seluruh progres demo akan dihapus secara otomatis.</p><a class="button primary" href="/?register=1">Daftar Arbor Vitae</a></main><script src="/assets/explore-cleanup.js?v=064-r2"></script></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'"}});
}
async function purgeExploreObjects(env,id){
 if(!ID.test(id||''))throw problem('INVALID_SESSION');const bucket=env.ACMS_USER_ASSETS;if(!bucket)return;
 let cursor;do{const page=await bucket.list({prefix:'__explore/v1/sessions/'+id+'/',limit:1000,cursor});if(page.objects.length)await bucket.delete(page.objects.map(o=>o.key));cursor=page.truncated?page.cursor:undefined;}while(cursor);
 await bucket.delete('__explore/v1/index/'+id+'.json');
}
export async function cleanupExplore(env){
 const bucket=env.ACMS_USER_ASSETS;if(!bucket||!env.AV_EXPLORE)return;
 const page=await bucket.list({prefix:'__explore/v1/index/',limit:100});
 for(const entry of page.objects){try{const value=await (await bucket.get(entry.key)).json();if(ID.test(value.id)&&value.expires<=Date.now()){const result=await stub(env,value.id).fetch(new Request('https://internal/cleanup',{method:'POST'}));if(!result.ok)throw Error('cleanup retry');await purgeExploreObjects(env,value.id);}}catch{}}
}

function scopedBucket(bucket,prefix){
 if(!bucket)throw problem('DEMO_STORAGE_UNAVAILABLE',503);
 const key=value=>{if(typeof value!=='string'||value.startsWith('/')||value.includes('..')||value.includes('\\'))throw problem('INVALID_STORAGE_KEY');return prefix+value;};
 return new Proxy(bucket,{get(target,name){
  if(['get','head','put','createMultipartUpload','resumeMultipartUpload'].includes(name))return (nameKey,...args)=>target[name](key(nameKey),...args);
  if(name==='delete')return keys=>target.delete(Array.isArray(keys)?keys.map(key):key(keys));
  if(name==='list')return async(options={})=>{const page=await target.list({...options,prefix:key(options.prefix||'')});return {...page,objects:page.objects.map(o=>({...o,key:o.key.slice(prefix.length)}))};};
  const value=target[name];return typeof value==='function'?value.bind(target):value;
 }});
}

export class ArborExploreSession{
 constructor(state,env){this.state=state;this.env=env;this.db=state.storage;this.busy=false;}
 async fetch(request){
  const path=new URL(request.url).pathname;
  try{
   if(path==='/rate')return this.state.blockConcurrencyWhile(async()=>{const now=Date.now(),times=(await this.db.get('times')||[]).filter(t=>now-t<3600000);const limit=Math.max(3,Math.min(100,Number(this.env.AV_EXPLORE_SESSIONS_PER_HOUR)||20));if(times.length>=limit)return json({ok:false,error:{code:'DEMO_RATE_LIMIT',message:'Terlalu banyak sesi. Coba lagi nanti.'}},429,{'Retry-After':'300'});times.push(now);await this.db.put('times',times);await this.db.setAlarm(now+3600000);return json({ok:true});});
   if(path==='/create')return this.state.blockConcurrencyWhile(async()=>{if(await this.db.get('session'))throw problem('SESSION_EXISTS',409);const b=await boundedJson(request,500);if(!ID.test(b.id)||!TOKEN.test(b.token))throw problem('INVALID_SESSION');const settings=await readExploreSettings(this.env),durationMs=settings.duration_minutes*60000;const session={duration_ms:durationMs,id:b.id,user_id:crypto.randomUUID(),token_hash:await hash(b.token),created:Date.now(),expires:Date.now()+durationMs,ai_count:0,upload_bytes:0,vault_key:crypto.randomUUID()+crypto.randomUUID()};await this.db.put('session',session);if(this.env.ACMS_USER_ASSETS)await this.env.ACMS_USER_ASSETS.put('__explore/v1/index/'+session.id+'.json',JSON.stringify({id:session.id,expires:session.expires}));this.finance=new FinanceStore(this.db);this.finance.owner(session.user_id);this.finance.setMeta('enabled',true);await this.seed(session);session.created=Date.now();session.expires=session.created+durationMs;await this.db.put('session',session);await this.db.setAlarm(session.expires);if(this.env.ACMS_USER_ASSETS)await this.env.ACMS_USER_ASSETS.put('__explore/v1/index/'+session.id+'.json',JSON.stringify({id:session.id,expires:session.expires}));return json(this.public(session,b.token));});
   if(path==='/cleanup'){await this.cleanup();return json({ok:true});}
   const session=await this.authorize(request);
   if(path==='/status')return json(this.public(session,request.headers.get('X-Explore-Token')));
   if(path==='/end'){if(request.method!=='POST')throw problem('METHOD_NOT_ALLOWED',405);await this.cleanup();return json({ok:true});}
   return this.state.blockConcurrencyWhile(async()=>{try{const current=await this.authorize(request);const response=await this.dispatch(request,current);await this.authorize(request);return response;}catch(error){return json({ok:false,error:{code:error.code||'DEMO_UNAVAILABLE',message:error.status?error.message:'Pemrosesan demo belum berhasil.'}},error.status||503);}});
  }catch(error){return json({ok:false,error:{code:error.code||error.message||'DEMO_UNAVAILABLE',message:error.status?error.message:'Pemrosesan demo belum berhasil.'}},error.status||503);}
 }
 public(s,token){return {ok:true,demo:true,id:s.id,user:{id:s.user_id,email:'jelajah@demo.arborvitae.local',user_metadata:{full_name:'Pengunjung Arbor Vitae'}},access_token:'explore:'+s.id+'.'+token,expires_at:s.expires,server_now:Date.now(),remaining_ms:Math.max(0,s.expires-Date.now()),duration_seconds:Math.round((s.duration_ms||s.expires-s.created)/1000)};}
 async authorize(request){const s=await this.db.get('session');if(!s||s.expires<=Date.now()){if(s)this.state.waitUntil(this.cleanup().catch(()=>{}));throw problem('DEMO_EXPIRED',410,'Sesi demo telah berakhir.');}if(await hash(request.headers.get('X-Explore-Token')||'')!==s.token_hash)throw problem('DEMO_AUTH_REQUIRED',401);return s;}
 async seed(s){
  const today=new Date().toISOString().slice(0,10),start=today.slice(0,7)+'-01',date=new Date(today+'T12:00:00Z'),end=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).toISOString().slice(0,10),uid=s.user_id;
  const account=crypto.randomUUID(),category=crypto.randomUUID();
  const rows=[['acms_settings',{user_id:uid,period_start_day:1,base_date:start,report_title:'Keuangan Demo',report_note:'Pencatatan simulasi.',starter_categories_seeded:true}],['acms_accounts',{id:account,user_id:uid,name:'Kas Demo',kind:'cash',planning_mode:'budget',opening_balance:0,sort_order:10,active:true,icon_key:'cash'}],['acms_categories',{id:category,user_id:uid,name:'Kebutuhan harian',group_kind:'expense',sort_order:10,active:true}],['acms_periods',{id:crypto.randomUUID(),user_id:uid,period_start:start,period_end:end,status:'draft',is_active:true}],['acms_period_balances',{id:crypto.randomUUID(),user_id:uid,account_id:account,period_start:start,opening_balance:1500000,status:'draft',source:'demo'}]];
  this.finance.changes(rows.map(([table,record])=>({table,id:recordId(table,record,uid),record})),uid,{migration:true});
  const bookId=crypto.randomUUID();if(this.env.ACMS_USER_ASSETS){await this.env.ACMS_USER_ASSETS.put('__explore/v1/sessions/'+s.id+'/'+bookId+'/source.pdf',demoSamplePdf(),{httpMetadata:{contentType:'application/pdf'}});await this.db.put('books',[{id:bookId,title:'Buku Contoh Arbor Vitae',author_text:'Arbor Vitae',description:'Materi asli untuk mencoba PDF Reader dan catatan dalam demo.',labels:[],can_edit:true,can_delete:true,can_edit_cover:false,cover_version:0,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),source_provider:'r2_object'}]);}else await this.db.put('books',[]);await this.db.put('notes',[]);await this.db.put('selections',{});
 }
 async dispatch(request,s){
  const url=new URL(request.url),path=url.pathname;
  if(path.startsWith('/api/student-tools/'))return handleStudentTools(request,this.env,{authorize:async()=>({user:{id:s.user_id},temporary:true}),reserve:async()=>{const record=await this.db.get('student-tools-usage')||{count:0,last:0};if(record.count>=20||Date.now()-record.last<5000)throw problem('RATE_LIMIT',429,'Beri jeda antarpermintaan. Batas demo 20 proses.');await this.db.put('student-tools-usage',{count:record.count+1,last:Date.now()});}});
  if(['/api/learning/catalog','/api/learning/thalamus/catalog','/api/learning/library/presentation','/api/account-feature-policy','/api/administrator/me','/api/shared-music','/api/auth-music/default','/api/auth-music/default/file','/api/companion-status','/api/provider-policy','/api/neuroscribe/status'].includes(path)&&request.method!=='GET')throw problem('DEMO_ROUTE_DENIED',403);
  if(path==='/api/learning/library/presentation'){const {value}=await readLibraryPresentation(this.env.ACMS_USER_ASSETS);const {updated_by,...presentation}=value;return json({ok:true,presentation,can_manage:false});}
  if(path.startsWith('/api/finance/')){
   const action=path.slice('/api'.length);if(!['/finance/status','/finance/native/query','/finance/native/query-batch','/finance/native/rpc','/finance/push','/finance/pull','/finance/defaults','/finance/activity'].includes(action))throw problem('DEMO_ROUTE_DENIED',403);
   if(request.method!=='POST')throw problem('METHOD_NOT_ALLOWED',405);
   const body=await boundedJson(request,100000);body.user_id=s.user_id;body.digest=await hash(canonical(body));body.connection=null;
   this.finance||=new FinanceStore(this.db);
   if(this.finance.sql.exec('SELECT COUNT(*) AS n FROM finance_records').toArray()[0].n>1500)throw problem('DEMO_RECORD_LIMIT',413);
   return json(await this.finance.run(action,body));
  }
  if(path==='/rest')return this.rest(request,s);
  if(path==='/api/access/status'||path==='/api/access/register')return json({ok:true,access:{allowed:true,status:'DEMO',is_admin:false,services:{acms:{allowed:true},learning:{allowed:true}},display_name:'Pengunjung Arbor Vitae'}});
  if(path==='/api/auth-music/default')return json({ok:true,global_default:await publicAuthMusicDefault(this.env)});
  if(path==='/api/auth-music/default/file'){const track=await readPublicAuthMusicObject(this.env);return new Response(track.object.body,{headers:{'Content-Type':track.mime,'Content-Length':String(track.size),'Cache-Control':'no-store'}});}
  if(path==='/api/shared-music'){const bucket=scopedBucket(this.env.ACMS_USER_ASSETS,'__explore/v1/sessions/'+s.id+'/music/');return json({ok:true,...await listSharedMusic({ACMS_USER_ASSETS:bucket})});}
  if(path==='/api/account-feature-policy')return json({ok:true,effective:{features:{fifi:'active',fafa:'active',dokter_ami:'active',clinic:'active',music:'active'},clinic_citation_mode:'generic'},policy:{features:{fifi:'active',fafa:'active',dokter_ami:'active',clinic:'active',music:'active'}}});
  if(path==='/api/administrator/me')return json({ok:true,administrator:{is_administrator:false,permissions:[]},is_administrator:false});
  if(path==='/api/learning/general-consent'){
   const document=await learningConsentDocument(this.env.ACMS_USER_ASSETS);let acceptance=await this.db.get('learning-consent');
   if(request.method==='POST'){const b=await boundedJson(request,3000);if(b.version!==document.version||b.content_hash!==document.content_hash||!['C1','C2','C3','C4'].every(k=>b.affirmations?.[k]===true))throw problem('INVALID_CONSENT');acceptance={...b,accepted_at:new Date().toISOString()};await this.db.put('learning-consent',acceptance);}
   return json({ok:true,document,accepted:acceptance?.content_hash===document.content_hash,acceptance});
  }
  if(path==='/api/learning/catalog'){const catalog=await publishedLessons(this.env);catalog.blocks.push({id:'demo-foundation',name:'Ruang latihan pribadi',active:true,order:999,subjects:[{id:'demo-anatomy',name:'Materi sementara',active:true,order:1}]});return json({ok:true,catalog});}
  if(path==='/api/companion-status'){this.env=await resolveChatEnvironment(this.env);return json({ok:true,auth_configured:true,configured:this.available().length>0,router_enabled:true,routable_provider_ids:this.available(),service_mode:'explore',contract_version:'rc35ab.v2',consent_contract:{version:'2026-10-23.v5-provider-choice-byok',scope:'external_ai_provider_neutral_multimodal_v2',provider_ids:['gemini','gemini_premium','cloudflare_workers_ai','mistral','groq','openrouter','openai_premium','nvidia','grok']}});}
  if(path==='/api/companion-provider')return this.providers(request,s);
  if(path==='/api/provider-policy')return json({ok:true,policy:{fifi:{allowed_providers:this.available(),default_provider:this.available()[0]},fafa:{allowed_providers:this.available(),default_provider:this.available()[0]},ami:{allowed_providers:this.available(),default_provider:this.available()[0]}}});
  if(path==='/api/companion-chat')return this.chat(request,s);
  if(path==='/api/companion-media')return this.media(request,s);
  if(path==='/api/ami-chat-vault'){if(request.method==='GET')return json({ok:true,messages:await this.db.get('chat:ami')||[],state:{}});return json({ok:true,saved:true});}
  if(path==='/api/learning/library/books'||path.startsWith('/api/learning/library/admin-upload/')||/^\/api\/learning\/library\/books\/[0-9a-f-]+(?:\/(?:content|warm|cover))?$/.test(path))return this.library(request,s);
  if(path==='/api/learning/library/favorites'||path==='/api/learning/thalamus/favorites'){const key=path.includes('thalamus')?'thalamus-favorites':'book-favorites';if(request.method==='GET')return json({ok:true,favorites:await this.db.get(key)||[]});const b=await boundedJson(request),rows=await this.db.get(key)||[],id=b.book_id||b.source_id;if(typeof id!=='string')throw problem('INVALID_ID');await this.db.put(key,b.favorite===false?rows.filter(x=>x!==id):[...new Set([...rows,id])]);return json({ok:true,favorites:await this.db.get(key)});}
  if(path==='/api/learning/thalamus/catalog'){const {readThalamusCatalog}=await import('./thalamus.js');const catalog=await readThalamusCatalog(this.env.ACMS_USER_ASSETS);return json({ok:true,catalog:{...catalog,resources:catalog.resources.filter(r=>r.published)},can_manage:false});}
  if(path==='/api/learning/thalamus/viewer'){const {thalamusViewerResponse}=await import('./thalamus.js');return thalamusViewerResponse(request);}
  if(path.startsWith('/api/learning/lessons/')){
   const route=lessonRoute(path);if(!route)throw problem('LESSON_NOT_FOUND',404);
   if(route.blockId!=='demo-foundation'||route.subjectId!=='demo-anatomy'){
    if(!['catalog','consent','content','cover','view-ticket','view'].includes(route.action))throw problem('DEMO_ROUTE_DENIED',403);
    const temporary=scopedBucket(this.env.ACMS_USER_ASSETS,'__explore/v1/sessions/'+s.id+'/published-lessons/');
    return handleLessonRequest(request,{ACMS_USER_ASSETS:lessonSessionBucket(this.env.ACMS_USER_ASSETS,temporary)},route,{authenticate:async()=>({user:{id:s.user_id}}),authorizeAdmin:async()=>false,access:async()=>({allowed:true}),readCatalog:()=>publishedLessons(this.env),sameOrigin:()=>true,readJson:boundedJson,json,fail:(code,message,status)=>json({ok:false,error:{code,message}},status)});
   }
   if(!['GET','HEAD'].includes(request.method)){
    const bytes=await limitedBytes(request,9*1024*1024);s.lesson_upload_bytes=(s.lesson_upload_bytes||0)+bytes.length;if(s.lesson_upload_bytes>40*1024*1024)throw problem('DEMO_STORAGE_QUOTA',413);await this.db.put('session',s);
    if(request.headers.get('Content-Type')?.includes('application/json')){let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{throw problem('INVALID_JSON');}if(body.total_bytes>20*1024*1024||body.source||body.source_url||body.drive_url)throw problem('DEMO_UPLOAD_LIMIT',413,'Gunakan unggahan sementara maksimal 20 MiB.');}
    request=new Request(request,{body:bytes});
   }
   const bucket=scopedBucket(this.env.ACMS_USER_ASSETS,'__explore/v1/sessions/'+s.id+'/lessons/');
   return handleLessonRequest(request,{ACMS_USER_ASSETS:bucket},route,{authenticate:async()=>({user:{id:s.user_id}}),authorizeAdmin:async()=>true,access:async()=>({allowed:true}),readCatalog:async()=>({blocks:[{id:'demo-foundation',subjects:[{id:'demo-anatomy'}]}]}),sameOrigin:()=>true,readJson:boundedJson,json,fail:(code,message,status)=>json({ok:false,error:{code,message}},status)});
  }
  if(path==='/api/learning/lessons/list')return json({ok:true,lessons:[{id:'f0639888-d5ac-4a58-89c0-efec64421764',title:'Belajar dari sumber',content_type:'text',sort_order:1,can_edit:false}],can_manage:false});
  if(path==='/api/learning/lessons/content')return new Response('<!doctype html><html lang="id"><meta charset="utf-8"><h1>Belajar dari sumber</h1><p>Bandingkan informasi, catat sumber, dan jelaskan kembali dengan kata-kata sendiri.</p></html>',{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'"}});
  if(path==='/api/neuroscribe/status')return json({ok:true,allowed:false,is_admin:false,enabled:false});
  if(path==='/api/account-login-appearance'){if(request.method==='GET')return json({ok:true,preference:null});await this.db.put('appearance',await boundedJson(request));return json({ok:true});}
  throw problem('DEMO_ROUTE_DENIED',403,'Fungsi ini memerlukan akun terdaftar dan tidak mengubah produksi melalui demo.');
 }
 async rest(request,s){
  const b=await boundedJson(request,100000),table=b.table;
  const allowed=['acms_focus_notes','acms_user_branding','acms_calendar_events','acms_alarms','acms_personalization','acms_user_preferences'];
  if(!allowed.includes(table))throw problem('DEMO_TABLE_DENIED',403);
  const key='table:'+table,rows=await this.db.get(key)||[],method=b.method||'GET',query=b.query||{};
  const matches=row=>Object.entries(query).every(([k,v])=>['select','order','limit','on_conflict'].includes(k)||typeof v==='string'&&v.startsWith('eq.')&&String(row[k])===v.slice(3));
  if(method==='GET')return json({ok:true,data:rows.filter(matches).slice(0,500)});
  if(rows.length>200)throw problem('DEMO_RECORD_LIMIT',413);
  let result=[];
  if(method==='POST'){for(const value of Array.isArray(b.body)?b.body:[b.body]){if(!value||typeof value!=='object'||Object.keys(value).some(k=>['__proto__','constructor','prototype'].includes(k)))throw problem('INVALID_RECORD');const row={...value,user_id:s.user_id,id:value.id||crypto.randomUUID(),updated_at:new Date().toISOString()};const index=rows.findIndex(x=>x.id===row.id);if(index<0)rows.push(row);else rows[index]=row;result.push(row);}}
  else if(method==='PATCH'){for(let i=0;i<rows.length;i++)if(matches(rows[i])){rows[i]={...rows[i],...b.body,id:rows[i].id,user_id:s.user_id,updated_at:new Date().toISOString()};result.push(rows[i]);}}
  else if(method==='DELETE'){result=rows.filter(matches);await this.db.put(key,rows.filter(r=>!matches(r)));return json({ok:true,data:result});}else throw problem('METHOD_NOT_ALLOWED',405);
  await this.db.put(key,rows);return json({ok:true,data:result});
 }
 available(){const registry=publicProviderRegistry(this.env);return ['gemini','mistral','cloudflare_workers_ai','nvidia','grok'].filter(id=>registry.providers.some(p=>p.id===id&&p.configured&&p.route_enabled));}
 async providers(request,s){
  this.env=await resolveChatEnvironment(this.env);const available=this.available();
  if(!s.vault_key){s.vault_key=crypto.randomUUID()+crypto.randomUUID();await this.db.put('session',s);}
  return handleAccountProvider(request,this.privateEnvironment(s),{authenticate:async()=>({user:{id:s.user_id}}),readPolicy:async()=>({apps:Object.fromEntries(['ami','fifi','fafa'].map(id=>[id,{allowed_providers:available,default_provider:available[0]}]))}),registry:publicProviderRegistry,probe:probeAccountProvider,json,fail:(code,message,status)=>json({ok:false,error:{code,message}},status),sameOrigin:()=>true,readJson:boundedJson});
 }
 privateEnvironment(s){return {...this.env,ACMS_SYSTEM_VAULT:scopedBucket(this.env.ACMS_USER_ASSETS,'__explore/v1/sessions/'+s.id+'/private-api/'),ACMS_PROVIDER_VAULT_KEY:s.vault_key};}
 async reserveAI(s){const current=await this.db.get('session');current.ai_count++;await this.db.put('session',current);}
 async ai(s,persona,text,media=null){
  await this.reserveAI(s);this.env=await resolveChatEnvironment(this.env);const available=this.available(),route=await resolveAccountRoute(this.privateEnvironment(s),s.user_id,persona,{allowed_providers:available,default_provider:available[0]});const provider=route.policy.default_provider;const providerEnv=route.env;if(!provider)throw problem('DEMO_AI_UNAVAILABLE',503);
  const instruction='Anda adalah '+({ami:'Dokter Ami',fafa:'Fafa',fifi:'Fifi'}[persona]||'Fifi')+'. Gunakan bahasa Indonesia. Ini sesi demo pribadi Arbor Vitae. Jangan mengklaim telah melakukan tindakan atau membaca data yang tidak diberikan. Bantu belajar dan perencanaan. Jangan memberi diagnosis pasti atau menjanjikan hasil keuangan. Tidak ada tool atau transaksi eksternal yang boleh dijalankan.';
  let result;
  if(provider==='gemini'){
   const model=this.env.AV_EXPLORE_GEMINI_MODEL||this.env.GEMINI_MODEL||'gemini-3.1-flash-lite',parts=[{text:instruction+'\n\n'+text}];
   if(media)parts.push({inlineData:{mimeType:media.mime,data:media.base64}});
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':providerEnv.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:'user',parts}],generationConfig:{maxOutputTokens:1536}}),signal:AbortSignal.timeout(Math.min(25000,Math.max(1,s.expires-Date.now())))});
   if(!r.ok)throw problem('DEMO_PROVIDER_UNAVAILABLE',r.status===429?429:503,'Provider belum dapat menjawab. Pilih AI lain.');const raw=await r.json();result={text:(raw.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join(''),model};
  }else if(media){
   if(provider==='nvidia'){const {nvidiaMedia}=await import('./ai/providers/nvidia-media.js');const r=await nvidiaMedia(providerEnv,{bytes:media.bytes,mime:media.mime,capability:media.mime.startsWith('audio/')?'transcription':'vision',prompt:text});if(!r.ok)throw problem(r.error_code,503);result={text:r.output_text,model:r.model};}
   else throw problem('DEMO_MODALITY_UNAVAILABLE',422,'Provider ini belum mendukung media pada demo. Pilih Gemini atau NVIDIA untuk gambar dan suara.');
  }else{
   const canonical=createCanonicalProviderRequest({persona_id:persona,input:[{type:'user_input',content:[{type:'text',text}]}],system_instruction:instruction,tools:[],max_output_tokens:1024,metadata:{demo:true}}),options={production_route:true,external_processing_authorized:true};
   const outcome=provider==='cloudflare_workers_ai'?await runCloudflareWorkersAI(providerEnv,canonical,options):provider==='mistral'?await runMistral(providerEnv,canonical,options):await runCompatibleChat(providerEnv,canonical,provider);
   if(!outcome.ok)throw problem(outcome.error_code||'DEMO_PROVIDER_UNAVAILABLE',outcome.error_code==='PROVIDER_RATE_LIMIT'?429:503,'Provider belum dapat menjawab. Pilih AI lain yang tersedia.');
   result={text:outcome.output_text,model:outcome.model};
  }
  if(Date.now()>=s.expires)throw problem('DEMO_EXPIRED',410);
  if(typeof result.text!=='string'||!result.text.trim())throw problem('DEMO_EMPTY_AI_RESPONSE',502);
  return {...result,provider};
 }
 async chat(request,s){
  if(request.method!=='POST')throw problem('METHOD_NOT_ALLOWED',405);const b=await boundedJson(request,120000),persona=['ami','fifi','fafa'].includes(b.persona_id||b.persona)?b.persona_id||b.persona:'fifi';
  assertConsent(b);
  const chunks=(Array.isArray(b.input)?b.input:Array.isArray(b.messages)?b.messages:[]).slice(-10).map(step=>typeof step.content==='string'?step.content:Array.isArray(step.content)?step.content.map(p=>p.text||'').join('\n'):step.text||'');
  const text=[b.message,b.text,b.prompt,...chunks,b.document_context?.text,b.memory_context?.notes_context?.text,b.neuroscribe_context,JSON.stringify(b.memory_context||{})].filter(v=>typeof v==='string').join('\n').slice(0,16000);if(!text)throw problem('EMPTY_MESSAGE');
  const result=await this.ai(s,persona,text),messages=await this.db.get('chat:'+persona)||[];messages.push({role:'user',text},{role:'assistant',text:result.text});await this.db.put('chat:'+persona,messages.slice(-24));
  return json({ok:true,output_text:result.text,steps:[{type:'model_output',content:[{type:'text',text:result.text}]}],status:'completed',service_mode:'explore',provider_runtime:{final_provider:result.provider,model:result.model,fallback_used:false},demo:true});
 }
 async media(request,s){
  if(request.method==='DELETE')return json({ok:true,deleted:true});if(request.method!=='POST')throw problem('METHOD_NOT_ALLOWED',405);
  const bytes=await limitedBytes(request,6*1024*1024);const form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData(),file=form.get('file'),cap=form.get('capability'),persona=form.get('persona_id')||'fifi';
  let consentIds;try{consentIds=JSON.parse(String(form.get('consent_provider_ids')||'[]'));}catch{consentIds=[];}assertConsent({consent_version:form.get('consent_version'),consent_scope:form.get('consent_scope'),consent_provider_ids:consentIds});
  if(!file||typeof file.arrayBuffer!=='function'||file.size>5*1024*1024)throw problem('DEMO_MEDIA_INVALID',413);
  const data=new Uint8Array(await file.arrayBuffer()),mime=file.type;if(!['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4','audio/wav','text/plain','application/pdf'].includes(mime.split(';')[0]))throw problem('DEMO_MEDIA_TYPE',415);
  let output,provider='local_deterministic',model='utf8-text-parser';
  if(mime==='text/plain')output=new TextDecoder().decode(data).slice(0,16000);
  else{let binary='';for(let i=0;i<data.length;i+=32768)binary+=String.fromCharCode(...data.subarray(i,i+32768));const result=await this.ai(s,persona,String(form.get('prompt')||(cap==='transcription'?'Transkripsikan audio ini dengan setia.':'Baca isi dokumen atau gambar ini. Nyatakan bagian yang tidak jelas.')),{mime,base64:btoa(binary),bytes:data});output=result.text;provider=result.provider;model=result.model;}
  return json({ok:true,ephemeral:true,output_text:output,capability:cap,temporary_media:{media_id:crypto.randomUUID(),expires_at:new Date(s.expires).toISOString(),display_name:file.name},provider_runtime:{final_provider:provider,model,fallback_used:false},hard_expiry_seconds:Math.max(0,Math.floor((s.expires-Date.now())/1000))});
 }
 async library(request,s){
  const url=new URL(request.url),path=url.pathname,bucket=this.env.ACMS_USER_ASSETS,books=await this.db.get('books')||[],base='__explore/v1/sessions/'+s.id+'/';
  if(!bucket)throw problem('DEMO_STORAGE_UNAVAILABLE',503);
  if(path.includes('/admin-upload/')){
   const action=path.split('/').pop(),id=url.searchParams.get('book_id');
   if(action==='start'){
    const b=await boundedJson(request,2000);if(!Number.isSafeInteger(b.total_bytes)||b.total_bytes<5||b.total_bytes>20*1024*1024)throw problem('DEMO_UPLOAD_LIMIT',413,'PDF demo maksimal 20 MiB.');if(s.upload_bytes+b.total_bytes>40*1024*1024)throw problem('DEMO_STORAGE_QUOTA',413);
    const bid=crypto.randomUUID(),upload={book_id:bid,total_bytes:b.total_bytes,part_size:5*1024*1024,part_count:Math.ceil(b.total_bytes/(5*1024*1024)),uploaded_part_numbers:[],uploaded_bytes:0,status:'uploading',file_fingerprint:b.file_fingerprint};
    s.upload_bytes+=b.total_bytes;await this.db.put('session',s);await this.db.put('upload:'+bid,upload);return json({ok:true,upload});
   }
   if(!ID.test(id||''))throw problem('INVALID_BOOK_ID');const upload=await this.db.get('upload:'+id);if(!upload)throw problem('UPLOAD_NOT_FOUND',404);
   if(action==='part'){const part=Number(url.searchParams.get('part_number'));if(!Number.isInteger(part)||part<1||part>upload.part_count)throw problem('INVALID_PART');const bytes=await limitedBytes(request,upload.part_size);const expected=part===upload.part_count?upload.total_bytes-(part-1)*upload.part_size:upload.part_size;if(bytes.length!==expected)throw problem('INVALID_PART_SIZE');if(part===1&&new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw problem('INVALID_PDF');await bucket.put(base+id+'/part-'+part,bytes);if(!upload.uploaded_part_numbers.includes(part)){upload.uploaded_part_numbers.push(part);upload.uploaded_bytes+=bytes.length;}await this.db.put('upload:'+id,upload);return json({ok:true,part:{partNumber:part,bytes:bytes.length}});}
   if(action==='complete'){if(upload.uploaded_part_numbers.length!==upload.part_count)throw problem('UPLOAD_INCOMPLETE',409);const all=new Uint8Array(upload.total_bytes);let offset=0;for(let i=1;i<=upload.part_count;i++){const part=await bucket.get(base+id+'/part-'+i);if(!part)throw problem('UPLOAD_INCOMPLETE',409);const bytes=new Uint8Array(await part.arrayBuffer());all.set(bytes,offset);offset+=bytes.length;}await bucket.put(base+id+'/source.pdf',all,{httpMetadata:{contentType:'application/pdf'}});upload.status='ready';upload.ready=true;await this.db.put('upload:'+id,upload);return json({ok:true,upload});}
   if(action==='abort'){await this.db.delete('upload:'+id);return json({ok:true});}
   if(action==='status')return json({ok:true,upload});throw problem('NOT_FOUND',404);
  }
  const match=path.match(/\/books\/([0-9a-f-]+)(?:\/(content|warm|cover))?$/),id=match?.[1],kind=match?.[2];
  if(match){const book=books.find(b=>b.id===id);if(!book)return publishedBook(request,this.env,id,kind);
   if(kind==='warm')return json({ok:true,complete:true});
   if(kind==='cover')throw problem('NO_COVER',404);
   if(kind==='content'){
    const object=await bucket.get(base+id+'/source.pdf');if(!object)throw problem('BOOK_NOT_FOUND',404);const size=object.size,headers={'Content-Type':'application/pdf','Content-Length':String(size),'Accept-Ranges':'bytes','Cache-Control':'no-store','X-Arbor-PDF-Provider':'r2_object','Content-Disposition':'inline','X-Content-Type-Options':'nosniff'};
    if(request.method==='HEAD')return new Response(null,{headers});
    const range=request.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/);if(range){const start=Number(range[1]),end=Math.min(size-1,range[2]?Number(range[2]):size-1);if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});const part=await bucket.get(base+id+'/source.pdf',{range:{offset:start,length:end-start+1}});return new Response(part.body,{status:206,headers:{...headers,'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+size}});}
    return new Response(object.body,{headers});
   }
   if(request.method==='DELETE'){await this.db.put('books',books.filter(b=>b.id!==id));await bucket.delete(base+id+'/source.pdf');return json({ok:true,deleted:true});}
   if(request.method==='PATCH'){const b=await boundedJson(request,10000),allowed=['title','subtitle','author_text','edition','publisher','description','publication_year','language'];for(const field of allowed)if(b[field]!==undefined)book[field]=String(b[field]).slice(0,2000);book.updated_at=new Date().toISOString();await this.db.put('books',books);return json({ok:true,book});}
  }
  if(request.method==='GET'){const published=await publishedBooks(this.env);return json({ok:true,books:[...published.books,...books],labels:published.labels,can_manage:false,can_add_drive_book:true,can_upload_pdf:true});}
  if(request.method==='POST'){
   if(books.length>=6)throw problem('DEMO_BOOK_LIMIT',413);
   let b;if(request.headers.get('Content-Type')?.includes('multipart/form-data')){const bytes=await limitedBytes(request,3*1024*1024),form=await new Response(bytes,{headers:{'Content-Type':request.headers.get('Content-Type')}}).formData();b=JSON.parse(form.get('metadata')||'{}');}else b=await boundedJson(request,10000);
   if(!ID.test(b.upload_book_id||''))throw problem('DEMO_UPLOAD_REQUIRED',400,'Gunakan Upload PDF untuk menambahkan buku ke ruang demo pribadi.');
   const upload=await this.db.get('upload:'+b.upload_book_id);if(!upload?.ready)throw problem('UPLOAD_NOT_READY',409);
   if(typeof b.title!=='string'||!b.title.trim())throw problem('TITLE_REQUIRED');
   const book={id:b.upload_book_id,title:b.title.slice(0,300),author_text:String(b.author_text||'').slice(0,300),edition:String(b.edition||'').slice(0,100),description:String(b.description||'').slice(0,2000),labels:[],can_edit:true,can_delete:true,can_edit_cover:false,cover_version:0,created_at:new Date().toISOString(),updated_at:new Date().toISOString(),source_provider:'r2_object'};
   if(books.some(x=>x.id===book.id))return json({ok:true,book:books.find(x=>x.id===book.id)});books.push(book);await this.db.put('books',books);return json({ok:true,book});
  }
  throw problem('METHOD_NOT_ALLOWED',405);
 }
 async cleanup(){
  const s=await this.db.get('session');
  if(!s){await this.db.deleteAll();return;}
  s.expires=Math.min(s.expires||Date.now(),Date.now());await this.db.put('session',s);
  try{
   await purgeExploreObjects(this.env,s.id);
   await this.db.deleteAll();this.finance=null;
  }catch(error){await this.db.setAlarm(Date.now()+60000);throw error;}
 }
 async alarm(){if(await this.db.get('times')){await this.db.deleteAll();return;}await this.cleanup();}
}
