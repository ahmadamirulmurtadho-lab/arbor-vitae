(()=>{
'use strict';
const MODULE='/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003';
const WORKER='/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003';
const KEY='arbor-vitae.encephalon-cover-retry.v1';
const RETRY_COOLDOWN=15*60*1000;
let options={},actor='',epoch=0,busy=false,timer=null,modulePromise=null,attempts={},readerActive=false,activityEpoch=0,activeTask=null;
function persist(){try{sessionStorage.setItem(KEY,JSON.stringify({actor,attempts}));}catch{}}
function restore(){try{const value=JSON.parse(sessionStorage.getItem(KEY)||'null');if(value?.actor===actor)attempts=value.attempts||{};}catch{}}
async function renderFirstPage(bookId,read,activityToken=activityEpoch){
  if(readerActive||activityToken!==activityEpoch)throw Object.assign(Error('COVER_PAUSED'),{code:'COVER_PAUSED'});
  const pdfjs=await (modulePromise ||= import(MODULE));
  pdfjs.GlobalWorkerOptions.workerSrc=WORKER;
  return read(bookId,async({url,httpHeaders})=>{
    let task,doc,page,canvas,deadline;
    const started=performance.now();
    try{
      if(readerActive||activityToken!==activityEpoch)throw Object.assign(Error('COVER_PAUSED'),{code:'COVER_PAUSED'});
      task=pdfjs.getDocument({url,httpHeaders,withCredentials:true,disableStream:true,disableAutoFetch:true,rangeChunkSize:256*1024,isEvalSupported:false});
      activeTask=task;
      deadline=setTimeout(()=>{void task.destroy().catch(()=>{});},45000);
      doc=await task.promise;
      if(readerActive||activityToken!==activityEpoch)throw Object.assign(Error('COVER_PAUSED'),{code:'COVER_PAUSED'});
      page=await doc.getPage(1);
      const original=page.getViewport({scale:1});
      if(!Number.isFinite(original.width)||original.width<=0)throw Error('COVER_ASPECT_LIMIT');
      const viewport=page.getViewport({scale:600/original.width}),height=Math.ceil(viewport.height);
      if(!Number.isFinite(height)||height<1||height>6000)throw Error('COVER_ASPECT_LIMIT');
      canvas=document.createElement('canvas');canvas.width=600;canvas.height=height;
      await page.render({canvasContext:canvas.getContext('2d'),viewport,background:'#ffffff'}).promise;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.78));
      if(!blob||blob.type!=='image/webp'||!blob.size||blob.size>2*1024*1024)throw Error('COVER_ENCODING_FAILED');
      return {blob,width:canvas.width,height:canvas.height,bytes:blob.size,milliseconds:Math.round(performance.now()-started)};
    }finally{
      clearTimeout(deadline);
      if(activeTask===task)activeTask=null;
      try{page?.cleanup();if(doc)await doc.destroy();else if(task)await task.destroy();}finally{if(canvas){canvas.width=0;canvas.height=0;}}
    }
  });
}
function schedule(delay=1000){
  if(timer||busy||!actor)return;
  timer=setTimeout(()=>{timer=null;if(readerActive||document.hidden){schedule(readerActive?1500:10000);return;}if(window.requestIdleCallback)requestIdleCallback(()=>void drain(),{timeout:5000});else void drain();},delay);
}
async function drain(){
  if(busy||!actor||!options.request||!options.read)return;
  if(readerActive){schedule(1500);return;}
  const now=Date.now();
  for(const retry of Object.values(attempts))if(!retry.done&&retry.count>=3&&(retry.cycles||0)<1&&retry.next<=now){retry.count=0;retry.cycles=1;}
  const book=(options.books||[]).find(item=>item.needs_auto_cover===true&&(options.admin||item.can_edit===true)&&!attempts[item.id]?.done&&(attempts[item.id]?.count||0)<3&&(attempts[item.id]?.next||0)<=now);
  if(!book){if((options.books||[]).some(item=>item.needs_auto_cover&&(options.admin||item.can_edit)&&!attempts[item.id]?.done&&((attempts[item.id]?.count||0)<3||(attempts[item.id]?.cycles||0)<1)))schedule(10000);return;}
  busy=true;const serial=epoch,current=options,activityToken=activityEpoch;
  try{
    const job=await current.request('/api/learning/library/books/'+book.id+'/cover-job');
    if(serial!==epoch)return;
    if(!job?.actionable){attempts[book.id]={count:3,next:0,done:true,revision:book.updated_at};persist();return;}
    const result=await renderFirstPage(book.id,current.read,activityToken);
    if(serial!==epoch||readerActive||activityToken!==activityEpoch)return;
    const body=new FormData();body.append('metadata',JSON.stringify({expected_updated_at:job.expected_updated_at,expected_cover_version:job.cover_version,source_revision:job.source_revision,page:1}));body.append('cover',result.blob,'cover.webp');
    await current.request('/api/learning/library/books/'+book.id+'/cover',{method:'POST',body});
    if(serial!==epoch)return;
    attempts[book.id]={count:3,next:0,done:true,revision:book.updated_at};persist();
    window.dispatchEvent(new CustomEvent('arbor-library-cover-generated',{detail:{bookId:book.id,width:result.width,height:result.height,bytes:result.bytes,milliseconds:result.milliseconds}}));
    await current.reload?.();
  }catch(error){
    if(serial===epoch&&error?.code!=='COVER_PAUSED'&&!readerActive&&activityToken===activityEpoch){const previous=attempts[book.id],count=(previous?.count||0)+1;attempts[book.id]={count:error?.status===403?3:count,cycles:previous?.cycles||0,done:error?.status===403||count>=3&&(previous?.cycles||0)>=1,next:Date.now()+(count>=3?RETRY_COOLDOWN:Math.min(60000,5000*2**(count-1))),revision:book.updated_at};persist();if(error?.status===409)await current.reload?.().catch(()=>{});}
  }finally{busy=false;schedule(1500);}
}
function update(next){
  if(actor!==next.userId){epoch++;activityEpoch++;try{void activeTask?.destroy?.().catch(()=>{});}catch{}actor=next.userId||'';attempts={};restore();if(timer)clearTimeout(timer);timer=null;}
  options=next;for(const book of next.books||[]){const retry=attempts[book.id];if(retry&&retry.revision!==book.updated_at)delete attempts[book.id];else if(retry&&retry.count>=3&&!retry.done&&!retry.next){retry.next=Date.now()+RETRY_COOLDOWN;}}
  persist();if(actor)schedule();
}
window.addEventListener('arbor-document-reader-activity',event=>{
  readerActive=event?.detail?.active===true;
  activityEpoch+=1;
  if(readerActive){
    try{const pending=activeTask?.destroy?.();if(pending?.catch)void pending.catch(()=>{});}catch{}
  }else schedule(600);
});
window.ArborLibraryAutoCover=Object.freeze({update,renderFirstPage});
})();
