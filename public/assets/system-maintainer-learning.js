(() => {
  "use strict";
  const VERSION="learning-catalog-017-encephalon-2d-a";
  const $=(id)=>document.getElementById(id);
  const bridge=()=>window.ACMS_APP_BRIDGE;
  let catalogDraft=null,catalogUpdatedAt=null,selectedBlockId="";

  const badge=(text,type="neutral")=>{const node=$("systemMaintainerLearningBadge");if(!node)return;node.textContent=text;node.className="status-badge "+type;};
  const status=(text)=>{const node=$("systemMaintainerLearningStatus");if(node)node.textContent=text;};
  const catalogBadge=(text,type="neutral")=>{const node=$("systemMaintainerLearningCatalogBadge");if(!node)return;node.textContent=text;node.className="status-badge "+type;};
  const catalogStatus=(text)=>{const node=$("systemMaintainerLearningCatalogStatus");if(node)node.textContent=text;};
  const libraryBookStatus=(text,type="neutral")=>{
    const node=$("systemMaintainerLibraryBookStatus");if(node){node.textContent=text;node.dataset.kind=type;}
    const badgeNode=$("systemMaintainerLibraryBookBadge");if(badgeNode){badgeNode.textContent=type==="working"?"Menyimpan…":type==="success"?"Tersimpan":type==="warning"?"Perlu diperiksa":"Siap";badgeNode.className="status-badge "+(type==="success"?"success":type==="warning"?"warning":"neutral");}
  };
  const date=(value)=>value?new Date(value).toLocaleDateString("id-ID",{dateStyle:"medium"}):"Lifetime";
  const clone=(value)=>JSON.parse(JSON.stringify(value));
  const uid=(prefix)=>prefix+"-"+(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(16).slice(2)).slice(0,36);
  const normalizeOrders=(items)=>items.forEach((item,index)=>{item.order=(index+1)*10;});

  function select(item){
    $("systemMaintainerLearningTargetUserId").value=item.user_id||"";
    $("systemMaintainerLearningStudentName").value=item.learning?.student_name||item.display_name||"";
    status("Target dipilih: "+(item.email||item.user_id));
  }
  function render(items=[]){
    const root=$("systemMaintainerLearningList");if(!root)return;root.replaceChildren();
    if(!items.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="Belum ada peserta Ruang Sinaps aktif atau tercatat.";root.appendChild(empty);return;}
    for(const item of items){
      const card=document.createElement("section"),meta=document.createElement("div"),selectButton=document.createElement("button"),learning=item.learning||{};
      card.className="system-maintainer-payment-item";meta.className="system-maintainer-payment-meta";
      const lines=[
        (learning.student_name||item.display_name||"Tanpa nama")+" · "+(item.email||item.user_id),
        "Status: "+(learning.status||"LOCKED"),
        learning.valid_until?"Aktif sampai: "+date(learning.valid_until):"Masa akses: Lifetime",
        learning.grant_method?"Metode: "+learning.grant_method:""
      ];
      for(const text of lines){if(!text)continue;const line=document.createElement("span");line.textContent=text;meta.appendChild(line);}
      selectButton.type="button";selectButton.className="button";selectButton.textContent="Pilih akun";selectButton.addEventListener("click",()=>select(item));
      card.append(meta,selectButton);root.appendChild(card);
    }
  }
  async function request(path,options){
    const response=await bridge()?.requestAIMaintainer?.(path,options);
    const data=await response?.json?.().catch(()=>null);
    if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Arbor Vitae Learning belum dapat diproses."),{status:response?.status,code:data?.error?.code});
    return data;
  }
  async function loadAccess(){
    badge("Memuat…");
    try{
      const data=await request("/api/maintainer-learning",{method:"GET"});
      render(data.accounts||[]);
      status(String((data.accounts||[]).length)+" akun Ruang Sinaps dimuat"+(data.truncated?" (dibatasi)":"")+".");
      badge("Dimuat","success");
      return data;
    }catch(error){
      status("Daftar Ruang Sinaps gagal dimuat: "+(error.message||error));
      badge(error?.status===403?"Terkunci":"Gagal","warning");
      return null;
    }
  }
  async function createToken(){
    const button=$("systemMaintainerLearningCreateTokenButton"),months=Number($("systemMaintainerLearningTokenMonths")?.value||0),label=String($("systemMaintainerLearningTokenLabel")?.value||"").trim();
    if(!Number.isInteger(months)||months<1||months>60){status("Masa token harus 1–60 bulan.");return;}
    const old=button.textContent;button.disabled=true;button.textContent="Membuat…";badge("Membuat…");
    try{
      const data=await request("/api/maintainer-learning",{method:"POST",body:{action:"CREATE_TOKEN",duration_months:months,label}});
      $("systemMaintainerLearningTokenValue").textContent=data.token||"";
      $("systemMaintainerLearningTokenResult").classList.remove("hidden");
      status("Token "+data.duration_months+" bulan dibuat. Salin token sebelum meninggalkan halaman.");
      badge("Token dibuat","success");
    }catch(error){status("Token tidak dibuat: "+(error.message||error));badge(error?.status===403?"Ditolak":"Gagal","warning");}
    finally{button.disabled=false;button.textContent=old;}
  }
  async function changeAccess(action){
    const target=String($("systemMaintainerLearningTargetUserId")?.value||"").trim(),name=String($("systemMaintainerLearningStudentName")?.value||"").trim(),months=Number($("systemMaintainerLearningGrantMonths")?.value||0);
    const button=$(action==="GRANT"?"systemMaintainerLearningGrantButton":action==="SET_WINDOW"?"systemMaintainerLearningSetWindowButton":"systemMaintainerLearningRevokeButton");
    if(!target){status("ID akun target wajib diisi.");return;}
    if(["GRANT","SET_WINDOW"].includes(action)&&(!name||!Number.isInteger(months)||months<1||months>60)){status("Nama peserta dan masa 1–60 bulan wajib diisi.");return;}
    const old=button.textContent;button.disabled=true;button.textContent="Memproses…";badge("Memproses…");
    try{
      const data=await request("/api/maintainer-learning",{method:"POST",body:{action,user_id:target,student_name:name,duration_months:months}});
      status(action==="REVOKE"?"Akses Ruang Sinaps telah dicabut.":(action==="SET_WINDOW"?"Masa akses ditetapkan":"Akses Ruang Sinaps aktif")+" sampai "+date(data.access?.services?.learning?.valid_until)+".");
      badge("Diterapkan","success");await loadAccess();
    }catch(error){status("Perubahan tidak diterapkan: "+(error.message||error));badge(error?.status===403?"Ditolak":"Gagal","warning");}
    finally{button.disabled=false;button.textContent=old;}
  }

  function selectedBlock(){return catalogDraft?.blocks?.find(block=>block.id===selectedBlockId)||catalogDraft?.blocks?.[0]||null;}
  function renderCatalogBlock(){
    const selectNode=$("systemMaintainerLearningCatalogBlockSelect"),nameNode=$("systemMaintainerLearningCatalogBlockName"),activeNode=$("systemMaintainerLearningCatalogBlockActive"),root=$("systemMaintainerLearningCatalogSubjectList");
    if(!catalogDraft||!selectNode||!root)return;
    if(!catalogDraft.blocks.some(block=>block.id===selectedBlockId))selectedBlockId=catalogDraft.blocks[0]?.id||"";
    selectNode.replaceChildren();
    for(const block of catalogDraft.blocks){const option=document.createElement("option");option.value=block.id;option.textContent=block.name+(block.active===false?" (nonaktif)":"");selectNode.appendChild(option);}
    selectNode.value=selectedBlockId;
    const block=selectedBlock();
    if(nameNode)nameNode.value=block?.name||"";
    if(activeNode)activeNode.checked=block?.active!==false;
    root.replaceChildren();
    if(!block){const p=document.createElement("p");p.className="muted";p.textContent="Belum ada blok.";root.appendChild(p);return;}
    for(const [index,subject] of (block.subjects||[]).entries()){
      const row=document.createElement("div"),input=document.createElement("input"),actions=document.createElement("div"),active=document.createElement("label"),toggle=document.createElement("input"),up=document.createElement("button"),down=document.createElement("button");
      row.className="learning-catalog-admin-row";input.type="text";input.maxLength=100;input.value=subject.name||"";input.setAttribute("aria-label","Nama mata pelajaran");
      input.addEventListener("input",()=>{subject.name=input.value.slice(0,100);});
      actions.className="learning-catalog-admin-actions";active.className="checkbox-label";toggle.type="checkbox";toggle.checked=subject.active!==false;toggle.addEventListener("change",()=>{subject.active=toggle.checked;});active.append(toggle,document.createTextNode(" Aktif"));
      up.type="button";up.className="button";up.textContent="↑";up.setAttribute("aria-label","Naikkan mata pelajaran");up.disabled=index===0;up.addEventListener("click",()=>moveSubject(index,-1));
      down.type="button";down.className="button";down.textContent="↓";down.setAttribute("aria-label","Turunkan mata pelajaran");down.disabled=index===(block.subjects.length-1);down.addEventListener("click",()=>moveSubject(index,1));
      actions.append(active,up,down);row.append(input,actions);root.appendChild(row);
    }
  }
  function renderCatalog(){
    if(!catalogDraft)return;
    normalizeOrders(catalogDraft.blocks);
    for(const block of catalogDraft.blocks)normalizeOrders(block.subjects||[]);
    renderCatalogBlock();
  }
  function moveBlock(direction){
    const blocks=catalogDraft?.blocks||[],index=blocks.findIndex(block=>block.id===selectedBlockId),next=index+direction;
    if(index<0||next<0||next>=blocks.length)return;
    [blocks[index],blocks[next]]=[blocks[next],blocks[index]];normalizeOrders(blocks);renderCatalog();
  }
  function moveSubject(index,direction){
    const block=selectedBlock(),subjects=block?.subjects||[],next=index+direction;
    if(index<0||next<0||next>=subjects.length)return;
    [subjects[index],subjects[next]]=[subjects[next],subjects[index]];normalizeOrders(subjects);renderCatalogBlock();
  }
  function addBlock(){
    if(!catalogDraft)return;
    const id=uid("block"),number=(catalogDraft.blocks?.length||0)+1;
    catalogDraft.blocks.push({id,name:"Blok baru "+number,active:true,order:number*10,subjects:[]});
    selectedBlockId=id;renderCatalog();catalogStatus("Blok baru ditambahkan ke draft. Simpan katalog untuk menerapkan.");
    $("systemMaintainerLearningCatalogBlockName")?.focus();
  }
  function addSubject(){
    const block=selectedBlock(),input=$("systemMaintainerLearningCatalogNewSubject"),name=String(input?.value||"").replace(/\s+/g," ").trim().slice(0,100);
    if(!block||!name){catalogStatus("Pilih blok dan isi nama mata pelajaran.");return;}
    block.subjects=Array.isArray(block.subjects)?block.subjects:[];
    block.subjects.push({id:uid("subject"),name,active:true,order:(block.subjects.length+1)*10});
    input.value="";renderCatalogBlock();catalogStatus("Mata pelajaran ditambahkan ke draft. Simpan katalog untuk menerapkan.");
  }
  function syncSelectedBlockFields(){
    const block=selectedBlock();if(!block)return;
    const name=String($("systemMaintainerLearningCatalogBlockName")?.value||"").replace(/\s+/g," ").trim().slice(0,100);
    if(name)block.name=name;
    block.active=$("systemMaintainerLearningCatalogBlockActive")?.checked!==false;
  }
  async function loadCatalog(){
    catalogBadge("Memuat…");
    try{
      const data=await request("/api/maintainer-learning?scope=catalog",{method:"GET"});
      catalogDraft=clone(data.catalog||{blocks:[]});catalogUpdatedAt=data.catalog?.updated_at||null;selectedBlockId=catalogDraft.blocks?.[0]?.id||"";
      renderCatalog();catalogStatus(String(catalogDraft.blocks?.length||0)+" blok dimuat.");catalogBadge("Dimuat","success");return data;
    }catch(error){catalogStatus("Katalog gagal dimuat: "+(error.message||error));catalogBadge(error?.status===403?"Terkunci":"Gagal","warning");return null;}
  }
  async function saveCatalog(){
    const button=$("systemMaintainerLearningCatalogSave");if(!catalogDraft||!button)return;
    syncSelectedBlockFields();
    for(const block of catalogDraft.blocks||[]){block.name=String(block.name||"").replace(/\s+/g," ").trim().slice(0,100);for(const subject of block.subjects||[])subject.name=String(subject.name||"").replace(/\s+/g," ").trim().slice(0,100);}
    const old=button.textContent;button.disabled=true;button.textContent="Menyimpan…";catalogBadge("Menyimpan…");
    try{
      const data=await request("/api/maintainer-learning",{method:"POST",body:{action:"SAVE_CATALOG",catalog:catalogDraft,expected_updated_at:catalogUpdatedAt}});
      catalogDraft=clone(data.catalog);catalogUpdatedAt=data.catalog?.updated_at||null;renderCatalog();catalogStatus("Katalog Learning tersimpan dan siap dibaca pengguna.");catalogBadge("Tersimpan","success");
    }catch(error){catalogStatus(error?.code==="LEARNING_CATALOG_CONFLICT"?"Katalog berubah di server. Muat ulang sebelum menyimpan lagi.":"Katalog tidak disimpan: "+(error.message||error));catalogBadge("Gagal","warning");}
    finally{button.disabled=false;button.textContent=old;}
  }
  async function saveLibraryBook(event){
    event.preventDefault();
    const form=event.currentTarget,button=$("systemMaintainerLibraryBookSubmit");
    const source=String($("systemMaintainerLibraryBookSource")?.value||"").trim();
    if(!source){libraryBookStatus("Link Google Drive PDF wajib diisi.","warning");$("systemMaintainerLibraryBookSource")?.focus();return;}
    const payload={
      source,
      title:String($("systemMaintainerLibraryBookTitle")?.value||"").trim(),
      author_text:String($("systemMaintainerLibraryBookAuthor")?.value||"").trim(),
      edition:String($("systemMaintainerLibraryBookEdition")?.value||"").trim(),
      description:String($("systemMaintainerLibraryBookDescription")?.value||"").trim()
    };
    const old=button?.textContent||"Tambahkan & Terbitkan Buku";
    if(button){button.disabled=true;button.textContent="Memvalidasi & menyimpan…";}
    libraryBookStatus("Memvalidasi PDF Google Drive dan membuat buku…","working");
    try{
      const data=await request("/api/learning/library/admin-books",{method:"POST",body:payload});
      const book=data?.book||{},sourceInfo=data?.source||{};
      const result=$("systemMaintainerLibraryBookResult");
      if(result){
        $("systemMaintainerLibraryBookResultTitle").textContent=String(book.title||"Tanpa judul");
        $("systemMaintainerLibraryBookResultId").textContent=String(book.id||"");
        $("systemMaintainerLibraryBookResultSource").textContent=sourceInfo.configured===true?"Google Drive PDF tersimpan privat":"Sumber belum terkonfirmasi";
        result.classList.remove("hidden");
      }
      form.reset();
      libraryBookStatus("Buku berhasil diterbitkan ke General Library. Link Google Drive tidak ditampilkan kembali.","success");
    }catch(error){
      libraryBookStatus("Buku belum ditambahkan: "+(error.message||error),"warning");
    }finally{
      if(button){button.disabled=false;button.textContent=old;}
    }
  }

  async function load(){const [access,catalog]=await Promise.all([loadAccess(),loadCatalog()]);return {access,catalog};}

  function bind(){
    $("systemMaintainerLearningRefreshButton")?.addEventListener("click",()=>void loadAccess());
    $("systemMaintainerLearningCreateTokenButton")?.addEventListener("click",()=>void createToken());
    $("systemMaintainerLearningGrantButton")?.addEventListener("click",()=>void changeAccess("GRANT"));
    $("systemMaintainerLearningSetWindowButton")?.addEventListener("click",()=>void changeAccess("SET_WINDOW"));
    $("systemMaintainerLearningRevokeButton")?.addEventListener("click",()=>void changeAccess("REVOKE"));
    $("systemMaintainerLearningCatalogBlockSelect")?.addEventListener("change",event=>{syncSelectedBlockFields();selectedBlockId=String(event.target.value||"");renderCatalogBlock();});
    $("systemMaintainerLearningCatalogBlockName")?.addEventListener("input",()=>{const block=selectedBlock();if(block)block.name=String($("systemMaintainerLearningCatalogBlockName").value||"").slice(0,100);});
    $("systemMaintainerLearningCatalogBlockActive")?.addEventListener("change",()=>{const block=selectedBlock();if(block)block.active=$("systemMaintainerLearningCatalogBlockActive").checked;});
    $("systemMaintainerLearningCatalogAddBlock")?.addEventListener("click",addBlock);
    $("systemMaintainerLearningCatalogMoveBlockUp")?.addEventListener("click",()=>moveBlock(-1));
    $("systemMaintainerLearningCatalogMoveBlockDown")?.addEventListener("click",()=>moveBlock(1));
    $("systemMaintainerLearningCatalogAddSubject")?.addEventListener("click",addSubject);
    $("systemMaintainerLearningCatalogNewSubject")?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();addSubject();}});
    $("systemMaintainerLearningCatalogSave")?.addEventListener("click",()=>void saveCatalog());
    $("systemMaintainerLearningCatalogReload")?.addEventListener("click",()=>void loadCatalog());
    $("systemMaintainerLibraryBookForm")?.addEventListener("submit",event=>void saveLibraryBook(event));
    window.addEventListener("acms:system-maintainer-card-change",event=>{if(event.detail?.card_id==="systemMaintainerCardLearning"&&bridge()?.isSystemMaintainerUnlocked?.())void load();});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
  window.ACMSSystemMaintainerLearning=Object.freeze({version:VERSION,load,loadCatalog});
})();
