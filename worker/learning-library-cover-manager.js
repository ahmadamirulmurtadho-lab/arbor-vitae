import { readLibrarySource, librarySourceRevision, fetchLibraryFirstPageThumbnail, proxyLibraryPdf } from './learning-library-source.js';
import { libraryCoverFromThumbnail, writeLibraryCover,deleteLibraryCoverForRollback } from './learning-library-cover.js';
import { inspectCoverImage } from './learning-library-cover-image.js';
import { COVER_PDF_MAX_BYTES } from './learning-library-cover-render.js';

const fail=(code,status=503)=>Object.assign(new Error(code),{code,status});
const extensions=['webp','avif','png','jpg'];
const prefix='__learning/library/cover-operations/';
const now=()=>new Date().toISOString();
const jobKey=id=>prefix+id+'.json';
export async function readCoverJob(env,id){const object=await env.ACMS_USER_ASSETS.get(jobKey(id));return object?JSON.parse(await object.text()):null;}
async function readBytes(response,limit){
  if(Number(response.headers.get('Content-Length'))>limit){await response.body?.cancel();throw fail('COVER_PDF_RENDER_SIZE_LIMIT',413);}
  const reader=response.body?.getReader();if(!reader)throw fail('COVER_SOURCE_UNAVAILABLE',404);
  const chunks=[];let length=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>limit)throw fail('COVER_PDF_RENDER_SIZE_LIMIT',413);chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export async function auditLibraryCover(env,book,{source,decodeWebp}={}){
  const base={book_id:book.id,title:book.title,cover_version:book.cover_version||0,source_revision_scope:'canonical_source_record',provider_revision_verified:false};
  const fingerprint=await librarySourceRevision(source);
  if(!book.cover_version){
    const job=await readCoverJob(env,book.id);
    return {...base,status:['VALIDATING','EXECUTING'].includes(job?.phase)&&job.lease_until>Date.now()?'COVER_RENDER_PENDING':job?.phase==='FAILED'?'COVER_RENDER_FAILED':source?'COVER_MISSING':'COVER_SOURCE_UNAVAILABLE',...(job?.code?{code:job.code}:{})};
  }
  for(const ext of extensions){
    const object=await env.ACMS_USER_ASSETS.get(`__learning/library/covers/${book.id}/v${book.cover_version}.${ext}`);if(!object)continue;
    const meta=object.customMetadata||{},type=object.httpMetadata?.contentType;
    if(!object.size||object.size>2*1024*1024||meta.book_id!==book.id||meta.cover_version!==String(book.cover_version)||meta.content_type!==type||meta.record_type!=='learning_library_cover')return {...base,status:'COVER_CORRUPTED',code:'COVER_STORAGE_METADATA_INVALID'};
    try{
      const inspected=await inspectCoverImage(new Uint8Array(await object.arrayBuffer()),type,{decodeWebp});
      if(!inspected.verified)return {...base,status:'COVER_UNVERIFIED',code:inspected.reason};
      if(meta.origin==='AUTO'&&meta.source_revision!==fingerprint)return {...base,status:'COVER_UNVERIFIED',code:'COVER_SOURCE_REVISION_CHANGED'};
      return {...base,status:'COVER_READY',width:inspected.width,height:inspected.height,source:meta.cover_source||(meta.origin==='AUTO'?'drive_thumbnail':'manual'),source_revision:meta.source_revision||null};
    }catch(error){return {...base,status:'COVER_CORRUPTED',code:error.code||'COVER_IMAGE_DECODE_FAILED'};}
  }
  return {...base,status:'COVER_MISSING',code:'COVER_OBJECT_NOT_FOUND'};
}
export async function repairLibraryCover(env,book,context){
  const {actorUserId,isAdmin,source,sourceRevision,readBook,readSourceRevision,mutate,renderPdf,decodeWebp,requestId,external}=context;
  const audit=await auditLibraryCover(env,book,{source,decodeWebp});
  if(!external&&['COVER_READY','COVER_UNVERIFIED'].includes(audit.status)&&audit.code!=='COVER_SOURCE_REVISION_CHANGED')return {...audit,kept:true};
  if(!source&&!external)return {...audit,status:'COVER_SOURCE_UNAVAILABLE'};
  const bucket=env.ACMS_USER_ASSETS,key=jobKey(book.id),priorObject=await bucket.get(key),prior=priorObject?JSON.parse(await priorObject.text()):null;
  if(prior?.phase==='UNCERTAIN')return {...audit,status:'COVER_RENDER_PENDING',phase:'UNCERTAIN',code:'COVER_RECONCILIATION_REQUIRED'};
  if(prior?.phase==='VALIDATING'&&prior.lease_until>Date.now())return {...audit,status:'COVER_RENDER_PENDING',phase:'VALIDATING',retry_after_ms:prior.lease_until-Date.now()};
  if(prior?.phase==='EXECUTING'){
    // An interrupted renderer needs catalog readback before another owner may replace its result.
    if(prior.lease_until<=Date.now()){
      const current=await readBook(book.id),verified=await auditLibraryCover(env,current,{source,decodeWebp});
      if(verified.status==='COVER_READY')return {...verified,reconciled:true};
      return {...audit,status:'COVER_RENDER_PENDING',phase:'UNCERTAIN',code:'COVER_RECONCILIATION_REQUIRED'};
    }
    return {...audit,status:'COVER_RENDER_PENDING',retry_after_ms:prior.lease_until-Date.now()};
  }
  if(!external&&prior?.phase==='FAILED'&&prior.source_revision===sourceRevision&&prior.retry_at>Date.now())return {...audit,status:'COVER_RENDER_FAILED',code:prior.code,retry_after_ms:prior.retry_at-Date.now()};
  if(!external&&prior?.attempts>=3&&prior.source_revision===sourceRevision)return {...audit,status:'COVER_RENDER_FAILED',code:'COVER_RETRY_LIMIT_EXTERNAL_APPROVAL_OR_SOURCE_CHANGE_REQUIRED'};
  const token=crypto.randomUUID(),attempts=prior?.source_revision===sourceRevision?(prior.attempts||0)+1:1;
  let job={book_id:book.id,request_id:requestId,token,phase:'VALIDATING',source_revision:sourceRevision,attempts,lease_until:Date.now()+120000,updated_at:now()};
  let owned=await bucket.put(key,JSON.stringify(job),{onlyIf:priorObject?{etagMatches:priorObject.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  if(!owned)return {...audit,status:'COVER_RENDER_PENDING',code:'COVER_OWNER_CHANGED'};
  let written,metadataAttempted=false,metadataCommitted=false;
  try{
    let image=external,provider=external?'approved_external':null;
    if(!image&&source?.provider==='google_drive')try{image=await fetchLibraryFirstPageThumbnail(source);const check=await inspectCoverImage(image.bytes,image.contentType,{decodeWebp});if(!check.verified)throw fail('COVER_THUMBNAIL_UNVERIFIED');provider='drive_thumbnail';}catch{image=null;}
    if(!image){
      if(!source||source.total_bytes>COVER_PDF_MAX_BYTES)throw fail('COVER_PDF_RENDER_SIZE_LIMIT',413);
      const response=await proxyLibraryPdf(new Request('https://arbor.invalid/cover-source',{headers:{Range:`bytes=0-${source.total_bytes-1}`}}),source,env,{actorUserId});
      if(!response.ok)throw fail('COVER_SOURCE_UNAVAILABLE',response.status);
      image=await renderPdf(await readBytes(response,COVER_PDF_MAX_BYTES));provider='pdf_page_1';
    }
    const inspected=await inspectCoverImage(image.bytes,image.contentType,{decodeWebp});if(!inspected.verified)throw fail('COVER_IMAGE_UNVERIFIED',422);
    const ownership=await bucket.get(key);if(!ownership||JSON.parse(await ownership.text()).token!==token||job.lease_until<=Date.now())throw fail('COVER_OWNER_CHANGED',409);
    if(await readSourceRevision(book.id)!==sourceRevision)throw fail('COVER_SOURCE_CHANGED',409);
    job={...job,phase:'EXECUTING',lease_until:Date.now()+120000,updated_at:now()};
    if(!await bucket.put(key,JSON.stringify(job),{onlyIf:{etagMatches:ownership.etag},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}}))throw fail('COVER_OWNER_CHANGED',409);
    written=await writeLibraryCover(env,book.id,{...libraryCoverFromThumbnail(image,await librarySourceRevision(source)),version:(book.cover_version||0)+1,coverSource:provider,operationToken:token,provenance:external?.provenance});
    const candidate={...book,cover_version:written.version};
    const stored=await auditLibraryCover(env,candidate,{source,decodeWebp});if(stored.status!=='COVER_READY')throw fail('COVER_STORAGE_READBACK_FAILED');
    metadataAttempted=true;
    await mutate({bookId:book.id,actorUserId,isAdmin,action:'cover',coverVersion:written.version,expectedCoverVersion:book.cover_version||0,expectedUpdatedAt:book.updated_at});metadataCommitted=true;
    const confirmed=await readBook(book.id);if(confirmed.cover_version!==written.version)throw fail('COVER_CATALOG_READBACK_FAILED');
    const verified=await auditLibraryCover(env,confirmed,{source,decodeWebp});if(verified.status!=='COVER_READY')throw fail('COVER_FINAL_READBACK_FAILED');
    job={...job,phase:'COMPLETE',cover_version:written.version,updated_at:now()};
    return {...verified,phase:'COMPLETE',book_updated_at:confirmed.updated_at};
  }catch(error){
    const uncertain=metadataAttempted&&(metadataCommitted||!Number(error.status)||Number(error.status)>=500);
    if(written&&!uncertain)await deleteLibraryCoverForRollback(env,book.id,written).catch(()=>{});
    job={...job,phase:uncertain?'UNCERTAIN':'FAILED',code:error.code||'COVER_RENDER_FAILED',retry_at:Date.now()+Math.min(3600000,30000*2**attempts),updated_at:now()};
    return {book_id:book.id,status:'COVER_RENDER_FAILED',phase:job.phase,code:job.code};
  }finally{
    const current=await bucket.get(key);if(current&&JSON.parse(await current.text()).token===token)await bucket.put(key,JSON.stringify(job),{onlyIf:{etagMatches:current.etag},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  }
}
export async function coverSource(env,book,revision){return readLibrarySource(env,book.id,revision);}

export async function reconcileLibraryCoverJob(env,book,{source,decodeWebp}={}){
  const key=jobKey(book.id),object=await env.ACMS_USER_ASSETS.get(key);if(!object)return null;
  const job=JSON.parse(await object.text());
  if(job.phase!=='UNCERTAIN'&&!(job.phase==='EXECUTING'&&job.lease_until<=Date.now()))return job;
  const audit=await auditLibraryCover(env,book,{source,decodeWebp});
  if(audit.status==='COVER_READY'){
    for(const extension of extensions){
      const cover=await env.ACMS_USER_ASSETS.head(`__learning/library/covers/${book.id}/v${book.cover_version}.${extension}`);
      if(cover?.customMetadata?.operation_token!==job.token)continue;
      const next={...job,phase:'COMPLETE',cover_version:book.cover_version,updated_at:now(),reconciled:true};
      if(await env.ACMS_USER_ASSETS.put(key,JSON.stringify(next),{onlyIf:{etagMatches:object.etag},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}}))return next;
    }
  }
  return {...job,phase:'UNCERTAIN',code:'COVER_RECONCILIATION_REQUIRED'};
}
