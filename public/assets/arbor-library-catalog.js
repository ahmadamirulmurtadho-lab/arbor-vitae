(()=>{
'use strict';
const VERSION='arbor-library-catalog-053';
const el=id=>document.getElementById(id);
const labels=book=>Array.isArray(book.labels)?book.labels:[];
const fold=value=>String(value||'').toLocaleLowerCase('id');
let options={},userId='',selected=new Set(),category='',offlineOnly=false,sort='az',editing=null,deleting=null;
let offlineStates=new Map(),coverCache=new Map(),coverObserver=null,renderSerial=0,returnState=null,missingCoverEvents=new Set();
let favorites=new Set(),favoritePending=new Set(),favoriteGeneration=0,favoriteLoading=false,favoritesLoadedActor='';

function selectBooks(books,{query='',category='',selected=[],offlineOnly=false,sort='az',offlineStates=new Map(),favorites=new Set()}={}){
  const normalized=fold(query).trim();
  const rank=book=>window.ArborSearch?.match(query,{title:book.title,categories:labels(book).map(l=>l.name),description:[book.subtitle,book.author_text,book.description,book.edition,book.publisher].join(' ')})?.score||0;
  const result=books.filter(book=>{
    const names=labels(book).map(label=>label.name);
    return (!normalized||(window.ArborSearch?rank(book)>0:[book.title,book.subtitle,book.author_text,book.description,book.edition,book.publisher,...names].some(value=>fold(value).includes(normalized))))
      &&(!category||labels(book).some(label=>label.id===category))
      &&selected.every(id=>labels(book).some(label=>label.id===id))
      &&(!offlineOnly||offlineStates.get(book.id)?.completed===true);
  });
  const compare=(a,b)=>String(a||'').localeCompare(String(b||''),'id',{numeric:true,sensitivity:'base'});
  return result.sort((a,b)=>{
    if(normalized&&rank(a)!==rank(b))return rank(b)-rank(a);
    const priority=Number(favorites.has(b.id))-Number(favorites.has(a.id));if(priority)return priority;
    let order=sort==='za'?compare(b.title,a.title):sort==='author'?compare(a.author_text,b.author_text):sort==='new'?compare(b.created_at||b.published_at,a.created_at||a.published_at):sort==='updated'?compare(b.updated_at,a.updated_at):compare(a.title,b.title);
    return order||compare(a.title,b.title)||compare(a.id,b.id);
  });
}

function node(tag,className,text){const item=document.createElement(tag);if(className)item.className=className;if(text!=null)item.textContent=text;return item;}
function button(text,action){const item=node('button','',text);item.type='button';item.addEventListener('click',action);return item;}
function closeMenus(){document.querySelectorAll('.library-book-menu[open]').forEach(menu=>{menu.open=false;});}
function announce(message){window.ACMS_APP_BRIDGE?.notify?.(message,'warning',5000);}

async function loadFavorites(){
  const actor=userId,serial=++favoriteGeneration;
  favoriteLoading=true;
  try{
    const data=await options.request('/api/learning/library/favorites');
    if(actor!==userId||serial!==favoriteGeneration)return;
    favorites=new Set(data.favorites.ids);favoritesLoadedActor=actor;
  }catch{if(actor===userId)announce('Favorit belum dapat dimuat. Muat ulang koleksi untuk mencoba lagi.');}
  finally{if(actor===userId&&serial===favoriteGeneration){favoriteLoading=false;draw();}}
}
async function toggleFavorite(book){
  if(favoriteLoading||favoritePending.has(book.id))return;
  const actor=userId,selected=!favorites.has(book.id);
  favoritePending.add(book.id);draw();
  try{
    await options.request('/api/learning/library/favorites',{method:'POST',body:{book_id:book.id,favorite:selected}});
    if(actor!==userId)return;
    if(selected)favorites.add(book.id);else favorites.delete(book.id);
  }catch{if(actor===userId)announce('Favorit belum tersimpan. Coba lagi.');}
  finally{if(actor===userId){favoritePending.delete(book.id);draw();document.querySelector('[data-library-favorite="'+book.id+'"]')?.focus({preventScroll:true});}}
}

async function processCover(file){
  if(!file)return null;
  if(!file.size||file.size>2*1024*1024||!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type))throw Error('Pilih gambar JPG, PNG, WebP, atau AVIF maksimal 2 MiB.');
  if(['image/webp','image/avif'].includes(file.type))return file;
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,600/bitmap.width,900/bitmap.height);
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.86));
    if(!blob||blob.type!=='image/webp'||blob.size>2*1024*1024)throw Error('Sampul belum dapat diproses. Pilih gambar lain.');
    return new File([blob],'cover.webp',{type:'image/webp'});
  }finally{bitmap.close();}
}

async function loadCover(book,cover){
  const key=book.id+':'+book.cover_version,actor=userId;
  cover.dataset.coverKey=key;
  if(!book.cover_version||!options.coverRequest)return;
  try{
    let promise=coverCache.get(key);
    if(!promise){promise=options.coverRequest(book.id).then(async blob=>{
      const bitmap=await createImageBitmap(blob);let canvas;
      try{
        if(bitmap.width<96||bitmap.height<96)throw Error('COVER_IMAGE_DIMENSIONS_INVALID');
        canvas=document.createElement('canvas');const scale=Math.min(1,240/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bitmap,0,0,canvas.width,canvas.height);const pixels=context.getImageData(0,0,canvas.width,canvas.height).data;let min=Infinity,max=-Infinity,visible=0;
        for(let at=0;at<pixels.length;at+=4){if(pixels[at+3]<16)continue;visible++;const value=pixels[at]*3+pixels[at+1]*5+pixels[at+2]*2;min=Math.min(min,value);max=Math.max(max,value);}
        if(visible<canvas.width*canvas.height*.01||max-min<8)throw Error('COVER_IMAGE_BLANK');
        return URL.createObjectURL(blob);
      }finally{bitmap.close();if(canvas){canvas.width=0;canvas.height=0;}}
    });coverCache.set(key,promise);}
    while(coverCache.size>96){const oldest=coverCache.keys().next().value;void coverCache.get(oldest).then(url=>URL.revokeObjectURL(url)).catch(()=>{});coverCache.delete(oldest);}
    const url=await promise;
    if(actor!==userId||!cover.isConnected||cover.dataset.coverKey!==key)return;
    const image=node('img');image.alt='';image.width=600;image.height=900;image.decoding='async';
    image.addEventListener('error',()=>image.remove(),{once:true});image.src=url;cover.appendChild(image);
  }catch(error){
    coverCache.delete(key);
    if(error?.status===404&&(options.canManage||book.can_edit===true)&&book.cover_version){
      const repairKey=book.id+':'+book.cover_version;
      if(!missingCoverEvents.has(repairKey)){
        missingCoverEvents.add(repairKey);
        window.dispatchEvent(new CustomEvent('arbor-library-cover-missing',{detail:{bookId:book.id,coverVersion:book.cover_version}}));
      }
    }
  }
}

function offlineText(status){
  if(status?.completed)return '✓ Offline';
  if(status?.state==='downloading')return '↓ '+Math.round(status.percent||0)+'%';
  if(status?.downloadedBytes>0)return 'Lanjutkan';
  return '';
}
async function offlineAction(book,action){
  const store=window.ArborLibraryOffline;
  try{
    if(action==='pause')store.pause(book.id);
    else if(action==='remove')await store.remove(book.id);
    else{
      const status=await store.getStatus(book.id);
      const info=status.totalBytes?{totalBytes:status.totalBytes}:await window.ACMS_APP_BRIDGE.requestLearningLibraryContentInfo(book.id);
      void store.start(book.id,{totalBytes:info.totalBytes}).then(async finalState=>{
        if(finalState?.completed)try{await window.ArborDocumentReader?.prepareOfflineRuntime?.();}catch{announce('PDF tersimpan. Aset mesin reader belum siap untuk penggunaan tanpa jaringan. Coba lagi ketika online.');}
      }).catch(()=>announce('Buku belum dapat disimpan offline. Coba lagi.'));
    }
    await refreshOffline(book.id);
  }catch{announce('Salinan offline belum dapat diperbarui. Coba lagi.');}
}
function openInfo(book){
  closeMenus();
  let dialog=el('learningEncephalonInfoDialog');
  if(!dialog){dialog=node('dialog','library-book-editor');dialog.id='learningEncephalonInfoDialog';dialog.setAttribute('aria-labelledby','learningEncephalonInfoTitle');document.body.append(dialog);}
  const title=node('h2','',book.title||'Buku tanpa judul');title.id='learningEncephalonInfoTitle';
  const details=node('dl','library-book-info');
  for(const [key,label] of [['subtitle','Subjudul'],['author_text','Penulis'],['edition','Edisi'],['publisher','Penerbit'],['publication_year','Tahun'],['language','Bahasa'],['description','Deskripsi']])if(book[key])details.append(node('dt','',label),node('dd','',String(book[key])));
  if(labels(book).length)details.append(node('dt','','Label'),node('dd','',labels(book).map(value=>value.name).join(', ')));
  dialog.replaceChildren(title,details,button('Tutup',()=>dialog.close()));dialog.showModal();
}
function populateMenu(book,actions){
  actions.replaceChildren(button('Info buku',()=>openInfo(book)),node('div','library-offline-status',offlineText(offlineStates.get(book.id))));
  const store=window.ArborLibraryOffline,status=offlineStates.get(book.id);
  if(store?.supported?.()){
    if(status?.state==='downloading'){
      actions.append(button('Jeda',()=>void offlineAction(book,'pause')),button('Batalkan',()=>void offlineAction(book,'remove')));
    }else if(status?.completed)actions.append(button('Hapus offline',()=>void offlineAction(book,'remove')));
    else{
      actions.append(button(status?.downloadedBytes?'Lanjutkan':'Simpan offline',()=>void offlineAction(book,'start')));
      if(status?.downloadedBytes)actions.append(button('Batalkan',()=>void offlineAction(book,'remove')));
    }
  }
  if(options.canManage||book.can_edit===true)actions.append(button('Edit buku',()=>openEditor(book)),button('Ganti sampul',()=>openEditor(book,'cover')),button('Kelola label',()=>openEditor(book,options.canManage?'labels':'existing_labels')));
  if(options.canManage||book.can_delete===true)actions.append(button('Hapus buku',()=>openDelete(book)));
}
async function refreshOffline(id){
  const serial=renderSerial;
  try{
    const previous=offlineStates.get(id),status=await window.ArborLibraryOffline?.getStatus?.(id);
    if(serial!==renderSerial||!status)return;
    offlineStates.set(id,status);
    const card=document.querySelector('[data-library-book-id="'+id+'"]');
    if(card){card.querySelector('.library-offline-status').textContent=offlineText(status);const actions=card.querySelector('.library-book-menu-actions');if(actions&&previous?.state!==status.state)populateMenu(options.books.find(book=>book.id===id),actions);}
    if(offlineOnly&&previous?.completed!==status.completed)draw();
  }catch{}
}

function openBook(book,trigger){
  returnState={x:window.scrollX,y:window.scrollY,content:el('learningContent')?.scrollTop||0,trigger};
  closeMenus();
  void options.open(book.id);
}
function restoreCatalog(){
  if(!returnState)return;
  const saved=returnState;returnState=null;
  requestAnimationFrame(()=>{window.scrollTo(saved.x,saved.y);if(el('learningContent'))el('learningContent').scrollTop=saved.content;saved.trigger?.focus({preventScroll:true});});
}

function draw(){
  const catalog=el('learningEncephalonCatalog');if(!catalog)return;
  const serial=++renderSerial;
  let list=el('learningEncephalonBookList');
  if(!list){list=node('div','encephalon-library-book-list');list.id='learningEncephalonBookList';catalog.appendChild(list);}
  coverObserver?.disconnect();
  list.replaceChildren();
  const books=options.books||[],query=el('learningEncephalonSearchInput')?.value||'';
  const found=selectBooks(books,{query,category,selected:[...selected],offlineOnly,sort,offlineStates,favorites});
  const loading=options.books===null,empty=el('learningEncephalonEmpty');
  list.classList.toggle('hidden',!loading&&!found.length);
  empty?.classList.toggle('hidden',loading||found.length>0);
  if(el('learningEncephalonBookCount'))el('learningEncephalonBookCount').textContent=loading?'Memuat koleksi...':`Menampilkan ${found.length} buku`;
  el('learningEncephalonRetry')?.classList.toggle('hidden',!options.error);
  if(el('learningEncephalonEmptyTitle'))el('learningEncephalonEmptyTitle').textContent=options.error?'Katalog belum dapat dimuat':books.length?'Tidak ada buku yang cocok':'Belum ada buku diterbitkan';
  if(el('learningEncephalonEmptyText'))el('learningEncephalonEmptyText').textContent=options.error?'Coba muat ulang koleksi.':books.length?'Coba kata kunci lain atau reset filter.':'Buku terbit akan muncul di sini.';
  catalog.setAttribute('aria-busy',String(loading));
  if(loading){for(let i=0;i<6;i++){const skeleton=node('div','library-skeleton');skeleton.setAttribute('aria-hidden','true');list.appendChild(skeleton);}return;}
  if(typeof IntersectionObserver==='function')coverObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){coverObserver.unobserve(entry.target);const book=books.find(item=>item.id===entry.target.dataset.bookId);if(book)void loadCover(book,entry.target);}}},{rootMargin:'250px'});
  for(const book of found){
    const card=node('article','library-book-card');card.dataset.libraryBookId=book.id;
    const primary=node('button','encephalon-library-book');primary.type='button';primary.setAttribute('aria-label','Baca '+(book.title||'Buku tanpa judul'));
    const cover=node('span','library-book-cover');cover.dataset.bookId=book.id;
    cover.append(node('span','library-placeholder-title',book.title||'Buku tanpa judul'),node('span','library-placeholder-brand','Arbor Vitae'),node('span','library-placeholder-note','Sampul sementara'));
    const coverFrame=node('div','library-cover-frame');
    const favorite=button('',event=>{event.stopPropagation();void toggleFavorite(book);});
    favorite.className='library-book-favorite';favorite.dataset.libraryFavorite=book.id;favorite.disabled=favoriteLoading||favoritePending.has(book.id);
    favorite.setAttribute('aria-label',(favorites.has(book.id)?'Hapus favorit: ':'Favoritkan: ')+(book.title||'buku'));favorite.setAttribute('aria-pressed',String(favorites.has(book.id)));
    favorite.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 21 3.5 12.6C-2 7 5.8-1 12 5.4 18.2-1 26 7 20.5 12.6Z"/></svg>';
    const coverButton=node('button','library-cover-open');coverButton.type='button';coverButton.setAttribute('aria-label','Baca '+book.title);coverButton.append(cover);coverButton.onclick=()=>openBook(book,coverButton);
    coverFrame.append(coverButton,favorite);card.append(coverFrame);
    primary.append(node('strong','',book.title||'Buku tanpa judul'));
    primary.addEventListener('click',()=>openBook(book,primary));card.append(primary);
    const tags=node('div','library-book-labels');for(const label of labels(book).slice(0,2)){const tag=node('span','',label.name);tag.title=label.name;tags.append(tag);}if(labels(book).length>2){const overflow=node('span','library-book-label-overflow','+'+(labels(book).length-2));overflow.setAttribute('aria-label',(labels(book).length-2)+' label lainnya');tags.append(overflow);}card.append(tags);
    const footer=node('div','library-book-footer');card.append(footer);
    const menu=node('details','library-book-menu'),summary=node('summary','','⋯');summary.setAttribute('aria-label','Pilihan '+(book.title||'buku'));
    const actions=node('div','library-book-menu-actions');menu.append(summary,actions);populateMenu(book,actions);
    if(actions.childElementCount)footer.append(menu);
    menu.addEventListener('toggle',()=>{if(menu.open)document.querySelectorAll('.library-book-menu[open]').forEach(other=>{if(other!==menu)other.open=false;});});
    list.appendChild(card);
    if(coverObserver)coverObserver.observe(cover);else void loadCover(book,cover);
    void refreshOffline(book.id);
  }
  if(serial!==renderSerial)return;
}

function renderLabels(){
  const all=[...new Map([...(options.labels||[]),...(options.books||[]).flatMap(book=>labels(book))].map(label=>[label.id,label])).values()].sort((a,b)=>a.name.localeCompare(b.name,'id'));
  const bar=el('learningEncephalonLabelBar'),filters=el('learningEncephalonFilterLabels');if(!bar||!filters)return;
  const focused=document.activeElement?.dataset.libraryCategory,checkboxFocus=document.activeElement?.dataset.libraryFilter;
  const scroll=bar.scrollLeft;bar.replaceChildren();filters.replaceChildren();
  for(const label of [{id:'',name:'Semua'},...all]){
    const chip=button(label.name,()=>{category='';if(!label.id)selected.clear();else if(selected.has(label.id))selected.delete(label.id);else selected.add(label.id);renderLabels();draw();});
    chip.dataset.libraryCategory=label.id;chip.className='encephalon-library-label';const active=label.id?selected.has(label.id):selected.size===0;
    chip.classList.toggle('is-active',active);chip.setAttribute('aria-pressed',String(active));bar.appendChild(chip);
    if(focused===label.id)chip.focus({preventScroll:true});
  }
  bar.scrollLeft=scroll;
  for(const label of all){
    const item=node('label'),input=node('input');input.type='checkbox';input.checked=selected.has(label.id);input.dataset.libraryFilter=label.id;
    input.addEventListener('change',()=>{category='';if(input.checked)selected.add(label.id);else selected.delete(label.id);renderLabels();draw();});item.append(input,node('span','',label.name));filters.appendChild(item);
    if(checkboxFocus===label.id)input.focus({preventScroll:true});
  }
}

function render(next){
  window.ArborLibraryCoverManagement?.update({...next,edit:(id,field='cover')=>{const book=options.books?.find(book=>book.id===id);if(book)openEditor(book,field);}});
  const management=el('learningEncephalonManageCovers');
  if(management){
    management.hidden=false;management.disabled=next.canManage!==true;
    management.title=next.canManage===true?'Kelola perpustakaan':'Pengelolaan perpustakaan khusus administrator';
    if(!management.dataset.bound){
      const menu=node('div','library-management-menu');menu.id='learningEncephalonManagementMenu';menu.hidden=true;
      const covers=button('Kelola sampul',()=>{menu.hidden=true;management.setAttribute('aria-expanded','false');window.ArborLibraryCoverManagement?.open();});
      const categories=button('Kelola kategori',()=>{menu.hidden=true;management.setAttribute('aria-expanded','false');window.ArborLibraryCategories?.open({reload:options.reload});});categories.id='learningEncephalonManageCategories';
      menu.append(covers,categories);management.after(menu);management.setAttribute('aria-label','Kelola perpustakaan');management.title='Kelola perpustakaan';management.setAttribute('aria-controls',menu.id);management.setAttribute('aria-expanded','false');
      management.addEventListener('click',()=>{if(!options.canManage)return;menu.hidden=!menu.hidden;management.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden)covers.focus();});
      document.addEventListener('click',event=>{if(!menu.contains(event.target)&&!management.contains(event.target)){menu.hidden=true;management.setAttribute('aria-expanded','false');}});
      menu.addEventListener('keydown',event=>{if(event.key==='Escape'){menu.hidden=true;management.setAttribute('aria-expanded','false');management.focus();}});management.dataset.bound='true';
    }
    if(next.canManage!==true){el('learningEncephalonManagementMenu').hidden=true;management.setAttribute('aria-expanded','false');management.title='Pengelolaan perpustakaan khusus administrator';}
  }
  const shape=book=>JSON.stringify(Object.fromEntries(Object.entries(book).filter(([key])=>!['cover_version','updated_at','needs_auto_cover','cover_needs_generation'].includes(key))));
  if(userId===next.userId&&Array.isArray(options.books)&&Array.isArray(next.books)&&options.canManage===next.canManage&&options.error===next.error&&options.books.length===next.books.length&&options.books.some((book,index)=>book.cover_version!==next.books[index].cover_version)&&options.books.every((book,index)=>shape(book)===shape(next.books[index]))){
    for(const [index,book] of options.books.entries()){
      const changed=book.cover_version!==next.books[index].cover_version;Object.assign(book,next.books[index]);
      if(changed){const cover=document.querySelector('[data-library-book-id="'+book.id+'"] .library-book-cover');if(cover){cover.querySelectorAll('img').forEach(image=>image.remove());void loadCover(book,cover);}}
    }
    next.books=options.books;options=next;return;
  }
  const accountChanged=userId!==next.userId;
  if(accountChanged){
    favorites=new Set();favoritePending=new Set();favoriteGeneration++;favoriteLoading=false;favoritesLoadedActor='';
    el('learningEncephalonInfoDialog')?.close();el('learningEncephalonEditDialog')?.close();if(el('learningEncephalonOriginalSource'))el('learningEncephalonOriginalSource').value='';
    for(const promise of coverCache.values())void promise.then(url=>URL.revokeObjectURL(url)).catch(()=>{});
    coverCache.clear();offlineStates.clear();missingCoverEvents.clear();selected.clear();category='';offlineOnly=false;sort='az';
    if(el('learningEncephalonSearchInput'))el('learningEncephalonSearchInput').value='';
    if(el('learningEncephalonSort'))el('learningEncephalonSort').value='az';
    if(el('learningEncephalonOfflineOnly'))el('learningEncephalonOfflineOnly').checked=false;
    userId=next.userId;
  }
  options=next;
  if(!options.canManage){if(el('learningEncephalonOriginalSourceLabel'))el('learningEncephalonOriginalSourceLabel').hidden=true;if(el('learningEncephalonOriginalSource'))el('learningEncephalonOriginalSource').value='';}
  if(userId&&options.request&&Array.isArray(options.books)&&favoritesLoadedActor!==userId&&!favoriteLoading)void loadFavorites();
  if(!options.canManage&&editing?.can_edit!==true)el('learningEncephalonEditDialog')?.close();
  if(!options.canManage&&deleting?.can_delete!==true)el('learningEncephalonDeleteDialog')?.close();
  renderLabels();draw();
}

function openEditor(book,field='title'){
  if(!options.canManage&&book.can_edit!==true)return;
  closeMenus();editing=book;
  const form=el('learningEncephalonEditForm');form.reset();
  window.ArborLibraryCoverPicker?.attach(form,()=>({bookId:editing?.id,source:form.elements.namedItem('source').value.trim()}))?.reset();
  for(const key of ['title','subtitle','author_text','edition','publisher','publication_year','description'])form.elements.namedItem(key).value=book[key]||'';
  form.elements.namedItem('labels').value=labels(book).map(label=>label.name).join(', ');
  const availableLabels=[...new Map([...(options.labels||[]),...labels(book)].map(label=>[label.id,label])).values()];
  const existing=form.elements.namedItem('existing_labels');existing.replaceChildren(...availableLabels.map(label=>{const option=node('option','',label.name);option.value=label.name;option.selected=labels(book).some(value=>value.id===label.id);return option;}));existing.classList.toggle('hidden',options.canManage===true);
  form.elements.namedItem('labels').closest('label').classList.toggle('hidden',options.canManage!==true);
  form.elements.namedItem('source').disabled=!options.canManage&&book.can_change_source!==true;
  const sourceLabel=el('learningEncephalonOriginalSourceLabel'),sourceValue=el('learningEncephalonOriginalSource'),actor=userId;
  if(sourceValue)sourceValue.value='';if(sourceLabel)sourceLabel.hidden=true;
  if(options.canManage&&sourceLabel&&sourceValue){
    sourceLabel.hidden=false;sourceValue.placeholder='Memuat tautan sumber…';
    void options.request('/api/learning/library/admin-source?book_id='+encodeURIComponent(book.id)).then(data=>{
      if(actor!==userId||editing?.id!==book.id||!options.canManage)return;
      sourceValue.value=data.source?.private_source_url||'';sourceValue.placeholder=sourceValue.value?'':'Sumber Cloudflare atau tautan belum tersedia';
    }).catch(()=>{if(actor===userId&&editing?.id===book.id)sourceValue.placeholder='Tautan belum dapat dimuat. Tutup dan coba lagi.';});
  }
  el('learningEncephalonEditStatus').textContent='';el('learningEncephalonEditDialog').showModal();form.elements.namedItem(field)?.focus();
}
async function saveEditor(event){
  event.preventDefault();if(!editing||(!options.canManage&&editing.can_edit!==true))return;
  const form=event.currentTarget,submit=form.querySelector('[type=submit]'),status=el('learningEncephalonEditStatus'),book=editing;
  submit.disabled=true;status.textContent='Menyimpan...';
  try{
    const data={expected_updated_at:book.updated_at};
    for(const key of ['title','subtitle','author_text','edition','publisher','description'])data[key]=form.elements.namedItem(key).value.trim();
    const year=form.elements.namedItem('publication_year').value;data.publication_year=year?Number(year):null;
    data.labels=options.canManage?form.elements.namedItem('labels').value.split(',').map(value=>value.trim()).filter(Boolean):Array.from(form.elements.namedItem('existing_labels').selectedOptions).map(option=>option.value);
    const source=form.elements.namedItem('source').value.trim();if(source&&(options.canManage||book.can_change_source===true))data.source=source;
    data.remove_cover=form.elements.namedItem('remove_cover').checked;
    const cover=window.ArborLibraryCoverPicker?.forForm(form)?.getCover()||await processCover(form.elements.namedItem('cover').files[0]);
    let body=data;if(cover){body=new FormData();body.append('metadata',JSON.stringify(data));body.append('cover',cover);}
    await options.request('/api/learning/library/books/'+book.id,{method:'PATCH',body});
    el('learningEncephalonEditDialog').close();editing=null;await options.reload();
  }catch(error){status.textContent=error?.message==='COVER_PREVIEW_REQUIRED'?'Tampilkan preview cover PDF sebelum menyimpan.':error?.status===409?'Buku telah berubah. Tutup editor dan muat ulang koleksi.':!error?.status||error.status>=500?'Penyimpanan belum dapat dikonfirmasi. Tutup editor dan muat ulang koleksi.':'Perubahan belum tersimpan. Periksa isian dan coba lagi.';}
  finally{submit.disabled=false;}
}
function openDelete(book){
  if(!options.canManage&&book.can_delete!==true)return;
  closeMenus();deleting=book;el('learningEncephalonDeleteText').textContent=book.title||'Buku tanpa judul';el('learningEncephalonDeleteStatus').textContent='';el('learningEncephalonDeleteDialog').showModal();
}
async function deleteBook(){
  if(!deleting||(!options.canManage&&deleting.can_delete!==true))return;
  const book=deleting,submit=el('learningEncephalonDeleteConfirm');submit.disabled=true;
  try{
    await options.request('/api/learning/library/books/'+book.id,{method:'DELETE',body:{confirm_book_id:book.id,expected_updated_at:book.updated_at}});
    el('learningEncephalonDeleteDialog').close();deleting=null;
    await window.ArborLibraryOffline?.remove?.(book.id).catch(()=>{});await options.reload();
  }catch(error){el('learningEncephalonDeleteStatus').textContent=error?.status===409?'Buku telah berubah. Muat ulang koleksi.':'Penghapusan belum dapat dikonfirmasi. Muat ulang koleksi sebelum mencoba lagi.';}
  finally{submit.disabled=false;}
}

document.addEventListener('DOMContentLoaded',()=>{
  el('learningEncephalonFilterToggle')?.addEventListener('click',()=>{const panel=el('learningEncephalonFilters'),expanded=panel.classList.toggle('hidden')===false;el('learningEncephalonFilterToggle').setAttribute('aria-expanded',String(expanded));});
  el('learningEncephalonOfflineOnly')?.addEventListener('change',event=>{offlineOnly=event.target.checked;draw();});
  el('learningEncephalonSort')?.addEventListener('change',event=>{sort=event.target.value;draw();});
  el('learningEncephalonResetFilters')?.addEventListener('click',()=>{selected.clear();category='';offlineOnly=false;el('learningEncephalonOfflineOnly').checked=false;renderLabels();draw();});
  el('learningEncephalonRetry')?.addEventListener('click',()=>void options.reload?.());
  el('learningEncephalonEditForm')?.addEventListener('submit',event=>void saveEditor(event));
  el('learningEncephalonCopySource')?.addEventListener('click',async()=>{const source=el('learningEncephalonOriginalSource');if(!options.canManage||!source?.value)return;try{await navigator.clipboard.writeText(source.value);}catch{source.select();}});
  el('learningEncephalonDeleteConfirm')?.addEventListener('click',()=>void deleteBook());
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenus();});
});
window.addEventListener('arbor-library-offline-change',event=>{if(event.detail?.bookId)void refreshOffline(event.detail.bookId);});
window.addEventListener('arbor-library-reader-close',restoreCatalog);
window.ArborLibraryCatalog=Object.freeze({version:VERSION,render,selectBooks,processCover});
})();
