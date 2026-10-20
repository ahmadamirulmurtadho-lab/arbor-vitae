(()=>{
  'use strict';
  const el=id=>document.getElementById(id),bridge=()=>window.ACMS_APP_BRIDGE;
  const request=options=>bridge().requestLearningConsent('/api/learning/library/presentation',options);
  let value=null,canManage=false,serial=0,actor='',editor=null,saveTail=Promise.resolve();
  const fields={title:'learningEncephalonTitle',description:'learningEncephalonDescription'};
  function setupDescription(){
    const item=el(fields.description),button=el('learningEncephalonDescriptionToggle');
    if(!item||!button)return;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let expanded=false,motion=null,width=0,lineHeight=0,frame=0;
    const stop=()=>{motion?.cancel();motion=null;item.classList.remove('description-animating');};
    function refresh(){
      stop();
      item.classList.toggle('description-expanded',expanded);
      const lines=2*parseFloat(getComputedStyle(item).lineHeight);
      if(!item.getBoundingClientRect().width)return;
      button.hidden=item.scrollHeight<=lines+1;
      button.setAttribute('aria-expanded',String(expanded));
      button.textContent=expanded?'Tampilkan lebih sedikit':'Baca selengkapnya';
    }
    function toggle(next,animate=true){
      const from=item.getBoundingClientRect().height;
      stop();expanded=next;
      item.classList.add('description-expanded');
      const full=item.getBoundingClientRect().height;
      const to=expanded?full:Math.min(full,2*parseFloat(getComputedStyle(item).lineHeight));
      button.setAttribute('aria-expanded',String(expanded));
      button.textContent=expanded?'Tampilkan lebih sedikit':'Baca selengkapnya';
      if(reduced.matches||!animate||!item.animate||Math.abs(from-to)<1){refresh();return;}
      item.classList.add('description-animating');
      const current=motion=item.animate([{height:from+'px'},{height:to+'px'}],{duration:220,easing:'ease-in-out'});
      current.finished.then(()=>{if(motion===current)refresh();}).catch(()=>{});
    }
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh);};
    button.addEventListener('click',()=>toggle(!expanded));
    item.addEventListener('focus',()=>{if(item.isContentEditable)toggle(true,false);});
    new MutationObserver(schedule).observe(item,{childList:true,subtree:true,characterData:true});
    new ResizeObserver(entries=>{
      const next=entries[0].contentRect.width,nextLineHeight=parseFloat(getComputedStyle(item).lineHeight);
      if(next!==width||nextLineHeight!==lineHeight){width=next;lineHeight=nextLineHeight;schedule();}
    }).observe(item);
    reduced.addEventListener('change',refresh);
    document.fonts?.ready.then(schedule);
    refresh();
  }
  function message(text){el('learningEncephalonPresentationStatus').textContent=text;}
  function permissions(){
    for(const [key,id] of Object.entries(fields)){
      const item=el(id);if(!item)continue;item.contentEditable=canManage?'plaintext-only':'false';
      if(canManage){item.setAttribute('role','textbox');item.setAttribute('aria-label',key==='title'?'Edit judul perpustakaan':'Edit deskripsi perpustakaan');item.tabIndex=0;item.title='Klik untuk mengedit. Enter menyimpan, Escape membatalkan.';}
      else{item.removeAttribute('role');item.removeAttribute('aria-label');item.tabIndex=-1;item.removeAttribute('title');}
    }
    const consent=el('learningEncephalonConsentButton');if(consent)consent.title=canManage?'Edit label dan isi informed consent':'Baca informed consent';
  }
  function apply(data){
    value=data.presentation;canManage=data.can_manage===true;
    for(const [key,id] of Object.entries(fields))if(document.activeElement!==el(id))el(id).textContent=value[key];
    document.querySelectorAll('[data-learning-consent-read]').forEach(button=>{button.textContent=value.consent_label;});permissions();
  }
  async function load(){
    const current=++serial,user=bridge()?.getCurrentUser?.()?.id||'';if(!user)return;
    actor=user;
    try{const data=await request();if(current===serial&&user===bridge()?.getCurrentUser?.()?.id)apply(data);}
    catch{if(current===serial){canManage=false;permissions();message('Teks bersama belum dapat dimuat. Muat ulang ketika koneksi tersedia.');}}
  }
  function save(fields){
    const current=serial,user=actor;
    const operation=saveTail.then(async()=>{
      if(current!==serial||user!==actor)throw Error('Data berubah. Periksa teks terbaru sebelum menyimpan.');
      if(!canManage||!value)throw Error('Izin administrator diperlukan.');
      try{
        const data=await request({method:'POST',body:{expected_revision:value.revision,fields}});
        if(current!==serial||user!==bridge()?.getCurrentUser?.()?.id)throw Error('Sesi berubah.');
        apply(data);return data;
      }catch(error){if(error.status===409&&current===serial)serial++;throw error;}
    });
    saveTail=operation.catch(()=>{});return operation;
  }
  async function saveInline(key,item){
    if(!canManage||!value||item.dataset.saving)return;
    const next=item.textContent.trim(),previous=value[key];if(next===previous)return;
    item.dataset.saving='true';item.contentEditable='false';message('Menyimpan perubahan untuk semua pengguna…');
    try{await save({[key]:next});item.textContent=value[key];message('Perubahan tersimpan untuk semua pengguna.');}
    catch(error){item.textContent=previous;await load();message((error.message||'Perubahan belum tersimpan.')+' Draf Anda: '+next);}
    finally{delete item.dataset.saving;permissions();}
  }
  function editConsent(event){
    if(!canManage||!value)return;event.preventDefault();event.stopPropagation();
    editor?.close();editor?.remove();const current=serial,user=actor;
    const node=(tag,text)=>{const item=document.createElement(tag);if(text!==undefined)item.textContent=text;return item;};
    const dialog=node('dialog');dialog.className='learning-consent-dialog';dialog.setAttribute('aria-label','Edit informed consent');editor=dialog;
    const heading=node('h2','Edit informed consent'),form=node('form'),status=node('p');status.setAttribute('role','status');
    const inputs={};
    for(const [key,label,content,max] of [['consent_label','Label tombol',value.consent_label,80],['consent_title','Judul consent',value.document.title,240],['consent_text','Isi consent',value.document.text,24000]]){
      const row=node('label',label),input=node(key==='consent_text'?'textarea':'input');input.value=content;input.name=key;input.maxLength=max;input.required=true;if(key==='consent_text')input.rows=16;row.append(input);form.append(row);inputs[key]=input;
    }
    form.append(node('p','Perubahan consent mencatat versi, tanggal, dan administrator pengubah. Semua pengguna perlu menyetujui versi baru saat membuka modul atau buku.'));
    const submit=node('button','Simpan versi baru');submit.type='submit';submit.className='button primary';const cancel=node('button','Batal');cancel.type='button';cancel.className='button';cancel.onclick=()=>dialog.close();
    const read=node('button','Baca consent');read.type='button';read.className='button';read.onclick=()=>{dialog.close();void window.ArborLearningConsent?.read();};form.append(submit,cancel,read,status);dialog.append(heading,form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();inputs.consent_text.focus();
    form.onsubmit=async event=>{
      event.preventDefault();submit.disabled=true;status.textContent='Menyimpan versi…';
      try{
        const data=await save(Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.value])));
        if(current!==serial||user!==actor)return;dialog.close();
        if(!data.presentation.unchanged){window.ArborLearningConsent?.invalidate();await window.ArborLearningConsent?.ensure('encephalon');}
      }catch(error){status.textContent=error.message||'Consent belum tersimpan.';submit.disabled=false;}
    };
  }
  for(const [key,id] of Object.entries(fields)){
    const item=el(id);if(!item)continue;
    item.addEventListener('keydown',event=>{if(!canManage)return;if(event.key==='Escape'){event.preventDefault();item.textContent=value[key];item.blur();}else if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();item.blur();}});
    item.addEventListener('blur',()=>void saveInline(key,item));
    item.addEventListener('paste',event=>{if(!canManage)return;event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));});
  }
  el('learningEncephalonConsentButton')?.addEventListener('click',editConsent);
  setupDescription();
  window.addEventListener('acms:session-change',()=>{const user=bridge()?.getCurrentUser?.()?.id||'';if(user!==actor){serial++;actor=user;canManage=false;permissions();editor?.close();}});
  window.ArborLibraryPresentation=Object.freeze({load,version:'library-presentation-053'});
})();
