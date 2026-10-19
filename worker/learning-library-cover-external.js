import { inspectCoverImage } from './learning-library-cover-image.js';
import { coverProviderJson } from './learning-library-cover-provider.js';
const fail=(code,status=422)=>Object.assign(new Error(code),{code,status});
const fold=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('id').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const edition=value=>fold(value).replace(/\b(?:edition|edisi|ed|cetakan)\b/g,'').replace(/\b([0-9]+)(?:st|nd|rd|th)\b/g,'$1').trim();
function editionFromMetadata(info){const match=[info.title,info.subtitle].join(' ').match(/\b(?:([0-9]+)(?:st|nd|rd|th)?\s+edition|edisi\s+(?:ke[- ]?)?([0-9]+))\b/i);return info.edition||match?.[1]||match?.[2]||'';}
const fingerprint=book=>JSON.stringify(['title','author_text','edition','publisher','publication_year','updated_at'].map(key=>book[key]??null));
const key=id=>'__learning/library/cover-candidates/'+id+'.json';
const rightsKey=id=>'__learning/library/cover-rights/'+id+'.json';
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
const hosts=new Set(['books.google.com','books.googleusercontent.com','covers.openlibrary.org']);
export function safeExternalCoverUrl(value){
  let url;try{url=new URL(value);}catch{throw fail('COVER_EXTERNAL_URL_INVALID');}
  if(url.protocol!=='https:'||!hosts.has(url.hostname)||url.port||url.username||url.password||url.hash)throw fail('COVER_EXTERNAL_URL_NOT_ALLOWED');
  if(url.hostname==='covers.openlibrary.org'&&!/^\/b\/(?:isbn|id)\/[0-9X-]+-[MLS]\.jpg$/.test(url.pathname))throw fail('COVER_EXTERNAL_URL_NOT_ALLOWED');
  if(url.hostname!=='covers.openlibrary.org'&&url.pathname!=='/books/content')throw fail('COVER_EXTERNAL_URL_NOT_ALLOWED');
  if([...url.searchParams.keys()].some(k=>!['id','printsec','img','zoom','edge','source','w','h'].includes(k)))throw fail('COVER_EXTERNAL_URL_NOT_ALLOWED');
  return url;
}
async function bounded(response,limit){
  if(!response.ok||Number(response.headers.get('Content-Length'))>limit)throw fail('COVER_EXTERNAL_SOURCE_UNAVAILABLE');
  const reader=response.body?.getReader(),chunks=[];let total=0;
  if(!reader)throw fail('COVER_EXTERNAL_SOURCE_UNAVAILABLE');
  try{for(;;){const part=await reader.read();if(part.done)break;total+=part.value.length;if(total>limit)throw fail('COVER_EXTERNAL_SIZE_LIMIT');chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
export function verifyExternalCoverIdentity(book,candidate){
  const info=candidate.metadata;
  return fold(info.title)===fold(book.title)&&(!book.subtitle||fold(info.subtitle)===fold(book.subtitle))&&Boolean(book.author_text)&&fold(info.author)===fold(book.author_text)&&Boolean(book.publisher)&&fold(info.publisher)===fold(book.publisher)&&Boolean(book.publication_year)&&String(info.year)===String(book.publication_year)&&Boolean(edition(book.edition))&&edition(info.edition)===edition(book.edition)&&Boolean(info.language)&&(!book.language||fold(info.language)===fold(book.language))&&(!book.isbn||Boolean(info.isbn?.some(value=>String(value).replace(/[^0-9X]/gi,'')===String(book.isbn).replace(/[^0-9X]/gi,''))));
}
export function matchExternalCover(book,candidate){
  const info=candidate.metadata,checks={title:fold(info.title)===fold(book.title),subtitle:!book.subtitle||fold(info.subtitle)===fold(book.subtitle),author:Boolean(book.author_text)&&fold(info.author)===fold(book.author_text),edition:Boolean(edition(book.edition))&&edition(info.edition)===edition(book.edition),publisher:Boolean(book.publisher)&&fold(info.publisher)===fold(book.publisher),year:Boolean(book.publication_year)&&String(info.year)===String(book.publication_year),language:Boolean(info.language)&&(!book.language||fold(info.language)===fold(book.language)),isbn:!book.isbn||Boolean(info.isbn?.some(value=>String(value).replace(/[^0-9X]/gi,'')===String(book.isbn).replace(/[^0-9X]/gi,'')))};
  const weights={title:25,subtitle:5,author:20,edition:20,publisher:10,year:10,language:5,isbn:5};
  return {score:Object.entries(checks).reduce((sum,[key,ok])=>sum+(ok?weights[key]:0),0),checks,eligible:Object.values(checks).every(Boolean),reasons:Object.entries(checks).filter(([,ok])=>!ok).map(([key])=>key+'_unverified')};
}
export async function searchExternalCovers(env,book,actorUserId,options){
  const query=new URL('https://www.googleapis.com/books/v1/volumes');query.searchParams.set('q',`intitle:${book.title}`+(book.author_text?` inauthor:${book.author_text}`:''));query.searchParams.set('maxResults','10');
  const candidates=[],providers=[];let data,provider='google_books';
  try{data=await coverProviderJson(env,query,options);providers.push({provider,status:'available'});}
  catch(error){
    providers.push({provider,status:error.code||'PROVIDER_UNAVAILABLE',...(error.provider_status?{http_status:error.provider_status}:{})});provider='open_library';
    const fallback=new URL('https://openlibrary.org/search.json');fallback.searchParams.set('title',book.title);if(book.author_text)fallback.searchParams.set('author',book.author_text);fallback.searchParams.set('limit','10');fallback.searchParams.set('fields','key,title,author_name,cover_i,language,first_publish_year');
    const found=await coverProviderJson(env,fallback,{...options,provider});
    if(!Array.isArray(found.docs))throw Object.assign(fail('PROVIDER_UNAVAILABLE',503),{diagnostic:'invalid_open_library_response'});
    data={items:found.docs.filter(item=>Number.isSafeInteger(item.cover_i)&&item.cover_i>0&&/^\/works\/[A-Za-z0-9]+$/.test(item.key||'')).map(item=>({id:'ol_'+item.cover_i,provenance_url:'https://openlibrary.org'+item.key,volumeInfo:{title:item.title,authors:item.author_name||[],language:({eng:'en',ind:'id',fre:'fr',fra:'fr',ger:'de',deu:'de'})[item.language?.[0]]||item.language?.[0]||'',imageLinks:{thumbnail:`https://covers.openlibrary.org/b/id/${item.cover_i}-L.jpg`}},work_first_publication_year:item.first_publish_year}))};providers.push({provider,status:'available',notice:'Work-level results do not establish edition, publication year or image copying rights.'});
  }
  for(const volume of (data.items||[]).slice(0,10)){
    const info=volume.volumeInfo||{},raw=info.imageLinks?.thumbnail||info.imageLinks?.smallThumbnail;if(!raw)continue;
    let url;try{url=new URL(raw);if(url.protocol==='http:')url.protocol='https:';url=safeExternalCoverUrl(url.href);}catch{continue;}
    const candidate={id:crypto.randomUUID(),book_id:book.id,book_fingerprint:fingerprint(book),created_by:actorUserId,created_at:new Date().toISOString(),expires_at:Date.now()+86400000,source_url:url.href,provenance_url:volume.provenance_url||`https://books.google.com/books?id=${encodeURIComponent(volume.id)}`,provider,metadata:{title:String(info.title||''),subtitle:String(info.subtitle||''),author:(info.authors||[]).join(', '),publisher:String(info.publisher||''),year:String(info.publishedDate||'').slice(0,4),edition:String(editionFromMetadata(info)),language:String(info.language||''),isbn:(info.industryIdentifiers||[]).filter(item=>/^ISBN/.test(item.type)).map(item=>item.identifier)},usage_policy:'permission_required_no_copy_license_asserted'};
    candidate.identity_verified=verifyExternalCoverIdentity(book,candidate);candidate.match=matchExternalCover(book,candidate);candidate.rights_status='RIGHTS_UNVERIFIED';
    try{if(!await env.ACMS_USER_ASSETS.put(key(candidate.id),JSON.stringify(candidate),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}}))throw fail('COVER_STORAGE_FAILED',503);}catch{throw fail('COVER_STORAGE_FAILED',503);}
    const {book_fingerprint,created_by,expires_at,...visible}=candidate;candidates.push(visible);
  }
  candidates.sort((a,b)=>b.match.score-a.match.score);
  return {book_id:book.id,candidates,providers,status:!candidates.length?'NO_COVER_CANDIDATE':candidates.some(item=>item.identity_verified)?'RIGHTS_UNVERIFIED':'IDENTITY_INSUFFICIENT',notice:'Search does not establish image reuse rights. Native rights evidence is required before copying.'};
}
async function candidateForBook(env,book,id){
  const object=await env.ACMS_USER_ASSETS.get(key(id));if(!object)throw fail('COVER_CANDIDATE_NOT_FOUND');
  const candidate=JSON.parse(await object.text());
  if(candidate.book_id!==book.id||candidate.book_fingerprint!==fingerprint(book)||candidate.expires_at<Date.now())throw fail('COVER_CANDIDATE_STALE');
  return candidate;
}
async function candidateImage(candidate,{decodeWebp}={}){
  const url=safeExternalCoverUrl(candidate.source_url);let response;
  try{response=await fetch(url.href,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'image/png,image/jpeg,image/webp'}});}catch{throw fail('COVER_DOWNLOAD_FAILED');}
  if(!response.ok){await response.body?.cancel();throw fail('COVER_DOWNLOAD_FAILED');}
  const type=String(response.headers.get('Content-Type')||'').split(';')[0].toLowerCase();
  const bytes=await bounded(response,2*1024*1024),validation=await inspectCoverImage(bytes,type,{decodeWebp});if(!validation.verified)throw fail('COVER_EXTERNAL_IMAGE_UNVERIFIED');
  return {bytes,contentType:type};
}
export async function recordExternalCoverRights(env,book,args,actorUserId,options){
  const candidate=await candidateForBook(env,book,args.candidate_id);
  if(!verifyExternalCoverIdentity(book,candidate))throw fail('IDENTITY_INSUFFICIENT');
  const proof=args.evidence;
  if(!proof||!['documented_license','rights_holder_authorization'].includes(proof.basis)||typeof proof.text!=='string'||proof.text.trim().length<80||proof.text.length>8000||typeof proof.license!=='string'||!proof.license.trim()||proof.license.length>500||/unknown|unverified|tidak diketahui/i.test(proof.license)||proof.permits_storage_copy!==true)throw fail('RIGHTS_UNVERIFIED');
  let reference;try{reference=new URL(proof.reference);}catch{throw fail('RIGHTS_UNVERIFIED');}
  if(reference.protocol!=='https:'||reference.username||reference.password||reference.port||!reference.hostname.includes('.')||/^(?:localhost|[\d.:]+)$/.test(reference.hostname))throw fail('RIGHTS_UNVERIFIED');
  const image=await candidateImage(candidate,options),record={event_id:crypto.randomUUID(),candidate_id:candidate.id,book_id:book.id,book_fingerprint:fingerprint(book),source_url:candidate.source_url,image_sha256:await digest(image.bytes),basis:proof.basis,evidence_text:proof.text.trim(),license:proof.license.trim(),rights_reference:reference.href,reviewed_by:actorUserId,reviewed_at:new Date().toISOString(),expires_at:candidate.expires_at};
  await env.ACMS_USER_ASSETS.put('__learning/library/cover-rights-events/'+record.event_id+'.json',JSON.stringify(record),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  await env.ACMS_USER_ASSETS.put(rightsKey(candidate.id),JSON.stringify(record),{httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  await env.ACMS_USER_ASSETS.put('__learning/library/cover-rights-by-book/'+book.id+'.json',JSON.stringify({candidate_id:candidate.id}),{httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  return {candidate_id:candidate.id,rights_status:'RIGHTS_VERIFIED',image_sha256:record.image_sha256,reviewed_at:record.reviewed_at};
}
export async function previouslyApprovedCover(env,book,actorUserId,options){
  const index=await env.ACMS_USER_ASSETS.get('__learning/library/cover-rights-by-book/'+book.id+'.json');if(!index)return null;
  try{return await approvedExternalCover(env,book,JSON.parse(await index.text()),actorUserId,options);}catch(error){if(['COVER_CANDIDATE_STALE','COVER_CANDIDATE_NOT_FOUND','COVER_EXTERNAL_EDITION_OR_IDENTITY_UNVERIFIED','COVER_EXTERNAL_COPY_RIGHTS_REQUIRED','RIGHTS_UNVERIFIED'].includes(error.code))return null;throw error;}
}
export async function approvedExternalCover(env,book,args,actorUserId,{decodeWebp}={}){
  const object=await env.ACMS_USER_ASSETS.get(key(args.candidate_id));if(!object)throw fail('COVER_CANDIDATE_NOT_FOUND');
  const candidate=JSON.parse(await object.text());
  if(candidate.book_id!==book.id||candidate.book_fingerprint!==fingerprint(book)||candidate.expires_at<Date.now())throw fail('COVER_CANDIDATE_STALE');
  if(!verifyExternalCoverIdentity(book,candidate))throw fail('COVER_EXTERNAL_EDITION_OR_IDENTITY_UNVERIFIED');
  const proofObject=await env.ACMS_USER_ASSETS.get(rightsKey(candidate.id));if(!proofObject)throw fail('COVER_EXTERNAL_COPY_RIGHTS_REQUIRED');
  const proof=JSON.parse(await proofObject.text());
  if(proof.book_id!==book.id||proof.book_fingerprint!==fingerprint(book)||proof.source_url!==candidate.source_url||proof.expires_at<Date.now()||!proof.reviewed_by||!proof.image_sha256||!proof.evidence_text||!proof.event_id)throw fail('RIGHTS_UNVERIFIED');
  const event=await env.ACMS_USER_ASSETS.get('__learning/library/cover-rights-events/'+proof.event_id+'.json');if(!event||await event.text()!==JSON.stringify(proof))throw fail('RIGHTS_UNVERIFIED');
  const image=await candidateImage(candidate,{decodeWebp});if(await digest(image.bytes)!==proof.image_sha256)throw fail('RIGHTS_UNVERIFIED');
  return {...image,provenance:{source_url:candidate.source_url,attribution:candidate.provenance_url,license:proof.license,rights_reference:proof.rights_reference,approved_by:proof.reviewed_by,applied_by:actorUserId,approved_at:proof.reviewed_at,candidate_id:candidate.id,rights_evidence_id:proof.event_id,image_sha256:proof.image_sha256,identity:candidate.metadata}};
}
