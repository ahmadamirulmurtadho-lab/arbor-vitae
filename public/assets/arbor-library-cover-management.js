(()=>{
'use strict';
const path='/api/learning/library/cover-management';
const node=(tag,text,className)=>{const element=document.createElement(tag);if(text!=null)element.textContent=text;if(className)element.className=className;return element;};
let options={},dialog,status,summary,rows,review,tools,runInput,runId='',items=[],audits=[],selected=new Set(),busy=false,generation=0,urls=[],browserAttempts=new Set(),browserAbort=null;
const button=(label,action,direct=false)=>{const element=node('button',label,'button');element.type='button';if(direct)element.dataset.direct='true';element.addEventListener('click',()=>direct?action():void perform(action));return element;};
const errorText=error=>error.code==='MAINTAINER_UNLOCK_REQUIRED'?'Buka System Maintainer sekali pada sesi ini, lalu coba lagi.':(error.code||error.message||'Operasi belum berhasil. Coba lagi.');
const storageKey=()=> 'arbor-vitae.cover-run.v1:'+options.userId;
async function request(action,body=null){
  const actor=options.userId;
  const response=await window.ACMS_APP_BRIDGE.requestAIMaintainer(path+(body?'':'?'+new URLSearchParams(action)),body?{method:'POST',body:{...body,action}}:{});
  const data=await response.json();if(actor!==options.userId)throw Object.assign(Error('Sesi berubah.'),{code:'COVER_SESSION_CHANGED'});if(!response.ok||!data.ok)throw Object.assign(Error(data.error?.message||'Operasi sampul gagal.'),{code:data.error?.code});return data.result;
}
function clearUrls(){for(const url of urls)URL.revokeObjectURL(url);urls=[];}
function update(next){if(options.userId&&options.userId!==next.userId){generation++;browserAbort?.abort();dialog?.close();runId='';items=[];audits=[];selected.clear();browserAttempts.clear();clearUrls();review?.replaceChildren();rows?.replaceChildren();}options=next;if(next.canManage!==true&&Array.isArray(next.books))dialog?.close();}
async function perform(action){if(busy)return;busy=true;for(const element of tools?.querySelectorAll('button:not([data-direct])')||[])element.disabled=true;try{await action();}catch(error){status.textContent=errorText(error);}finally{busy=false;for(const element of tools?.querySelectorAll('button:not([data-direct])')||[])element.disabled=false;}}
function draw(){
  const list=items.length?items:audits;
  const counts=audits.reduce((result,item)=>(result[item.status]=(result[item.status]||0)+1,result),{});
  summary.textContent=audits.length?`Diaudit: ${audits.length}. Valid di storage: ${counts.COVER_READY||0}. Hilang: ${counts.COVER_MISSING||0}. Rusak: ${counts.COVER_CORRUPTED||0}. Gagal render: ${counts.COVER_RENDER_FAILED||0}. Perlu pemeriksaan: ${counts.COVER_UNVERIFIED||0}.`: 'Belum diaudit. Jalankan audit untuk memeriksa objek sampul.';
  if(items.length)summary.textContent+=` Antrean: ${items.length}; selesai ${items.filter(item=>item.phase==='COMPLETE').length}, gagal ${items.filter(item=>item.phase==='FAILED').length}, belum pasti ${items.filter(item=>item.phase==='UNCERTAIN').length}, perlu browser ${items.filter(item=>item.needs_browser).length}.`;
  rows.replaceChildren();
  for(const item of list){
    const row=node('li',null,'library-cover-repair-row'),label=node('label'),input=node('input');input.type='checkbox';input.checked=selected.has(item.book_id);input.setAttribute('aria-label','Pilih '+item.title);
    input.addEventListener('change',()=>{if(input.checked&&selected.size>=10){input.checked=false;status.textContent='Pilih paling banyak 10 buku untuk satu batch.';return;}if(input.checked)selected.add(item.book_id);else selected.delete(item.book_id);});
    label.append(input,node('strong',item.title));
    const result=item.result||item,detail=node('p',[item.phase||result.status,result.code||item.code,result.source,result.external_status,item.needs_browser?'Perlu render browser':null].filter(Boolean).join(' · '));
    row.append(label,detail,button('Periksa hasil',()=>inspect(item)));
    if(item.needs_browser||result.code==='COVER_PDF_RENDER_SIZE_LIMIT')row.append(button('Render dengan browser',()=>renderBrowser(item)));
    if(runId&&['FAILED','RETRYABLE'].includes(item.phase)&&!item.needs_browser)row.append(button('Coba lagi',async()=>{await request('retry',{run_id:runId,book_id:item.book_id});await report();}));
    rows.append(row);
  }
  if(!list.length)rows.append(node('li','Belum ada hasil. Audit katalog atau mulai antrean pemulihan.'));
}
async function audit(){
  const serial=generation;audits=[];items=[];let offset=0,snapshot=null;
  do{
    status.textContent='Memeriksa objek sampul: '+audits.length+' buku…';
    const page=await request({action:'audit',offset,limit:5,...(snapshot?{snapshot_id:snapshot}:{})});if(serial!==generation)return;
    if(page.next_offset!==null&&page.next_offset<=offset)throw Error('Pagination audit tidak bergerak.');
    audits.push(...page.items);offset=page.next_offset;snapshot=page.snapshot_id;draw();
  }while(offset!==null&&dialog.open);
  status.textContent=offset===null?'Audit storage selesai. Tampilan browser diperiksa melalui Periksa hasil.':'Audit dijeda.';
}
async function report(){
  if(!runId)return;const serial=generation;let offset=0,result=[];
  do{const page=await request({action:'report',run_id:runId,offset,limit:50});if(serial!==generation)return;result.push(...page.items);offset=page.next_offset;}while(offset!==null);
  items=result;draw();
}
async function enqueue(all){
  if(!all&&!selected.size){status.textContent='Pilih 1 sampai 10 buku.';return;}
  const id='cover_ui_'+crypto.randomUUID().replaceAll('-','');
  const run=await request('enqueue',{request_id:id,...(all?{}:{book_ids:[...selected]})});runId=run.run_id;runInput.value=runId;browserAttempts.clear();sessionStorage.setItem(storageKey(),runId);await report();
  status.textContent='Antrean disimpan. Memulai pemulihan; Anda dapat menjeda dan melanjutkan dari tab ini.';await drain();
}
async function drain(){
  if(!runId){status.textContent='Mulai antrean terlebih dahulu.';return;}
  await request('pause',{run_id:runId,paused:false});
  const serial=generation;let steps=0;
  while(dialog.open&&serial===generation&&steps++<1000){
    await request('pump',{run_id:runId});if(serial!==generation)return;await report();
    const browserItem=items.find(item=>item.needs_browser&&!browserAttempts.has(item.book_id));
    if(browserItem){browserAttempts.add(browserItem.book_id);try{await renderBrowser(browserItem);}catch(error){status.textContent=errorText(error);}if(serial!==generation)return;}
    status.textContent='Hasil terakhir tersimpan. Memproses buku berikutnya…';
    if(!items.some(item=>item.phase==='QUEUED'||item.needs_browser&&!browserAttempts.has(item.book_id)||['VALIDATING','RENDERING','SEARCHING','UPLOADING','VERIFYING'].includes(item.phase)||item.phase==='RETRYABLE'&&!item.needs_browser&&(!item.next_retry_at||item.next_retry_at<=Date.now())))break;
    await new Promise(resolve=>setTimeout(resolve,1500));
  }
  status.textContent='Pemrosesan dijeda atau mencapai hasil saat ini. Periksa hasil, pekerjaan browser, dan kegagalan sebelum melanjutkan.';await options.reload?.();
}
async function pause(){
  generation++;browserAbort?.abort();status.textContent='Tab dijeda. Meminta jeda antrean…';
  try{if(runId)await request('pause',{run_id:runId,paused:true});status.textContent='Antrean dijeda. Pekerjaan yang sudah menulis akan diselesaikan atau direkonsiliasi; hasil tetap tersimpan.';}
  catch(error){status.textContent='Tab dijeda; jeda server belum terkonfirmasi. '+errorText(error);}
}
async function preview(bookId,version,label,serial=generation){
  const figure=node('figure'),caption=node('figcaption',label);figure.append(caption);
  if(!version){figure.append(node('p','Placeholder judul buku'));return figure;}
  try{
    const blob=await options.coverRequest(bookId,version);if(serial!==generation)return figure;
    const url=URL.createObjectURL(blob),image=node('img');urls.push(url);image.alt=label;image.src=url;await image.decode();if(serial!==generation){URL.revokeObjectURL(url);return figure;}
    if(!image.naturalWidth||!image.naturalHeight)throw Error('Gambar tidak dapat didekode.');figure.append(image,node('p',`${image.naturalWidth} × ${image.naturalHeight}, terbuka melalui autentikasi aplikasi.`));
  }catch{figure.append(node('p','Gambar tidak dapat dibuka atau didekode melalui sesi ini.'));}
  return figure;
}
async function freshBook(id){const actor=options.userId,data=await options.request('/api/learning/library/books');if(actor!==options.userId)throw Error('COVER_SESSION_CHANGED');const book=data.books.find(book=>book.id===id);if(!book)throw Error('Buku tidak tersedia.');return book;}
async function inspect(item){
  const serial=generation;clearUrls();review.replaceChildren(node('h3',item.title));const book=await freshBook(item.book_id),comparison=node('div',null,'library-cover-comparison');if(serial!==generation)return;
  comparison.append(await preview(book.id,item.previous_cover_version??book.cover_version,'Sampul sebelumnya',serial),await preview(book.id,book.cover_version,'Sampul saat ini',serial));if(serial!==generation)return;review.append(comparison);
  let current;try{current=await request({action:'status',book_id:book.id});}catch{current=await request({action:'status',book_id:book.id,metadata_only:true});}if(serial!==generation)return;
  review.append(node('p',[current.cover.status,current.cover.source,current.cover.code].filter(Boolean).join(' · ')));
  const accept=button('Terima hasil visual',async()=>{await request('accept',{book_id:book.id,expected_cover_version:book.cover_version});status.textContent='Pemeriksaan visual administrator dicatat.';});accept.disabled=!comparison.lastElementChild?.querySelector('img')?.naturalWidth;
  review.append(accept,button('Unggah atau ganti sampul',()=>{dialog.close();options.edit(book.id);}));
  if(item.previous_cover_version!==undefined&&item.previous_cover_version<book.cover_version)review.append(button('Kembalikan sampul sebelumnya',async()=>{if(runId)await request('pause',{run_id:runId,paused:true});await request('revert',{book_id:book.id,target_version:item.previous_cover_version,expected_updated_at:book.updated_at,expected_cover_version:book.cover_version});await options.reload?.();await inspect(item);}));
  review.append(button('Cari kandidat eksternal',async()=>{const data=await request({action:'search',book_id:book.id});showCandidates(book,data);}));
}
function showCandidates(book,data){
  review.append(node('p',data.status+': '+data.notice));
  for(const candidate of data.candidates){
    const section=node('section'),link=node('a',candidate.metadata.title);link.href=candidate.provenance_url;link.target='_blank';link.rel='noopener noreferrer';section.append(link,node('p',`Skor kecocokan ${candidate.match?.score||0}/100. ${candidate.match?.reasons?.join(', ')||''}. Hak penyimpanan belum diverifikasi.`));
    if(candidate.identity_verified){
      const form=node('form'),basis=node('select');basis.name='basis';for(const [value,label]of [['documented_license','Lisensi yang terdokumentasi'],['rights_holder_authorization','Otorisasi pemegang hak']]){const option=node('option',label);option.value=value;basis.append(option);}
      const fields={basis};
      for(const [name,label]of [['basis','Dasar izin'],['license','Nama lisensi atau izin'],['reference','URL bukti izin (HTTPS)'],['text','Isi bukti izin yang telah Anda periksa']]){
        const wrapper=node('label',label),field=fields[name]||(name==='text'?node('textarea'):node('input'));field.name=name;field.required=true;if(name==='text'){field.minLength=80;field.maxLength=8000;}if(name==='reference')field.type='url';fields[name]=field;wrapper.append(field);form.append(wrapper);
      }
      const consent=node('input');consent.type='checkbox';consent.required=true;const label=node('label');label.append(consent,' Saya telah memeriksa bukti dan memastikan gambar ini boleh disalin ke storage Arbor Vitae.');form.append(label);
      const submit=node('button','Catat izin dan pasang','button');submit.type='submit';form.append(submit);
      form.addEventListener('submit',event=>{event.preventDefault();void perform(async()=>{await request('rights',{book_id:book.id,candidate_id:candidate.id,evidence:{basis:basis.value,license:fields.license.value,reference:fields.reference.value,text:fields.text.value,permits_storage_copy:consent.checked}});await request('apply_external',{book_id:book.id,candidate_id:candidate.id});await options.reload?.();status.textContent='Sampul disimpan setelah verifikasi bukti izin dan readback. Periksa kembali tampilan gambarnya.';});});section.append(form);
    }
    review.append(section);
  }
}
async function renderBrowser(item,{standalone=false}={}){
  const serial=generation,job=await options.request('/api/learning/library/books/'+item.book_id+'/cover-job');
  if(serial!==generation)return;
  if(!job.actionable){status.textContent='Sampul dipertahankan atau pekerjaan lain sedang berlangsung. Muat ulang status.';if(!standalone)await report();return;}
  const bridge=window.ACMS_APP_BRIDGE;status.textContent='Merender halaman pertama dengan byte range terautentikasi…';
  browserAbort=new AbortController();
  const rendered=await window.ArborLibraryAutoCover.previewPage(item.book_id,bridge.requestLearningLibraryContentInfo,bridge.requestLearningLibraryOfflineRange,{pageNumber:1,autoSelect:true,signal:browserAbort.signal});if(serial!==generation)return;
  const form=new FormData();form.set('metadata',JSON.stringify({expected_updated_at:job.expected_updated_at,expected_cover_version:job.cover_version,source_revision:job.source_revision,page:rendered.pageNumber}));form.set('cover',rendered.blob,'cover.webp');
  await options.request('/api/learning/library/books/'+item.book_id+'/cover',{method:'POST',body:form});if(serial!==generation)return;
  if(runId&&!standalone){await request('pump',{run_id:runId});await report();}await options.reload?.();status.textContent='Readback sampul selesai. Gunakan Periksa hasil untuk melihat gambar melalui sesi aplikasi.';
}
function bookSearch(){
  const section=node('section',null,'library-cover-book-search'),label=node('label','Cari judul buku'),input=node('input'),results=node('div'),count=node('p');
  input.type='search';input.placeholder='Judul atau penulis buku…';input.autocomplete='off';label.append(input);section.append(label,count,results);
  input.addEventListener('input',()=>{
    results.replaceChildren();const query=input.value.trim().toLocaleLowerCase('id-ID');
    if(query.length<2){count.textContent='Ketik sedikitnya dua huruf untuk memilih buku.';return;}
    const found=(options.books||[]).filter(book=>[book.title,book.author_text,book.edition].filter(Boolean).join(' ').toLocaleLowerCase('id-ID').includes(query));
    count.textContent=found.length?found.length+' buku cocok'+(found.length>30?'; tampilkan 30 pertama. Persempit kata pencarian.':'.'):'Tidak ada judul yang cocok. Coba sebagian judul atau nama penulis.';
    for(const book of found.slice(0,30)){
      const row=node('article',null,'library-cover-search-row'),detail=node('p'),actions=node('div');detail.setAttribute('role','status');
      row.append(node('strong',book.title),node('p',[book.author_text,book.edition].filter(Boolean).join(' · ')),actions,detail);
      actions.append(button('Cek file dan sampul',async()=>{
        detail.textContent='Memeriksa sumber PDF dan objek sampul…';const serial=generation;
        const data=await options.request('/api/learning/library/health?book_id='+encodeURIComponent(book.id));if(serial!==generation||!row.isConnected)return;
        const names={AVAILABLE:'Sumber tersedia; header PDF valid',NOT_CONFIGURED:'Sumber belum dikonfigurasi',AUTH_REQUIRED:'Sumber memerlukan otorisasi',MISSING:'File sumber tidak ditemukan',UNAVAILABLE:'Sumber belum dapat diakses',INVALID_PDF_RESPONSE:'Sumber tidak memberikan header PDF yang valid'};
        detail.textContent=(names[data.health.source_status]||data.health.source_status)+'. Sampul: '+data.cover.status+'. Pemeriksaan ini belum membuktikan seluruh PDF dapat diproses atau disimpan offline.';
      }),button('Pulihkan sampul',()=>renderBrowser({book_id:book.id,title:book.title},{standalone:true})),button('Uji reader',()=>{dialog.close();void options.open?.(book.id);},true),button('Edit info buku',()=>{dialog.close();options.edit?.(book.id,'title');},true));
      results.append(row);
    }
  });count.textContent='Ketik sedikitnya dua huruf untuk memilih buku.';return section;
}
function open(){
  if(options.canManage!==true)return;
  if(!dialog){
    dialog=node('dialog',null,'library-book-editor library-cover-manager');dialog.id='learningEncephalonCoverManagement';dialog.setAttribute('aria-labelledby','learningEncephalonCoverManagementTitle');
    const heading=node('h2','Sampul Encephalon');heading.id='learningEncephalonCoverManagementTitle';status=node('p');status.setAttribute('role','status');summary=node('p');tools=node('div',null,'library-cover-manager-tools');rows=node('ul');review=node('section');
    const runLabel=node('label','ID antrean (termasuk dari plugin)');runInput=node('input');runInput.maxLength=80;runInput.autocomplete='off';runLabel.append(runInput);
    tools.append(button('Audit katalog',audit),button('Perbaiki semua sampul yang perlu',()=>enqueue(true)),button('Antrekan pilihan (maks. 10)',()=>enqueue(false)),button('Lanjutkan pemulihan',drain),button('Muat laporan',async()=>{runId=runInput.value.trim();await report();if(runId)sessionStorage.setItem(storageKey(),runId);}),button('Jeda',pause,true),button('Tutup',()=>dialog.close(),true));
    dialog.append(heading,node('p','Sampul valid dipertahankan. PDF besar dapat dirender di browser. Gambar eksternal memerlukan bukti izin penyimpanan; kecocokan visual dapat diperiksa setelah pemasangan.'),bookSearch(),runLabel,tools,status,summary,rows,review);dialog.addEventListener('close',()=>{generation++;browserAbort?.abort();clearUrls();});document.body.append(dialog);
  }
  runId=sessionStorage.getItem(storageKey())||runId;runInput.value=runId;draw();dialog.showModal();if(runId)void perform(report);
}
window.ArborLibraryCoverManagement=Object.freeze({update,open});
})();
