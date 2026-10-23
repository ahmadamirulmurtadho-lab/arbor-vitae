import { resolveProviderCredential } from './provider-credential-vault.js';

export const SHARED_PROVIDERS=['gemini','grok','mistral','cloudflare_workers_ai','nvidia'];
export const PRIVATE_PROVIDERS=['gemini','nvidia'];
const fields={gemini:'GEMINI_API_KEY',grok:'XAI_API_KEY',mistral:'MISTRAL_API_KEY',nvidia:'NVIDIA_API_KEY'};
const validOwner=id=>/^[0-9a-f-]{36}$/i.test(id);
const keyPath=id=>`__private_provider/v1/${id}.json`;
const preferencePath=id=>`__private_provider/v1/${id}/selection.json`;
const enc=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes));
const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function encryptionKey(env){
  const secret=String(env.ACMS_PROVIDER_VAULT_KEY||'');
  if(secret.length<32||!env.ACMS_SYSTEM_VAULT)throw Error('PROVIDER_VAULT_NOT_READY');
  const material=await crypto.subtle.importKey('raw',enc.encode(secret),'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('arbor.byok.v1'),info:enc.encode('account-provider')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function readPrivateProviders(env,owner){
  if(!validOwner(owner))throw Error('INVALID_OWNER');
  const object=await env.ACMS_SYSTEM_VAULT?.get(keyPath(owner));
  if(!object)return {};
  const envelope=await object.json(),key=await encryptionKey(env);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(envelope.iv),additionalData:enc.encode(owner)},key,bytes(envelope.ciphertext));
  return JSON.parse(new TextDecoder().decode(plain));
}
export async function writePrivateProvider(env,owner,provider,secret){
  if(!validOwner(owner)||!PRIVATE_PROVIDERS.includes(provider))throw Error('INVALID_ARGUMENT');
  const previous=await env.ACMS_SYSTEM_VAULT?.get(keyPath(owner));
  const record=await readPrivateProviders(env,owner);
  if(secret===null)delete record[provider];
  else {if(typeof secret!=='string'||secret.trim().length<8||secret.length>12000)throw Error('INVALID_ARGUMENT');record[provider]=secret.trim();}
  const key=await encryptionKey(env),iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(owner)},key,enc.encode(JSON.stringify(record)));
  const saved=await env.ACMS_SYSTEM_VAULT.put(keyPath(owner),JSON.stringify({v:1,iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))}),{onlyIf:previous?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  if(!saved)throw Error('PRIVATE_KEY_CONFLICT');
}
export async function resolveChatEnvironment(env){
  const result={...env};
  for(const [id,field] of Object.entries(fields))try{result[field]=await resolveProviderCredential(env,id);}catch{result[field]='';}
  for(const [id,setting] of Object.entries({gemini:'GEMINI_MODEL',nvidia:'ACMS_NVIDIA_MODEL',grok:'ACMS_GROK_MODEL',mistral:'ACMS_MISTRAL_SHADOW_MODEL'})){
    try{const object=await env.ACMS_SYSTEM_VAULT?.get(`__system_maintainer/provider-credentials/${id}.json`);const model=object?(await object.json()).model:'';if(typeof model==='string'&&/^[A-Za-z0-9_./:-]{1,160}$/.test(model))result[setting]=model;}catch{}
  }
  return result;
}
export function validateSelection(selection){
  if(!selection||!['shared','private'].includes(selection.scope))throw Error('INVALID_ARGUMENT');
  if(!(selection.scope==='private'?PRIVATE_PROVIDERS:SHARED_PROVIDERS).includes(selection.provider))throw Error('INVALID_ARGUMENT');
  return {scope:selection.scope,provider:selection.provider};
}
export async function readSelection(env,owner,persona){
  const object=await env.ACMS_SYSTEM_VAULT?.get(preferencePath(owner));
  const record=object?await object.json():{};
  return record[persona]?validateSelection(record[persona]):null;
}
export async function resolveAccountRoute(env,owner,persona,policy){
  const selection=await readSelection(env,owner,persona);
  if(!selection)return {env,policy};
  if(selection.scope==='shared'){
    if(!policy.allowed_providers.includes(selection.provider))throw Error('PROVIDER_DISABLED');
    return {env,policy:{...policy,default_provider:selection.provider,fallback_order:[]}};
  }
  const keys=await readPrivateProviders(env,owner),secret=keys[selection.provider];
  if(!secret)throw Error('PRIVATE_KEY_MISSING');
  return {env:{...env,[fields[selection.provider]]:secret,ACMS_PRIVATE_PROVIDER:{provider:selection.provider,key:secret}},policy:{default_provider:selection.provider,allowed_providers:[selection.provider],fallback_order:[]}};
}
export async function handleAccountProvider(request,env,deps){
  const {authenticate,readPolicy,registry,probe,json,fail,sameOrigin,readJson}=deps;
  if(!sameOrigin(request))return fail('FORBIDDEN','Origin tidak diizinkan.',403);
  const auth=await authenticate(request,env);if(auth.error)return auth.error;
  const owner=String(auth.user.id);
  try{
    const policy=await readPolicy(env,owner,{strict:true});
    if(request.method==='GET'){
      const keys=await readPrivateProviders(env,owner),selections={};
      for(const persona of ['fifi','fafa','ami'])selections[persona]=await readSelection(env,owner,persona);
      return json({ok:true,selections,policy:policy.apps,providers:registry(env).providers.filter(p=>SHARED_PROVIDERS.includes(p.id)),private_providers:PRIVATE_PROVIDERS.map(id=>({id,configured:Boolean(keys[id])})),vault_ready:Boolean(env.ACMS_SYSTEM_VAULT&&String(env.ACMS_PROVIDER_VAULT_KEY||'').length>=32)});
    }
    if(request.method!=='POST')return fail('METHOD_NOT_ALLOWED','Gunakan GET atau POST.',405);
    const body=await readJson(request,24000),persona=body.persona;
    if(!['fifi','fafa','ami'].includes(persona))throw Error('INVALID_ARGUMENT');
    if(body.action==='select'){
      const selection=validateSelection(body.selection);
      if(selection.scope==='shared'&&(!policy.apps[persona].allowed_providers.includes(selection.provider)||!registry(env).providers.find(p=>p.id===selection.provider)?.selectable_now))return fail('PROVIDER_DISABLED','AI ini belum diaktifkan oleh administrator.',403);
      if(selection.scope==='private'&&!(await readPrivateProviders(env,owner))[selection.provider])return fail('PRIVATE_KEY_MISSING','Simpan API key pribadi terlebih dahulu.',400);
      if(!env.ACMS_SYSTEM_VAULT)throw Error('PROVIDER_VAULT_NOT_READY');
      const object=await env.ACMS_SYSTEM_VAULT.get(preferencePath(owner)),selections=object?await object.json():{};
      selections[persona]=selection;
      const saved=await env.ACMS_SYSTEM_VAULT.put(preferencePath(owner),JSON.stringify(selections),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
      if(!saved)return fail('SELECTION_CONFLICT','Pilihan berubah di perangkat lain. Muat ulang lalu coba kembali.',409);
      return json({ok:true,selection});
    }
    if(!PRIVATE_PROVIDERS.includes(body.provider))throw Error('INVALID_ARGUMENT');
    if(body.action==='delete'){await writePrivateProvider(env,owner,body.provider,null);return json({ok:true});}
    if(!['test','save'].includes(body.action)||typeof body.api_key!=='string'||body.api_key.length<8||body.api_key.length>12000)throw Error('INVALID_ARGUMENT');
    const result=await probe({...env,[fields[body.provider]]:body.api_key.trim()},body.provider);
    if(!result.ok)return fail(result.error_code||'PROVIDER_UNAVAILABLE','Uji koneksi gagal. Periksa key, kuota, dan akses model.',400);
    if(body.action==='save')await writePrivateProvider(env,owner,body.provider,body.api_key);
    return json({ok:true,tested:true,provider:body.provider});
  }catch(error){
    const invalid=error.message==='INVALID_ARGUMENT';
    return fail(invalid?'INVALID_ARGUMENT':'PROVIDER_SETTINGS_UNAVAILABLE',invalid?'Pengaturan API tidak valid.':'Pengaturan API belum tersedia. Periksa konfigurasi vault server.',invalid?400:503);
  }
}
