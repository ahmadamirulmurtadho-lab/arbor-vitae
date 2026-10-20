import {proxyLibraryPdf} from './learning-library-source.js';
import {microsoftFileUrl} from './learning-library-microsoft.js';

export function administratorLibrarySource(source){
  if(!source)return {configured:false};
  const result={configured:true,provider:source.provider,updated_at:source.updated_at,total_bytes:source.total_bytes};
  if(source.provider==='google_drive'&&/^[A-Za-z0-9_-]{10,200}$/.test(source.locator))result.private_source_url='https://drive.google.com/file/d/'+source.locator+'/view';
  if(source.provider==='microsoft_drive'&&microsoftFileUrl(source.locator))result.private_source_url=source.locator;
  return result;
}
export async function inspectPdfHealth(request,source,env,{proxy=proxyLibraryPdf,timeoutMs=20000}={}){
  if(!source)return {source_status:'NOT_CONFIGURED',pdf_header_valid:false,reader_verified:false,offline_verified:false};
  const controller=new AbortController(),relay=()=>controller.abort();request.signal.addEventListener('abort',relay,{once:true});
  if(request.signal.aborted)controller.abort();const timer=setTimeout(relay,timeoutMs);let reader;
  try{
    const headers=new Headers(request.headers);headers.set('Range','bytes=0-'+Math.min(4095,Math.max(0,source.total_bytes-1)));headers.delete('Content-Length');
    if(controller.signal.aborted)throw Object.assign(Error('SOURCE_CHECK_CANCELLED'),{code:'SOURCE_CHECK_CANCELLED'});
    const pending=proxy(new Request(request.url,{headers,signal:controller.signal}),source,env);
    void pending.then(response=>{if(controller.signal.aborted)void response.body?.cancel().catch(()=>{});},()=>{});
    const aborted=new Promise((_,reject)=>{controller.signal.addEventListener('abort',()=>reject(Object.assign(Error('SOURCE_CHECK_TIMEOUT'),{code:'SOURCE_CHECK_TIMEOUT'})),{once:true});});
    const response=await Promise.race([pending,aborted]);
    if(!response.ok){await response.body?.cancel();return {source_status:[401,403].includes(response.status)?'AUTH_REQUIRED':response.status===404?'MISSING':'UNAVAILABLE',http_status:response.status,pdf_header_valid:false,reader_verified:false,offline_verified:false};}
    reader=response.body?.getReader();if(!reader)throw Object.assign(Error('SOURCE_BODY_EMPTY'),{code:'SOURCE_BODY_EMPTY'});
    const prefix=new Uint8Array(4096);let length=0;
    while(length<prefix.length){const chunk=await Promise.race([reader.read(),aborted]);if(chunk.done)break;const size=Math.min(prefix.length-length,chunk.value.length);prefix.set(chunk.value.subarray(0,size),length);length+=size;}
    const valid=new TextDecoder().decode(prefix.subarray(0,Math.min(1024,length))).includes('%PDF-');
    return {source_status:valid?'AVAILABLE':'INVALID_PDF_RESPONSE',http_status:response.status,total_bytes:source.total_bytes,checked_bytes:length,pdf_header_valid:valid,range_supported:response.status===206&&response.headers.get('Content-Range')===`bytes 0-${Math.min(4095,Math.max(0,source.total_bytes-1))}/${source.total_bytes}`&&length===Math.min(4096,source.total_bytes),reader_verified:false,offline_verified:false};
  }catch(error){
    const code=String(error.code||'SOURCE_CHECK_FAILED');
    return {source_status:[401,403].includes(error.status)?'AUTH_REQUIRED':error.status===404?'MISSING':'UNAVAILABLE',code,pdf_header_valid:false,reader_verified:false,offline_verified:false};
  }finally{clearTimeout(timer);request.signal.removeEventListener('abort',relay);if(reader)void reader.cancel().catch(()=>{});}
}
