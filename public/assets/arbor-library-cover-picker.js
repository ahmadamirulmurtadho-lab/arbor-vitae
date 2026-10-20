(()=>{
'use strict';
const instances=new WeakMap();let sessionActor='';
window.addEventListener('arbor-library-cover-picker-session',event=>{const next=event.detail?.userId||'';if(next!==sessionActor){sessionActor=next;window.dispatchEvent(new Event('arbor-library-cover-picker-reset'));}});
function attach(form,resolveSource,resolveAccess=null){
  if(!form)return null;
  if(instances.has(form))return instances.get(form);
  const region=document.createElement('fieldset');region.className='library-cover-picker';
  const legend=document.createElement('legend');legend.textContent='Cover PDF';
  const label=document.createElement('label'),enabled=document.createElement('input');enabled.type='checkbox';label.append(enabled,' Gunakan cover PDF');
  const controls=document.createElement('div');controls.hidden=true;
  const pageLabel=document.createElement('label'),page=document.createElement('input');page.type='number';page.min='1';page.step='1';page.value='1';pageLabel.append('Nomor halaman',page);
  const preview=document.createElement('button');preview.type='button';preview.className='button';preview.textContent='Tampilkan preview';
  const status=document.createElement('p');status.setAttribute('role','status');status.className='field-help';
  const image=document.createElement('img');image.alt='Preview cover PDF';image.hidden=true;
  controls.append(pageLabel,preview,status,image);region.append(legend,label,controls);
  const manual=form.querySelector('input[type=file][accept*="image"]'),remove=form.elements.namedItem('remove_cover');
  if(manual){const target=manual.closest('label')||manual;target.parentNode.insertBefore(region,target);}
  let result=null,resultSource=null,requestedSource=null,url=null,controller=null,serial=0;
  const signature=()=>{const value=resolveSource();return {bookId:value.bookId,source:value.source||'',file:value.file||null,page:Number(page.value)};};
  const equal=(a,b)=>a&&b&&a.bookId===b.bookId&&a.source===b.source&&a.file===b.file&&a.page===b.page;
  function clear(){serial++;controller?.abort();controller=null;result=null;resultSource=null;requestedSource=null;if(url)URL.revokeObjectURL(url);url=null;image.removeAttribute('src');image.hidden=true;status.textContent='';preview.disabled=false;}
  function sync(){clear();controls.hidden=!enabled.checked;if(manual)manual.disabled=enabled.checked;if(remove){remove.disabled=enabled.checked;if(enabled.checked)remove.checked=false;}}
  async function thumbnailToWebp(blob,signal){
    if(!blob||signal?.aborted)throw Error('COVER_PAUSED');
    const bitmap=await createImageBitmap(blob);let canvas;
    try{
      if(signal?.aborted)throw Error('COVER_PAUSED');
      const width=Math.min(600,bitmap.width),height=Math.max(1,Math.round(bitmap.height*(width/bitmap.width)));
      if(!bitmap.width||!bitmap.height||height>6000)throw Error('COVER_THUMBNAIL_INVALID');
      canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d',{alpha:false}).drawImage(bitmap,0,0,width,height);
      const rendered=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.78));
      if(!rendered||rendered.size>2*1024*1024)throw Error('COVER_THUMBNAIL_INVALID');
      return rendered;
    }finally{bitmap.close?.();if(canvas){canvas.width=1;canvas.height=1;}}
  }
  async function runPreview(){
    clear();const source=signature(),token=serial;controller=new AbortController();const signal=controller.signal;
    requestedSource=source;
    if(!Number.isSafeInteger(source.page)||source.page<1){status.textContent='Masukkan nomor halaman mulai dari 1.';return;}
    preview.disabled=true;status.textContent='Menyiapkan preview halaman '+source.page+'…';let access;
    try{
      access=await (resolveAccess||window.ACMS_APP_BRIDGE.requestLearningLibraryCoverPreview)({...source,signal});
      if(token!==serial)return;
      let rendered=null;
      if(source.page===1&&typeof access.thumbnail==='function'){
        const thumbnail=await access.thumbnail({signal});
        if(thumbnail){try{rendered={blob:await thumbnailToWebp(thumbnail,signal),pageCount:null};}catch(error){if(signal.aborted)throw error;}}
      }
      rendered ||= await window.ArborLibraryAutoCover.previewPage(access.id,access.info,access.range,{pageNumber:source.page,signal});
      if(token!==serial||!equal(source,signature()))return;
      result=new File([rendered.blob],'cover-pdf.webp',{type:'image/webp'});resultSource=source;url=URL.createObjectURL(result);image.src=url;image.hidden=false;
      status.textContent=rendered.pageCount?'Halaman '+source.page+' dari '+rendered.pageCount+'. Cover dipasang saat form disimpan.':'Halaman '+source.page+' siap. Cover dipasang saat form disimpan.';
    }catch(error){if(token===serial)status.textContent=error?.code==='COVER_PAGE_INVALID'?'Nomor halaman tidak tersedia di PDF ini.':'Preview belum berhasil. Periksa sumber PDF atau coba lagi.';}
    finally{await access?.release?.();if(token===serial)preview.disabled=false;}
  }
  enabled.addEventListener('change',sync);page.addEventListener('input',clear);
  form.addEventListener('input',event=>{const previous=resultSource||requestedSource;if(!region.contains(event.target)&&previous&&!equal(previous,signature()))clear();});
  preview.addEventListener('click',runPreview);
  const resetForSession=()=>api.reset();
  const api={destroy(){clear();window.removeEventListener('arbor-library-cover-picker-reset',resetForSession);},getPage:()=>Number(page.value),getCover(){if(!enabled.checked)return null;if(!result||!equal(resultSource,signature())){status.textContent='Tampilkan preview halaman pilihan sebelum menyimpan.';throw Error('COVER_PREVIEW_REQUIRED');}return result;},reset(){enabled.checked=false;page.value='1';sync();},cancel:clear};
  form.addEventListener('reset',()=>api.reset());form.closest('dialog')?.addEventListener('close',clear);
  window.addEventListener('arbor-library-cover-picker-reset',resetForSession);
  instances.set(form,api);return api;
}
window.ArborLibraryCoverPicker=Object.freeze({attach,forForm:form=>instances.get(form)});
document.addEventListener('DOMContentLoaded',()=>{
  const form=document.getElementById('learningEncephalonAdminBookForm')||document.getElementById('learningEncephalonAddBookForm');
  attach(form,()=>({source:document.getElementById('learningEncephalonBookSource')?.value.trim()||'',file:document.getElementById('learningEncephalonSourceModeUpload')?.checked?document.getElementById('learningEncephalonBookFile')?.files?.[0]:null}));
});
})();
