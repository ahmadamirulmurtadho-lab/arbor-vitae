const fail=(code,status=400)=>Object.assign(new Error(code),{code,status});
const sharepoint=host=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.sharepoint\.com$/.test(host);

export function microsoftFileUrl(value){
  let url;try{url=new URL(value);}catch{return null;}
  if(url.href.length>2048||url.protocol!=='https:'||url.port||url.username||url.password||url.hash)return null;
  if(!['1drv.ms','onedrive.live.com'].includes(url.hostname)&&!sharepoint(url.hostname))return null;
  if([...url.searchParams.keys()].some(key=>/^(access_token|token|client_secret|sig|signature|password|code)$/i.test(key)))return null;
  if(/\/:f:|\/(?:folders|forms)\/|allitems\.aspx/i.test(url.pathname))return null;
  if(url.hostname==='1drv.ms'&&!/^\/b\/[^/]+/i.test(url.pathname))return null;
  if(url.hostname==='onedrive.live.com'&&!url.searchParams.has('id')&&!url.searchParams.has('resid')&&!/\.pdf$/i.test(url.pathname))return null;
  if(sharepoint(url.hostname)&&!/^\/:b:\//i.test(url.pathname)&&!/\.pdf$/i.test(url.pathname))return null;
  return url;
}

function allowedRedirect(url,initial){
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
    (url.hostname===initial.hostname||['1drv.ms','onedrive.live.com','api.onedrive.com'].includes(url.hostname)||
      /^(?:[a-z0-9-]+\.)+(?:files\.1drv\.com|files\.onedrive\.com|storage\.live\.com)$/.test(url.hostname));
}

export async function fetchMicrosoftPdf(locator,{range,signal}={}){
  const initial=microsoftFileUrl(locator);if(!initial)throw fail('LIBRARY_SOURCE_INVALID');
  let url=new URL(initial),response;
  if(url.hostname!=='1drv.ms'){
    if(url.hostname==='onedrive.live.com')url.pathname='/download';
    url.searchParams.set('download','1');
  }
  for(let count=0;count<=5;count++){
    response=await fetch(url.href,{redirect:'manual',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000),headers:{Accept:'application/pdf,application/octet-stream;q=0.9',...(range?{Range:range}:{})}});
    if(![301,302,303,307,308].includes(response.status))break;
    const location=response.headers.get('Location');await response.body?.cancel();
    if(!location||count===5)throw fail('LIBRARY_SOURCE_REDIRECT_INVALID',502);
    let next;try{next=new URL(location,url);}catch{throw fail('LIBRARY_SOURCE_REDIRECT_INVALID',502);}
    if(!allowedRedirect(next,initial))throw fail('LIBRARY_SOURCE_REDIRECT_INVALID',502);
    url=next;
    if(url.hostname==='onedrive.live.com'){
      url.pathname='/download';url.searchParams.set('download','1');
    }
  }
  if(![200,206].includes(response.status)){
    await response.body?.cancel();
    throw fail(response.status===416?'LIBRARY_RANGE_INVALID':'LIBRARY_SOURCE_NOT_PUBLIC',response.status===416?416:409);
  }
  const type=(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
  if(!['application/pdf','application/octet-stream'].includes(type)){
    await response.body?.cancel();throw fail('LIBRARY_SOURCE_TYPE_INVALID',415);
  }
  if(!range||/^bytes=0-/.test(range)){
    const reader=response.body?.getReader();if(!reader)throw fail('LIBRARY_SOURCE_TYPE_INVALID',415);
    const chunks=[];let size=0;
    while(size<1024){const part=await reader.read();if(part.done)break;chunks.push(part.value);size+=part.value.length;}
    const prefix=new Uint8Array(Math.min(size,1024));let offset=0;
    for(const chunk of chunks){const take=Math.min(chunk.length,prefix.length-offset);prefix.set(chunk.subarray(0,take),offset);offset+=take;if(offset===prefix.length)break;}
    if(!new TextDecoder().decode(prefix).includes('%PDF-')){await reader.cancel();throw fail('LIBRARY_SOURCE_TYPE_INVALID',415);}
    const stream=new ReadableStream({async pull(controller){if(chunks.length){controller.enqueue(chunks.shift());return;}try{const part=await reader.read();if(part.done)controller.close();else controller.enqueue(part.value);}catch(error){controller.error(error);}},cancel:reason=>reader.cancel(reason)});
    return new Response(stream,{status:response.status,headers:response.headers});
  }
  return response;
}
