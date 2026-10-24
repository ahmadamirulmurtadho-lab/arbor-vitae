(() => {
  'use strict';
  let state=null,generation=0,loading=null;
  const names={gemini:'Gemini',grok:'Grok',mistral:'Mistral',cloudflare_workers_ai:'Cloudflare Workers AI',nvidia:'NVIDIA'};
  function providerLabel(button,id,label,active,unavailable=false){
    const icon=document.createElement('img');icon.src='/assets/ai-icons/'+({cloudflare_workers_ai:'cloudflare.svg',mistral:'mistral.png'}[id]||id+'.svg');icon.alt='';icon.width=icon.height=20;icon.className='companion-provider-icon';
    const text=document.createElement('span');text.textContent=label;button.append(icon,text);
    if(unavailable){const hint=document.createElement('small');hint.textContent='Belum tersedia';hint.className='companion-provider-availability';button.append(hint);}
    if(active){const check=document.createElement('span');check.textContent='✓';check.setAttribute('aria-hidden','true');check.className='companion-provider-check';button.append(check);}
  }
  const owner=()=>window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
  async function api(body){
    const uid=owner(),epoch=generation;
    if(!uid)throw Error('Masuk ke akun untuk memilih AI.');
    const response=await window.ACMS_APP_BRIDGE.requestCompanionProvider(body?{method:'POST',body}:{});
    if(uid!==owner()||epoch!==generation)throw Error('Sesi akun berubah.');
    const result=await response.json();if(!response.ok||!result.ok)throw Error(result.error?.message||'Pengaturan AI belum tersedia.');return result;
  }
  function refresh(){
    if(loading)return loading;
    const epoch=generation;
    loading=api().then(result=>{if(epoch===generation){state=result;renderAll();}}).catch(error=>{if(epoch===generation)document.querySelectorAll('[data-provider-status]').forEach(n=>n.textContent=error.message);}).finally(()=>{if(epoch===generation)loading=null;});return loading;
  }
  function renderAll(){document.querySelectorAll('[data-media-plus-menu]').forEach(render);}
  function render(menu){
    menu.querySelector('[data-provider-choices]')?.remove();
    const root=document.createElement('section');root.dataset.providerChoices='';root.className='companion-provider-choices';
    const heading=document.createElement('strong');heading.textContent='Pilih AI';root.append(heading);
    const persona=menu.dataset.mediaPlusMenu,selected=state?.selections?.[persona];
    for(const [id,label] of Object.entries(names)){
      const provider=state?.providers?.find(p=>p.id===id),button=document.createElement('button');button.type='button';
      const enabled=Boolean(provider?.selectable_now&&state.policy?.[persona]?.allowed_providers?.includes(id));
      const active=selected?.scope==='shared'?selected.provider===id:!selected&&state?.policy?.[persona]?.default_provider===id;
      providerLabel(button,id,label,active,Boolean(state&&!enabled));button.disabled=!enabled;button.setAttribute('aria-pressed',String(active));
      button.addEventListener('click',()=>void select(persona,{scope:'shared',provider:id},root));root.append(button);
    }
    if(state?.demo){const note=document.createElement('p');note.textContent='API pribadi tersedia setelah mendaftar.';root.append(note);menu.append(root);return;}
    const privateTitle=document.createElement('strong');privateTitle.textContent='API Pribadi (BYOK)';root.append(privateTitle);
    for(const id of ['gemini','nvidia']){
      const row=document.createElement('div'),choose=document.createElement('button'),manage=document.createElement('button');choose.type=manage.type='button';
      providerLabel(choose,id,names[id]+' pribadi',selected?.scope==='private'&&selected.provider===id);choose.disabled=!state?.private_providers?.find(p=>p.id===id)?.configured;choose.setAttribute('aria-pressed',String(selected?.scope==='private'&&selected.provider===id));
      manage.textContent='Atur key';manage.setAttribute('aria-label',`Atur API key ${names[id]} pribadi`);
      choose.addEventListener('click',()=>void select(persona,{scope:'private',provider:id},root));manage.addEventListener('click',()=>openKey(persona,id));row.append(choose,manage);root.append(row);
    }
    const status=document.createElement('p');status.dataset.providerStatus='';status.setAttribute('role','status');root.append(status);menu.append(root);if(!state)void refresh();
  }
  async function select(persona,selection,root){
    const status=root.querySelector('[data-provider-status]');status.textContent='Mengaktifkan AI…';
    try{await api({action:'select',persona,selection});await refresh();window.dispatchEvent(new CustomEvent('arbor:provider-change',{detail:{persona,selection}}));}catch(error){status.textContent=error.message;}
  }
  function openKey(persona,provider){
    const uid=owner(),epoch=generation,dialog=document.createElement('dialog');dialog.className='ns-sync-dialog';
    const heading=document.createElement('h3');heading.textContent=`API ${names[provider]} pribadi`;
    const help=document.createElement('p');help.textContent='Key digunakan hanya oleh akun Anda. Kuota dan tagihan mengikuti akun penyedia API Anda.';
    const label=document.createElement('label');label.textContent='API key';const input=document.createElement('input');input.type='password';input.autocomplete='off';input.maxLength=12000;label.append(input);
    const status=document.createElement('p');status.setAttribute('role','status');dialog.append(heading,help,label,status);
    for(const [action,title] of [['test','Uji koneksi'],['save','Simpan'],['delete','Hapus key'],['close','Tutup']]){
      const button=document.createElement('button');button.type='button';button.className='ns-button';button.textContent=title;
      button.addEventListener('click',async()=>{
        if(action==='close'){dialog.close();return;}if(uid!==owner()||epoch!==generation){dialog.close();return;}
        if(action==='delete'&&!confirm(`Hapus key ${names[provider]} pribadi?`))return;
        const buttons=dialog.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);status.textContent='Memproses…';
        try{await api({action,persona,provider,...(action==='delete'?{}:{api_key:input.value})});status.textContent=action==='test'?'Koneksi berhasil.':action==='save'?'Key tersimpan. Anda dapat memilih AI pribadi.':'Key dihapus.';if(action!=='test')input.value='';await refresh();}
        catch(error){status.textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}
      });dialog.append(button);
    }
    dialog.addEventListener('close',()=>{input.value='';dialog.remove();});
    const clear=()=>dialog.close();window.addEventListener('acms:session-change',clear,{once:true});dialog.addEventListener('close',()=>window.removeEventListener('acms:session-change',clear));document.body.append(dialog);dialog.showModal();input.focus();
  }
  window.ArborProviderChoice=Object.freeze({render,refresh});
  window.addEventListener('acms:session-change',()=>{generation++;state=null;loading=null;renderAll();});
})();
