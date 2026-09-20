"use strict";

export const AI_PROVIDER_ROUTER_VERSION = "hcms.ai-provider-router.v1";
export const AI_PROVIDER_ROUTER_WORK_PACKAGE = "AI_PROVIDER_ROUTER_001D";

function cleanText(value,max=120){return String(value??"").trim().slice(0,max);}
function unique(values=[]){const out=[];for(const value of values){const id=cleanText(value,80);if(id&&!out.includes(id))out.push(id);}return out;}

export function providerRouteFromPolicy(appPolicy={}){
  const allowed=new Set(unique(appPolicy?.allowed_providers));
  const ordered=unique([appPolicy?.default_provider,...(Array.isArray(appPolicy?.fallback_order)?appPolicy.fallback_order:[])]);
  return Object.freeze(ordered.filter((id)=>allowed.has(id)));
}

function attemptSummary(providerId,result,index){
  return Object.freeze({
    index,
    provider_id:providerId,
    ok:Boolean(result?.ok),
    model:cleanText(result?.model,160)||null,
    latency_ms:Number.isFinite(Number(result?.latency_ms))?Number(result.latency_ms):null,
    error_code:result?.error_code?cleanText(result.error_code,80):null,
    failover_eligible:Boolean(result?.error_policy?.failover_eligible),
    upstream_status:Number.isFinite(Number(result?.upstream_status))?Number(result.upstream_status):null
  });
}

export async function executeProviderRoute({app_policy,execute_provider,local_terminal_allowed=false}={}){
  if(typeof execute_provider!=="function")throw new TypeError("execute_provider_required");
  const route=providerRouteFromPolicy(app_policy);
  const attempts=[];
  if(!route.length){
    return Object.freeze({ok:false,work_package:AI_PROVIDER_ROUTER_WORK_PACKAGE,router_version:AI_PROVIDER_ROUTER_VERSION,route,attempts:Object.freeze([]),final_provider:null,fallback_used:false,error_code:"PROVIDER_DISABLED",local_fallback_required:false,result:null});
  }

  for(let index=0;index<route.length;index+=1){
    const providerId=route[index];
    if(providerId==="local_deterministic"){
      return Object.freeze({
        ok:false,work_package:AI_PROVIDER_ROUTER_WORK_PACKAGE,router_version:AI_PROVIDER_ROUTER_VERSION,
        route,attempts:Object.freeze(attempts),final_provider:null,fallback_used:index>0,
        error_code:local_terminal_allowed?"LOCAL_FALLBACK_REQUIRED":"PROVIDER_CAPABILITY_MISMATCH",
        local_fallback_required:Boolean(local_terminal_allowed),result:null
      });
    }

    let result;
    try{result=await execute_provider(providerId,{index,route});}
    catch(error){
      result={ok:false,provider_id:providerId,error_code:"PROVIDER_UNAVAILABLE",error_policy:{failover_eligible:true},latency_ms:null,upstream_status:null,metadata:{router_caught_error:true,error_name:cleanText(error?.name||"Error",80)}};
    }
    attempts.push(attemptSummary(providerId,result,index));
    if(result?.ok){
      return Object.freeze({ok:true,work_package:AI_PROVIDER_ROUTER_WORK_PACKAGE,router_version:AI_PROVIDER_ROUTER_VERSION,route,attempts:Object.freeze(attempts),final_provider:providerId,fallback_used:index>0,error_code:null,local_fallback_required:false,result});
    }
    if(!result?.error_policy?.failover_eligible){
      return Object.freeze({ok:false,work_package:AI_PROVIDER_ROUTER_WORK_PACKAGE,router_version:AI_PROVIDER_ROUTER_VERSION,route,attempts:Object.freeze(attempts),final_provider:providerId,fallback_used:index>0,error_code:result?.error_code||"PROVIDER_UNAVAILABLE",local_fallback_required:false,result});
    }
  }

  const last=attempts[attempts.length-1]||null;
  return Object.freeze({ok:false,work_package:AI_PROVIDER_ROUTER_WORK_PACKAGE,router_version:AI_PROVIDER_ROUTER_VERSION,route,attempts:Object.freeze(attempts),final_provider:last?.provider_id||null,fallback_used:attempts.length>1,error_code:last?.error_code||"PROVIDER_UNAVAILABLE",local_fallback_required:false,result:null});
}
