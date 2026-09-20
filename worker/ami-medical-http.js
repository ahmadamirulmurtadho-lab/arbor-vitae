"use strict";

const DEFAULT_MAX_ATTEMPTS=2;
const DEFAULT_RETRY_DELAY_MS=180;
const RETRYABLE_STATUS=new Set([500,502,503,504]);

function cleanErrorClass(error){
  return String(error?.name||"Error").replace(/[^A-Za-z0-9_.-]/g,"").slice(0,80)||"Error";
}

function wait(ms){return new Promise((resolve)=>setTimeout(resolve,ms));}

function isRetryableTransportError(error){
  const name=String(error?.name||"");
  if(name==="AbortError"||name==="NetworkError")return true;
  // WHATWG/Node/Workers fetch reports network failures as TypeError.
  return error instanceof TypeError||name==="TypeError";
}

async function discardResponseBody(response){
  try{await response?.body?.cancel?.();}catch{}
}

function finalResponseHostAllowed(response,allowedResponseHosts){
  const allowed=new Set((Array.isArray(allowedResponseHosts)?allowedResponseHosts:[]).map((item)=>String(item||"").trim().toLowerCase()).filter(Boolean));
  if(!allowed.size)return true;
  const finalUrl=String(response?.url||"").trim();
  if(!finalUrl)return true; // test/mocked Response objects may not expose a URL
  try{
    const parsed=new URL(finalUrl);
    return parsed.protocol==="https:"&&!parsed.username&&!parsed.password&&!parsed.port&&allowed.has(parsed.hostname.toLowerCase());
  }catch{return false;}
}

export async function fetchMedicalUpstream(url,options,{fetchFn=fetch,timeoutMs=7000,maxAttempts=DEFAULT_MAX_ATTEMPTS,retryDelayMs=DEFAULT_RETRY_DELAY_MS,sleepFn=wait,allowedResponseHosts=[]}={}){
  const attempts=Math.max(1,Math.min(2,Number(maxAttempts)||DEFAULT_MAX_ATTEMPTS));
  const boundedTimeout=Math.max(1000,Math.min(12000,Number(timeoutMs)||7000));
  for(let attempt=1;attempt<=attempts;attempt+=1){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),boundedTimeout);
    try{
      const response=await fetchFn(String(url),{...(options||{}),signal:controller.signal});
      if(!finalResponseHostAllowed(response,allowedResponseHosts)){
        await discardResponseBody(response);
        return Object.freeze({ok:false,timed_out:false,error_class:"UnexpectedRedirectHost",attempt_count:attempt,retried:attempt>1,retryable:false});
      }
      if(RETRYABLE_STATUS.has(Number(response?.status||0))&&attempt<attempts){
        await discardResponseBody(response);
        await sleepFn(Math.max(0,Math.min(1000,Number(retryDelayMs)||DEFAULT_RETRY_DELAY_MS)));
        continue;
      }
      return Object.freeze({ok:true,response,attempt_count:attempt,retried:attempt>1});
    }catch(error){
      const timedOut=error?.name==="AbortError";
      const retryable=isRetryableTransportError(error);
      if(retryable&&attempt<attempts){
        await sleepFn(Math.max(0,Math.min(1000,Number(retryDelayMs)||DEFAULT_RETRY_DELAY_MS)));
        continue;
      }
      return Object.freeze({ok:false,timed_out:timedOut,error_class:cleanErrorClass(error),attempt_count:attempt,retried:attempt>1,retryable});
    }finally{clearTimeout(timer);}
  }
  return Object.freeze({ok:false,timed_out:false,error_class:"TransportError",attempt_count:attempts,retried:attempts>1});
}

export const AMI_MEDICAL_HTTP_POLICY=Object.freeze({max_attempts:DEFAULT_MAX_ATTEMPTS,retry_delay_ms:DEFAULT_RETRY_DELAY_MS,retryable_statuses:Object.freeze([...RETRYABLE_STATUS]),query_logging:false});
