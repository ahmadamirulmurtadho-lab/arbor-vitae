(()=>{
  'use strict';
  const el=id=>document.getElementById(id);
  const node=(tag,content,className)=>{const value=document.createElement(tag);if(content!==undefined)value.textContent=content;if(className)value.className=className;return value;};
  const bridge=()=>window.ACMS_APP_BRIDGE;
  let context=null,catalog=null,generation=0,dialog=null,dialogGeneration=0,acceptedHash='',controller=null,objectUrls=[],activeMaterial=false,observedUser='',dialogController=null;
  const base=()=>'/api/learning/lessons/'+context.blockId+'/'+context.subjectId;
  const request=(suffix,options)=>bridge().requestLesson(base()+suffix,options);
  const uploadSessions=new Map();
  const resource=(item,kind,options)=>bridge().requestLessonResource(base()+'/materials/'+item.id+'/'+kind,options);
  const actor=()=>bridge()?.getCurrentUser?.()?.id||'';
  const cacheKey=()=>JSON.stringify(['arbor-lesson-cache-054',actor(),context.blockId,context.subjectId]);
  function persist(){if(!catalog||!acceptedHash)return false;try{localStorage.setItem(cacheKey(),JSON.stringify({catalog:{...catalog,can_manage:false},acceptedHash}));return true;}catch{return false;}}
  function cached(){try{const value=JSON.parse(localStorage.getItem(cacheKey())||'null');return value?.catalog?.materials&&value.acceptedHash?value:null;}catch{return null;}}
  function loading(view){
    const box=node('div',undefined,'lesson-loading'),source=el('learningDocumentCatLoader');
    if(source){const cat=source.cloneNode(true);cat.removeAttribute('id');cat.hidden=false;box.append(cat);}
    box.append(node('p','Menyiapkan materi…'));box.setAttribute('role','status');view.body.append(box);return box;
  }
  async function offlineId(item){
    const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([context.blockId,context.subjectId,item.id,item.source_revision]))))].map(x=>x.toString(16).padStart(2,'0')).join('');
    return digest.slice(0,8)+'-'+digest.slice(8,12)+'-5'+digest.slice(13,16)+'-8'+digest.slice(17,20)+'-'+digest.slice(20,32);
  }
  async function pdfAccess(item){
    const path=base()+'/materials/'+item.id+'/content',owner=actor(),id=await offlineId(item);
    const read=options=>{if(actor()!==owner)throw Error('Sesi berubah.');return bridge().requestLessonResource(path,options);};
    return {offlineId:id,inspect:()=>read({method:'HEAD'}),readRange:(_id,{start,end,signal})=>read({range:'bytes='+start+'-'+end,signal}),read:signal=>read({signal})};
  }
  async function savePdf(item,output){
    const serial=generation,access=await pdfAccess(item),store=window.ArborLibraryOffline;
    if(!store?.supported())throw Error('Browser belum mendukung penyimpanan offline internal.');
    const progress=()=>el('learningLessonMaterials').querySelector('[data-lesson-material-id="'+item.id+'"] .lesson-material-progress')||output;
    const previous=await store.getStatus(access.offlineId);
    if(previous.state==='downloading'){await store.pause(access.offlineId);progress().textContent='Unduhan dijeda. Klik untuk melanjutkan.';return;}
    const info=await access.inspect(),hasCatalog=persist();
    const result=await store.start(access.offlineId,{totalBytes:info.totalBytes,readRange:access.readRange,onProgress:state=>{if(serial===generation&&progress().isConnected)progress().textContent='Simpan offline: '+state.percent+'%';}});
    if(result.completed){try{await window.ArborDocumentReader?.prepareLessonOffline();}catch{if(serial===generation&&progress().isConnected)progress().textContent='PDF tersimpan. Mesin reader perlu dimuat saat online sebelum pembacaan offline.';return;}}
    if(serial===generation&&progress().isConnected)progress().textContent=result.completed?(hasCatalog?'Tersimpan offline. Buka materi untuk membaca dan memberi stabilo.':'PDF tersimpan. Katalog belum tersimpan; buka reader saat online sebelum meninggalkan kelas.'):'Unduhan dijeda. Klik Simpan offline untuk melanjutkan.';
  }
  async function htmlDownloadTarget(item){
    return window.showSaveFilePicker?window.showSaveFilePicker({suggestedName:item.title.replace(/[\\/:*?"<>|]+/g,'_')+'.html',types:[{description:'HTML interaktif',accept:{'text/html':['.html']}}]}):null;
  }
  async function downloadHtml(item,handle,output=null){
    const report=message=>{status(message);if(output?.isConnected)output.textContent=message;};
    const path=base()+'/materials/'+item.id+'/content',serial=generation,signal=controller.signal,owner=actor();
    const info=await bridge().requestLessonResource(path,{method:'HEAD',signal});
    if(!Number.isSafeInteger(info.totalBytes)||info.totalBytes<1||info.totalBytes>200*1024*1024)throw Error('Ukuran HTML tidak valid.');
    const writable=handle?await handle.createWritable():null,parts=[];
    try{
      for(let start=0;start<info.totalBytes;start+=8*1024*1024){
        if(serial!==generation||actor()!==owner)throw Error('Unduhan dibatalkan.');
        const end=Math.min(info.totalBytes-1,start+8*1024*1024-1),part=await bridge().requestLessonResource(path,{range:'bytes='+start+'-'+end,signal});
        if(serial!==generation||actor()!==owner)throw Error('Unduhan dibatalkan.');
        if(part.bytes.length!==end-start+1)throw Error('Bagian HTML belum lengkap.');
        if(writable)await writable.write(part.bytes);else parts.push(part.bytes);
        if(serial===generation)report('Mengunduh HTML: '+Math.round((end+1)/info.totalBytes*100)+'%');
      }
      if(serial!==generation||actor()!==owner)throw Error('Unduhan dibatalkan.');
      if(writable)await writable.close();else{const url=URL.createObjectURL(new Blob(parts,{type:'text/html'})),anchor=node('a');anchor.href=url;anchor.download=item.title.replace(/[\\/:*?"<>|]+/g,'_')+'.html';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
      report('HTML selesai diunduh.');
    }catch(error){await writable?.abort().catch(()=>{});throw error;}
  }
  function status(message){el('learningLessonStatus').textContent=message;}
  function closeDialog(){
    if(htmlFullscreenOwned){htmlFullscreenOwned=false;if(document.fullscreenElement===document.documentElement)void document.exitFullscreen?.().catch(()=>{});}
    dialogGeneration++;dialogController?.abort();dialogController=null;if(dialog?.open)dialog.close();dialog?.remove();dialog=null;
  }
  let htmlFullscreenOwned=false;
  document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement!==document.documentElement)htmlFullscreenOwned=false;});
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
    el('learningLessonMaterials')?.replaceChildren();el('learningLessonAdd').hidden=true;el('learningLessonCovers').hidden=false;el('learningLessonCovers').disabled=true;catalog=null;
  }
  function leave(){resetContent();}
  async function load(){
    if(!context)return;const serial=generation;
    if(!navigator.onLine){const local=cached();if(local){catalog=local.catalog;acceptedHash=local.acceptedHash;render();return;}status('Belum ada katalog pelajaran tersimpan untuk akun ini.');return;}
    status('Memuat materi…');el('learningLessonRetry').hidden=true;
    try{
      const data=await request('/catalog');if(serial!==generation)return;
      catalog=data;el('learningLessonAdd').hidden=!data.can_manage;el('learningLessonCovers').hidden=false;el('learningLessonCovers').disabled=!data.can_manage;el('learningLessonCovers').title=data.can_manage?'Kelola sampul':'Pengelolaan sampul khusus administrator';
      render();persist();
    }catch(error){if(serial!==generation)return;if([401,403,404].includes(error.status)){try{localStorage.removeItem(cacheKey());}catch{}acceptedHash='';catalog=null;el('learningLessonAdd').hidden=true;}el('learningLessonCovers').hidden=false;el('learningLessonCovers').disabled=true;status(error.message||'Materi belum dapat dimuat. Coba muat ulang.');el('learningLessonRetry').hidden=false;}
  }
  async function open(value){
    resetContent();observedUser=bridge()?.getCurrentUser?.()?.id||'';context={...value};el('learningLessonTitle').textContent=value.name||'Pelajaran';
    el('learningLessonSearch').value='';await load();
    if(catalog&&!acceptedHash)await consent(false);
  }
  async function consent(readOnly=false,after=null){
    if(!context)return false;const serial=generation;
    if(!navigator.onLine){const local=cached();if(local&&!readOnly){acceptedHash=local.acceptedHash;return true;}status('Persetujuan terbaru perlu diperiksa saat online.');return false;}
    try{
      const data=await request('/consent');if(serial!==generation)return false;
      if(data.accepted&&!readOnly){const changed=acceptedHash!==data.document.content_hash;acceptedHash=data.document.content_hash;if(changed)render();persist();return true;}
      if(!data.accepted){acceptedHash='';try{localStorage.removeItem(cacheKey());}catch{}revokeImages();el('learningLessonMaterials').querySelectorAll('img').forEach(img=>img.remove());}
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
          acceptedHash=result.document.content_hash;closeDialog();render();persist();if(after)await after();
        }catch(error){view.message.textContent=error.message;agree.disabled=!check.checked;}
      };
      return false;
    }catch(error){if(serial===generation){if([401,403,404].includes(error.status)){acceptedHash='';try{localStorage.removeItem(cacheKey());}catch{}}status(error.message||'Consent belum dapat diperiksa.');}return false;}
  }
  async function guarded(action){if(await consent(false,action))await action();}
  async function openMaterial(item){
    await guarded(async()=>{
      const serial=generation;
      if(item.kind==='pdf'){
        activeMaterial=true;
        const access=await pdfAccess(item);if(serial!==generation)return;
        await window.ArborDocumentReader.openLessonPdf(item,access.read,{...access,documentScope:{block_id:context.blockId,subject_id:context.subjectId},fileActions:{save:()=>savePdf(item,el('learningDocumentStatus')),edit:catalog?.can_manage?()=>{window.ArborDocumentReader.close();return editMaterial(item);}:null}});
      }else{
        const view=modal(item.title);view.box.classList.add('lesson-html-dialog');if(!document.fullscreenElement&&document.documentElement.requestFullscreen)void document.documentElement.requestFullscreen().then(()=>{if(view.serial===dialogGeneration)htmlFullscreenOwned=true;else if(document.fullscreenElement===document.documentElement)void document.exitFullscreen().catch(()=>{});}).catch(()=>{});const header=node('header',undefined,'lesson-file-header'),menu=node('details',undefined,'lesson-file-menu'),summary=node('summary','⋮'),actions=node('div'),back=node('button','Tutup','button');summary.setAttribute('aria-label','Pilihan file');menu.append(summary,actions);back.type='button';back.onclick=closeDialog;header.append(node('strong',item.title),menu,back);view.box.insertBefore(header,view.body);const save=node('button','Simpan offline','button');save.type='button';save.onclick=async()=>{menu.open=false;save.disabled=true;try{const handle=await htmlDownloadTarget(item);if(serial!==generation||view.serial!==dialogGeneration)throw new DOMException('Unduhan dibatalkan.','AbortError');await downloadHtml(item,handle,view.message);}catch(error){if(error.name!=='AbortError')view.message.textContent=error.message;}finally{save.disabled=false;}};actions.append(save);if(catalog?.can_manage){const edit=node('button','Edit','button');edit.type='button';edit.onclick=()=>{closeDialog();void editMaterial(item);};actions.append(edit);}const spinner=loading(view),timer=setTimeout(()=>{if(view.serial===dialogGeneration)view.message.textContent='Materi masih dimuat. Anda dapat menutup dan mencoba lagi.';},60000);
        view.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
        try{
          const ticket=await request('/materials/'+item.id+'/view-ticket',{method:'POST',body:{}});if(serial!==generation||view.serial!==dialogGeneration)return;
          if(!ticket.view_path.startsWith(base()+'/materials/'+item.id+'/view?'))throw Error('LESSON_VIEW_INVALID');
          const frame=node('iframe');frame.title=item.title;frame.setAttribute('sandbox','allow-scripts allow-modals');frame.referrerPolicy='no-referrer';frame.className='lesson-html-frame';
          frame.onload=()=>{clearTimeout(timer);spinner.hidden=true;view.message.textContent='';};
          frame.onerror=()=>{clearTimeout(timer);spinner.hidden=true;view.message.textContent='HTML belum dapat dibuka. Tutup dan coba lagi.';};
          frame.src=ticket.view_path;view.body.append(frame);view.box.classList.add('lesson-html-dialog');
        }catch(error){clearTimeout(timer);spinner.hidden=true;view.message.textContent=error.message;}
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
      card.dataset.lessonMaterialId=item.id;
      const menu=node('details',undefined,'lesson-card-menu'),toggle=node('summary','⋮'),actions=node('div',undefined,'lesson-card-actions'),progress=node('p',undefined,'lesson-material-progress'),download=node('button',item.kind==='pdf'?'Simpan offline':'Unduh HTML','button');download.type='button';progress.setAttribute('role','status');toggle.setAttribute('aria-label','Pilihan materi '+item.title);menu.append(toggle,actions);
      actions.addEventListener('click',()=>{menu.open=false;});menu.addEventListener('keydown',event=>{if(event.key==='Escape'){menu.open=false;toggle.focus();}});
      download.onclick=async()=>{
        download.disabled=true;
        try{
          const handle=item.kind==='html'?await htmlDownloadTarget(item):null;if(serial!==generation)throw new DOMException('Unduhan dibatalkan.','AbortError');
          await guarded(()=>item.kind==='pdf'?savePdf(item,progress):downloadHtml(item,handle));
        }catch(error){if(error.name!=='AbortError')progress.textContent=error.message;}finally{download.disabled=false;}
      };
      actions.append(download);
      if(catalog.can_manage){const edit=node('button','Edit info','button');edit.type='button';edit.onclick=()=>void guarded(()=>editMaterial(item));actions.append(edit);}
      card.append(button,menu,node('p',item.kind==='pdf'?'Dokumen PDF':'Materi interaktif'),progress);root.append(card);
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
      const sourceRow=field('Tautan PDF Drive',source),fileRow=field('File HTML (maksimal 200 MiB)',file);
      const sync=()=>{sourceRow.hidden=kind.value!=='pdf';fileRow.hidden=kind.value!=='html';source.required=kind.value==='pdf';file.required=kind.value==='html';};kind.onchange=sync;sync();
      const submit=node('button','Simpan materi','button primary');submit.type='submit';
      form.append(field('Judul',title),field('Jenis materi',kind),sourceRow,fileRow,node('p','PDF sampai 100 MiB. Gunakan file yang Anda berwenang terbitkan. HTML tetap interaktif; akses ke sesi akun dan jaringan dari skrip materi dibatasi.'),submit);view.body.append(form);
      let draft=null,draftSignature='';
      form.onsubmit=async event=>{
        event.preventDefault();submit.disabled=true;view.message.textContent='Menyimpan dan memeriksa materi…';
        try{
          if(kind.value==='html'&&(!file.files[0]||file.files[0].size>200*1024*1024))throw Error('Pilih file HTML sampai 200 MiB.');
          const payload={title:title.value,kind:kind.value,...(kind.value==='html'?{file_signature:[file.files[0].name,file.files[0].size,file.files[0].lastModified]}:{source:source.value})},signature=JSON.stringify(payload);
          if(signature!==draftSignature){draftSignature=signature;draft={...payload,id:crypto.randomUUID()};}
          if(view.serial!==dialogGeneration)return;
          let upload;
          if(kind.value==='html'){
            upload=await uploadHtml(file.files[0],view,title.value.trim());
            draft.id=upload.id;
          }
          if(view.serial!==dialogGeneration)return;
          const {file_signature,...publication}=draft;
          await publishMaterial({...publication,...(kind.value==='html'?{upload_id:draft.id}:{})},view,kind.value==='html'?file.files[0].size:null);
          if(upload){uploadSessions.delete(upload.key);try{localStorage.removeItem(upload.key);}catch{}}
          if(view.serial!==dialogGeneration)return;closeDialog();await load();
        }catch(error){if(view.serial!==dialogGeneration)return;view.message.textContent=error.message;submit.disabled=false;await load();}
      };
    });
  }
  function uploadGuard(view,owner,lesson){
    if(view.signal.aborted||view.serial!==dialogGeneration||actor()!==owner||base()!==lesson)throw new DOMException('Unggahan dijeda. Pilih kembali file yang sama untuk melanjutkan.','AbortError');
  }
  const transientUpload=error=>error?.name!=='AbortError'&&([408,429,500,502,503,504].includes(Number(error?.status))||['ACCESS_TIMEOUT','ACCESS_UNREACHABLE','ACCESS_OFFLINE','LESSON_UPLOAD_NETWORK','LESSON_STORAGE_READBACK_FAILED'].includes(error?.code)||error instanceof TypeError);
  async function retryUpload(action,view,owner,lesson){
    for(let attempt=0;attempt<3;attempt++){
      uploadGuard(view,owner,lesson);
      try{return await action();}catch(error){
        uploadGuard(view,owner,lesson);
        if(!transientUpload(error)||attempt===2)throw error;
        view.message.textContent='Koneksi terganggu. Mengulangi tahap yang belum terkonfirmasi…';
        await new Promise(resolve=>{const done=()=>{clearTimeout(timer);view.signal.removeEventListener('abort',done);resolve();},timer=setTimeout(done,750*2**attempt);view.signal.addEventListener('abort',done,{once:true});});
      }
    }
  }
  async function publishMaterial(publication,view,totalBytes=null){
    const owner=actor(),lesson=base();
    for(let attempt=0;attempt<3;attempt++){
      uploadGuard(view,owner,lesson);view.message.textContent='Seluruh bagian diterima. Menerbitkan dan memeriksa materi…';
      try{
        const result=await request('/materials',{method:'POST',body:{...publication,expected_revision:catalog.revision},signal:view.signal});
        uploadGuard(view,owner,lesson);
        const latest=await retryUpload(()=>request('/catalog',{signal:view.signal}),view,owner,lesson);
        uploadGuard(view,owner,lesson);
        const saved=latest.materials.find(item=>item.id===result.material?.id);
        if(!saved||saved.title!==publication.title.trim()||saved.kind!==publication.kind||totalBytes!==null&&saved.total_bytes!==totalBytes)throw Object.assign(Error('Materi belum terkonfirmasi pada katalog. Pilih Simpan materi untuk memeriksa kembali.'),{code:'LESSON_STORAGE_READBACK_FAILED',status:503});
        catalog=latest;return saved;
      }catch(error){
        uploadGuard(view,owner,lesson);
        if(!transientUpload(error)&&!['LESSON_REVISION_CONFLICT','LESSON_READBACK_CHANGED'].includes(error.code))throw error;
        const latest=await retryUpload(()=>request('/catalog',{signal:view.signal}),view,owner,lesson);
        uploadGuard(view,owner,lesson);catalog=latest;
        const saved=latest.materials.find(item=>item.id===publication.id);
        if(saved&&saved.title===publication.title.trim()&&saved.kind===publication.kind&&(totalBytes===null||saved.total_bytes===totalBytes))return saved;
        if(saved)throw Object.assign(Error('ID materi sudah digunakan untuk isi yang berbeda.'),{code:'IDEMPOTENCY_CONFLICT'});
        if(attempt===2)throw Error('Penerbitan belum terkonfirmasi. Bagian unggahan disimpan sementara; pilih file dan judul yang sama untuk melanjutkan.');
      }
    }
  }
  async function uploadHtml(file,view,title){
    const owner=actor(),lesson=base();
    const digest=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const checksums=[];
    for(let offset=0;offset<file.size;offset+=8*1024*1024){
      uploadGuard(view,owner,lesson);
      checksums.push(await digest(await file.slice(offset,Math.min(file.size,offset+8*1024*1024)).arrayBuffer()));
      if(view.serial===dialogGeneration)view.message.textContent='Memeriksa HTML: '+Math.round(Math.min(file.size,offset+8*1024*1024)/file.size*100)+'%';
    }
    const fingerprint=await digest(new TextEncoder().encode(JSON.stringify({size:file.size,checksums}))),identity=await digest(new TextEncoder().encode(JSON.stringify({fingerprint,title}))),key='arbor.lesson.upload.v058.'+owner+'.'+lesson+'.'+identity;
    uploadGuard(view,owner,lesson);
    for(const [key,value] of uploadSessions)if(value.expires<=Date.now())uploadSessions.delete(key);
    let saved=uploadSessions.get(key);if(!saved)try{saved=JSON.parse(localStorage.getItem(key)||'null');}catch{}
    let id=saved?.expires>Date.now()&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(saved.id)?saved.id:crypto.randomUUID();
    let path=lesson+'/materials/'+id+'/upload';
    const start=()=>retryUpload(()=>bridge().requestLesson(path,{method:'POST',body:{action:'start',total_bytes:file.size,fingerprint},signal:view.signal}),view,owner,lesson);
    let started;
    try{started=await start();}catch(error){if(error.code!=='LESSON_UPLOAD_EXPIRED')throw error;id=crypto.randomUUID();path=lesson+'/materials/'+id+'/upload';started=await start();}
    uploadGuard(view,owner,lesson);
    const session={id,expires:Math.min(Number(started.expires_at)||Date.now()+5*3600000,Date.now()+5*3600000)};uploadSessions.set(key,session);try{localStorage.setItem(key,JSON.stringify(session));}catch{}
    if(started.part_size!==8*1024*1024||!Array.isArray(started.uploaded_parts))throw Error('Ukuran bagian unggahan tidak sesuai.');
    for(let index=0,offset=0;offset<file.size;index++,offset+=started.part_size){
      uploadGuard(view,owner,lesson);
      if(!started.uploaded_parts.includes(index)){
        const chunk=file.slice(offset,Math.min(file.size,offset+started.part_size)),checksum=checksums[index];
        await retryUpload(()=>bridge().requestLessonUpload(path+'?part='+index,{body:chunk,digest:checksum,signal:view.signal}),view,owner,lesson);
      }
      if(view.serial===dialogGeneration)view.message.textContent='Mengunggah HTML: '+Math.round(Math.min(file.size,offset+started.part_size)/file.size*100)+'%';
    }
    const confirmed=await start();uploadGuard(view,owner,lesson);
    if(confirmed.uploaded_parts.length!==checksums.length||checksums.some((_,index)=>!confirmed.uploaded_parts.includes(index)))throw Error('Ada bagian HTML yang belum terkonfirmasi. Pilih Simpan materi untuk melanjutkan.');
    return {id,key};
  }
  const field=(label,input)=>{const row=node('label',label,'lesson-form-field');row.append(input);return row;};
  const toBase64=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
  async function editMaterial(item){
    if(!catalog?.can_manage||!navigator.onLine)return;
    const view=modal('Edit info materi'),form=node('form'),inputs={};
    for(const [key,label,max] of [['title','Judul',160],['subtitle','Subjudul',240],['author_text','Penulis',320],['edition','Edisi',160],['description','Deskripsi',5000],['labels','Label (pisahkan dengan koma)',2400]]){
      const input=node(key==='description'?'textarea':'input');input.name=key;input.maxLength=max;input.required=key==='title';input.value=key==='labels'?(item.labels||[]).join(', '):item[key]||'';inputs[key]=input;form.append(field(label,input));
    }
    const original=node('input');original.readOnly=true;original.type='url';original.setAttribute('aria-label','Tautan sumber asli');
    if(item.kind==='pdf'){
      form.append(field('Tautan sumber asli (khusus admin)',original));
      void request('/materials/'+item.id+'/metadata').then(data=>{if(view.serial===dialogGeneration)original.value=data.private_source_url||'';}).catch(()=>{if(view.serial===dialogGeneration)view.message.textContent='Tautan sumber belum dapat dimuat.';});
    }
    const manual=node('input');manual.type='file';manual.accept='image/png,image/jpeg,image/webp';const remove=node('input');remove.type='checkbox';remove.name='remove_cover';
    form.append(field('Ganti sampul (JPG, PNG, WEBP, maksimal 2 MiB)',manual),field('Hapus sampul saat ini',remove));
    view.body.append(form);
    const picker=item.kind==='pdf'?window.ArborLibraryCoverPicker?.attach(form,()=>({bookId:item.id,source:item.source_revision}),async()=>({id:item.id,info:(_id,{signal}={})=>resource(item,'content',{method:'HEAD',signal}),range:(_id,{start,end,signal})=>resource(item,'content',{range:'bytes='+start+'-'+end,signal}),release:async()=>{}})):null;
    if(picker)view.signal.addEventListener('abort',()=>picker.destroy(),{once:true});
    const submit=node('button','Simpan perubahan','button primary');submit.type='submit';form.append(submit);
    form.onsubmit=async event=>{
      event.preventDefault();submit.disabled=true;
      try{
        const generated=picker?.getCover(),image=generated||manual.files[0];
        if(image&&image.size>2*1024*1024)throw Error('Sampul maksimal 2 MiB.');
        const fields=Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,key==='labels'?input.value.split(',').map(x=>x.trim()).filter(Boolean):input.value]));
        const cover=image?{source:generated?(picker.getPage()===1?'pdf_page_1':'pdf_page'):'manual_upload',page:generated?picker.getPage():null,content_type:image.type,base64:await toBase64(image)}:null;
        if(view.serial!==dialogGeneration)return;
        const saved=await request('/materials/'+item.id+'/metadata',{method:'POST',body:{expected_revision:catalog.revision,fields,...(cover?{cover}:{}),remove_cover:remove.checked}});
        if(view.serial!==dialogGeneration)return;
        if(saved.material.cover_status==='COVER_READY'){const blob=await resource(item,'cover',{as:'blob',signal:view.signal}),bitmap=await createImageBitmap(blob);bitmap.close();}
        if(view.serial!==dialogGeneration)return;closeDialog();await load();
      }catch(error){if(view.serial===dialogGeneration){view.message.textContent=error.message;submit.disabled=false;await load();}}
    };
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
  window.ArborLessons=Object.freeze({open,leave,restore:()=>context?open(context):Promise.resolve(),version:'learning-lessons-054'});
})();
