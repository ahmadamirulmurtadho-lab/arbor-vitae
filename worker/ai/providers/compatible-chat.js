import { createCanonicalProviderResult } from '../provider-contract.js';

const definitions={
  nvidia:{url:'https://integrate.api.nvidia.com/v1/chat/completions',key:'NVIDIA_API_KEY',model:'meta/llama-3.3-70b-instruct',setting:'ACMS_NVIDIA_MODEL'},
  grok:{url:'https://api.x.ai/v1/chat/completions',key:'XAI_API_KEY',model:'grok-4',setting:'ACMS_GROK_MODEL'}
};
const text=content=>typeof content==='string'?content:(Array.isArray(content)?content:[]).map(p=>p.text||'').join('\n');
export async function runCompatibleChat(env,request,provider,{fetcher=fetch}={}){
  const def=definitions[provider],started=Date.now(),model=String(env[def?.setting]||def?.model||'');
  const result=fields=>createCanonicalProviderResult({provider_id:provider,model,latency_ms:Date.now()-started,...fields});
  if(!def||!env[def.key])return result({error_code:'PROVIDER_NOT_CONFIGURED'});
  const messages=[{role:'system',content:request.system_instruction||'Jawab dalam bahasa Indonesia.'}];
  for(const step of request.input||[]){
    if(step.type==='function_call'){
      const call={id:step.id,type:'function',function:{name:step.name,arguments:JSON.stringify(step.arguments||{})}};
      if(messages.at(-1)?.role==='assistant'&&messages.at(-1)?.tool_calls)messages.at(-1).tool_calls.push(call);
      else messages.push({role:'assistant',content:null,tool_calls:[call]});
    }
    else if(step.type==='function_result')messages.push({role:'tool',tool_call_id:step.call_id,content:text(step.result)});
    else {const content=text(step.content||step.text);if(content)messages.push({role:step.type==='model_output'||step.role==='assistant'?'assistant':'user',content});}
  }
  const tools=(request.tools||[]).map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}}));
  try{
    const response=await fetcher(def.url,{method:'POST',headers:{Authorization:`Bearer ${env[def.key]}`,'Content-Type':'application/json'},body:JSON.stringify({model,messages,max_tokens:Math.min(8192,request.max_output_tokens||4096),...(tools.length?{tools}:{}),stream:false}),signal:AbortSignal.timeout(25000)});
    if(!response.ok)return result({error_code:response.status===429?'PROVIDER_RATE_LIMIT':[401,403].includes(response.status)?'PROVIDER_CREDENTIAL_INVALID':response.status>=500?'PROVIDER_UPSTREAM_5XX':'PROVIDER_CAPABILITY_MISMATCH',upstream_status:response.status});
    const raw=await response.json(),message=raw.choices?.[0]?.message,calls=[];
    for(const call of message?.tool_calls||[]){
      if(!tools.some(t=>t.function.name===call.function?.name))return result({error_code:'PROVIDER_MALFORMED_RESPONSE'});
      let args;try{args=JSON.parse(call.function.arguments||'{}');}catch{return result({error_code:'PROVIDER_MALFORMED_RESPONSE'});}
      if(!args||typeof args!=='object'||Array.isArray(args))return result({error_code:'PROVIDER_MALFORMED_RESPONSE'});
      calls.push({type:'function_call',id:call.id,name:call.function.name,arguments:args});
    }
    const output=text(message?.content);
    if(!output&&!calls.length)return result({error_code:'PROVIDER_MALFORMED_RESPONSE'});
    return result({ok:true,output_text:output,tool_calls:calls,usage:raw.usage,finish_reason:raw.choices?.[0]?.finish_reason});
  }catch(error){return result({error_code:/timeout|abort/i.test(error.name)?'PROVIDER_TIMEOUT':'PROVIDER_NETWORK'});}
}

export async function probeAccountProvider(env,provider){
  if(provider!=='gemini')return runCompatibleChat(env,{input:[{type:'user_input',content:[{text:'Reply OK'}]}],max_output_tokens:16},provider);
  try{
    const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL||'gemini-3.1-flash-lite')}:generateContent`,{method:'POST',headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:'Reply OK'}]}],generationConfig:{maxOutputTokens:32}}),signal:AbortSignal.timeout(20000)});
    await response.body?.cancel();return {ok:response.ok,error_code:response.status===429?'PROVIDER_RATE_LIMIT':'PROVIDER_CREDENTIAL_INVALID'};
  }catch{return {ok:false,error_code:'PROVIDER_UNAVAILABLE'};}
}
