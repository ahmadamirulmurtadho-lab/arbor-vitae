(() => {
  "use strict";
  const C=window.ArborNeuroScribeCore,$=id=>document.getElementById(id),bridge=()=>window.ACMS_APP_BRIDGE;
  let owner="",epoch=0,data={schema:C.SCHEMA,notes:[]},selected="",timer=0,dirty=false,queue=Promise.resolve(),dbPromise;
  const openGroups=new Set(),openSessions=new Set();
  const persistedVersions=new Map();
  function persistedSnapshot(note){const copy=structuredClone(note),base=persistedVersions.get(note.id);if(base&&base!==copy.version&&!copy.ancestors.includes(base))copy.ancestors=[...copy.ancestors.slice(0,63),base];return copy;}
  let syncBusy=false,passphrase="",policyRevision=null,policy=null,reviewNote=null,overlaySource=null,overlayTrigger=null;
  let captureBase=null,captureSession=0,listTimer=0,captureInitial=null,overlayIdentity='',pending=new Set();
  const message=(s)=>{$("nsMessage").textContent=s;};
  const current=()=>data.notes.find(n=>n.id===selected&&!n.deleted);
  const active=()=>data.notes.filter(n=>!n.deleted);
  const elem=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
  function database() {
    if (!dbPromise) dbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open("arbor-neuroscribe",1);let expired=false;
      const deadline=setTimeout(()=>{expired=true;reject(Error('Penyimpanan perangkat belum merespons. Tutup tab Arbor lain lalu coba kembali.'));},10000);
      request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore("notes",{keyPath:["owner","id"]});};
      request.onsuccess=()=>{clearTimeout(deadline);if(expired){request.result.close();return;}resolve(request.result);};request.onerror=()=>{clearTimeout(deadline);reject(Error("Penyimpanan perangkat tidak dapat dibuka."));};
      request.onblocked=()=>{expired=true;clearTimeout(deadline);reject(Error("Tutup tab Arbor Vitae lain lalu coba kembali."));};
    }).catch(e=>{dbPromise=null;throw e;});
    return dbPromise;
  }
  async function readLocal(uid) {
    const db=await database();return new Promise((resolve,reject)=>{
      const tx=db.transaction("notes"),request=tx.objectStore("notes").getAll(IDBKeyRange.bound([uid,""],[uid,"\uffff"]));
      const deadline=setTimeout(()=>{try{tx.abort();}catch{}reject(Error('Catatan lokal belum merespons. Coba kembali setelah tab Arbor lain ditutup.'));},15000);
      request.onsuccess=()=>{clearTimeout(deadline);try{resolve(C.validate({schema:C.SCHEMA,notes:request.result.map(r=>r.note)}));}catch(error){reject(error);}};
      request.onerror=()=>{clearTimeout(deadline);reject(Error("Catatan lokal belum dapat dibaca."));};
    });
  }
  async function persist(snapshot,uid) {
    const db=await database();return new Promise((resolve,reject)=>{
      const tx=db.transaction("notes","readwrite"),store=tx.objectStore("notes"),merged={schema:C.SCHEMA,notes:[]};
      const deadline=setTimeout(()=>{try{tx.abort();}catch{}reject(Error('Penyimpanan belum merespons. Catatan belum tersimpan; pertahankan editor ini dan coba Simpan kembali.'));},15000);
      for(const incoming of snapshot.notes){
        const request=store.get([uid,incoming.id]);
        request.onsuccess=()=>{
          try {const saved=C.merge({schema:C.SCHEMA,notes:request.result?[request.result.note]:[]},{schema:C.SCHEMA,notes:[incoming]}).data.notes;for(const note of saved){store.put({owner:uid,id:note.id,note});merged.notes.push(note);}}
          catch {tx.abort();}
        };
      }
      tx.oncomplete=()=>{clearTimeout(deadline);resolve(merged);};tx.onerror=tx.onabort=()=>{clearTimeout(deadline);reject(Error("Catatan belum tersimpan. Penyimpanan penuh atau tidak tersedia. Ekspor backup sekarang."));};
    });
  }
  async function flush() {
    clearTimeout(timer);if(!owner||!dirty)return queue;
    const uid=owner,generation=epoch,snapshot={schema:C.SCHEMA,notes:data.notes.filter(n=>pending.has(n.id)).map(persistedSnapshot)},versions=new Map(snapshot.notes.map(n=>[n.id,n.version]));
    for(const note of snapshot.notes)pending.delete(note.id);
    dirty=false;$("nsSaveStatus").textContent="Menyimpan…";
    const task=queue.catch(()=>{}).then(()=>persist(snapshot,uid));queue=task;
    try {
      const saved=await task;
      if(generation!==epoch)return;
      const written=new Map(saved.notes.map(n=>[n.id,n]));
      for(const n of saved.notes)if(versions.get(n.id)===n.version)persistedVersions.set(n.id,n.version);
      data={schema:C.SCHEMA,notes:data.notes.map(n=>written.has(n.id)&&versions.get(n.id)===n.version?written.get(n.id):n)};
      for(const n of saved.notes)if(!data.notes.some(x=>x.id===n.id))data.notes.push(n);
      $("nsSaveStatus").textContent=dirty?"Perubahan belum tersimpan":queue!==task?"Menyimpan.":"Tersimpan di perangkat";renderList();
    } catch(error) {if(generation===epoch){for(const note of snapshot.notes)pending.add(note.id);dirty=true;$("nsSaveStatus").textContent="Belum tersimpan";message(error.message);}throw error;}
  }
  function saveSoon(id) {if(id)pending.add(id);else for(const note of data.notes)pending.add(note.id);dirty=true;$("nsSaveStatus").textContent="Perubahan belum tersimpan";clearTimeout(timer);timer=setTimeout(()=>void flush().catch(()=>{}),350);}
  function update(note) {const i=data.notes.findIndex(n=>n.id===note.id);if(i<0)data.notes.push(note);else data.notes[i]=note;saveSoon(note.id);clearTimeout(listTimer);listTimer=setTimeout(renderList,200);}
  function renderList() {
    clearTimeout(listTimer);
    const list=$("nsList"),query=$("nsSearch").value.toLocaleLowerCase(),collection=$("nsFilter").value;
    const collections=[...new Set(active().map(n=>n.collection).filter(Boolean))].sort();
    const select=$("nsFilter");select.replaceChildren(new Option("Semua koleksi",""));for(const c of collections)select.add(new Option(c,c));select.value=collection;
    list.replaceChildren();
    const notes=active().filter(n=>(!collection||n.collection===collection)&&(!query||[n.title,n.body,...n.tags,...n.sources.map(s=>s.title),...n.recallCards.flatMap(card=>[card.question,card.answer])].join(" ").toLocaleLowerCase().includes(query))).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    $("nsCount").textContent=`${notes.length} catatan • ${active().reduce((count,n)=>count+n.recallCards.filter(card=>card.question.trim()&&card.review.due<=Date.now()).length,0)} pertanyaan siap diulang`;
    if(!notes.length)list.append(elem("p",query||collection?"Tidak ada catatan yang cocok.":"Belum ada catatan. Mulai dari satu ide.","ns-help"));
    for(const group of C.groupNotes(notes)){
      if(!group.key){for(const n of group.notes){const button=elem('button',undefined,'ns-note');button.type='button';button.setAttribute('aria-current',String(n.id===selected));button.append(elem('strong',n.title||'Tanpa judul'),elem('small',n.collection||'Catatan pribadi'));button.addEventListener('click',()=>void choose(n.id));list.append(button);}continue;}
      const folder=elem('details',undefined,'ns-book-group'),heading=elem('summary');folder.dataset.sourceKey=group.key;folder.open=openGroups.has(group.key);heading.append(elem('strong',group.title||'Sumber catatan'),elem('small',group.notes.length+' sesi'));folder.append(heading);
      folder.addEventListener('toggle',()=>{folder.open?openGroups.add(group.key):openGroups.delete(group.key);});
      group.notes.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id));group.notes.forEach((n,index)=>{
        const session=elem('details',undefined,'ns-session'),summary=elem('summary'),source=n.sources.find(s=>s.key===group.key),date=new Date(n.createdAt),stamp=Number.isNaN(date.getTime())?'Catatan terdahulu':new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short'}).format(date);
        const pages=[...new Set(n.sources.filter(s=>s.key===group.key).map(C.pageLabel).filter(Boolean))].join(', ');
        session.dataset.noteId=n.id;session.classList.toggle('is-selected',n.id===selected);session.open=openSessions.has(n.id);summary.append(elem('strong',n.title&&n.title!==source?.title?n.title:'Sesi '+(group.notes.length-index)),elem('small',stamp+(pages?' · hlm. '+pages:'')));session.append(summary);
        const content=elem('div',undefined,'ns-session-content'),preview=elem('p',n.body?n.body.slice(0,600)+(n.body.length>600?'…':''):'Belum ada isi catatan.','ns-session-preview'),edit=elem('button','Edit sesi','ns-button');edit.type='button';edit.setAttribute('aria-label','Edit sesi '+(n.title||group.title)+' '+(group.notes.length-index));edit.addEventListener('click',()=>void choose(n.id));content.append(preview,edit);session.append(content);folder.append(session);
        session.addEventListener('toggle',()=>{session.open?openSessions.add(n.id):openSessions.delete(n.id);});
      });list.append(folder);
    }
  }
  function renderSources() {
    const list=$("nsSources");list.replaceChildren();
    for(const [i,s] of (current()?.sources||[]).entries()){
      const li=elem("li"),label=`${s.title||"Sumber"}${s.page?` • hlm. ${C.pageLabel(s)}`:""} (${s.menu||"Manual"})`;
      if(s.url){const a=elem("a",label);a.href=s.url;a.target="_blank";a.rel="noopener noreferrer";li.append(a);}else li.append(elem("span",label));
      if(s.documentId){const open=elem("button","Buka PDF","ns-button");open.type="button";open.addEventListener("click",()=>void window.ArborDocumentReader?.openLibraryBook(s.documentId,{title:s.title}).then(()=>window.ArborDocumentReader?.goToPage?.(s.page||1)));li.append(" ",open);}
      const pages=elem('input');pages.value=C.pageLabel(s);pages.maxLength=40;pages.placeholder='Contoh: 1 sd 5';pages.setAttribute('aria-label',`Halaman sumber ${s.title||i+1}`);
      pages.addEventListener('input',()=>pages.setCustomValidity(''));
      pages.addEventListener('change',()=>{try{const range=C.parsePages(pages.value),n=current();if(!n)return;update(C.edit(n,{sources:n.sources.map((item,j)=>j===i?{...item,...range}:item)}));renderSources();}catch(error){pages.setCustomValidity(error.message);pages.reportValidity();}});
      const remove=elem("button","Lepas","ns-button");remove.type="button";remove.setAttribute("aria-label",`Lepas sumber ${s.title||i+1}`);remove.addEventListener("click",()=>{const n=current();update(C.edit(n,{sources:n.sources.filter((_,j)=>j!==i)}));renderSources();});li.append(" ",pages," ",remove);list.append(li);
    }
    if(!list.children.length)list.append(elem("li","Belum ada sumber tertaut."));
    const links=$("nsLinks");links.replaceChildren();const n=current();if(!n)return;
    const linkedText=note=>[note.body,...note.recallCards.flatMap(card=>[card.question,card.answer])].join('\n');
    const forward=[...linkedText(n).matchAll(/\[\[([^\]]{1,240})\]\]/g)].map(m=>m[1].toLocaleLowerCase());
    for(const related of active().filter(x=>x.id!==n.id&&(forward.includes(x.title.toLocaleLowerCase())||linkedText(x).toLocaleLowerCase().includes(`[[${n.title.toLocaleLowerCase()}]]`)))){
      const button=elem("button",related.title,"ns-button");button.type="button";button.addEventListener("click",()=>void choose(related.id));links.append(button);
    }
  }
  function renderQuestions(openId='') {
    const n=current(),list=$('nsQuestions');list.replaceChildren();if(!n)return;
    const fragment=document.createDocumentFragment();
    n.recallCards.forEach((card,index)=>{
      const row=elem('details',undefined,'ns-qa'),summary=elem('summary'),fields=elem('div',undefined,'ns-qa-fields');row.dataset.cardId=card.id;
      const label=()=>`Pertanyaan ${index+1}${card.question.trim()?': '+card.question.trim().slice(0,90):''}`;summary.textContent=label();row.append(summary,fields);
      let loaded=false;
      const load=()=>{
        if(loaded||!row.open)return;loaded=true;
        const question=elem('textarea'),answer=elem('textarea'),qLabel=elem('label','Pertanyaan'),aLabel=elem('label','Jawaban'),remove=elem('button','Hapus pasangan','ns-button');
        question.maxLength=2000;answer.maxLength=10000;question.className=answer.className='ns-recall-text';question.value=card.question;answer.value=card.answer;
        question.setAttribute('aria-label',`Pertanyaan ${index+1}`);answer.setAttribute('aria-label',`Jawaban ${index+1}`);if(index===0){question.id='nsQuestion';answer.id='nsAnswer';}
        const edit=()=>{const currentNote=current();if(!currentNote||currentNote.id!==n.id)return;const original=currentNote.recallCards.find(value=>value.id===card.id);if(!original)return;summary.textContent=`Pertanyaan ${index+1}${question.value.trim()?': '+question.value.trim().slice(0,90):''}`;update(C.edit(currentNote,{recallCards:currentNote.recallCards.map(value=>value.id===card.id?{...value,question:question.value,answer:answer.value,review:{due:0,interval:0}}:value)}));};
        question.addEventListener('input',edit);answer.addEventListener('input',edit);question.addEventListener('change',renderSources);answer.addEventListener('change',renderSources);
        remove.type='button';remove.setAttribute('aria-label',`Hapus pertanyaan ${index+1}`);remove.onclick=()=>{const currentNote=current();if(!currentNote||currentNote.id!==n.id)return;const value=currentNote.recallCards.find(value=>value.id===card.id);if(value&&(value.question||value.answer)&&!confirm('Hapus pasangan pertanyaan dan jawaban ini?'))return;update(C.edit(currentNote,{recallCards:currentNote.recallCards.filter(value=>value.id!==card.id)}));renderQuestions();renderSources();$('nsAddQuestion').focus();};
        qLabel.append(question);aLabel.append(answer);fields.append(qLabel,aLabel,remove);
      };
      row.addEventListener('toggle',load);row.open=openId?card.id===openId:index===0;load();fragment.append(row);
    });
    if(!fragment.childNodes.length)fragment.append(elem('p','Belum ada pasangan. Tekan Tambah pertanyaan untuk mulai.','ns-help'));
    list.append(fragment);
  }
  function addQuestion(){const n=current();if(!n)return;if(n.recallCards.length>=10000){message('Daftar pertanyaan sangat panjang. Lanjutkan pada catatan baru.');return;}const id=crypto.randomUUID();update(C.edit(n,{recallCards:[...n.recallCards,{id,question:'',answer:'',review:{due:0,interval:0}}]}));renderQuestions(id);$('nsQuestions').lastElementChild?.querySelector('textarea')?.focus();}
  function renderEditor() {
    const n=current();$("nsEditor").hidden=!n;$("nsEmpty").hidden=Boolean(n);
    if(n){for(const [id,key] of [["nsTitle","title"],["nsBody","body"],["nsCollection","collection"]])$(id).value=n[key];$("nsTags").value=n.tags.join(", ");renderQuestions();renderSources();}else $('nsQuestions').replaceChildren();
  }
  function choose(id) {void flush().catch(()=>{});selected=id;const n=current();if(n){openGroups.add(n.sourceGroupKey||n.sources[0]?.key||'');openSessions.add(n.id);}renderEditor();renderList();}
  async function newNote() {
    if(!owner){message("Masuk ke akun Arbor Vitae untuk menulis catatan.");return;}
    try{await flush();const n=C.create();selected=n.id;update(n);renderEditor();$("nsTitle").focus();}catch{}
  }
  function onEdit() {
    const n=current();if(!n)return;
    update(C.edit(n,{title:$("nsTitle").value,body:$("nsBody").value,collection:$("nsCollection").value,tags:$("nsTags").value.split(",")}));
  }
  async function removeNote() {const n=current();if(!n||!confirm(`Pindahkan “${n.title||"Tanpa judul"}” ke sampah?`))return;update(C.edit(n,{deleted:true}));selected="";renderEditor();await flush().catch(()=>{});message("Catatan dipindah ke sampah. Gunakan Pulihkan sampah untuk mengembalikan.");}
  function download(content,name,type) {const url=URL.createObjectURL(new Blob([content],{type})),a=elem("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function exportBackup() {try{download(JSON.stringify(await C.backup(data),null,2),`NeuroScribe-backup-${new Date().toISOString().slice(0,10)}.json`,"application/json");message("Backup berisi catatan pribadi dalam teks terbuka. Simpan di tempat yang aman.");}catch(e){message(e.message);}}
  async function importBackup(file) {
    if(!file||!owner)return;
    try{if(file.size>16*1024*1024)throw Error("Backup maksimal 16 MB.");await flush();const uid=owner,generation=epoch;const imported=await C.restore(JSON.parse(await file.text()));if(generation!==epoch)return;
      if(!confirm(`Gabungkan ${imported.notes.filter(n=>!n.deleted).length} catatan dari backup? Catatan yang berbeda akan dipertahankan.`))return;
      const result=C.merge(data,imported);data=result.data;saveSoon();await flush();if(uid===owner){renderEditor();message(`Backup dipulihkan.${result.conflicts?` ${result.conflicts} salinan konflik dipertahankan.`:""}`);}
    }catch(e){message(e.message);}finally{$("nsImportFile").value="";}
  }
  function exportMarkdown() {const n=current();if(!n)return;const sources=n.sources.map(s=>`- ${s.title}${s.page?` (hlm. ${C.pageLabel(s)})`:""}${s.url?`: ${s.url}`:""}`).join("\n"),recall=n.recallCards.filter(card=>card.question||card.answer).map((card,i)=>`### Pertanyaan ${i+1}\n${card.question}\n\n${card.answer}`).join('\n\n');download(`# ${n.title}\n\n${n.body}\n\n## Sumber\n${sources}\n\n## Recall\n${recall}\n`,`${(n.title||"Catatan").replace(/[^\p{L}\p{N} -]/gu,"").slice(0,90)}.md`,"text/markdown;charset=utf-8");}
  async function exportPdf(){
    const n=current();if(!n)return;const uid=owner,generation=epoch;
    $("nsPdf").disabled=true;message("Menyiapkan PDF…");
    try{await flush();const blob=await window.ArborNeuroScribeOutput.pdf(structuredClone(n));if(uid!==owner||generation!==epoch)return;download(blob,`${(n.title||'Catatan').replace(/[^\p{L}\p{N} -]/gu,'').slice(0,90)}.pdf`,'application/pdf');message('PDF siap diunduh.');}
    catch(error){message(error.message);}finally{$("nsPdf").disabled=false;}
  }
  async function noteContext(query){
    const uid=owner,generation=epoch;if(!uid||bridge()?.isDemoMode?.())return '';
    await flush();const local=await readLocal(uid);if(uid!==owner||generation!==epoch)return '';
    const tokens=String(query||'').toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[];
    const ranked=local.notes.filter(n=>!n.deleted).map(n=>{const qa=n.recallCards.map(card=>card.question+' '+card.answer).join(' ').toLocaleLowerCase();return {n,score:tokens.reduce((score,t)=>score+(n.title.toLocaleLowerCase().includes(t)?5:0)+(n.body.toLocaleLowerCase().includes(t)?1:0)+(qa.includes(t)?2:0),0)};}).filter(x=>x.score>0||/catatan|neuroscribe/i.test(query)).sort((a,b)=>b.score-a.score||b.n.updatedAt.localeCompare(a.n.updatedAt)).slice(0,5);
    let budget=16000;return ranked.map(({n})=>{const content=`Judul: ${n.title}\nIsi: ${n.body}\nRecall: ${n.recallCards.filter(card=>card.question||card.answer).map(card=>card.question+'\n'+card.answer).join('\n\n')}\nSumber: ${n.sources.map(s=>s.title+(s.page?` hlm. ${C.pageLabel(s)}`:'')).join('; ')}`.slice(0,Math.min(6000,budget));budget-=content.length;return content;}).filter(Boolean).join('\n\n');
  }
  async function readNotes({note_id='',query='',offset=0,limit=5}={}){
    const uid=owner,generation=epoch;if(!uid||bridge()?.isDemoMode?.())throw Error('Masuk dengan akun aktif.');
    await flush();const local=await readLocal(uid);if(uid!==owner||generation!==epoch)throw Error('Sesi akun berubah.');
    const notes=local.notes.filter(n=>!n.deleted&&(!note_id||n.id===note_id)&&(!query||[n.title,n.body,...n.tags,...n.recallCards.flatMap(card=>[card.question,card.answer])].join(' ').toLocaleLowerCase().includes(query.toLocaleLowerCase())));
    if(note_id){if(!notes.length)throw Error('Catatan tidak ditemukan.');return {note:structuredClone(notes[0])};}
    const start=Math.max(0,Math.floor(offset)),size=Math.max(1,Math.min(20,Math.floor(limit)));
    return {records:notes.slice(start,start+size).map(n=>({id:n.id,title:n.title,collection:n.collection,tags:n.tags,updatedAt:n.updatedAt})),next_offset:start+size<notes.length?start+size:null};
  }
  async function api(path,options={}) {
    if(bridge()?.isDemoMode?.())throw Error("Sinkronisasi tidak tersedia di Mode Demo.");
    const response=await bridge().requestNeuroScribe(path,options),result=await response.json();
    if(!response.ok||!result.ok)throw Object.assign(Error(result.error?.message||"Permintaan belum dapat diproses."),{status:response.status});return result;
  }
  async function refreshAccess() {
    const generation=epoch;$("nsSyncButton").disabled=true;
    if(!owner){$("nsSyncStatus").textContent="Masuk untuk membuka catatan akun ini.";return;}
    if(navigator.onLine===false){$("nsSyncStatus").textContent="Offline. Catatan tetap tersimpan di perangkat.";return;}
    try{const result=await api("/api/neuroscribe/status");if(generation!==epoch)return;$("nsSyncButton").disabled=!result.allowed;$("nsSyncStatus").textContent=result.allowed?"Sinkronisasi tersedia. Gunakan frasa rahasia yang sama di setiap perangkat.":"Sinkronisasi terkunci. Catatan lokal tetap aktif; akses server dibuka melalui System Maintainer.";}
    catch{if(generation===epoch)$("nsSyncStatus").textContent="Status sinkronisasi belum dapat diperiksa. Catatan lokal tetap aktif.";}
  }
  async function sync() {
    if(syncBusy||!owner)return;
    const generation=epoch,uid=owner,secret=$("nsPassphrase").value;$("nsPassphrase").value="";
    if(secret.length<12){$("nsSyncDialogStatus").textContent="Gunakan frasa rahasia minimal 12 karakter.";return;}
    passphrase=secret;syncBusy=true;$("nsSyncConfirm").disabled=true;$("nsSyncDialogStatus").textContent="Mengenkripsi dan menggabungkan catatan…";
    try {
      await flush();const remote=await api("/api/neuroscribe/vault");if(generation!==epoch)return;
      const other=remote.envelope?await C.decrypt(remote.envelope,passphrase,uid):{schema:C.SCHEMA,notes:[]};if(generation!==epoch)return;
      const merged=C.merge(data,other);data=merged.data;saveSoon();await flush();if(generation!==epoch)return;
      const envelope=await C.encrypt(data,passphrase,uid,remote.envelope?.salt);if(generation!==epoch)return;
      const result=await api("/api/neuroscribe/vault",{method:"PUT",body:{revision:remote.revision,envelope}});if(generation!==epoch)return;
      $("nsSyncDialog").close();renderEditor();message(`Sinkronisasi selesai${merged.conflicts?`; ${merged.conflicts} salinan konflik disimpan`:""}.`);$("nsSyncStatus").textContent=`Sinkron terakhir ${new Date(result.synced_at).toLocaleString("id-ID")}.`;
    } catch(e) {if(generation===epoch)$("nsSyncDialogStatus").textContent=e.message;}
    finally {passphrase="";syncBusy=false;$("nsSyncConfirm").disabled=false;}
  }
  function recall() {
    reviewNote=active().flatMap(n=>n.recallCards.filter(card=>card.question.trim()&&card.review.due<=Date.now()).map(card=>({noteId:n.id,cardId:card.id,question:card.question,answer:card.answer,body:n.body,due:card.review.due,owner}))).sort((a,b)=>a.due-b.due)[0];
    if(!reviewNote){message("Belum ada pertanyaan yang jatuh tempo. Tambahkan pertanyaan dan jawaban di bagian Recall.");return;}
    $("nsRecallQuestion").textContent=reviewNote.question;$("nsRecallAnswer").textContent=reviewNote.answer||reviewNote.body;$("nsRecallAnswer").hidden=true;$("nsRecallGrades").hidden=true;$("nsRecallReveal").hidden=false;$("nsRecallDialog").showModal();
  }
  function grade(remembered) {if(!reviewNote||reviewNote.owner!==owner)return;const n=data.notes.find(x=>x.id===reviewNote.noteId),card=n?.recallCards.find(value=>value.id===reviewNote.cardId);if(!n||n.deleted||!card)return;const interval=remembered?Math.min(365,Math.max(1,card.review.interval*2)):0;update(C.edit(n,{recallCards:n.recallCards.map(value=>value.id===card.id?{...value,review:{interval,due:Date.now()+(remembered?interval*86400000:600000)}}:value)}));$("nsRecallDialog").close();reviewNote=null;message(remembered?`Ulangi dalam ${interval} hari.`:"Ulangi lagi dalam 10 menit.");}
  async function reset() {
    const uid=bridge()?.getCurrentUser?.()?.id||"";if(uid===owner)return;
    openGroups.clear();openSessions.clear();persistedVersions.clear();
    if(dirty)void flush().catch(()=>{});epoch++;captureSession++;owner=uid;passphrase="";selected="";data={schema:C.SCHEMA,notes:[]};pending=new Set();dirty=false;overlaySource=null;captureBase=null;captureInitial=null;clearTimeout(timer);clearTimeout(listTimer);window.ArborNeuroScribeWindow?.reset();
    $("nsOverlay").hidden=true;$("nsSyncDialog").close();$("nsRecallDialog").close();$("nsPassphrase").value="";$("nsOverlayBody").value="";$("nsOverlayTitle").value="";$("nsOverlayPages").value='';
    $("nsNew").disabled=!owner;$("nsImport").disabled=!owner;renderEditor();renderList();message(owner?"Memuat catatan perangkat…":"Masuk ke akun Arbor Vitae untuk membuka catatan.");
    const generation=epoch;if(owner)try{data=await readLocal(owner);if(generation!==epoch)return;for(const n of data.notes)persistedVersions.set(n.id,n.version);renderList();message(bridge()?.isDemoMode?.()?"Mode Demo: catatan contoh tidak dapat diubah.":"Catatan pribadi. Hilangkan identitas pasien sebelum mencatat kasus.");$("nsNew").disabled=bridge()?.isDemoMode?.()===true;$("nsImport").disabled=bridge()?.isDemoMode?.()===true;}catch(e){if(generation===epoch)message(e.message);}
    if(generation===epoch)void refreshAccess();
  }
  function capture(source,trigger,noteId='') {
    if(!owner||bridge()?.isDemoMode?.()){message("Masuk dengan akun aktif untuk mencatat sumber.");return;}
    const identity=noteId?'note:'+noteId:C.source(source).key;
    const anchor=trigger||document.activeElement,fullscreen=document.fullscreenElement;
    const host=anchor?.closest?.('dialog[open]')||(fullscreen?.contains(anchor)?fullscreen:null)||anchor?.closest?.('#learningDocumentReader')||anchor?.closest?.('[role="dialog"]')||document.body;
    if(!$("nsOverlay").hidden){
      if(identity===overlayIdentity){host.append($("nsOverlay"));window.ArborNeuroScribeWindow?.open();$("nsOverlayBody").focus();return;}
      const changed=captureInitial&&['Title','Body','Pages'].some(key=>$("nsOverlay"+key).value!==captureInitial[key]);
      if(changed&&!confirm('Ganti sumber dan buang perubahan catatan yang belum disimpan?'))return;
    }
    captureSession++;overlayIdentity=identity;overlaySource=C.source({...source,page:0,pageEnd:0});overlayTrigger=trigger||document.activeElement;
    host.append($("nsOverlay"));$("nsOverlayStatus").textContent="";
    const existing=noteId?active().find(n=>n.id===noteId):null;
    captureBase=existing?structuredClone(existing):null;
    $("nsOverlay").dataset.noteId=existing?.id||"";$("nsOverlayTitle").value=existing?.title||overlaySource.title||"Catatan sumber";$("nsOverlayBody").value=existing?.body||"";
    $("nsOverlayPages").value=noteId?C.pageLabel(source):'';$("nsOverlayPages").closest('label').hidden=!source;$("nsOverlayPageHelp").hidden=!source;$("nsOverlayPages").setCustomValidity('');$("nsOverlaySave").disabled=false;
    captureInitial={Title:$("nsOverlayTitle").value,Body:$("nsOverlayBody").value,Pages:$("nsOverlayPages").value};
    $("nsOverlayContext").textContent=source?`${overlaySource.menu||"Sumber"} • ${overlaySource.title}`:'Catatan pribadi NeuroScribe';$("nsOverlay").hidden=false;window.ArborNeuroScribeWindow?.open();$("nsOverlayBody").focus();
  }
  async function saveCapture() {
    if(!owner||!overlaySource||$("nsOverlaySave").disabled)return;
    let range;try{range=C.parsePages($("nsOverlayPages").value);}catch(error){$("nsOverlayPages").setCustomValidity(error.message);$("nsOverlayPages").reportValidity();return;}
    const uid=owner,generation=epoch,session=captureSession,source=C.source({...overlaySource,...range}),draft={title:$("nsOverlayTitle").value,body:$("nsOverlayBody").value},original={...draft,pages:$("nsOverlayPages").value},baseNote=captureBase,sourceNoteId=$("nsOverlay").dataset.noteId;
    $("nsOverlaySave").disabled=true;
    try{
    await flush();const local=await readLocal(uid);if(uid!==owner||generation!==epoch)return;data=C.merge(data,local).data;for(const n of local.notes)if(!pending.has(n.id)&&data.notes.find(value=>value.id===n.id)?.version===n.version)persistedVersions.set(n.id,n.version);
    const existing=sourceNoteId?active().find(n=>n.id===sourceNoteId):null,sources=[...(existing?.sources||[])];
    if((source.key||source.url||source.documentId)&&!sources.some(s=>s.url===source.url&&s.documentId===source.documentId&&s.page===source.page&&s.pageEnd===source.pageEnd))sources.push(source);
    if(existing&&existing.version!==baseNote?.version&&existing.body!==draft.body){const addition=baseNote&&draft.body.startsWith(baseNote.body)?draft.body.slice(baseNote.body.length):draft.body;draft.body=existing.body+(addition.trim()?`\n\n${addition.trim()}`:'');}
    const fields={...draft,sources,sourceGroupKey:existing?.sourceGroupKey||source.key};
    if(uid!==owner||generation!==epoch)return;
    const n=existing?C.edit(existing,fields):C.create(fields);update(n);await flush();if(uid!==owner||generation!==epoch||session!==captureSession)return;
    if(selected===n.id)renderEditor();
    if($("nsOverlayTitle").value===original.title&&$("nsOverlayBody").value===original.body&&$("nsOverlayPages").value===original.pages)closeCapture();
    else{captureBase=structuredClone(n);$("nsOverlay").dataset.noteId=n.id;$("nsOverlayStatus").textContent='Versi sebelumnya tersimpan. Ada perubahan baru; tekan Simpan kembali.';}
    bridge()?.notify?.("Catatan sumber tersimpan di NeuroScribe.");
    }catch(e){if(generation===epoch&&session===captureSession)$("nsOverlayStatus").textContent=e.message;}finally{if(session===captureSession)$("nsOverlaySave").disabled=false;}
  }
  function closeCapture() {captureSession++;captureInitial=null;overlayIdentity='';$("nsOverlay").hidden=true;$("nsOverlayBody").value="";$("nsOverlayPages").value='';$("nsOverlaySave").disabled=false;overlaySource=null;overlayTrigger?.focus?.();}
  async function loadPolicy() {
    const status=$("nsMaintainerStatus");status.textContent="Memuat akses sinkronisasi…";
    try{const result=await api("/api/maintainer-neuroscribe");policy=result.policy;policyRevision=result.revision;$("nsPublicAccess").checked=policy.public_enabled;const uid=$("nsTargetUser").value.trim();$("nsUserAccess").value=Object.hasOwn(policy.users,uid)?String(policy.users[uid]):"default";status.textContent=`Akses non-admin secara umum: ${policy.public_enabled?"terbuka":"terkunci"}. ${Object.keys(policy.users).length} izin personal. Admin tetap memiliki akses sinkronisasi.`;}catch(e){status.textContent=e.message;}
  }
  async function savePolicy(action) {
    const status=$("nsMaintainerStatus");if(!policy){status.textContent="Muat kebijakan sebelum mengubah akses.";return;}
    try{const body={action,revision:policyRevision,enabled:action==="global"?$("nsPublicAccess").checked:$("nsUserAccess").value==="default"?null:$("nsUserAccess").value==="true",user_id:$("nsTargetUser").value.trim()};const result=await api("/api/maintainer-neuroscribe",{method:"POST",body});policy=result.policy;policyRevision=result.revision;status.textContent=`Akses diperbarui. Audit ${result.audit_logged?"tercatat":"belum terkonfirmasi"}.`;void refreshAccess();}catch(e){status.textContent=e.message;}
  }
  function bind() {
    $("nsNew").addEventListener("click",()=>void newNote());$("nsSearch").addEventListener("input",renderList);$("nsFilter").addEventListener("change",renderList);
    $("nsFloat").addEventListener('click',event=>{const n=current();if(n)capture(n.sources[0]||null,event.currentTarget,n.id);});
    $("nsPrint").addEventListener("click",()=>{const n=current();if(n)try{window.ArborNeuroScribeOutput.print(n);}catch(error){message(error.message);}});$("nsPdf").addEventListener("click",()=>void exportPdf());
    for(const id of ["nsTitle","nsBody","nsCollection","nsTags"])$(id).addEventListener("input",onEdit);
    $('nsAddQuestion').addEventListener('click',addQuestion);
    $("nsDelete").addEventListener("click",()=>void removeNote());$("nsBackup").addEventListener("click",()=>void exportBackup());$("nsMarkdown").addEventListener("click",exportMarkdown);
    $("nsImport").addEventListener("click",()=>$("nsImportFile").click());$("nsImportFile").addEventListener("change",e=>void importBackup(e.target.files[0]));
    $("nsTrash").addEventListener("click",()=>{const trash=data.notes.filter(n=>n.deleted);if(!trash.length){message("Sampah kosong.");return;}if(confirm(`Pulihkan ${trash.length} catatan dari sampah?`)){for(const n of trash)update(C.edit(n,{deleted:false}));renderList();message("Catatan dipulihkan.");}});
    $("nsTemplate").addEventListener("change",e=>{const n=current(),v=e.target.value;if(!n||!v)return;if(n.body&&!confirm("Tambahkan kerangka di akhir catatan ini?")){e.target.value="";return;}const templates={concept:"## Definisi\n\n## Mekanisme\n\n## Manifestasi\n\n## Mengapa demikian?\n\n## Rujukan\n",clinical:"## Keluhan dan data anonim\n\n## Diagnosis banding\n\n## Penalaran klinis\n\n## Pemeriksaan\n\n## Prinsip tatalaksana\n\n## Rujukan\n",lecture:"## Tujuan belajar\n\n## Konsep inti\n\n## Penekanan dosen\n\n## Hal yang belum dipahami\n\n## Rujukan\n"};update(C.edit(n,{body:n.body+(n.body?"\n\n":"")+templates[v]}));renderEditor();e.target.value="";});
    $("nsAddSource").addEventListener("click",()=>{const n=current();if(!n)return;let range;try{range=C.parsePages($("nsSourcePages").value);}catch(error){message(error.message);return;}const url=$("nsSourceUrl").value.trim(),title=$("nsSourceTitle").value.trim();const s=C.source({url,title,menu:"Manual",...range});if(!s.url){message("Masukkan URL http atau https yang valid.");return;}update(C.edit(n,{sources:[...n.sources,s]}));$("nsSourceUrl").value="";$("nsSourceTitle").value="";$("nsSourcePages").value='';renderSources();});
    $("nsRefreshAccess").addEventListener("click",()=>void refreshAccess());$("nsSyncButton").addEventListener("click",()=>{$("nsSyncDialogStatus").textContent="";$("nsSyncDialog").showModal();$("nsPassphrase").focus();});$("nsSyncConfirm").addEventListener("click",()=>void sync());$("nsSyncCancel").addEventListener("click",()=>$("nsSyncDialog").close());
    $("nsSyncDialog").addEventListener("close",()=>{$("nsPassphrase").value="";});
    $("nsRecall").addEventListener("click",recall);$("nsRecallReveal").addEventListener("click",()=>{$("nsRecallAnswer").hidden=false;$("nsRecallGrades").hidden=false;$("nsRecallReveal").hidden=true;});$("nsRecallAgain").addEventListener("click",()=>grade(false));$("nsRecallGood").addEventListener("click",()=>grade(true));$("nsRecallClose").addEventListener("click",()=>$("nsRecallDialog").close());
    $("nsOverlaySave").addEventListener("click",()=>void saveCapture());$("nsOverlayClose").addEventListener("click",()=>{if(confirm("Tutup catatan sumber tanpa menyimpan perubahan?"))closeCapture();});
    $("nsOverlayPages").addEventListener('input',()=>$("nsOverlayPages").setCustomValidity(''));
    $("nsPolicyLoad").addEventListener("click",()=>void loadPolicy());$("nsPolicyGlobal").addEventListener("click",()=>void savePolicy("global"));$("nsPolicyUser").addEventListener("click",()=>void savePolicy("user"));$("nsTargetUser").addEventListener("change",()=>{if(policy){const uid=$("nsTargetUser").value.trim();$("nsUserAccess").value=Object.hasOwn(policy.users,uid)?String(policy.users[uid]):"default";}});
    window.addEventListener("acms:session-change",()=>void reset());window.addEventListener("online",()=>void refreshAccess());window.addEventListener("offline",()=>void refreshAccess());
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")void flush().catch(()=>{});});
    window.addEventListener("beforeunload",event=>{if(dirty){void flush().catch(()=>{});event.preventDefault();event.returnValue="";}});
    window.addEventListener("arbor:neuroscribe-capture",event=>capture(event.detail?.source,event.detail?.trigger));
    void reset();
  }
  window.ArborNeuroScribe=Object.freeze({version:"neuroscribe-072",capture,flush,refreshAccess,noteContext,readNotes});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
})();
