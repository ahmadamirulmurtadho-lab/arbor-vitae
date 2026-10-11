import fs from 'node:fs/promises';
const existing=JSON.parse(await fs.readFile('worker/thalamus-catalog-042.json','utf8')).resources;
const additions=JSON.parse(await fs.readFile('docs/evidence/THALAMUS_043_approved_additions.json','utf8')).resources;
const resources=[...existing.map(x=>({id:x.id,url:x.url})),...additions.filter(x=>x[0]!=='libgen').map(x=>({id:x[0],url:x[2]}))];
const productionOrigin='https://acms-companion-neon-preview.acmsreports.workers.dev';
function safe(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!/[a-z]/i.test(u.hostname)||/(?:^|\.)(localhost|local|internal|invalid|test)$/.test(u.hostname))throw new Error('UNSAFE_REDIRECT');return u;}
async function inspect(item){
  let url=safe(item.url),redirects=0;
  try{
    let response;
    while(true){
      response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'User-Agent':'ArborVitae-Thalamus-public-link-verification/043'}});
      if(response.status>=300&&response.status<400&&response.headers.get('location')){await response.body?.cancel();if(++redirects>5)throw new Error('REDIRECT_LIMIT');url=safe(new URL(response.headers.get('location'),url).href);continue;}
      break;
    }
    const xfo=response.headers.get('x-frame-options')||'',csp=response.headers.get('content-security-policy')||'',ancestors=csp.match(/(?:^|;)\s*frame-ancestors\s+([^;]+)/i)?.[1]||'';
    const blocked=!!xfo||!!ancestors&&!ancestors.split(/\s+/).some(x=>x==='*'||x===productionOrigin||x==='https:');
    const contentType=response.headers.get('content-type')||'';
    const iframe=response.ok&&/text\/html/i.test(contentType)&&!blocked&&url.origin===new URL(item.url).origin;
    await response.body?.cancel();
    return {...item,status:response.status,finalUrl:url.origin+url.pathname,redirects,xFrameOptions:xfo,frameAncestors:ancestors,embedding:iframe?'eligible':'unavailable',reason:blocked?'Destination frame restrictions':!response.ok?'HTTP availability unconfirmed':url.origin!==new URL(item.url).origin?'Cross-origin redirect requires review':!iframe?'Not an HTML document':'No framing restriction in inspected response',checkedAt:new Date().toISOString()};
  }catch(error){return {...item,status:null,embedding:'unavailable',reason:String(error.name==='TimeoutError'?'Verification timed out':error.message).slice(0,150),checkedAt:new Date().toISOString()};}
}
const results=[];let index=0;
await Promise.all(Array.from({length:6},async()=>{while(index<resources.length){const item=resources[index++];results.push(await inspect(item));}}));
results.sort((a,b)=>resources.findIndex(x=>x.id===a.id)-resources.findIndex(x=>x.id===b.id));
await fs.writeFile('docs/evidence/THALAMUS_043_public_headers.json',JSON.stringify({checkedAt:new Date().toISOString(),scope:'Public HTML headers only; no content mirroring, authentication or medical-content endorsement',results},null,2)+'\n');
console.log(JSON.stringify({checked:results.length,eligible:results.filter(x=>x.embedding==='eligible').map(x=>x.id),unavailable:results.filter(x=>x.status===null).map(x=>x.id)}));
