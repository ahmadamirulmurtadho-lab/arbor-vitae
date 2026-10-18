import { inspectCoverImage } from './learning-library-cover-image.js';
const fail=code=>Object.assign(new Error(code),{code,status:422});
const fold=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('id').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const edition=value=>fold(value).replace(/\b(?:edition|edisi|ed|cetakan)\b/g,'').replace(/\b([0-9]+)(?:st|nd|rd|th)\b/g,'$1').trim();
function editionFromMetadata(info){const match=[info.title,info.subtitle].join(' ').match(/\b(?:([0-9]+)(?:st|nd|rd|th)?\s+edition|edisi\s+(?:ke[- ]?)?([0-9]+))\b/i);return info.edition||match?.[1]||match?.[2]||'';}
const fingerprint=book=>JSON.stringify(['title','author_text','edition','publisher','publication_year','updated_at'].map(key=>book[key]??null));
const key=id=>'__learning/library/cover-candidates/'+id+'.json';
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
  return fold(info.title)===fold(book.title)&&Boolean(book.author_text)&&fold(info.author)===fold(book.author_text)&&Boolean(book.publisher)&&fold(info.publisher)===fold(book.publisher)&&Boolean(book.publication_year)&&String(info.year)===String(book.publication_year)&&Boolean(edition(book.edition))&&edition(info.edition)===edition(book.edition)&&Boolean(info.language);
}
export async function searchExternalCovers(env,book,actorUserId){
  const query=new URL('https://www.googleapis.com/books/v1/volumes');query.searchParams.set('q',`intitle:${book.title} inauthor:${book.author_text||''}`);query.searchParams.set('maxResults','10');
  const response=await fetch(query,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});
  const data=JSON.parse(new TextDecoder().decode(await bounded(response,256*1024))),candidates=[];
  for(const volume of (data.items||[]).slice(0,10)){
    const info=volume.volumeInfo||{},raw=info.imageLinks?.thumbnail||info.imageLinks?.smallThumbnail;if(!raw)continue;
    let url;try{url=new URL(raw);if(url.protocol==='http:')url.protocol='https:';url=safeExternalCoverUrl(url.href);}catch{continue;}
    const candidate={id:crypto.randomUUID(),book_id:book.id,book_fingerprint:fingerprint(book),created_by:actorUserId,created_at:new Date().toISOString(),expires_at:Date.now()+86400000,source_url:url.href,provenance_url:`https://books.google.com/books?id=${encodeURIComponent(volume.id)}`,provider:'google_books',metadata:{title:String(info.title||''),author:(info.authors||[]).join(', '),publisher:String(info.publisher||''),year:String(info.publishedDate||'').slice(0,4),edition:String(editionFromMetadata(info)),language:String(info.language||''),isbn:(info.industryIdentifiers||[]).filter(item=>/^ISBN/.test(item.type)).map(item=>item.identifier)},usage_policy:'permission_required_no_copy_license_asserted'};
    candidate.identity_verified=verifyExternalCoverIdentity(book,candidate);
    await env.ACMS_USER_ASSETS.put(key(candidate.id),JSON.stringify(candidate),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
    const {book_fingerprint,created_by,expires_at,...visible}=candidate;candidates.push(visible);
  }
  return {book_id:book.id,candidates,notice:'Search does not establish image reuse rights. Unknown edition, identity or copy rights block application.'};
}
export async function approvedExternalCover(env,book,args,actorUserId,{decodeWebp}={}){
  const object=await env.ACMS_USER_ASSETS.get(key(args.candidate_id));if(!object)throw fail('COVER_CANDIDATE_NOT_FOUND');
  const candidate=JSON.parse(await object.text());
  if(candidate.book_id!==book.id||candidate.book_fingerprint!==fingerprint(book)||candidate.expires_at<Date.now())throw fail('COVER_CANDIDATE_STALE');
  if(!verifyExternalCoverIdentity(book,candidate))throw fail('COVER_EXTERNAL_EDITION_OR_IDENTITY_UNVERIFIED');
  const approval=args.approval;
  if(approval?.approved!==true||approval?.copy_to_storage_authorized!==true||approval?.identity_verified!==true||approval?.language_confirmed!==true||typeof approval.license!=='string'||!approval.license.trim()||/^(?:unknown|unclear|unverified|n\/?a|not known|tidak (?:tahu|diketahui|jelas))$/i.test(approval.license.trim())||approval.license.length>500||typeof approval.rights_reference!=='string'||approval.rights_reference.length>2048)throw fail('COVER_EXTERNAL_COPY_RIGHTS_REQUIRED');
  let rights;try{rights=new URL(approval.rights_reference);}catch{throw fail('COVER_EXTERNAL_COPY_RIGHTS_REQUIRED');}
  if(rights.protocol!=='https:'||rights.username||rights.password||rights.port||!rights.hostname.includes('.')||/^(?:localhost|[\d.:]+)$/.test(rights.hostname))throw fail('COVER_EXTERNAL_COPY_RIGHTS_REQUIRED');
  const url=safeExternalCoverUrl(candidate.source_url);
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{Accept:'image/png,image/jpeg,image/webp'}});
  const type=String(response.headers.get('Content-Type')||'').split(';')[0].toLowerCase();
  const bytes=await bounded(response,2*1024*1024),validation=await inspectCoverImage(bytes,type,{decodeWebp});if(!validation.verified)throw fail('COVER_EXTERNAL_IMAGE_UNVERIFIED');
  return {bytes,contentType:type,provenance:{source_url:url.href,attribution:candidate.provenance_url,license:approval.license.trim(),rights_reference:rights.href,approved_by:actorUserId,approved_at:new Date().toISOString(),candidate_id:candidate.id,identity:candidate.metadata}};
}
