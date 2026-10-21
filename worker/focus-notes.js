import {bodyJson,canonical,hash,json,problem,sameOrigin,seal,unseal} from './connector/security.js';

const TABLE='acms_focus_notes';
const FIELDS='id,user_id,title,content,title_cipher,content_cipher,color,is_pinned,sort_order,created_at,updated_at';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLORS=new Set(['blue','cyan','green','amber','rose','violet']);
const encoder=new TextEncoder(),decoder=new TextDecoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes));
const from64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));

async function accountKey(env,owner,{create=false}={}){
  if(!env.ACMS_USER_ASSETS)throw problem('NOTES_KEY_STORE_UNAVAILABLE',503);
  const path='__private/focus-notes/keys/'+owner+'.json',audience='arbor.focus-notes.key.v2:'+owner;
  let stored=await env.ACMS_USER_ASSETS.get(path);
  if(!stored){
    if(!create)throw problem('NOTES_KEY_UNAVAILABLE',503);
    const raw=crypto.getRandomValues(new Uint8Array(32));
    try{
      const wrapped=await seal(Array.from(raw),env,audience);
      const created=await env.ACMS_USER_ASSETS.put(path,JSON.stringify({version:2,wrapped,created_at:new Date().toISOString()}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'no-store'}});
      if(created)return await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
    }finally{raw.fill(0);}
    stored=await env.ACMS_USER_ASSETS.get(path);
  }
  if(!stored)throw problem('NOTES_KEY_STORE_UNAVAILABLE',503);
  const record=await stored.json(),raw=new Uint8Array(await unseal(record.wrapped,env,audience));
  try{if(record.version!==2||raw.length!==32)throw problem('NOTES_KEY_INVALID',503);return await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);}
  finally{raw.fill(0);}
}
async function encryptField(key,owner,id,field,value){
  const iv=crypto.getRandomValues(new Uint8Array(12)),aad=encoder.encode(`arbor.focus-notes.v2|${owner}|${id}|${field}`);
  const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,encoder.encode(JSON.stringify(value))));
  return 'sv2.'+b64(iv)+'.'+b64(encrypted);
}
async function readNote(row,key,owner){
  if(row.user_id!==owner)throw problem('NOTES_ACCOUNT_ISOLATION',403);
  if(!String(row.content_cipher||'').startsWith('sv2.'))return {...row,legacy_locked:true};
  const result={...row};
  for(const field of ['title','content']){
    const parts=String(row[field+'_cipher']||'').split('.');
    if(parts.length!==3||parts[0]!=='sv2')throw problem('NOTES_CIPHERTEXT_INVALID',503);
    const aad=encoder.encode(`arbor.focus-notes.v2|${owner}|${row.id}|${field}`);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(parts[1]),additionalData:aad},key,from64(parts[2]));
    result[field]=JSON.parse(decoder.decode(plain));delete result[field+'_cipher'];
  }
  return result;
}
function inputNote(body,{partial=false}={}){
  if(!body||typeof body!=='object'||Array.isArray(body))throw problem('NOTES_INVALID_INPUT');
  if(Object.keys(body).some(k=>!['id','user_id','title','content','color','is_pinned','sort_order','created_at','updated_at'].includes(k)))throw problem('NOTES_INVALID_FIELD');
  const result={};
  if(!partial||Object.hasOwn(body,'title')){if(typeof (body.title??'')!=='string'||String(body.title||'').length>100)throw problem('NOTES_INVALID_TITLE');result.title=String(body.title||'').trim();}
  if(!partial||Object.hasOwn(body,'content')){if(typeof body.content!=='string'||!body.content.trim()||body.content.length>1000)throw problem('NOTES_INVALID_CONTENT');result.content=body.content.trim();}
  if(!partial||Object.hasOwn(body,'color')){const color=body.color||'blue';if(!COLORS.has(color))throw problem('NOTES_INVALID_COLOR');result.color=color;}
  if(Object.hasOwn(body,'is_pinned')){if(typeof body.is_pinned!=='boolean')throw problem('NOTES_INVALID_PINNED');result.is_pinned=body.is_pinned;}
  if(Object.hasOwn(body,'sort_order')){if(!Number.isInteger(body.sort_order)||body.sort_order<0||body.sort_order>1000000)throw problem('NOTES_INVALID_ORDER');result.sort_order=body.sort_order;}
  return result;
}
export async function handleFocusNotes(request,env,{authenticate,dispatch}){
  if(new URL(request.url).pathname!=='/api/focus-notes')return null;
  try{
    sameOrigin(request,env,true);
    if(request.method!=='POST')throw problem('METHOD_NOT_ALLOWED',405);
    const auth=await authenticate(request,env);if(auth.error)return auth.error;
    const owner=auth.user?.id;if(!UUID.test(owner||''))throw problem('AUTH_REQUIRED',401);
    const accessResponse=await dispatch(new Request(new URL('/api/access/status',request.url),{headers:{Authorization:request.headers.get('Authorization'),Origin:new URL(request.url).origin}}));
    if(!accessResponse.ok)throw problem('NOTES_ACCESS_UNAVAILABLE',503);
    const {access}=await accessResponse.json();if(access?.allowed!==true&&access?.services?.acms?.allowed!==true)throw problem('NOTES_ACCESS_REQUIRED',403);
    const input=await bodyJson(request,65536);
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['method','query','range','body','expected_updated_at'].includes(k)))throw problem('NOTES_INVALID_REQUEST');
    const method=input.method||'GET',query=input.query===undefined?{}:input.query;
    if(!['GET','POST','PATCH','DELETE','MIGRATE'].includes(method)||!query||typeof query!=='object'||Array.isArray(query))throw problem('NOTES_INVALID_REQUEST');
    if(method!=='GET'&&env.AV_FINANCE_SERVER_READ_ONLY==='true')throw problem('NOTES_SERVER_READ_ONLY',503);
    if(Object.keys(query).some(k=>!['id','user_id','select','order','limit'].includes(k)))throw problem('NOTES_INVALID_FILTER');
    if(query.user_id&&query.user_id!=='eq.'+owner)throw problem('NOTES_ACCOUNT_ISOLATION',403);
    const id=typeof query.id==='string'&&query.id.startsWith('eq.')?query.id.slice(3):null;
    if(Object.hasOwn(query,'id')&&!UUID.test(id||''))throw problem('NOTES_INVALID_ID');
    const base=String(env.ACMS_NEON_DATA_API_URL||'').replace(/\/$/,'');
    if(!/^https:\/\/[^/]+\/.*rest\/v1$/.test(base))throw problem('NOTES_SOURCE_UNAVAILABLE',503);
    const db=async(verb,filters={},body=null)=>{
      const url=new URL(base+'/'+TABLE);url.searchParams.set('user_id','eq.'+owner);
      for(const [k,v] of Object.entries(filters))url.searchParams.set(k,String(v));
      let response;
      try{response=await fetch(url,{method:verb,headers:{Authorization:request.headers.get('Authorization'),'Content-Type':'application/json',Prefer:'return=representation'},body:body===null?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});}
      catch{throw problem(verb==='GET'?'NOTES_READ_UNAVAILABLE':'NOTES_WRITE_UNCERTAIN',503);}
      if(!response.ok)throw problem(response.status===409?'NOTES_REVISION_CONFLICT':response.status===401?'AUTH_REQUIRED':response.status===403?'NOTES_ACCESS_DENIED':'NOTES_SOURCE_UNAVAILABLE',[401,403,409,429].includes(response.status)?response.status:503);
      const rows=await response.json();if(!Array.isArray(rows)||rows.some(row=>row.user_id!==owner))throw problem('NOTES_ACCOUNT_ISOLATION',403);return rows;
    };
    const getKey=async(create=false)=>{
      try{return await accountKey(env,owner);}
      catch(error){
        if(error.message!=='NOTES_KEY_UNAVAILABLE'||!create)throw error;
        if((await db('GET',{select:FIELDS,content_cipher:'like.sv2.%',limit:1})).length)throw error;
        return accountKey(env,owner,{create:true});
      }
    };
    if(method==='GET'){
      const limit=Number(query.limit||500);if(!Number.isInteger(limit)||limit<1||limit>500)throw problem('NOTES_INVALID_LIMIT');
      const order=query.order||'is_pinned.desc,sort_order.asc,updated_at.desc';if(order!=='is_pinned.desc,sort_order.asc,updated_at.desc'&&order!=='sort_order.asc')throw problem('NOTES_INVALID_ORDER');
      const range=input.range||[0,499];if(!Array.isArray(range)||range.length!==2||!range.every(Number.isSafeInteger)||range[0]<0||range[1]<range[0]||range[1]-range[0]>=500)throw problem('NOTES_INVALID_RANGE');
      const rows=await db('GET',{select:FIELDS,...(id?{id:'eq.'+id}:{}),order,limit:Math.min(limit,range[1]-range[0]+1),offset:range[0]});
      const key=rows.some(row=>String(row.content_cipher||'').startsWith('sv2.'))?await getKey():null;
      return json({data:await Promise.all(rows.map(row=>readNote(row,key,owner)))});
    }
    const raw=Array.isArray(input.body)?input.body:[input.body];
    if(method==='POST'){
      if(!raw.length||raw.length>25)throw problem('NOTES_INVALID_BATCH');
      const records=[];
      for(const body of raw){
        if(body?.user_id&&body.user_id!==owner)throw problem('NOTES_ACCOUNT_ISOLATION',403);
        const note=inputNote(body),noteId=body.id===undefined?crypto.randomUUID():body.id;if(!UUID.test(noteId))throw problem('NOTES_INVALID_ID');
        records.push({...note,id:noteId,user_id:owner});
      }
      if(new Set(records.map(row=>row.id)).size!==records.length)throw problem('NOTES_DUPLICATE_ID',409);
      const key=await getKey(true);
      for(const record of records){record.title_cipher=await encryptField(key,owner,record.id,'title',record.title);record.content_cipher=await encryptField(key,owner,record.id,'content',record.content);record.title='';record.content='••••••';}
      return json({data:await Promise.all((await db('POST',{},records)).map(row=>readNote(row,key,owner)))});
    }
    if(!id)throw problem('NOTES_ID_REQUIRED');
    const before=(await db('GET',{select:FIELDS,id:'eq.'+id,limit:1}))[0];if(!before)throw problem('NOTES_NOT_FOUND',404);
    const legacy=!String(before.content_cipher||'').startsWith('sv2.');
    if(legacy&&method!=='MIGRATE')throw problem('NOTES_LEGACY_LOCKED',409);
    if(method==='MIGRATE'&&!legacy)return json({data:[await readNote(before,await getKey(),owner)]});
    if(legacy){
      if(input.expected_updated_at!==before.updated_at)throw problem('NOTES_REVISION_CONFLICT',409);
      const backup='__private/focus-notes/legacy/'+owner+'/'+id+'/'+await hash(canonical(before))+'.json';
      await env.ACMS_USER_ASSETS.put(backup,JSON.stringify(before),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'no-store'}});
    }
    const filters={id:'eq.'+id,updated_at:'eq.'+before.updated_at};
    if(method==='DELETE'){const rows=await db('DELETE',filters);if(rows.length!==1)throw problem('NOTES_REVISION_CONFLICT',409);return json({data:[]});}
    const body=input.body;if(body?.user_id&&body.user_id!==owner)throw problem('NOTES_ACCOUNT_ISOLATION',403);
    const key=await getKey(legacy);
    const patch=inputNote(body,{partial:method!=='MIGRATE'}),encrypted={...patch};
    for(const field of ['title','content'])if(Object.hasOwn(patch,field)){encrypted[field]=field==='title'?'':'••••••';encrypted[field+'_cipher']=await encryptField(key,owner,id,field,patch[field]);}
    const changed=await db('PATCH',filters,encrypted);if(changed.length!==1)throw problem('NOTES_REVISION_CONFLICT',409);
    return json({data:[await readNote(changed[0],key,owner)]});
  }catch(error){return json({error:error.status?error.message:'NOTES_CRYPTO_UNAVAILABLE'},error.status||503);}
}
