const allowed=url=>url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&['upload.wikimedia.org','cdn.pixabay.com','archive.org'].includes(url.hostname);
export async function readMusicImport(source,{fetcher=fetch,max=20*1024*1024}={}){
  let url;try{url=new URL(source);}catch{throw Error('MUSIC_SOURCE_INVALID');}
  if(!allowed(url))throw Error('MUSIC_SOURCE_UNSUPPORTED');
  const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(25000)});
  if(!response.ok||!/^audio\//i.test(response.headers.get('Content-Type')||'')||Number(response.headers.get('Content-Length'))>max){await response.body?.cancel();throw Error('MUSIC_SOURCE_INVALID');}
  const reader=response.body?.getReader();if(!reader)throw Error('MUSIC_SOURCE_EMPTY');
  const chunks=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error('MUSIC_SOURCE_TOO_LARGE');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
