(() => {
  'use strict';
  const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  async function open({reload}={}){
    const bridge=window.ACMS_APP_BRIDGE,owner=bridge?.getCurrentUser?.()?.id;if(!owner)return;
    const dialog=node('dialog');dialog.className='ns-sync-dialog';dialog.append(node('h3','Kategori Encephalon'));
    const list=node('select'),name=node('input'),description=node('textarea'),active=node('input'),status=node('p'),form=node('form');active.type='checkbox';active.checked=true;name.maxLength=80;name.required=true;description.maxLength=500;status.setAttribute('role','status');
    for(const [label,input] of [['Kategori',list],['Nama kategori',name],['Deskripsi',description],['Aktif',active]]){const field=node('label',label);field.append(input);form.append(field);}
    const save=node('button','Simpan'),remove=node('button','Hapus kategori'),close=node('button','Tutup');save.type='submit';remove.type=close.type='button';for(const b of [save,remove,close])b.className='ns-button';form.append(save,remove,close);dialog.append(form,status);
    let rows=[],selected=null,busy=false;
    const currentAccount=()=>owner===bridge.getCurrentUser()?.id&&dialog.isConnected;
    async function request(body){
      if(!currentAccount())throw Error('Sesi akun berubah.');
      const response=await bridge.requestAIMaintainer('/api/maintainer-library-labels',{...(body?{method:'POST',body}:{}),expectedUserId:owner});
      if(!currentAccount())throw Error('Sesi akun berubah.');const data=await response.json();if(!response.ok||!data.ok)throw Error(data.error?.message||'Kategori belum dapat diproses.');return data;
    }
    function choose(){selected=rows.find(r=>r.id===list.value)||null;name.value=selected?.name||'';description.value=selected?.description||'';active.checked=selected?.active!==false;remove.disabled=!selected||busy;}
    async function load(){const data=await request();rows=data.labels;list.replaceChildren(new Option('Tambah kategori',''),...rows.map(row=>new Option(row.name+(row.active?'':' (nonaktif)'),row.id)));choose();}
    async function change(action){
      if(busy||!currentAccount())return;
      if(action==='delete'&&(!selected||!confirm(`Hapus kategori “${selected.name}”? Kategori disembunyikan; buku tetap tersedia dan kategori dapat diaktifkan kembali.`)))return;
      busy=true;save.disabled=remove.disabled=true;status.textContent='Menyimpan…';
      try{await request({action:action==='delete'?'delete':selected?'update':'create',...(selected?{label_id:selected.id,expected_updated_at:selected.updated_at}:{}),changes:action==='delete'?{}:{name:name.value,description:description.value,active:active.checked}});await load();await reload?.();if(currentAccount())status.textContent='Kategori tersimpan.';}
      catch(error){if(currentAccount())status.textContent=error.message;}finally{busy=false;save.disabled=false;remove.disabled=!selected;}
    }
    form.addEventListener('submit',event=>{event.preventDefault();void change('save');});list.addEventListener('change',choose);remove.addEventListener('click',()=>void change('delete'));close.addEventListener('click',()=>dialog.close());
    const reset=()=>dialog.close();window.addEventListener('acms:session-change',reset);dialog.addEventListener('close',()=>{window.removeEventListener('acms:session-change',reset);dialog.remove();});document.body.append(dialog);dialog.showModal();try{await load();name.focus();}catch(error){status.textContent=error.message;}
  }
  window.ArborLibraryCategories=Object.freeze({open});
})();
