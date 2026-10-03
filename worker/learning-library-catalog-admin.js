import {cleanLibraryBookId} from './learning-library-source.js';
import {resolveLibraryDbUrl} from './learning-library-direct-admin.js';
import {neon} from '@neondatabase/serverless';

const queuePrefix='__learning/library/deletion-queue/';
export async function queueLibraryBookCleanup(env,bookId){
  const id=cleanLibraryBookId(bookId);
  if(!id||!env.ACMS_USER_ASSETS)throw Error('LIBRARY_STORE_UNAVAILABLE');
  const key=queuePrefix+id+'/'+crypto.randomUUID()+'.json';
  await env.ACMS_USER_ASSETS.put(key,JSON.stringify({book_id:id}),{httpMetadata:{contentType:'application/json'}});
  return key;
}

export async function cleanupDeletedLibraryBooks(env,onlyKey=null){
  const bucket=env?.ACMS_USER_ASSETS;
  if(!bucket)return;
  if(onlyKey&&!onlyKey.startsWith(queuePrefix))return;
  const pending=onlyKey?{objects:[{key:onlyKey}]}:await bucket.list({prefix:queuePrefix,limit:20});
  if(!pending.objects.length)return;
  const databaseUrl=await resolveLibraryDbUrl(env);
  if(!databaseUrl)return;
  const sql=neon(databaseUrl);
  for(const item of pending.objects){
    const relative=item.key.slice(queuePrefix.length);
    const id=cleanLibraryBookId(relative.includes('/')?relative.split('/')[0]:relative.slice(0,-5));
    if(!id)continue;
    try{
      const rows=await sql`select av_internal.library_book_exists_v2(${id}::uuid) as present`;
      if(rows[0]?.present===true){
        if(item.uploaded&&Date.now()-new Date(item.uploaded).getTime()>86400000)await bucket.delete(item.key);
        continue;
      }
      if(rows[0]?.present!==false)continue;
      for(const prefix of [`__learning/library/covers/${id}/`,`__learning/library/books/${id}/`,`__learning/library/source-revisions/${id}/`]){
        let cursor;
        do{
          const page=await bucket.list({prefix,limit:1000,...(cursor?{cursor}:{})});
          if(page.objects.length)await bucket.delete(page.objects.map(object=>object.key));
          cursor=page.truncated?page.cursor:null;
        }while(cursor);
      }
      await bucket.delete([`__learning/library/sources/${id}.json`,`__learning/library/uploads/${id}.json`]);
      await bucket.delete(item.key);
    }catch{console.error(JSON.stringify({event:'learning_library_delete_cleanup_pending',book_id:id}));}
  }
}
