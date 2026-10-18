import { extractLibraryDriveFileId, readLibrarySource } from './learning-library-source.js';
import { microsoftFileUrl } from './learning-library-microsoft.js';

const prefix='__learning/library/source-index/';
const fail=code=>Object.assign(new Error(code),{code,status:503});
export async function librarySourceIdentity(source){
  let provider,locator;
  if(typeof source==='string'){
    const drive=extractLibraryDriveFileId(source),microsoft=microsoftFileUrl(source);
    if(drive){provider='google_drive';locator=drive;}
    else if(microsoft){provider='microsoft_drive';locator=microsoft.href;}
    else throw Object.assign(new Error('LIBRARY_SOURCE_INVALID'),{code:'LIBRARY_SOURCE_INVALID',status:400});
  }else{provider=source?.provider;locator=source?.locator;}
  if(!provider||!locator)return null;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([provider,locator])));
  const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  return {hash:hex,bookId:`${hex.slice(0,8)}-${hex.slice(8,12)}-5${hex.slice(13,16)}-8${hex.slice(17,20)}-${hex.slice(20,32)}`};
}
export async function syncLibrarySourceIndex(env,books,revisions){
  const bucket=env.ACMS_USER_ASSETS,key=prefix+'catalog.json',object=await bucket.get(key);
  const previous=object?JSON.parse(await object.text()):{entries:{}};
  const entries={};let reads=0,remaining=0;
  for(const book of books){
    if(!revisions.has(book.id))throw fail('LIBRARY_SOURCE_INDEX_INCOMPLETE');
    const revision=revisions.get(book.id)||'legacy-root',cached=previous.entries?.[book.id];
    if(cached?.revision===revision){entries[book.id]=cached;continue;}
    if(reads>=600){remaining++;continue;}
    reads++;
    const identity=await librarySourceIdentity(await readLibrarySource(env,book.id,revisions.get(book.id)));
    entries[book.id]={revision,hash:identity?.hash||null};
  }
  const saved=await bucket.put(key,JSON.stringify({entries}),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  if(!saved)throw fail('LIBRARY_SOURCE_INDEX_BUSY');
  if(remaining)throw fail('LIBRARY_SOURCE_INDEX_BUILDING_RETRY');
  return entries;
}
export async function findIndexedLibrarySource(env,identity,books,revisions,entries){
  for(const book of books){
    if(entries[book.id]?.hash!==identity.hash)continue;
    const source=await readLibrarySource(env,book.id,revisions.get(book.id));
    if((await librarySourceIdentity(source))?.hash===identity.hash)return book;
  }
  return null;
}
