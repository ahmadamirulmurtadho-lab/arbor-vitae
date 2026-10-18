import {microsoftFileUrl} from './learning-library-microsoft.js';

const error=(code,status=400)=>Object.assign(new Error(code),{code,status});
const uuid=/^[0-9a-f-]{36}$/i;
const resource=/^[A-Za-z0-9!._-]{1,256}$/;
export function sharedFolderUrl(value){
  let u;try{u=new URL(value);}catch{throw error('CLOUD_SOURCE_INVALID');}
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.href.length>2048||[...u.searchParams.keys()].some(k=>/^(access_token|token|client_secret|sig|signature|password|code)$/i.test(k)))throw error('CLOUD_SOURCE_INVALID');
  if(u.hostname==='1drv.ms'&&/^\/f\/[^/]+/i.test(u.pathname))return {url:u.href,provider:'onedrive_personal'};
  if(u.hostname==='onedrive.live.com'&&(u.searchParams.has('id')||u.searchParams.has('resid')))return {url:u.href,provider:'onedrive_personal'};
  if(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.sharepoint\.com$/.test(u.hostname)&&(/\/:f:\//i.test(u.pathname)||/\/Shared Documents(?:\/|$)/i.test(decodeURI(u.pathname))))return {url:u.href,provider:'sharepoint'};
  if(u.hostname==='drive.google.com'&&/^\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))return {url:u.href,provider:'google_drive'};
  throw error('CLOUD_SOURCE_INVALID');
}
function key(actor,id){if(!uuid.test(actor)||!uuid.test(id))throw error('CLOUD_CONNECTION_NOT_FOUND',404);return `__learning/shared-cloud/${actor}/${id}.json`;}
async function load(bucket,actor,id){const object=await bucket.get(key(actor,id));if(!object)throw error('CLOUD_CONNECTION_NOT_FOUND',404);return {state:await object.json(),etag:object.etag};}
function view(state){return {connection_id:state.id,provider:state.provider,status:state.status,automatic_sync:false,scanned_pages:state.scanned_pages,discovered:state.items.length,pending_folders:state.queue.length,complete:state.status==='complete',limitations:['Anonymous provider access only; authenticated Microsoft/Google connections are not configured.','Names are source metadata, not verified bibliographic editions.','Connecting or scanning does not grant catalog distribution or permanent-copy rights.']};}
async function save(bucket,actor,state,etag){const saved=await bucket.put(key(actor,state.id),JSON.stringify(state),{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});if(!saved)throw error('CLOUD_SCAN_CONFLICT',409);}
export async function connectSharedFolder(bucket,actor,source){
  const parsed=sharedFolderUrl(source);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(parsed.url));
  const hex=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  const id=`${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-8${hex.slice(17,20)}-${hex.slice(20,32)}`;
  const existing=await bucket.get(key(actor,id));if(existing)return {connection:view(await existing.json())};
  const state={id,...parsed,status:'pending',created_at:new Date().toISOString(),scanned_pages:0,items:[],queue:[{path:'root',depth:0}],seen:[]};
  await save(bucket,actor,state);return {connection:view(state)};
}
function apiUrl(state,page){
  const share='u!'+btoa(String.fromCharCode(...new TextEncoder().encode(state.url))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const base=`https://api.onedrive.com/v1.0/shares/${share}`;
  if(page.next){const next=new URL(page.next);if(next.origin!=='https://api.onedrive.com'||!next.pathname.startsWith(new URL(base).pathname+'/')||next.username||next.password||next.port||next.hash||[...next.searchParams.keys()].some(k=>!['$skiptoken','$top','$select','$expand','$orderby','$skip'].includes(k)))throw error('CLOUD_PAGINATION_INVALID',502);return next.href;}
  return `${base}/${page.path}/children?$top=100`;
}
async function boundedJson(response){
  const reader=response.body?.getReader();if(!reader)throw error('CLOUD_RESPONSE_INVALID',502);
  const chunks=[];let size=0;
  try{while(true){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>1024*1024)throw error('CLOUD_RESPONSE_TOO_LARGE',502);chunks.push(p.value);}}finally{await reader.cancel().catch(()=>{});}
  const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
  try{return JSON.parse(new TextDecoder().decode(data));}catch{throw error('CLOUD_RESPONSE_INVALID',502);}
}
export async function scanSharedFolder(bucket,actor,id){
  const {state,etag}=await load(bucket,actor,id);
  if(state.provider!=='onedrive_personal'){state.status='authentication_required';await save(bucket,actor,state,etag);return {connection:view(state)};}
  if(['complete','limit_reached'].includes(state.status))return {connection:view(state)};
  if(state.scanned_pages>=1000){state.status='limit_reached';await save(bucket,actor,state,etag);return {connection:view(state)};}
  if(state.queue.length===0)throw error('CLOUD_SCAN_INVALID',409);
  const page=state.queue[0],response=await fetch(apiUrl(state,page),{redirect:'manual',headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});
  if(response.status!==200){await response.body?.cancel();state.status=response.status===401||response.status===403?'authentication_required':response.status===404?'source_removed':'temporarily_unavailable';await save(bucket,actor,state,etag);return {connection:view(state)};}
  const body=await boundedJson(response);
  if(!Array.isArray(body.value)||body.value.length>100)throw error('CLOUD_RESPONSE_INVALID',502);
  state.queue.shift();state.scanned_pages++;
  for(const item of body.value){
    if(!resource.test(item.id||''))throw error('CLOUD_RESPONSE_INVALID',502);
    if(state.seen.includes(item.id))continue;
    if(state.seen.length>=10000){state.status='limit_reached';break;}
    state.seen.push(item.id);
    if(item.folder){if(page.depth>=12){state.status='limit_reached';break;}state.queue.push({path:'items/'+encodeURIComponent(item.id),depth:page.depth+1});}
    else if(item.file&&/\.pdf$/i.test(item.name||'')){
      const source=microsoftFileUrl(item.webUrl);
      state.items.push({id:item.id,name:String(item.name).slice(0,300),bytes:Number.isSafeInteger(item.size)?item.size:null,file_version:String(item.eTag||'').slice(0,256),original_url:source?.href||null});
    }
  }
  if(body['@odata.nextLink']){apiUrl(state,{next:body['@odata.nextLink']});state.queue.unshift({...page,next:body['@odata.nextLink']});}
  if(state.status!=='limit_reached')state.status=state.queue.length?'pending':'complete';
  state.last_verified_at=new Date().toISOString();await save(bucket,actor,state,etag);return {connection:view(state)};
}
export async function listSharedFolder(bucket,actor,id,offset=0){
  if(!Number.isInteger(offset)||offset<0||offset>10000)throw error('CLOUD_OFFSET_INVALID');
  const {state}=await load(bucket,actor,id);
  return {connection:view(state),items:state.items.slice(offset,offset+50).map(({original_url,...item})=>({...item,link_candidate_available:Boolean(original_url),bibliographic_status:'unverified'})),next_offset:offset+50<state.items.length?offset+50:null};
}
export async function sharedBookSource(bucket,actor,id,itemId){
  const {state}=await load(bucket,actor,id),item=state.items.find(row=>row.id===itemId);
  if(!item)throw error('CLOUD_ITEM_NOT_FOUND',404);
  if(!item.original_url||!microsoftFileUrl(item.original_url))throw error('CLOUD_FILE_LINK_REQUIRED',409);
  return item.original_url;
}
