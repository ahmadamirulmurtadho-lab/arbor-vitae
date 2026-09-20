import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const worker=fs.readFileSync(path.join(root,'worker/index.js'),'utf8');
const start=worker.indexOf('const ADMIN_CHAT_WORK_PACKAGE="ADMIN-CHAT-002"');
const end=worker.indexOf('const ACCESS_ENTITLEMENT_VERSION="hcms.access-entitlement.v1"');
assert.ok(start>=0&&end>start,'ADMIN-CHAT-002 segment found');
const segment=worker.slice(start,end);

function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});}
function fail(code,message,status=400){return json({ok:false,error:{code,message}},status);}
function sameOriginAllowed(request){const origin=request.headers.get('Origin');if(!origin)return true;return origin===new URL(request.url).origin;}
function accessDisplayName(user){return String(user?.user_metadata?.full_name||user?.user_metadata?.name||'').trim().slice(0,120);}
function accessUserEmail(user){return String(user?.email||'').trim().toLowerCase().slice(0,320);}
function validAccountPolicyUserId(value){const id=String(value||'').trim();return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)?id:'';}
async function authenticatedRequestUser(request){
  const id=request.headers.get('X-Test-User')||'';
  if(!validAccountPolicyUserId(id))return {error:fail('AUTH_REQUIRED','Login diperlukan.',401)};
  return {user:{id,email:`${id.slice(0,8)}@example.test`,user_metadata:{full_name:`User ${id.slice(0,4)}`}}};
}
const FOUNDER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
async function authorizedMaintainerUser(request,env){
  if(!sameOriginAllowed(request))return {error:fail('FORBIDDEN','Origin tidak diizinkan.',403)};
  const auth=await authenticatedRequestUser(request,env);if(auth.error)return auth;
  if(auth.user.id!==FOUNDER)return {error:fail('FORBIDDEN','ONLY FOR ADMINISTRATOR.',403)};
  return {user:auth.user,token:'test'};
}
class FakeR2 {
  constructor(){this.map=new Map();}
  async put(key,value){this.map.set(key,typeof value==='string'?value:new TextDecoder().decode(value));}
  async get(key){if(!this.map.has(key))return null;const value=this.map.get(key);return {text:async()=>value};}
  async delete(key){for(const item of Array.isArray(key)?key:[key])this.map.delete(item);}
  async list({prefix='',limit=1000,cursor}={}){
    const keys=[...this.map.keys()].filter(k=>k.startsWith(prefix)).sort();
    const offset=cursor?Number(cursor):0,slice=keys.slice(offset,offset+limit),next=offset+slice.length;
    return {objects:slice.map(key=>({key})),truncated:next<keys.length,cursor:next<keys.length?String(next):undefined};
  }
}
const context={Response,Request,URL,crypto,TextDecoder,console,json,fail,sameOriginAllowed,accessDisplayName,accessUserEmail,validAccountPolicyUserId,authenticatedRequestUser,authorizedMaintainerUser};
vm.createContext(context);
vm.runInContext(`${segment}\nglobalThis.__T={handleAdminChat,handleMaintainerAdminChat,cleanAdminChatWellnessSnapshot};`,context);
const {handleAdminChat,handleMaintainerAdminChat}=context.__T;
const env={ACMS_USER_ASSETS:new FakeR2()};
const USER1='11111111-1111-4111-8111-111111111111';
const USER2='22222222-2222-4222-8222-222222222222';
const origin='https://acms.test';
function req(path,{method='GET',user=USER1,body,originHeader=origin}={}){
  const headers=new Headers({'X-Test-User':user});if(originHeader!==null)headers.set('Origin',originHeader);let payload;
  if(body!==undefined){headers.set('Content-Type','application/json');payload=JSON.stringify(body);}
  return new Request(`${origin}${path}`,{method,headers,body:payload});
}
async function body(response){return await response.json();}
let pass=0;const check=(cond,msg)=>{assert.ok(cond,msg);pass++;console.log(`PASS — ${msg}`);};
const wellness={schema:'hcms.admin-chat.wellness.v1',profile:{age:20,sex:'male',weight_kg:62.5,height_cm:170,activity_level:'moderate',records:{systolic_bp:120,diastolic_bp:80,total_cholesterol:180,ldl:100,hdl:55,triglycerides:110,examination_date:'2026-08-26'}},results:{bmi:21.626,bmi_category_label:'Rentang normal',bmr_kcal:1600,tdee_kcal:2480,carbohydrate_g:372,protein_g:93,fat_g:68.9,free_sugar_max_g:31,fibre_g:37,water_ml:2500,akg_group:'19-29 tahun',akg_energy_kcal:2650,akg_protein_g:65}};

let r=await handleAdminChat(req('/api/admin-chat',{method:'POST',body:{message:'Halo tanpa wellness'}}),env);let d=await body(r);
check(r.status===201&&d.ok&&!d.message.wellness_snapshot,'normal Chat Ami message still sends without wellness');

r=await handleAdminChat(req('/api/admin-chat',{method:'POST',body:{message:'Coba snapshot palsu',wellness_consent:true,wellness_snapshot:{foo:'bar'}}}),env);d=await body(r);
check(r.status===400&&d.error.code==='INVALID_WELLNESS_SNAPSHOT','malformed wellness snapshot is rejected when consent flag is true');

r=await handleAdminChat(req('/api/admin-chat',{method:'POST',body:{message:'Mohon lihat data wellness saya',wellness_consent:true,wellness_snapshot:wellness}}),env);d=await body(r);
check(r.status===201&&d.message.wellness_snapshot?.profile?.age===20,'consented wellness snapshot is accepted and persisted');
check(d.message.wellness_snapshot?.profile?.records?.systolic_bp===120&&d.message.wellness_snapshot?.results?.bmi>21,'wellness measurements/results survive server sanitization');

r=await handleAdminChat(req('/api/admin-chat'),env);d=await body(r);
check(r.status===200&&d.messages.length===2&&d.messages[1].wellness_snapshot?.results?.tdee_kcal===2480,'user can reload own persisted wellness attachment');
check(d.privacy.automatic_health_attachment===false&&d.privacy.wellness_attachment_requires_explicit_session_consent===true,'privacy response distinguishes automatic attachment from explicit consent');

r=await handleAdminChat(req('/api/admin-chat',{method:'POST',user:USER2,body:{message:'Thread lain'}}),env);d=await body(r);
check(r.status===201,'second user thread created for cleanup isolation test');

r=await handleMaintainerAdminChat(req('/api/maintainer-admin-chat',{user:FOUNDER}),env);d=await body(r);
check(r.status===200&&d.threads.length===2,'Administrator can list both support threads');

r=await handleMaintainerAdminChat(req(`/api/maintainer-admin-chat?user_id=${USER1}`,{user:FOUNDER}),env);d=await body(r);
check(r.status===200&&d.messages.some(m=>m.wellness_snapshot?.profile?.weight_kg===62.5),'Administrator can read wellness snapshot only after user sent it');

r=await handleMaintainerAdminChat(req('/api/maintainer-admin-chat',{method:'POST',user:FOUNDER,body:{action:'REPLY',target_user_id:USER1,message:'Data diterima'}}),env);d=await body(r);
check(r.status===201&&d.message.sender_role==='administrator'&&!d.message.wellness_snapshot,'Administrator reply does not synthesize or echo wellness attachment');

r=await handleMaintainerAdminChat(req('/api/maintainer-admin-chat',{method:'POST',user:FOUNDER,body:{action:'CLEAR_THREAD',target_user_id:USER1,confirmation:'SALAH'}}),env);d=await body(r);
check(r.status===400&&d.error.code==='CONFIRMATION_REQUIRED','cleanup fails closed without exact typed confirmation');

r=await handleMaintainerAdminChat(req('/api/maintainer-admin-chat',{method:'POST',user:USER1,body:{action:'CLEAR_THREAD',target_user_id:USER1,confirmation:'HAPUS CHAT AMI'}}),env);d=await body(r);
check(r.status===403,'non-Administrator cannot clear Chat Ami storage');

r=await handleMaintainerAdminChat(req('/api/maintainer-admin-chat',{method:'POST',user:FOUNDER,body:{action:'CLEAR_THREAD',target_user_id:USER1,confirmation:'HAPUS CHAT AMI'}}),env);d=await body(r);
check(r.status===200&&d.action==='CLEAR_THREAD'&&d.deleted_messages===3&&d.deleted_thread_index===true,'Administrator cleanup deletes selected thread messages and index');

r=await handleAdminChat(req('/api/admin-chat',{user:USER1}),env);d=await body(r);
check(r.status===200&&d.messages.length===0&&d.thread===null,'cleared user thread is empty after cleanup');

r=await handleAdminChat(req('/api/admin-chat',{user:USER2}),env);d=await body(r);
check(r.status===200&&d.messages.length===1&&d.messages[0].body==='Thread lain','cleanup does not affect another user thread');

r=await handleMaintainerAdminChat(req('/api/maintainer-admin-chat',{user:FOUNDER}),env);d=await body(r);
check(r.status===200&&d.threads.length===1&&d.threads[0].user_id===USER2,'thread list drops only the cleared account');

console.log(`ADMIN-CHAT-002 runtime logic: ${pass}/${pass} PASS`);
