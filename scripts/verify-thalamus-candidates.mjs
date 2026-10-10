import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const input=JSON.parse(await fs.readFile(new URL('../docs/evidence/THALAMUS_042_candidates.json',import.meta.url),'utf8'));
const rows=[];
async function inspect(item){
  const result={candidateId:item.id,name:item.name,requestedUrl:item.url,checkedAt:new Date().toISOString(),status:'pending',httpStatus:null,finalUrl:null,title:null,favicon:null};
  try{
    let url=new URL(item.url);
    const originalHost=url.hostname.replace(/^www\./,'');
    for(let hop=0;hop<6;hop++){
      if(url.protocol!=='https:'||url.username||url.password||url.port||url.hostname.replace(/^www\./,'')!==originalHost)throw new Error('redirect_requires_review');
      const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'ArborVitae-CatalogVerification/1.0'}});
      result.httpStatus=response.status;result.finalUrl=url.href;
      if(response.status>=300&&response.status<400){const location=response.headers.get('location');await response.body?.cancel();if(!location)throw new Error('redirect_without_location');url=new URL(location,url);continue;}
      if(!response.ok){await response.body?.cancel();throw new Error('http_'+response.status);}
      const reader=response.body.getReader();let text='',size=0;const decoder=new TextDecoder();
      while(size<262144){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;text+=decoder.decode(value,{stream:true});}
      await reader.cancel();
      result.title=(text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim().slice(0,240);
      const iconTag=text.match(/<link\b[^>]*rel=["'][^"']*icon[^"']*["'][^>]*>/i)?.[0];
      const iconHref=iconTag?.match(/href=["']([^"']+)["']/i)?.[1];
      if(iconHref){const icon=new URL(iconHref,url);if(icon.protocol==='https:'&&icon.hostname===url.hostname)result.favicon=icon.href;}
      result.contentDigest=createHash('sha256').update(text).digest('hex');
      result.status='reachable_requires_editorial_review';return result;
    }
    throw new Error('redirect_limit');
  }catch(error){result.reason=error.name==='TimeoutError'?'timeout':String(error.message).slice(0,120);return result;}
}
let index=0;
await Promise.all(Array.from({length:5},async()=>{while(index<input.resources.length){const item=input.resources[index++];const result=await inspect(item);rows.push(result);console.log(item.id,result.httpStatus||'-',result.status);}}));
rows.sort((a,b)=>a.candidateId.localeCompare(b.candidateId));
await fs.writeFile(new URL('../docs/evidence/THALAMUS_042_url_checks.json',import.meta.url),JSON.stringify({scope:'Public unauthenticated URL availability and title only; HTTP 200 alone is not editorial verification. Favicon URLs are observed, not licensed or bundled.',results:rows},null,2)+'\n');
