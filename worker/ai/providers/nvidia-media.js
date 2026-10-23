import {resolveProviderCredential} from '../provider-credential-vault.js';
import {classifyProviderFailure} from '../provider-contract.js';
export async function nvidiaMedia(env,{bytes,mime,capability,prompt,model},{fetcher=fetch}={}){
  const started=Date.now(),target=model||env.ACMS_NVIDIA_MEDIA_MODEL||'google/gemma-3n-e4b-it';
  const fail=code=>({ok:false,provider_id:'nvidia',model:target,error_code:code,error_policy:classifyProviderFailure(code),latency_ms:Date.now()-started});
  if(!['vision','transcription'].includes(capability))return fail('PROVIDER_CAPABILITY_MISMATCH');
  try{
    const key=await resolveProviderCredential(env,'nvidia');if(!key)return fail('PROVIDER_NOT_CONFIGURED');
    const view=new Uint8Array(bytes);let binary='';for(let i=0;i<view.length;i+=32768)binary+=String.fromCharCode(...view.subarray(i,i+32768));
    const uri=`data:${mime};base64,${btoa(binary)}`,media=capability==='vision'?{type:'image_url',image_url:{url:uri}}:{type:'audio_url',audio_url:{url:uri}};
    const instruction=prompt||(capability==='vision'?'Jelaskan gambar dan baca teksnya. Nyatakan bagian yang tidak terbaca.':'Transkripsikan audio dengan setia. Keluarkan hanya transkripsinya.');
    const response=await fetcher('https://integrate.api.nvidia.com/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:target,messages:[{role:'user',content:[{type:'text',text:instruction},media]}],max_tokens:4096,stream:false}),signal:AbortSignal.timeout(25000)});
    if(!response.ok)return fail(response.status===429?'PROVIDER_RATE_LIMIT':[401,403].includes(response.status)?'PROVIDER_CREDENTIAL_INVALID':response.status>=500?'PROVIDER_UPSTREAM_5XX':'PROVIDER_CAPABILITY_MISMATCH');
    const raw=await response.json(),text=raw.choices?.[0]?.message?.content;
    if(typeof text!=='string'||!text.trim())return fail('PROVIDER_MALFORMED_RESPONSE');
    return {ok:true,provider_id:'nvidia',model:target,output_text:text,latency_ms:Date.now()-started,error_code:null};
  }catch(error){return fail(/timeout|abort/i.test(error.name)?'PROVIDER_TIMEOUT':'PROVIDER_UNAVAILABLE');}
}
