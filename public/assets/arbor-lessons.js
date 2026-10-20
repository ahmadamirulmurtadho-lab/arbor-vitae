(()=>{
  'use strict';
  const el=id=>document.getElementById(id);
  const node=(tag,content,className)=>{const value=document.createElement(tag);if(content!==undefined)value.textContent=content;if(className)value.className=className;return value;};
  const bridge=()=>window.ACMS_APP_BRIDGE;
  let context=null,catalog=null,generation=0,dialog=null,dialogGeneration=0,acceptedHash='',controller=null,objectUrls=[],activeMaterial=false,observedUser='',dialogController=null;
  const base=()=>'/api/learning/lessons/'+context.blockId+'/'+context.subjectId;
  const request=(suffix,options)=>bridge().requestLesson(base()+suffix,options);
  const resource=(item,kind,options)=>bridge().requestLessonResource(base()+'/materials/'+item.id+'/'+kind,options);
  function status(message){el('learningLessonStatus').textContent=message;}
  function closeDialog(){
    dialogGeneration++;dialogController?.abort();dialogController=null;if(dialog?.open)dialog.close();dialog?.remove();dialog=null;
  }
  function modal(title){
    closeDialog();const box=node('dialog',undefined,'lesson-dialog');box.setAttribute('aria-label',title);
    const heading=node('h2',title),body=node('div'),message=node('p');message.setAttribute('role','status');
    const close=node('button','Tutup','button');close.type='button';close.onclick=closeDialog;
    box.append(heading,body,message,close);box.addEventListener('close',()=>{box.remove();if(dialog===box){dialogController?.abort();dialogController=null;dialog=null;dialogGeneration++;}});
    document.body.append(box);dialog=box;dialogController=new AbortController();box.showModal();return {box,body,message,serial:dialogGeneration,signal:dialogController.signal};
  }
  function revokeImages(){objectUrls.forEach(url=>URL.revokeObjectURL(url));objectUrls=[];}
  function resetContent(){
    generation++;controller?.abort();controller=new AbortController();closeDialog();revokeImages();
    if(activeMaterial)window.ArborDocumentReader?.close();activeMaterial=false;acceptedHash='';
    el('learningLessonMaterials')?.replaceChildren();el('learningLessonAdd').hidden=true;el('learningLessonCovers').hidden=true;catalog=null;
  }
  function leave(){resetContent();}
  async function load(){
    if(!context)return;const serial=generation;
    status('Memuat materi…');el('learningLessonRetry').hidden=true;
    try{
      const data=await request('/catalog');if(serial!==generation)return;
      catalog=data;el('learningLessonAdd').hidden=!data.can_manage;el('learningLessonCovers').hidden=!data.can_manage;
      render();
    }catch(error){if(serial!==generation)return;status(error.message||'Materi belum dapat dimuat. Coba muat ulang.');el('learningLessonRetry').hidden=false;}
  }
  async function open(value){
    resetContent();observedUser=bridge()?.getCurrentUser?.()?.id||'';context={...value};el('learningLessonTitle').textContent=value.name||'Pelajaran';
    el('learningLessonSearch').value='';await load();
    if(catalog&&!acceptedHash)await consent(false);
  }
  async function consent(readOnly=false,after=null){
    if(!context)return false;const serial=generation;
    try{
      const data=await request('/consent');if(serial!==generation)return false;
      if(data.accepted&&!readOnly){acceptedHash=data.document.content_hash;render();return true;}
      if(!data.accepted){acceptedHash='';revokeImages();el('learningLessonMaterials').querySelectorAll('img').forEach(img=>img.remove());}
      const view=modal('Informed Consent'),doc=data.document;
      view.body.append(node('p',doc.updated_at?'Diperbarui '+new Date(doc.updated_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':'Versi awal'));
      const content=node('p',doc.text,'lesson-consent-copy');view.body.append(content);
      if(data.can_manage){
        const edit=node('button','Edit consent','button');edit.type='button';view.body.append(edit);
        edit.onclick=()=>{
          edit.disabled=true;const field=node('textarea');field.value=doc.text;field.maxLength=12000;field.setAttribute('aria-label','Isi informed consent');field.rows=10;
          const save=node('button','Simpan versi baru','button');save.type='button';view.body.append(field,save);field.focus();
          save.onclick=async()=>{
            save.disabled=true;
            try{
              await request('/consent',{method:'POST',body:{action:'edit',expected_revision:data.revision,text:field.value}});
              if(serial!==generation||view.serial!==dialogGeneration)return;
              acceptedHash='';closeDialog();await load();await consent(false);
            }catch(error){view.message.textContent=error.message;save.disabled=false;}
          };
        };
      }
      if(data.accepted){view.body.append(node('p','Anda telah menyetujui versi ini.'));return true;}
      const label=node('label',undefined,'lesson-consent-check'),check=node('input');check.type='checkbox';
      label.append(check,node('span','Saya telah membaca dan menyetujui ketentuan ini.'));
      const agree=node('button','Setuju dan lanjutkan','button primary');agree.type='button';agree.disabled=true;check.onchange=()=>{agree.disabled=!check.checked;};
      view.body.append(label,agree);
      agree.onclick=async()=>{
        agree.disabled=true;
        try{
          const result=await request('/consent',{method:'POST',body:{version:doc.version,content_hash:doc.content_hash,agreed:true}});
          if(serial!==generation||view.serial!==dialogGeneration)return;
          if(!result.accepted)throw Error('Persetujuan belum tersimpan.');
          acceptedHash=result.document.content_hash;closeDialog();render();if(after)await after();
        }catch(error){view.message.textContent=error.message;agree.disabled=!check.checked;}
      };
      return false;
    }catch(error){if(serial===generation)status(error.message||'Consent belum dapat diperiksa.');return false;}
  }
  async function guarded(action){if(await consent(false,action))await action();}
  async function openMaterial(item){
    await guarded(async()=>{
      const serial=generation;
      if(item.kind==='pdf'){
        activeMaterial=true;
        await window.ArborDocumentReader.openLessonPdf(item,signal=>resource(item,'content',{signal}));
      }else{
        const ticket=await request('/materials/'+item.id+'/view-ticket',{method:'POST',body:{}});if(serial!==generation)return;
        if(!ticket.view_path.startsWith(base()+'/materials/'+item.id+'/view?'))throw Error('LESSON_VIEW_INVALID');
        const view=modal(item.title),frame=node('iframe');frame.title=item.title;
        frame.setAttribute('sandbox','allow-scripts allow-modals');frame.referrerPolicy='no-referrer';frame.className='lesson-html-frame';
        frame.src=ticket.view_path;view.body.append(frame);view.box.classList.add('lesson-html-dialog');
      }
    });
  }
  function render(){
    if(!catalog)return;revokeImages();const root=el('learningLessonMaterials');root.replaceChildren();
    const query=el('learningLessonSearch').value.trim().toLocaleLowerCase('id-ID');
    const items=catalog.materials.filter(item=>item.title.toLocaleLowerCase('id-ID').includes(query));
    status(items.length?items.length+' materi'+(!acceptedHash?'. Setujui informed consent untuk membuka materi.':''):query?'Tidak ada judul yang sesuai. Coba kata kunci lain.':'Belum ada materi. Administrator dapat menambahkan PDF atau HTML.');
    const serial=generation;
    for(const item of items){
      const card=node('article',undefined,'lesson-material-card'),button=node('button',undefined,'lesson-material-open'),cover=node('span',item.kind==='pdf'?'PDF':'HTML','lesson-cover');button.type='button';
      button.append(cover,node('span',item.title,'lesson-material-title'));button.onclick=()=>void openMaterial(item).catch(error=>status(error.message));
      card.append(button,node('p',item.kind==='pdf'?'Dokumen PDF':'Materi interaktif'));root.append(card);
      if(acceptedHash&&item.cover_status==='COVER_READY')void resource(item,'cover',{as:'blob',signal:controller.signal}).then(blob=>{
        if(serial!==generation||!cover.isConnected)return;const url=URL.createObjectURL(blob);objectUrls.push(url);const image=node('img');image.alt='Sampul '+item.title;image.src=url;cover.replaceChildren(image);
      }).catch(()=>{cover.textContent='Sampul belum dapat dimuat';});
    }
  }
  function add(){
    if(!catalog?.can_manage)return;
    void guarded(()=>{
      const view=modal('Tambah materi pelajaran'),form=node('form'),title=node('input'),kind=node('select'),source=node('input'),file=node('input');
      title.required=true;title.maxLength=160;title.name='title';source.type='url';source.placeholder='https://drive.google.com/file/d/…/view';file.type='file';file.accept='.html,.htm,text/html';
      for(const [value,label] of [['pdf','PDF dari Google Drive'],['html','HTML interaktif']]){const option=node('option',label);option.value=value;kind.append(option);}
      const field=(label,input)=>{const row=node('label',label,'lesson-form-field');row.append(input);return row;};
      const sourceRow=field('Tautan PDF Drive',source),fileRow=field('File HTML (maksimal 2 MiB)',file);
      const sync=()=>{sourceRow.hidden=kind.value!=='pdf';fileRow.hidden=kind.value!=='html';source.required=kind.value==='pdf';file.required=kind.value==='html';};kind.onchange=sync;sync();
      const submit=node('button','Simpan materi','button primary');submit.type='submit';
      form.append(field('Judul',title),field('Jenis materi',kind),sourceRow,fileRow,node('p','PDF sampai 100 MiB. Gunakan file yang Anda berwenang terbitkan. HTML tetap interaktif; akses ke sesi akun dan jaringan dari skrip materi dibatasi.'),submit);view.body.append(form);
      let draft=null,draftSignature='';
      form.onsubmit=async event=>{
        event.preventDefault();submit.disabled=true;view.message.textContent='Menyimpan dan memeriksa materi…';
        try{
          if(kind.value==='html'&&(!file.files[0]||file.files[0].size>2*1024*1024))throw Error('Pilih file HTML sampai 2 MiB.');
          const payload={title:title.value,kind:kind.value,...(kind.value==='html'?{html:await file.files[0].text()}:{source:source.value})},signature=JSON.stringify(payload);
          if(signature!==draftSignature){draftSignature=signature;draft={...payload,id:crypto.randomUUID()};}
          if(view.serial!==dialogGeneration)return;
          await request('/materials',{method:'POST',body:{...draft,expected_revision:catalog.revision}});
          if(view.serial!==dialogGeneration)return;closeDialog();await load();
        }catch(error){if(view.serial!==dialogGeneration)return;view.message.textContent=error.message;submit.disabled=false;await load();}
      };
    });
  }
  function covers(){
    if(!catalog?.can_manage)return;
    void guarded(()=>{
      const view=modal('Sampul pelajaran'),search=node('input'),list=node('div');search.type='search';search.placeholder='Cari judul PDF';search.setAttribute('aria-label','Cari judul PDF untuk sampul');
      view.body.append(search,list);let busy=false;
      const renderList=()=>{
        list.replaceChildren();for(const item of catalog.materials.filter(item=>item.kind==='pdf'&&item.title.toLocaleLowerCase('id-ID').includes(search.value.toLocaleLowerCase('id-ID')))){
          const row=node('div',undefined,'lesson-cover-row'),label=node('span',item.title),button=node('button',item.cover_status==='COVER_READY'?'Buat ulang sampul':'Render halaman pertama','button');button.type='button';button.disabled=busy;row.append(label,button);list.append(row);
          button.onclick=async()=>{
            if(busy)return;
            if(item.cover_status==='COVER_READY'&&!window.confirm('Buat ulang sampul '+item.title+' dari halaman pertama PDF?'))return;
            busy=true;list.querySelectorAll('button').forEach(x=>{x.disabled=true;});view.message.textContent='Merender halaman pertama…';
            try{
              const rendered=await window.ArborLibraryAutoCover.previewPage(item.id,(_id,{signal}={})=>resource(item,'content',{method:'HEAD',signal}),(_id,{start,end,signal})=>resource(item,'content',{range:'bytes='+start+'-'+end,signal}),{pageNumber:1,signal:view.signal});
              if(view.serial!==dialogGeneration)return;
              const blob=rendered.blob,base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
              if(view.serial!==dialogGeneration)return;
              const saved=await request('/materials/'+item.id+'/cover',{method:'POST',body:{expected_revision:catalog.revision,source_revision:item.source_revision,source:'pdf_page_1',content_type:blob.type,base64}});
              if(view.serial!==dialogGeneration)return;catalog.revision=saved.revision;Object.assign(item,saved.material);
              const verified=await resource(item,'cover',{as:'blob'}),bitmap=await createImageBitmap(verified);bitmap.close();
              view.message.textContent='Sampul tersimpan, terbaca kembali, dan dapat didekode.';render();
            }catch(error){view.message.textContent='Sampul belum berhasil: '+error.message;}
            finally{busy=false;if(view.serial===dialogGeneration)renderList();}
          };
        }
        if(!list.childElementCount)list.append(node('p','Tidak ada PDF yang sesuai.'));
      };search.oninput=renderList;renderList();
    });
  }
  el('learningLessonSearch').oninput=render;
  el('learningLessonRetry').onclick=()=>void load();
  el('learningLessonConsent').onclick=()=>void consent(true);
  el('learningLessonAdd').onclick=add;el('learningLessonCovers').onclick=covers;
  window.addEventListener('popstate',leave);
  window.addEventListener('acms:session-change',event=>{const user=event.detail?.authenticated===false?'':bridge()?.getCurrentUser?.()?.id||'';if(user!==observedUser){resetContent();context=null;observedUser=user;}});
  window.addEventListener('arbor-library-reader-close',()=>{if(activeMaterial){activeMaterial=false;el('learningLessonTitle')?.focus();}});
  window.ArborLessons=Object.freeze({open,leave,restore:()=>context?open(context):Promise.resolve(),version:'learning-lessons-052'});
})();
