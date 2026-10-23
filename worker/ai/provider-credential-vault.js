"use strict";

export const PROVIDER_CREDENTIAL_VAULT_VERSION = "acms.provider-credential-vault.v1";
export const PROVIDER_CREDENTIAL_WORK_PACKAGE = "SEC-PROVIDER-CREDENTIAL-001";

const PROVIDERS = Object.freeze(["gemini","groq","grok","nvidia","mistral","openrouter","openai_premium"]);
const enc = new TextEncoder();
const dec = new TextDecoder();

function cleanProviderId(value){const id=String(value||"").trim().toLowerCase();return PROVIDERS.includes(id)?id:"";}
function b64url(bytes){let raw="";for(const byte of bytes)raw+=String.fromCharCode(byte);return btoa(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function fromB64url(value){const raw=String(value||"").replace(/-/g,"+").replace(/_/g,"/");const padded=raw+"=".repeat((4-raw.length%4)%4);const bin=atob(padded),out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
function credentialKey(providerId){return `__system_maintainer/provider-credentials/${providerId}.json`;}
function auditKey(){return `__system_maintainer/audit/provider-credentials/${Date.now()}-${crypto.randomUUID()}.json`;}
function vaultStore(env){return env?.ACMS_SYSTEM_VAULT||null;}
function configuredEnvironmentKey(providerId,env={}){
  if(providerId==="gemini")return String(env.GEMINI_API_KEY||"").trim();
  if(providerId==="nvidia")return String(env.NVIDIA_API_KEY||"").trim();
  if(providerId==="grok")return String(env.XAI_API_KEY||"").trim();
  if(providerId==="groq")return String(env.GROQ_API_KEY||"").trim();
  if(providerId==="mistral")return String(env.MISTRAL_API_KEY||"").trim();
  if(providerId==="openrouter")return String(env.OPENROUTER_API_KEY||"").trim();
  if(providerId==="openai_premium")return String(env.OPENAI_API_KEY||"").trim();
  return "";
}
async function vaultKey(env){
  const secret=String(env?.ACMS_PROVIDER_VAULT_KEY||"").trim();
  if(secret.length<32)throw Object.assign(new Error("PROVIDER_VAULT_MASTER_KEY_MISSING"),{code:"PROVIDER_VAULT_MASTER_KEY_MISSING"});
  const base=await crypto.subtle.importKey("raw",enc.encode(secret),"HKDF",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:enc.encode("ACMS|PROVIDER-CREDENTIAL-VAULT|v1"),info:enc.encode("global-provider-credentials")},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function aad(providerId){return enc.encode(`ACMS|PROVIDER-CREDENTIAL|v1|${providerId}`);}

export function supportedCredentialProviders(){return PROVIDERS;}
export function providerVaultReady(env){return Boolean(vaultStore(env))&&String(env?.ACMS_PROVIDER_VAULT_KEY||"").trim().length>=32;}

function envStrictEphemeralConfirmed(providerId,env={}){
  if(providerId!=="groq")return false;
  return /^(1|true|yes|on)$/i.test(String(env.GROQ_ZDR_CONFIRMED||"").trim());
}

export async function credentialStatus(env,providerId){
  const id=cleanProviderId(providerId);if(!id)return Object.freeze({provider_id:"",configured:false,source:"unsupported",updated_at:null,vault_ready:providerVaultReady(env)});
  const store=vaultStore(env);
  if(store){
    try{const object=await store.get(credentialKey(id));if(object){const envelope=JSON.parse(await object.text());return Object.freeze({provider_id:id,configured:true,source:"vault",model:String(envelope?.model||""),updated_at:String(envelope?.updated_at||"").slice(0,40)||null,vault_ready:providerVaultReady(env),strict_ephemeral_confirmed:id==="groq"&&envelope?.strict_ephemeral_confirmed===true});}}catch{}
  }
  const fallback=configuredEnvironmentKey(id,env);
  return Object.freeze({provider_id:id,configured:Boolean(fallback),source:fallback?"environment_secret":"not_configured",updated_at:null,vault_ready:providerVaultReady(env),strict_ephemeral_confirmed:Boolean(fallback)&&envStrictEphemeralConfirmed(id,env)});
}

export async function resolveProviderCredential(env,providerId){
  if(env.ACMS_PRIVATE_PROVIDER)return env.ACMS_PRIVATE_PROVIDER.provider===providerId?env.ACMS_PRIVATE_PROVIDER.key:'';
  const id=cleanProviderId(providerId);if(!id)return "";
  const store=vaultStore(env);
  if(store){
    try{
      const object=await store.get(credentialKey(id));
      if(object){
        const envelope=JSON.parse(await object.text());
        const key=await vaultKey(env);
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:fromB64url(envelope.iv),additionalData:aad(id)},key,fromB64url(envelope.ciphertext));
        const record=JSON.parse(dec.decode(plain));
        if(record?.v!==1||record?.provider_id!==id||typeof record?.api_key!=="string")throw new Error("PROVIDER_CREDENTIAL_RECORD_INVALID");
        return record.api_key;
      }
    }catch(error){
      if(String(error?.code||error?.message||"")==="PROVIDER_VAULT_MASTER_KEY_MISSING")throw error;
      throw Object.assign(new Error("PROVIDER_CREDENTIAL_DECRYPT_FAILED"),{code:"PROVIDER_CREDENTIAL_DECRYPT_FAILED"});
    }
  }
  return configuredEnvironmentKey(id,env);
}

export async function storeProviderCredential(env,providerId,apiKey,{actor_user_id="",step_up_method="",strict_ephemeral_confirmed=false,model=""}={}){
  const id=cleanProviderId(providerId);if(!id)throw Object.assign(new Error("UNSUPPORTED_PROVIDER"),{code:"UNSUPPORTED_PROVIDER"});
  const store=vaultStore(env);if(!store)throw Object.assign(new Error("PROVIDER_CREDENTIAL_STORE_UNAVAILABLE"),{code:"PROVIDER_CREDENTIAL_STORE_UNAVAILABLE"});
  const secret=String(apiKey||"").trim();if(secret.length<8||secret.length>12000)throw Object.assign(new Error("INVALID_PROVIDER_CREDENTIAL"),{code:"INVALID_PROVIDER_CREDENTIAL"});
  if(model&&!/^[A-Za-z0-9_./:-]{1,160}$/.test(model))throw Object.assign(Error('INVALID_PROVIDER_MODEL'),{code:'INVALID_PROVIDER_MODEL'});
  const key=await vaultKey(env),iv=crypto.getRandomValues(new Uint8Array(12)),updatedAt=new Date().toISOString();
  const strictConfirmed=id==="groq"&&strict_ephemeral_confirmed===true;
  const record={v:1,provider_id:id,api_key:secret,updated_at:updatedAt,strict_ephemeral_confirmed:strictConfirmed};
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(id)},key,enc.encode(JSON.stringify(record)));
  const envelope={v:1,provider_id:id,iv:b64url(iv),ciphertext:b64url(new Uint8Array(cipher)),algorithm:"AES-GCM",updated_at:updatedAt,strict_ephemeral_confirmed:strictConfirmed,model};
  await store.put(credentialKey(id),JSON.stringify(envelope),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:{purpose:"provider-credential-ciphertext",provider_id:id,encrypted:"AES-GCM",work_package:PROVIDER_CREDENTIAL_WORK_PACKAGE}});
  const audit={schema_version:"acms.provider-credential-audit.v1",work_package:PROVIDER_CREDENTIAL_WORK_PACKAGE,changed_at:updatedAt,actor_user_id:String(actor_user_id||"").slice(0,120),provider_id:id,action:"SET_OR_REPLACE",step_up_method:String(step_up_method||"").slice(0,80),plaintext_logged:false,strict_ephemeral_confirmed:strictConfirmed};
  await store.put(auditKey(),JSON.stringify(audit),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:{purpose:"provider-credential-audit",provider_id:id}});
  return credentialStatus(env,id);
}

export async function deleteProviderCredential(env,providerId,{actor_user_id="",step_up_method=""}={}){
  const id=cleanProviderId(providerId);if(!id)throw Object.assign(new Error("UNSUPPORTED_PROVIDER"),{code:"UNSUPPORTED_PROVIDER"});
  const store=vaultStore(env);if(!store)throw Object.assign(new Error("PROVIDER_CREDENTIAL_STORE_UNAVAILABLE"),{code:"PROVIDER_CREDENTIAL_STORE_UNAVAILABLE"});
  await store.delete(credentialKey(id));
  const changedAt=new Date().toISOString();
  const audit={schema_version:"acms.provider-credential-audit.v1",work_package:PROVIDER_CREDENTIAL_WORK_PACKAGE,changed_at:changedAt,actor_user_id:String(actor_user_id||"").slice(0,120),provider_id:id,action:"DELETE_VAULT_OVERRIDE",step_up_method:String(step_up_method||"").slice(0,80),plaintext_logged:false};
  await store.put(auditKey(),JSON.stringify(audit),{httpMetadata:{contentType:"application/json",cacheControl:"private, no-store, max-age=0"},customMetadata:{purpose:"provider-credential-audit",provider_id:id}});
  return credentialStatus(env,id);
}
