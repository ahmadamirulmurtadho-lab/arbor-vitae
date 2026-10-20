(() => {
  'use strict';
  const VERSION='learning-general-consent-v1.0.0';
  const PREFIX='arbor.learning.general-consent.v1.';
  let generation=0,acceptedUser='',observedUser='',pending=null,dialog=null,finish=null,trigger=null;
  const user=()=>window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
  const request=(options)=>window.ACMS_APP_BRIDGE.requestLearningConsent('/api/learning/general-consent',options);
  const node=(tag,text,className)=>{const value=document.createElement(tag);if(text!==undefined)value.textContent=text;if(className)value.className=className;return value;};
  function cache(data,actor){try{localStorage.setItem(PREFIX+actor,JSON.stringify(data));}catch{}}
  function cached(actor){try{const data=JSON.parse(localStorage.getItem(PREFIX+actor)||'null');return data?.accepted&&data.document?.version===data.acceptance?.version&&data.acceptance?.content_hash===data.document.content_hash?data:null;}catch{return null;}}
  function close(value=false){
    if(dialog?.open)dialog.close();
    const resolve=finish;finish=null;if(resolve)resolve(value);
    if(trigger?.isConnected)trigger.focus({preventScroll:true});
  }
  function mount(){
    if(dialog)return;
    dialog=node('dialog',undefined,'learning-consent-dialog');dialog.id='learningConsentDialog';dialog.setAttribute('aria-labelledby','learningConsentTitle');
    dialog.addEventListener('cancel',event=>{event.preventDefault();close(false);});document.body.append(dialog);
    dialog.addEventListener('keydown',event=>{
      if(event.key!=='Tab')return;
      const controls=[...dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled)')].filter(item=>item.getClientRects().length);
      const first=controls[0],last=controls.at(-1);if(!first)return;
      if(event.shiftKey&&(document.activeElement===first||document.activeElement.tabIndex===-1)){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    });
  }
  function renderText(documentData){
    const article=node('article',undefined,'learning-consent-text');
    for(const block of documentData.text.split(/\n\s*\n/)){
      if(block.startsWith('### '))article.append(node('h3',block.slice(4)));
      else article.append(node('p',block));
    }
    return article;
  }
  function show(data,{readOnly=false,entry='encephalon',actor=user(),serial=generation}={}){
    mount();trigger=document.activeElement;
    const heading=node('h2',data.document.title);heading.id='learningConsentTitle';heading.tabIndex=-1;
    const meta=node('p',`Arbor Vitae · ${data.document.version} · ${data.document.updated_at?new Date(data.document.updated_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB':data.document.date}`,'learning-consent-meta');
    const shared=node('p','Satu persetujuan umum berlaku bersama untuk Encephalon dan Thalamus, bukan per dokumen atau situs.');
    const status=node('p',data.accepted?`Persetujuan tersimpan: ${new Date(data.acceptance.accepted_at).toLocaleString('id-ID')}`:'','learning-consent-status');status.id='learningConsentStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const actions=node('div',undefined,'learning-consent-actions'),report=node('a','Laporkan hak cipta');report.href='/copyright-report.html';report.target='_blank';report.rel='noopener noreferrer';report.referrerPolicy='no-referrer';
    const back=node('button',readOnly?'Tutup':'Tidak Setuju','button');back.type='button';back.id='learningConsentDecline';back.addEventListener('click',()=>close(false));
    dialog.replaceChildren(heading,meta,shared,renderText(data.document));
    const checks=[];
    const agree=node('button','Saya Setuju dan Lanjutkan','button primary');agree.type='button';agree.id='learningConsentAgree';agree.disabled=true;
    if(!readOnly){
      const fieldset=node('fieldset');fieldset.append(node('legend','Pernyataan persetujuan'));
      for(const affirmation of data.document.affirmations){
        const label=node('label',undefined,'learning-consent-check'),input=node('input');input.type='checkbox';input.name=affirmation.id;input.checked=false;checks.push(input);
        label.append(input,node('span',affirmation.label));fieldset.append(label);
        input.addEventListener('change',()=>{agree.disabled=!checks.every(check=>check.checked);});
      }
      dialog.append(fieldset);
    }
    actions.append(report,back);if(!readOnly)actions.append(agree);dialog.append(status,actions);
    agree.addEventListener('click',async()=>{
      if(agree.disabled||actor!==user()||serial!==generation)return;
      agree.disabled=true;checks.forEach(check=>{check.disabled=true;});agree.textContent='Menyimpan persetujuan…';
      try{
        const result=await request({method:'POST',body:{version:data.document.version,content_hash:data.document.content_hash,entry_point:entry,affirmations:Object.fromEntries(checks.map(check=>[check.name,check.checked]))}});
        if(actor!==user()||serial!==generation)return;
        if(!result.accepted)throw Error('Not saved');
        acceptedUser=actor;cache(result,actor);close(true);
      }catch(error){
        if(actor!==user()||serial!==generation)return;
        if(error?.code==='CONSENT_VERSION_CHANGED'){
          try{const latest=await request();if(actor===user()&&serial===generation){show(latest,{entry,actor,serial});document.getElementById('learningConsentStatus').textContent='Ketentuan telah diperbarui. Silakan baca versi terbaru dan berikan persetujuan kembali.';}return;}catch{}
        }
        status.textContent='Persetujuan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.';
        checks.forEach(check=>{check.disabled=false;});agree.disabled=!checks.every(check=>check.checked);agree.textContent='Saya Setuju dan Lanjutkan';
      }
    });
    if(!dialog.open)dialog.showModal();heading.focus();
  }
  async function ensure(entry){
    const actor=user();if(!actor)return false;
    if(observedUser!==actor){cancel();observedUser=actor;}
    if(pending)return pending;
    const serial=generation;
    const operation=(async()=>{
      try{
        const data=navigator.onLine===false?cached(actor):await request();
        if(actor!==user()||serial!==generation)return false;
        if(!data)throw Error('Consent unavailable');
        if(data.accepted){acceptedUser=actor;cache(data,actor);return true;}
        return await new Promise(resolve=>{finish=resolve;show(data,{entry,actor,serial});});
      }catch{
        if(actor===user()&&serial===generation)window.ACMS_APP_BRIDGE?.showToast?.('Persetujuan belum dapat diperiksa. Periksa koneksi, lalu buka modul kembali.','warning',6000);
        return false;
      }
    })();
    pending=operation;try{return await operation;}finally{if(pending===operation)pending=null;}
  }
  function cancel(){generation++;acceptedUser='';close(false);pending=null;}
  async function read(){
    const actor=user(),serial=generation;if(pending)return;
    try{const data=navigator.onLine===false?cached(actor):await request();if(data&&actor===user()&&serial===generation)show(data,{readOnly:true,actor,serial});}
    catch{window.ACMS_APP_BRIDGE?.showToast?.('Ketentuan belum dapat dimuat. Periksa koneksi dan coba lagi.','warning',5000);}
  }
  async function reports(){
    if(pending)return;
    const actor=user(),serial=generation;mount();trigger=document.activeElement;
    const heading=node('h2','Laporan hak cipta');heading.id='learningConsentTitle';heading.tabIndex=-1;
    const status=node('p','Memuat laporan…');status.setAttribute('role','status');
    const list=node('div'),more=node('button','Muat laporan berikutnya','button'),back=node('button','Tutup','button');more.type=back.type='button';more.hidden=true;back.onclick=()=>close(false);
    dialog.replaceChildren(heading,status,list,more,back);dialog.showModal();heading.focus();
    let cursor='',busy=false;
    const load=async()=>{if(busy)return;busy=true;more.disabled=true;try{
      const data=await window.ACMS_APP_BRIDGE.requestLearningConsent('/api/learning/copyright-reports'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
      if(actor!==user()||serial!==generation||!dialog.open)return;
      for(const report of data.reports){const article=node('article',undefined,'learning-copyright-record');for(const key of ['reference','submitted_at','name','contact','authority','document','request'])article.append(node('p',`${key}: ${report[key]}`));list.append(article);}
      status.textContent=list.childElementCount?'Tinjau kewenangan pelapor dan dokumen; gunakan kontrol unpublish/hapus katalog yang sudah tersedia untuk menghentikan distribusi.':'Belum ada laporan.';
      cursor=data.cursor||'';more.hidden=!cursor;
    }catch{status.textContent='Laporan belum dapat dimuat. Tutup dan coba lagi.';}finally{busy=false;more.disabled=false;}};
    more.onclick=load;void load();
  }
  function updateAdmin(canManage){
    let button=document.getElementById('learningCopyrightReports');
    if(!button&&canManage){button=node('button','Laporan hak cipta','button');button.type='button';button.id='learningCopyrightReports';button.onclick=reports;document.getElementById('learningEncephalonPanel')?.append(button);}
    if(button)button.hidden=!canManage;
  }
  window.ArborLearningConsent=Object.freeze({ensure,read,invalidate:()=>{try{localStorage.removeItem(PREFIX+user());}catch{}cancel();},cancelPending:()=>{if(pending)cancel();},hasAccepted:()=>Boolean(user()&&acceptedUser===user()),updateAdmin});
  window.addEventListener('acms:session-change',event=>{const actor=event.detail?.authenticated===false?'':user();if(actor!==observedUser){observedUser=actor;cancel();updateAdmin(false);}});
  window.addEventListener('popstate',()=>{if(dialog?.open)cancel();},{capture:true});
  document.addEventListener('click',event=>{if(event.target.closest('[data-learning-consent-read]')){event.preventDefault();void read();}});
  void fetch('/assets/learning-consent-v1.json?v=044',{credentials:'same-origin',cache:'force-cache'}).then(response=>response.ok?response.json():null).then(data=>{if(data)document.querySelectorAll('[data-learning-payment-terms]').forEach(item=>{item.textContent=data.payment;});}).catch(()=>{});
})();
