import fs from 'node:fs/promises';
import community from '../worker/thalamus-sources-045.json' with {type:'json'};
const result={checked_at:new Date().toISOString(),method:'HEAD only; no document body, cookies or credentials',resources:[]};
let next=0;
async function check(source){
 const started=Date.now(),safe={id:source.id,name:source.name,platform:source.platform,host:new URL(source.url).hostname};
 try{
  let url=source.url;
  for(let hop=0;hop<3;hop++){
   const response=await fetch(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(6000),headers:{'User-Agent':'Arbor-Vitae-Link-Check/045'}});
   safe.status=response.status;safe.final_host=new URL(url).hostname;safe.frame_options=response.headers.get('x-frame-options');
   if(response.status>=300&&response.status<400&&response.headers.has('location')){
    const redirect=new URL(response.headers.get('location'),url);
    if(redirect.protocol!=='https:'||redirect.username||redirect.password||redirect.port||!['linktr.ee','drive.google.com','accounts.google.com'].includes(redirect.hostname)){safe.redirect='UNVERIFIED_DESTINATION_NOT_FOLLOWED';break;}
    url=redirect.toString();continue;
   }
   safe.result=response.ok?'HTTP_REACHABLE':'INCONCLUSIVE';break;
  }
  safe.result||='INCONCLUSIVE';
 }catch{safe.result='INCONCLUSIVE';safe.error='HEAD_REQUEST_UNAVAILABLE';}
 safe.elapsed_ms=Date.now()-started;return safe;
}
await Promise.all(Array.from({length:3},async()=>{while(next<community.length){const index=next++;result.resources[index]=await check(community[index]);}}));
result.summary={total:result.resources.length,http_reachable:result.resources.filter(item=>item.result==='HTTP_REACHABLE').length,inconclusive:result.resources.filter(item=>item.result==='INCONCLUSIVE').length};
await fs.mkdir('docs/evidence',{recursive:true});await fs.writeFile('docs/evidence/THALAMUS_SOURCES_045_headers.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result.summary));
