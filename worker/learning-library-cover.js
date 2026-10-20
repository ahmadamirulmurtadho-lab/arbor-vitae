import {cleanLibraryBookId} from "./learning-library-source.js";

// A 2 MiB ceiling bounds Worker memory and upload latency for an optional catalog thumbnail.
export const LIBRARY_COVER_MAX_BYTES=2*1024*1024;
const FORM_MAX_BYTES=LIBRARY_COVER_MAX_BYTES+32768;
const TYPES=Object.freeze({"image/avif":"avif","image/webp":"webp"});
const STORED_TYPES=Object.freeze({...TYPES,"image/png":"png","image/jpeg":"jpg"});
const error=(code,status)=>Object.assign(new Error(code),{code,status});
const ascii=(bytes,start,count)=>String.fromCharCode(...bytes.subarray(start,start+count));

function validWebp(bytes){
  if(bytes.length<25||ascii(bytes,0,4)!=="RIFF"||ascii(bytes,8,4)!=="WEBP")return false;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(4,true)+8!==bytes.length)return false;
  let image=false,animation=false,animationHeader=false,extendedAnimation=false,position=12;
  while(position<bytes.length){
    if(position+8>bytes.length)return false;
    const kind=ascii(bytes,position,4),size=view.getUint32(position+4,true),start=position+8;
    if(start+size>bytes.length)return false;
    if(kind==="VP8 "){
      if(size<10||ascii(bytes,start+3,3)!=="\x9d\x01\x2a")return false;
      image=true;
    }else if(kind==="VP8L"){
      if(size<5||bytes[start]!==0x2f)return false;
      image=true;
    }else if(kind==="ANMF"){
      if(size<24)return false;
      let frame=start+16,frameImage=false;
      while(frame<start+size){
        if(frame+8>start+size)return false;
        const frameKind=ascii(bytes,frame,4),frameSize=view.getUint32(frame+4,true),data=frame+8;
        if(data+frameSize>start+size)return false;
        if(frameKind==="VP8 "){if(frameSize<10||ascii(bytes,data+3,3)!=="\x9d\x01\x2a")return false;frameImage=true;}
        else if(frameKind==="VP8L"){if(frameSize<5||bytes[data]!==0x2f)return false;frameImage=true;}
        else if(frameKind!=="ALPH")return false;
        frame=data+frameSize+(frameSize%2);
      }
      if(!frameImage||frame!==start+size)return false;
      animation=true;
    }else if(kind==="VP8X"){
      if(size!==10)return false;
      extendedAnimation=Boolean(bytes[start]&2);
    }else if(kind==="ANIM"){
      if(size!==6)return false;
      animationHeader=true;
    }
    position=start+size+(size%2);
  }
  return position===bytes.length&&(image||(animation&&animationHeader&&extendedAnimation));
}

function validAvif(bytes){
  if(bytes.length<32)return false;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let position=0,brand=false,metadata=false,payload=false;
  while(position<bytes.length){
    if(position+8>bytes.length)return false;
    let size=view.getUint32(position),header=8;
    const kind=ascii(bytes,position+4,4);
    if(size===1){
      if(position+16>bytes.length||view.getUint32(position+8)!==0)return false;
      size=view.getUint32(position+12);header=16;
    }else if(size===0)size=bytes.length-position;
    if(size<header||position+size>bytes.length)return false;
    const start=position+header;
    if(position===0&&kind!=="ftyp")return false;
    if(kind==="ftyp"){
      if(position!==0||size<header+8||(size-header)%4!==0)return false;
      const brands=[ascii(bytes,start,4)];
      for(let at=start+8;at<position+size;at+=4)brands.push(ascii(bytes,at,4));
      brand=brands.includes("avif");
    }
    if(kind==="meta"&&size>header+4){
      metadata=true;
      // AVIF can carry item data inside meta instead of a top-level mdat.
      let child=start+4;
      while(child<position+size){
        if(child+8>position+size)return false;
        const childSize=view.getUint32(child);
        if(childSize<8||child+childSize>position+size)return false;
        if(ascii(bytes,child+4,4)==="idat"&&childSize>8)payload=true;
        child+=childSize;
      }
    }
    if(kind==="mdat"&&size>header)payload=true;
    position+=size;
  }
  return brand&&metadata&&payload&&position===bytes.length;
}

export async function validateLibraryCover(file){
  if(file===null||file===undefined)return null;
  if(typeof file.arrayBuffer!=="function"||typeof file.size!=="number")throw error("LIBRARY_COVER_MISSING",400);
  if(!file.size)throw error("LIBRARY_COVER_EMPTY",400);
  if(file.size>LIBRARY_COVER_MAX_BYTES)throw error("LIBRARY_COVER_TOO_LARGE",413);
  const type=String(file.type||"").toLowerCase();
  if(!Object.hasOwn(TYPES,type))throw error("LIBRARY_COVER_TYPE_INVALID",415);
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes.length!==file.size||!(type==="image/webp"?validWebp(bytes):validAvif(bytes)))throw error("LIBRARY_COVER_FORMAT_INVALID",415);
  return Object.freeze({bytes,contentType:type,extension:TYPES[type],version:1});
}

export async function readLibraryBookForm(request,readJson){
  if(!/^multipart\/form-data(?:;|$)/i.test(request.headers.get("Content-Type")||"")){
    const body=await readJson(request,12000);
    if(body&&Object.hasOwn(body,"cover")&&body.cover!=null)throw error("LIBRARY_COVER_MISSING",400);
    return {body,cover:null};
  }
  if(Number(request.headers.get("Content-Length")||0)>FORM_MAX_BYTES)throw error("LIBRARY_COVER_TOO_LARGE",413);
  const reader=request.body?.getReader();
  if(!reader)throw error("LIBRARY_COVER_MISSING",400);
  const chunks=[];let size=0;
  try{
    for(;;){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>FORM_MAX_BYTES)throw error("LIBRARY_COVER_TOO_LARGE",413);chunks.push(part.value);}
  }finally{try{await reader.cancel();}catch{}}
  let form;
  try{form=await new Response(new Blob(chunks),{headers:{"Content-Type":request.headers.get("Content-Type")}}).formData();}
  catch{throw error("LIBRARY_BOOK_ARGUMENT_INVALID",400);}
  if(form.getAll("metadata").length!==1||form.getAll("cover").length!==1)throw error("LIBRARY_COVER_MISSING",400);
  const metadata=form.get("metadata");
  if(typeof metadata!=="string"||metadata.length>12000)throw error("LIBRARY_BOOK_ARGUMENT_INVALID",400);
  let body;try{body=JSON.parse(metadata);}catch{throw error("LIBRARY_BOOK_ARGUMENT_INVALID",400);}
  return {body,cover:await validateLibraryCover(form.get("cover"))};
}

function key(bookId,version,extension){
  const id=cleanLibraryBookId(bookId);
  if(!id||!Number.isInteger(version)||version<1||!Object.values(STORED_TYPES).includes(extension))throw error("LIBRARY_COVER_FORMAT_INVALID",400);
  return `__learning/library/covers/${id}/v${version}.${extension}`;
}
export function libraryCoverFromThumbnail(thumbnail,sourceRevision){
  const extension=STORED_TYPES[thumbnail?.contentType];
  if(!extension||!thumbnail.bytes?.byteLength||thumbnail.bytes.byteLength>LIBRARY_COVER_MAX_BYTES)throw error('LIBRARY_THUMBNAIL_UNAVAILABLE',404);
  return {bytes:thumbnail.bytes,contentType:thumbnail.contentType,extension,version:1,origin:'AUTO',sourceRevision,page:thumbnail.page||1};
}
export async function writeLibraryCover(env,bookId,cover){
  if(!env?.ACMS_USER_ASSETS)throw error("LIBRARY_STORE_UNAVAILABLE",503);
  if(cover.provenance&&JSON.stringify(cover.provenance).length>1400)throw error('COVER_PROVENANCE_TOO_LARGE',422);
  for(let attempt=0;attempt<32;attempt++){
  const counterKey=key(bookId,1,'webp').replace(/v1\.webp$/,'version-counter.json');
  const counter=await env.ACMS_USER_ASSETS.get?.(counterKey);
  let previous=0;
  if(counter){try{previous=JSON.parse(await counter.text()).version;}catch{throw error('LIBRARY_COVER_UNAVAILABLE',503);}if(!Number.isSafeInteger(previous)||previous<0)throw error('LIBRARY_COVER_UNAVAILABLE',503);}
  const version=Math.max(cover.version+attempt,previous+1);
  if(version>2147483647)break;
  const reserved=await env.ACMS_USER_ASSETS.put(counterKey,JSON.stringify({version}),{onlyIf:counter?{etagMatches:counter.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  if(!reserved)continue;
  const objectKey=key(bookId,version,cover.extension),claimKey=key(bookId,version,'webp').replace(/\.webp$/,'.claim.json');
  const claim=await env.ACMS_USER_ASSETS.put(claimKey,JSON.stringify({extension:cover.extension}),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}});
  if(!claim)continue;
  const written=await env.ACMS_USER_ASSETS.put(objectKey,cover.bytes,{
    onlyIf:{etagDoesNotMatch:'*'},
    httpMetadata:{contentType:cover.contentType,cacheControl:"private, no-cache"},
    customMetadata:{record_type:"learning_library_cover",book_id:bookId,cover_version:String(version),content_type:cover.contentType,origin:cover.origin==='AUTO'?'AUTO':'MANUAL',...(cover.coverSource?{cover_source:cover.coverSource,rendered_at:new Date().toISOString(),verified_at:new Date().toISOString()}:{}),...(cover.operationToken?{operation_token:cover.operationToken}:{}),...(cover.provenance?{provenance:JSON.stringify(cover.provenance)}:{}),...(cover.origin==='AUTO'?{source_revision:String(cover.sourceRevision||''),page:String(cover.page||1)}:{})}
  });
  if(!written)continue;
  return {...cover,version};
  }
  throw error('LIBRARY_COVER_BUSY',503);
}
export async function inspectLibraryAutoCover(env,book,sourceRevision){
  if(!sourceRevision)return {actionable:false};
  if(!book.cover_version)return {actionable:true};
  for(const extension of Object.values(STORED_TYPES)){
    const object=await env.ACMS_USER_ASSETS.head(key(book.id,book.cover_version,extension));
    if(!object)continue;
    return {actionable:object.customMetadata?.origin==='AUTO'&&object.customMetadata.source_revision!==sourceRevision};
  }
  return {actionable:true};
}
export async function deleteLibraryCoverForRollback(env,bookId,cover){
  if(cover){await env.ACMS_USER_ASSETS.delete(key(bookId,cover.version,cover.extension));await env.ACMS_USER_ASSETS.delete(key(bookId,cover.version,'webp').replace(/\.webp$/,'.claim.json'));}
}
export async function serveLibraryCover(request,env,book){
  if(!book||book.status!=="published"||!Number.isInteger(book.cover_version)||book.cover_version<1)throw error("LIBRARY_COVER_UNAVAILABLE",404);
  for(const [type,extension] of Object.entries(STORED_TYPES)){
    const object=await env.ACMS_USER_ASSETS.get(key(book.id,book.cover_version,extension));
    if(!object)continue;
    const metadata=object.customMetadata;
    if(object.httpMetadata?.contentType!==type||metadata?.record_type!=="learning_library_cover"||metadata.book_id!==book.id||metadata.cover_version!==String(book.cover_version)||metadata.content_type!==type)throw error("LIBRARY_COVER_UNAVAILABLE",404);
    const etag=`"cover-${book.id}-${book.cover_version}-${extension}"`;
    const headers={"Content-Type":type,"Cache-Control":"private, no-cache","ETag":etag,"Vary":"Authorization","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
    if(request.headers.get("If-None-Match")===etag)return new Response(null,{status:304,headers});
    return new Response(object.body,{headers});
  }
  throw error("LIBRARY_COVER_UNAVAILABLE",404);
}
