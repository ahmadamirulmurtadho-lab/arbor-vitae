const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function prefix(actor){if(!uuid.test(actor))throw Error('INVALID_USER');return `__learning/library/favorites/${actor}/`;}
export async function readLibraryFavorites(bucket,actor){
  const base=prefix(actor),ids=[];let cursor;
  do{
    const page=await bucket.list({prefix:base,limit:1000,...(cursor?{cursor}:{})});
    for(const object of page.objects){const id=object.key.slice(base.length);if(uuid.test(id))ids.push(id);}
    cursor=page.truncated?page.cursor:null;
  }while(cursor&&ids.length<10000);
  return {ids};
}
export async function setLibraryFavorite(bucket,actor,id,favorite){
  if(!uuid.test(id)||typeof favorite!=='boolean')throw Error('INVALID_FAVORITE');
  const key=prefix(actor)+id;
  if(favorite)await bucket.put(key,'{}',{httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  else await bucket.delete(key);
}
