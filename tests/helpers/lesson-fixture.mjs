import {createHash,randomUUID} from 'node:crypto';
import {handleLessonRequest,lessonRoute} from '../../worker/learning-lessons.js';

export class LessonBucket {
  records=new Map();
  async get(key,options={}){
    const record=this.records.get(key);if(!record)return null;
    const bytes=options.range?record.bytes.slice(options.range.offset,options.range.offset+options.range.length):record.bytes.slice();
    return {size:record.bytes.length,etag:record.etag,body:new Blob([bytes]).stream(),text:async()=>new TextDecoder().decode(bytes),arrayBuffer:async()=>bytes.buffer,httpMetadata:record.httpMetadata};
  }
  async head(key){const r=this.records.get(key);return r?{size:r.bytes.length,etag:r.etag,customMetadata:r.customMetadata}:null;}
  async list({prefix=''}){return {objects:[...this.records].filter(([key])=>key.startsWith(prefix)).map(([key,r])=>({key,size:r.bytes.length,customMetadata:r.customMetadata})),truncated:false};}
  async put(key,value,options={}){
    const current=this.records.get(key),condition=options.onlyIf;
    if(condition?.etagMatches&&current?.etag!==condition.etagMatches||condition?.etagDoesNotMatch==='*'&&current)return null;
    const bytes=value?.getReader?new Uint8Array(await new Response(value).arrayBuffer()):typeof value==='string'?new TextEncoder().encode(value):new Uint8Array(value);
    const etag=createHash('sha256').update(bytes).digest('hex');
    this.records.set(key,{bytes,etag,httpMetadata:options.httpMetadata,customMetadata:options.customMetadata});return {etag};
  }
}
export const lessonBase='/api/learning/lessons/foundation-medicine-1/bismillah';
export const founder='10000000-0000-4000-8000-000000000001';
export function lessonFixture({decodeWebp}={}){
  const bucket=new LessonBucket(),env={ACMS_USER_ASSETS:bucket};
  const deps={
    authenticate:async request=>{
      const role=request.headers.get('Authorization')?.replace('Bearer ','');
      return role?{user:{id:role==='admin'?founder:'10000000-0000-4000-8000-000000000002',role}}:{error:Response.json({ok:false,error:{code:'AUTH_REQUIRED'}},{status:401})};
    },
    authorizeAdmin:async user=>user.id===founder,
    access:async user=>({allowed:user.role!=='inactive',services:{learning:{allowed:!['inactive','admin','basic'].includes(user.role)}}}),
    readCatalog:async()=>({blocks:[{id:'foundation-medicine-1',active:true,subjects:[{id:'bismillah',active:true}]}]}),
    sameOrigin:request=>request.headers.get('Origin')==='https://fixture.test',
    readJson:async(request,limit)=>{const body=await request.text();if(new TextEncoder().encode(body).length>limit)throw Object.assign(Error('REQUEST_TOO_LARGE'),{code:'REQUEST_TOO_LARGE',status:413});return JSON.parse(body);},
    json:(body,status=200,headers={})=>Response.json(body,{status,headers}),
    fail:(code,message,status)=>Response.json({ok:false,error:{code,message}},{status}),decodeWebp
  };
  const dispatch=request=>{const route=lessonRoute(new URL(request.url).pathname);return route?handleLessonRequest(request,env,route,deps):Promise.resolve(new Response(null,{status:404}));};
  const call=async(path,body,{role='admin',method=body?'POST':'GET',origin='https://fixture.test',headers={}}={})=>{
    const request=new Request('https://fixture.test'+lessonBase+path,{method,headers:{...(role?{Authorization:'Bearer '+role}:{}),Origin:origin,...headers},...(body?{body:JSON.stringify(body)}:{})});
    const response=await dispatch(request),type=response.headers.get('Content-Type')||'';
    return {status:response.status,data:method==='HEAD'?null:type.includes('application/json')?await response.json():await response.arrayBuffer(),response};
  };
  const agree=async(role='admin')=>{const {data}=await call('/consent',null,{role});return call('/consent',{version:data.document.version,content_hash:data.document.content_hash,agreed:true},{role});};
  const html=(title='Latihan interaktif')=>({id:randomUUID(),title,kind:'html',html:'<!doctype html><html><body><details><summary>Jawaban</summary>Isi</details><script>window.interactive=true</script></body></html>',expected_revision:''});
  return {bucket,env,deps,dispatch,call,agree,html};
}
