(()=>{
"use strict";

const VERSION="arbor-library-offline-001";
const MANIFEST_VERSION="arbor-vitae.learning.offline-book.v1";
const MANIFEST_PREFIX="arbor-vitae.learning.offline-book.v1.";
const CHUNK_BYTES=2*1024*1024;
const MAX_BOOK_BYTES=1024*1024*1024;
const STORAGE_MARGIN_BYTES=16*1024*1024;
const activeDownloads=new Map();
let rangeSlotBusy=false;
const rangeSlotQueue=[];

function acquireRangeSlot(signal){
  return new Promise((resolve,reject)=>{
    const cancelled=()=>{const i=rangeSlotQueue.indexOf(waiter);if(i>=0)rangeSlotQueue.splice(i,1);reject(Object.assign(Error("cancelled"),{name:"AbortError"}));};
    const waiter=()=>{
      signal.removeEventListener("abort",cancelled);rangeSlotBusy=true;
      resolve(()=>{rangeSlotBusy=false;rangeSlotQueue.shift()?.();});
    };
    if(signal.aborted){cancelled();return;}
    signal.addEventListener("abort",cancelled,{once:true});
    if(rangeSlotBusy)rangeSlotQueue.push(waiter);else waiter();
  });
}

function cleanBookId(value){
  const id=String(value||"").toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)?id:"";
}
function currentUserId(){
  const id=String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||"").toLowerCase();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))throw Object.assign(Error("OFFLINE_USER_UNAVAILABLE"),{code:"OFFLINE_USER_UNAVAILABLE"});
  return id;
}
function keyFor(userId,bookId){return MANIFEST_PREFIX+userId+"."+bookId;}
function ownsSession(userId){try{return currentUserId()===userId;}catch{return false;}}
function readManifest(bookId,userId=currentUserId()){
  const id=cleanBookId(bookId);
  if(!id)return null;
  try{
    const value=JSON.parse(localStorage.getItem(keyFor(userId,id))||"null");
    if(!value||value.version!==MANIFEST_VERSION||value.user_id!==userId||value.book_id!==id)return null;
    const total=Number(value.total_bytes||0),downloaded=Number(value.downloaded_bytes||0);
    if(!Number.isSafeInteger(total)||total<=0||total>MAX_BOOK_BYTES||!Number.isSafeInteger(downloaded)||downloaded<0||downloaded>total)return null;
    return {...value,total_bytes:total,downloaded_bytes:downloaded};
  }catch{return null;}
}
function writeManifest(bookId,patch={},userId=currentUserId()){
  const id=cleanBookId(bookId);
  if(!id)throw Object.assign(Error("OFFLINE_BOOK_INVALID"),{code:"OFFLINE_BOOK_INVALID"});
  const previous=readManifest(id,userId)||{};
  const next={
    version:MANIFEST_VERSION,
    user_id:userId,
    book_id:id,
    total_bytes:Number(patch.total_bytes??previous.total_bytes??0)||0,
    downloaded_bytes:Number(patch.downloaded_bytes??previous.downloaded_bytes??0)||0,
    completed:Boolean(patch.completed??previous.completed??false),
    state:String(patch.state??previous.state??"partial"),
    persistent:Boolean(patch.persistent??previous.persistent??false),
    updated_at:new Date().toISOString(),
    last_error:String(patch.last_error??"").slice(0,120)
  };
  localStorage.setItem(keyFor(userId,id),JSON.stringify(next));
  emit(id,next);
  return next;
}
function removeManifest(bookId,userId=currentUserId()){
  const id=cleanBookId(bookId);
  if(id)localStorage.removeItem(keyFor(userId,id));
}
function emit(bookId,detail={}){
  if(detail.user_id&&!ownsSession(detail.user_id))return;
  try{window.dispatchEvent(new CustomEvent("arbor-library-offline-change",{detail:{bookId,...detail}}));}catch{}
}
function supported(){
  return Boolean(navigator.storage?.getDirectory&&window.FileSystemFileHandle&&window.FileSystemWritableFileStream);
}
async function userBooksDirectory({create=false,userId=currentUserId()}={}){
  if(!supported())throw Object.assign(Error("OFFLINE_STORAGE_UNSUPPORTED"),{code:"OFFLINE_STORAGE_UNSUPPORTED"});
  let dir=await navigator.storage.getDirectory();
  for(const name of ["arbor-vitae","learning","offline-books",userId]){
    dir=await dir.getDirectoryHandle(name,{create});
  }
  return dir;
}
async function bookFileHandle(bookId,{create=false,userId=currentUserId()}={}){
  const id=cleanBookId(bookId);
  if(!id)throw Object.assign(Error("OFFLINE_BOOK_INVALID"),{code:"OFFLINE_BOOK_INVALID"});
  const dir=await userBooksDirectory({create,userId});
  return dir.getFileHandle(id+".pdf",{create});
}
async function deleteBookFile(bookId,userId=currentUserId()){
  const id=cleanBookId(bookId);
  if(!id)return;
  try{const dir=await userBooksDirectory({create:false,userId});await dir.removeEntry(id+".pdf");}catch(error){if(error?.name!=="NotFoundError")throw error;}
}
async function committedFileSize(bookId,userId=currentUserId()){
  try{return (await (await bookFileHandle(bookId,{create:false,userId})).getFile()).size;}catch{return 0;}
}
async function persistStorage(){
  try{
    if(await navigator.storage?.persisted?.())return true;
    return Boolean(await navigator.storage?.persist?.());
  }catch{return false;}
}
async function ensureQuota(remainingBytes){
  try{
    const estimate=await navigator.storage?.estimate?.();
    const quota=Number(estimate?.quota||0),usage=Number(estimate?.usage||0);
    if(quota>0&&Math.max(0,quota-usage)<remainingBytes+Math.min(STORAGE_MARGIN_BYTES,remainingBytes)){
      throw Object.assign(Error("OFFLINE_STORAGE_INSUFFICIENT"),{code:"OFFLINE_STORAGE_INSUFFICIENT",quota,usage,remainingBytes});
    }
  }catch(error){
    if(error?.code==="OFFLINE_STORAGE_INSUFFICIENT")throw error;
  }
}
function progressState(manifest,fileSize=0){
  if(!manifest)return Object.freeze({supported:supported(),state:"none",completed:false,totalBytes:0,downloadedBytes:0,percent:0,persistent:false});
  const total=Number(manifest.total_bytes||0)||0;
  const task=activeDownloads.get(manifest.book_id),active=task?.owner===manifest.user_id?task:null;
  const downloaded=Math.max(0,Math.min(total,Number(manifest.downloaded_bytes||0)||0,Number(fileSize||0)||0));
  const completed=Boolean(manifest.completed&&total>0&&fileSize===total);
  const state=completed?"ready":active?.mode==="downloading"?"downloading":active?.mode==="paused"?"paused":String(manifest.state||"partial");
  return Object.freeze({supported:supported(),state,completed,totalBytes:total,downloadedBytes:downloaded,percent:total?Math.round(downloaded*1000/total)/10:0,persistent:Boolean(manifest.persistent)});
}
async function getStatus(bookId){
  const id=cleanBookId(bookId),owner=currentUserId();
  if(!id)return progressState(null,0);
  const manifest=readManifest(id,owner);
  if(!manifest)return progressState(null,0);
  const size=await committedFileSize(id,owner);
  if(!ownsSession(owner))return progressState(null,0);
  const current=readManifest(id,owner);
  // A status read must not delete a manifest replaced while OPFS was awaited.
  if(JSON.stringify(current)!==JSON.stringify(manifest))return progressState(current,await committedFileSize(id,owner));
  if(!size&&activeDownloads.has(id))return progressState(manifest,0);
  if(!size){removeManifest(id,owner);return progressState(null,0);}
  if(manifest.completed&&size!==manifest.total_bytes){
    const aligned=Math.floor(Math.min(size,manifest.downloaded_bytes)/CHUNK_BYTES)*CHUNK_BYTES;
    writeManifest(id,{downloaded_bytes:aligned,completed:false,state:"partial",total_bytes:manifest.total_bytes,persistent:manifest.persistent},owner);
    return progressState(readManifest(id,owner),size);
  }
  return progressState(manifest,size);
}
async function truncateFile(handle,size){
  const writable=await handle.createWritable({keepExistingData:true});
  try{await writable.truncate(size);}finally{await writable.close();}
}
async function writeChunk(handle,offset,bytes,endSize){
  const writable=await handle.createWritable({keepExistingData:true});
  try{
    await writable.write({type:"write",position:offset,data:bytes});
    await writable.truncate(endSize);
  }finally{await writable.close();}
}
async function verifyPdfFile(file,totalBytes,{requireEof=false}={}){
  if(file.size!==totalBytes)return false;
  const first=new Uint8Array(await file.slice(0,5).arrayBuffer());
  if(first.length!==5||String.fromCharCode(...first)!=="%PDF-")return false;
  if(requireEof){
    const tail=new TextDecoder().decode(await file.slice(Math.max(0,file.size-65536)).arrayBuffer());
    if(!/%%EOF[\s\0]*$/.test(tail))return false;
  }
  return true;
}
function notifyProgress(bookId,callback,manifest,fileSize){
  const state=progressState(manifest,fileSize);
  if(manifest?.user_id&&!ownsSession(manifest.user_id))return state;
  try{callback?.(state);}catch{}
  emit(bookId,state);
  return state;
}
async function start(bookId,{totalBytes,onProgress,beforeChunk,readRange}={}){
  const id=cleanBookId(bookId),total=Number(totalBytes||0),owner=currentUserId();
  if(!id)throw Object.assign(Error("OFFLINE_BOOK_INVALID"),{code:"OFFLINE_BOOK_INVALID"});
  if(!supported())throw Object.assign(Error("OFFLINE_STORAGE_UNSUPPORTED"),{code:"OFFLINE_STORAGE_UNSUPPORTED"});
  if(!Number.isSafeInteger(total)||total<=0||total>MAX_BOOK_BYTES)throw Object.assign(Error("OFFLINE_SIZE_INVALID"),{code:"OFFLINE_SIZE_INVALID"});
  const existing=activeDownloads.get(id);
  if(existing?.mode==="downloading"){
    if(existing.owner!==owner)throw Object.assign(Error("OFFLINE_USER_UNAVAILABLE"),{code:"OFFLINE_USER_UNAVAILABLE"});
    return existing.promise;
  }

  let manifest=readManifest(id,owner);
  if(manifest&&manifest.total_bytes!==total){
    if(manifest.completed){
      try{
        const previous=await (await bookFileHandle(id,{create:false,userId:owner})).getFile();
        if(await verifyPdfFile(previous,manifest.total_bytes))throw Object.assign(Error("OFFLINE_SOURCE_CHANGED"),{code:"OFFLINE_SOURCE_CHANGED"});
      }catch(error){if(error.code==="OFFLINE_SOURCE_CHANGED")throw error;}
    }
    await deleteBookFile(id,owner);removeManifest(id,owner);manifest=null;
  }
  const handle=await bookFileHandle(id,{create:true,userId:owner});
  const file=await handle.getFile();
  if(manifest?.completed&&file.size===total&&await verifyPdfFile(file,total)){
    notifyProgress(id,onProgress,manifest,file.size);
    return progressState(manifest,file.size);
  }

  const persistent=await persistStorage();
  let committed=manifest?Math.min(file.size,manifest.downloaded_bytes):0;
  committed=Math.floor(committed/CHUNK_BYTES)*CHUNK_BYTES;
  if(committed>total)committed=0;
  if(file.size!==committed)await truncateFile(handle,committed);
  await ensureQuota(Math.max(0,total-committed));
  if(!ownsSession(owner))throw Object.assign(Error("OFFLINE_USER_UNAVAILABLE"),{code:"OFFLINE_USER_UNAVAILABLE"});
  const writeOwned=patch=>writeManifest(id,patch,owner);
  manifest=writeOwned({total_bytes:total,downloaded_bytes:committed,completed:false,state:"downloading",persistent,last_error:""});
  notifyProgress(id,onProgress,manifest,committed);

  const task={owner,mode:"downloading",controller:null,promise:null};
  task.promise=(async()=>{
    let offset=committed;
    try{
      while(offset<total){
        if(!ownsSession(owner))task.mode="paused";
        if(task.mode!=="downloading")break;
        await beforeChunk?.();
        if(!ownsSession(owner))task.mode="paused";
        if(task.mode!=="downloading")break;
        await ensureQuota(Math.max(0,total-offset));
        const end=Math.min(total-1,offset+CHUNK_BYTES-1),expected=end-offset+1;
        const controller=new AbortController();task.controller=controller;
        const request=readRange||window.ACMS_APP_BRIDGE?.requestLearningLibraryOfflineRange;
        if(typeof request!=="function")throw Object.assign(Error("OFFLINE_BRIDGE_UNAVAILABLE"),{code:"OFFLINE_BRIDGE_UNAVAILABLE"});
        const release=await acquireRangeSlot(controller.signal);
        try{
          if(!ownsSession(owner)){task.mode="paused";break;}
          let result;
          for(let attempt=0;attempt<3;attempt++){
            if(controller.signal.aborted||task.mode!=='downloading'||!ownsSession(owner)){
              if(!ownsSession(owner))task.mode='paused';
              throw Object.assign(Error('OFFLINE_RETRY_STOPPED'),{name:'AbortError',code:'OFFLINE_SESSION_CHANGED'});
            }
            try{result=await request(id,{start:offset,end,signal:controller.signal});break;}
            catch(error){
              const status=Number(error?.status||0);
              if(controller.signal.aborted||!ownsSession(owner)||attempt===2||status&&![408,429,500,502,503,504].includes(status)||/INVALID|FORBIDDEN|NOT_FOUND|NOT_PUBLIC|ACCESS|CONSENT|CHANGED/.test(String(error?.code||'')))throw error;
              await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
            }
          }
          if(!ownsSession(owner))task.mode="paused";
          if(task.mode!=="downloading")break;
          const bytes=result?.bytes instanceof Uint8Array?result.bytes:new Uint8Array(result?.bytes||0);
          if(bytes.byteLength!==expected)throw Object.assign(Error("OFFLINE_RANGE_INVALID"),{code:"OFFLINE_RANGE_INVALID"});
          await writeChunk(handle,offset,bytes,end+1);
        }finally{release();}
        offset=end+1;
        manifest=writeOwned({total_bytes:total,downloaded_bytes:offset,completed:false,state:"downloading",persistent,last_error:""});
        notifyProgress(id,onProgress,manifest,offset);
        if(offset<total)await new Promise(resolve=>setTimeout(resolve,24));
      }
      if(task.mode==="paused"){
        manifest=writeOwned({total_bytes:total,downloaded_bytes:offset,completed:false,state:"paused",persistent,last_error:""});
        return notifyProgress(id,onProgress,manifest,offset);
      }
      if(task.mode==="cancelled"){
        await deleteBookFile(id,owner);removeManifest(id,owner);if(ownsSession(owner))emit(id,{state:"none"});
        return progressState(null,0);
      }
      if(offset===total){
        const finalFile=await handle.getFile();
        if(!await verifyPdfFile(finalFile,total,{requireEof:true}))throw Object.assign(Error("OFFLINE_FILE_INVALID"),{code:"OFFLINE_FILE_INVALID"});
        manifest=writeOwned({total_bytes:total,downloaded_bytes:total,completed:true,state:"ready",persistent,last_error:""});
        return notifyProgress(id,onProgress,manifest,total);
      }
      return notifyProgress(id,onProgress,manifest,offset);
    }catch(error){
      if(!ownsSession(owner))task.mode="paused";
      if(error?.name==="QuotaExceededError")error=Object.assign(Error("OFFLINE_STORAGE_INSUFFICIENT"),{code:"OFFLINE_STORAGE_INSUFFICIENT"});
      if(task.mode==="paused"||error?.name==="AbortError"&&task.mode==="paused"){
        const size=await committedFileSize(id,owner);
        manifest=writeOwned({total_bytes:total,downloaded_bytes:Math.min(offset,size),completed:false,state:"paused",persistent,last_error:""});
        return notifyProgress(id,onProgress,manifest,size);
      }
      if(task.mode==="cancelled"||error?.name==="AbortError"&&task.mode==="cancelled"){
        await deleteBookFile(id,owner);removeManifest(id,owner);if(ownsSession(owner))emit(id,{state:"none"});
        return progressState(null,0);
      }
      const size=await committedFileSize(id,owner);
      manifest=writeOwned({total_bytes:total,downloaded_bytes:Math.min(offset,size),completed:false,state:"error",persistent,last_error:String(error?.code||error?.message||"OFFLINE_DOWNLOAD_FAILED")});
      notifyProgress(id,onProgress,manifest,size);
      throw error;
    }finally{
      task.controller=null;
      if(activeDownloads.get(id)===task)activeDownloads.delete(id);
    }
  })();
  activeDownloads.set(id,task);
  return task.promise;
}
async function pause(bookId){
  const id=cleanBookId(bookId),active=activeDownloads.get(id),task=active?.owner===currentUserId()?active:null;
  if(task){
    task.mode="paused";
    try{task.controller?.abort();}catch{}
    try{await task.promise;}catch{}
  }else{
    const manifest=readManifest(id);
    if(manifest&&!manifest.completed)writeManifest(id,{state:"paused",total_bytes:manifest.total_bytes,downloaded_bytes:manifest.downloaded_bytes,persistent:manifest.persistent});
  }
  return getStatus(id);
}
async function remove(bookId){
  const id=cleanBookId(bookId),owner=currentUserId();
  if(!id)return progressState(null,0);
  const active=activeDownloads.get(id),task=active?.owner===owner?active:null;
  if(task){
    task.mode="cancelled";
    try{task.controller?.abort();}catch{}
    try{await task.promise;}catch{}
  }
  await deleteBookFile(id,owner);
  removeManifest(id,owner);
  if(ownsSession(owner))emit(id,{state:"none"});
  return progressState(null,0);
}
async function openDocument(bookId,pdfjsModule){
  const id=cleanBookId(bookId),owner=currentUserId();
  if(!id||!pdfjsModule?.getDocument||!pdfjsModule?.PDFDataRangeTransport)return null;
  const manifest=readManifest(id,owner);
  if(!manifest?.completed)return null;
  let handle,file;
  try{handle=await bookFileHandle(id,{create:false,userId:owner});file=await handle.getFile();}catch{return null;}
  if(!await verifyPdfFile(file,manifest.total_bytes)){
    writeManifest(id,{total_bytes:manifest.total_bytes,downloaded_bytes:Math.min(file.size,manifest.downloaded_bytes),completed:false,state:"error",persistent:manifest.persistent,last_error:"OFFLINE_FILE_INVALID"},owner);
    return null;
  }
  const initial=new Uint8Array(await file.slice(0,Math.min(65536,file.size)).arrayBuffer());
  if(!ownsSession(owner))return null;
  const transport=new pdfjsModule.PDFDataRangeTransport(file.size,initial,false);
  let aborted=false;
  transport.requestDataRange=(begin,end)=>{
    if(aborted)return;
    void file.slice(begin,end).arrayBuffer().then(buffer=>{
      if(!aborted&&ownsSession(owner))transport.onDataRange(begin,new Uint8Array(buffer));
      else if(!aborted){aborted=true;void task.destroy().catch(()=>{});}
    }).catch(()=>{aborted=true;void task.destroy().catch(()=>{});});
  };
  transport.abort=()=>{aborted=true;};
  transport.transportReady();
  const task=pdfjsModule.getDocument({isEvalSupported:false,enableScripting:false,range:transport,disableRange:false,disableStream:true,disableAutoFetch:true,rangeChunkSize:256*1024});
  return Object.freeze({task,totalBytes:file.size,persistent:Boolean(manifest.persistent)});
}

window.addEventListener('arbor:explore-expired',()=>{for(const task of activeDownloads.values()){task.mode='cancelled';task.controller?.abort();}});
window.ArborLibraryOffline=Object.freeze({
  version:VERSION,
  chunkBytes:CHUNK_BYTES,
  supported,
  getStatus,
  start,
  pause,
  remove,
  openDocument,
  getRuntimeStats:()=>Object.freeze({activeDownloads:activeDownloads.size,activeRangeRequests:rangeSlotBusy?1:0,queuedRangeRequests:rangeSlotQueue.length,chunkBytes:CHUNK_BYTES})
});
})();
