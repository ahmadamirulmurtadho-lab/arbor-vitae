(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const CACHE_PREFIX="arbor.thalamus.v1.";
  const ACCESS={free:"Free",login_required:"Login",membership_required:"Membership",paid:"Paid",access_varies:"Mixed",unverified:"Unknown",freemium:"Freemium"};
  const state={userId:"",generation:0,catalog:null,favorites:new Set(),pending:new Map(),subjects:new Set(),group:"all",jurisdiction:"all",query:"",detail:"",detailTrigger:null,canManage:false,adminOpen:false,loaded:false,syncing:null,returnScroll:0};
  let browserDialog,browserFrame,browserMessage,browserTrigger,browserScroll=0;
  const bridge=()=>window.ACMS_APP_BRIDGE;
  const request=(path,options)=>bridge()?.requestThalamus?.(path,options);
  const storageKey=()=>CACHE_PREFIX+state.userId;
  const node=(tag,className,text)=>{const item=document.createElement(tag);if(className)item.className=className;if(text!==undefined)item.textContent=String(text);return item;};
  const status=text=>{const target=$("thalamusStatus");if(target)target.textContent=text;};
  const setAdminStatus=text=>{const target=$("thalamusAdminStatus");if(target)target.textContent=text;};

  function safeUrl(value){
    try{
      const url=new URL(value),host=url.hostname.toLowerCase();
      if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash||!host.includes(".")||
         /(?:^|\.)(?:localhost|local|internal|test|example|invalid)$/.test(host)||/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.includes(":"))return null;
      return url;
    }catch{return null;}
  }
  function cache(){
    if(!state.userId)return;
    try{localStorage.setItem(storageKey(),JSON.stringify({catalog:state.catalog,favorites:[...state.favorites],pending:Object.fromEntries(state.pending),view:{query:state.query,subjects:[...state.subjects],group:state.group,jurisdiction:state.jurisdiction,scroll:state.returnScroll}}));}catch{}
  }
  function loadCache(){
    if(!state.userId)return false;
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey())||"null");
      if(!saved||!Array.isArray(saved.catalog?.resources)||!Array.isArray(saved.catalog?.categories))return false;
      state.catalog=saved.catalog;
      state.favorites=new Set((Array.isArray(saved.favorites)?saved.favorites:[]).filter(x=>typeof x==="string"));
      state.pending=new Map(Object.entries(saved.pending&&typeof saved.pending==="object"?saved.pending:{}).filter(([,value])=>typeof value==="boolean"));
      state.query=String(saved.view?.query||"").slice(0,200);state.subjects=new Set(Array.isArray(saved.view?.subjects)?saved.view.subjects:[]);state.group=String(saved.view?.group||"all");state.jurisdiction=String(saved.view?.jurisdiction||"all");state.returnScroll=Math.max(0,Number(saved.view?.scroll)||0);
      state.loaded=true;
      return true;
    }catch{return false;}
  }
  function resetForUser(userId){
    closeBrowser(true);
    state.generation++;state.userId=String(userId||"");state.catalog=null;state.favorites=new Set();state.pending=new Map();state.subjects=new Set();state.group="all";state.jurisdiction="all";state.query="";state.detail="";state.canManage=false;state.adminOpen=false;state.loaded=false;state.syncing=null;state.returnScroll=0;
    $("thalamusSearch").value="";$("thalamusDetail")?.classList.add("hidden");$("thalamusAdmin")?.classList.add("hidden");$("thalamusManageToggle")?.classList.add("hidden");
    $("thalamusList")?.classList.remove("hidden");$("thalamusFilters")?.classList.remove("hidden");
    if(loadCache()){$("thalamusSearch").value=state.query;status("Katalog tersimpan tersedia. Situs luar memerlukan internet.");render();}
    else {status("Memuat sumber tepercaya…");render();}
  }
  async function refresh(){
    const userId=bridge()?.getCurrentUser?.()?.id||"";
    if(!userId)return;
    if(window.ArborLearningConsent&&!await window.ArborLearningConsent.ensure("thalamus"))return;
    if(userId!==state.userId)resetForUser(userId);
    const generation=state.generation;
    if(navigator.onLine===false){status(state.loaded?"Katalog offline tersedia. Situs luar memerlukan internet.":"Belum ada katalog tersimpan di perangkat ini.");return;}
    try{
      const [catalogResponse,favoriteResponse]=await Promise.all([
        request("/api/learning/thalamus/catalog"),request("/api/learning/thalamus/favorites")
      ]);
      if(generation!==state.generation)return;
      state.catalog=catalogResponse.catalog;state.canManage=catalogResponse.can_manage===true;
      const serverFavorites=new Set(favoriteResponse.favorites?.ids||[]);
      for(const [id,value] of state.pending){if(value)serverFavorites.add(id);else serverFavorites.delete(id);}
      state.favorites=serverFavorites;state.loaded=true;
      $("thalamusManageToggle")?.classList.toggle("hidden",!state.canManage);
      status("Situs luar memerlukan internet. Ketentuan akses tercantum pada tiap sumber.");cache();render();
      await flushFavorites();
    }catch{
      if(generation===state.generation)status(state.loaded?"Katalog tersimpan tersedia. Perubahan favorit akan disinkronkan saat online.":"Katalog belum dapat dimuat. Periksa koneksi lalu buka lagi Thalamus.");
    }
  }
  async function flushFavorites(){
    if(state.syncing||navigator.onLine===false||!state.userId||!state.pending.size)return;
    const generation=state.generation;state.syncing=generation;
    try{
      for(const [id,value] of [...state.pending]){
        if(generation!==state.generation)return;
        await request("/api/learning/thalamus/favorites",{method:"POST",body:{id,favorite:value}});
        if(generation!==state.generation)return;
        if(state.pending.get(id)===value)state.pending.delete(id);
      }
      cache();
    }catch{if(generation===state.generation)status("Favorit tersimpan di perangkat; sinkronisasi akan dicoba lagi saat online.");}
    finally{if(state.syncing===generation)state.syncing=null;}
  }
  function visibleResources(){
    const query=state.query.trim().toLocaleLowerCase();
    const rank=item=>window.ArborSearch?.match(query,{title:item.name,categories:[state.catalog?.categories?.find(c=>c.id===item.category_id)?.name,item.specialty,...(item.specialties||[])],description:[item.description,item.organization,item.type].join(' ')})?.score||0;
    return (state.catalog?.resources||[]).filter(item=>item?.published===true&&
      (state.group==="all"||item.group_id===state.group)&&(state.jurisdiction==="all"||item.jurisdiction===state.jurisdiction)&&
      (!state.subjects.size||[item.category_id,...(item.specialties||[]).map(value=>value.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""))].some(value=>state.subjects.has(value)))&&
      (!query||(window.ArborSearch?rank(item)>0:[item.name,item.organization,item.specialty,...(item.specialties||[]),item.type,item.description].some(value=>String(value||"").toLocaleLowerCase().includes(query))))
    ).sort((a,b)=>(query?rank(b)-rank(a):0)||Number(state.favorites.has(b.id))-Number(state.favorites.has(a.id))||Number(b.featured===true)-Number(a.featured===true)||Number(a.order||0)-Number(b.order||0)||String(a.name).localeCompare(String(b.name)));
  }
  function icon(item){
    const words=String(item.name||"").split(/\s+/),initials=words.length===1?words[0].slice(0,3):words.slice(0,3).map(x=>x[0]).join("");
    const subjects={cardiology:"♥",oncology:"◎",neurology:"◈","neuro-oncology":"◉"};
    const symbol=node("span","thalamus-resource-icon",subjects[item.icon]||initials.toUpperCase());symbol.setAttribute("aria-hidden","true");return symbol;
  }
  function favoriteButton(item){
    const active=state.favorites.has(item.id),button=node("button","thalamus-favorite",active?"★":"☆");
    button.type="button";button.setAttribute("aria-pressed",String(active));button.setAttribute("aria-label",(active?"Hapus dari favorit: ":"Tambahkan ke favorit: ")+item.name);
    button.addEventListener("click",()=>toggleFavorite(item.id));return button;
  }
  function toggleFavorite(id){
    const next=!state.favorites.has(id);
    if(next)state.favorites.add(id);else state.favorites.delete(id);
    state.pending.set(id,next);cache();render();
    const name=(state.catalog?.resources||[]).find(x=>x.id===id)?.name;
    $(state.detail?"thalamusDetailContent":"thalamusList")?.querySelector(`[aria-label="${CSS.escape((next?"Hapus dari favorit: ":"Tambahkan ke favorit: ")+name)}"]`)?.focus({preventScroll:true});void flushFavorites();
  }
  function openExternal(item){
    const url=safeUrl(item.url);if(!url){status("Alamat sumber tidak aman atau tidak valid.");return;}
    if(navigator.onLine===false){status("Koneksi internet diperlukan untuk membuka situs sumber.");return;}
    if(!state.detail)state.returnScroll=window.scrollY||0;cache();
    const anchor=document.createElement("a");anchor.href=url.toString();anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.referrerPolicy="no-referrer";anchor.click();
  }
  function closeBrowser(){
    if(!browserDialog?.open)return;
    browserFrame.removeAttribute("src");browserFrame.hidden=true;browserDialog.close();
    window.scrollTo({top:browserScroll,behavior:"auto"});if(browserTrigger?.isConnected)browserTrigger.focus({preventScroll:true});
  }
  function openResource(item){
    const url=safeUrl(item.url);if(!url){status("Alamat sumber tidak aman atau tidak valid.");return;}
    if(navigator.onLine===false){status("Koneksi internet diperlukan untuk membuka situs sumber.");return;}
    if(!state.detail)state.returnScroll=window.scrollY||0;cache();
    const preference=$("thalamusOpeningPreference")?.value||"smart";
    if(preference==="external"||item.opening_mode==="external"){openExternal(item);return;}
    const embedded=(state.catalog?.browsing?.embedded_urls||[]).includes(url.toString());
    if(!embedded&&typeof window.ArborAndroid?.openCustomTab==="function"){
      try{if(window.ArborAndroid.openCustomTab(url.toString())!==false)return;}catch{}
    }
    if(typeof browserDialog?.showModal!=="function"){status("Viewer internal tidak didukung perangkat ini. Gunakan tombol Buka di Browser Eksternal pada Detail.");return;}
    browserTrigger=document.activeElement;browserScroll=window.scrollY||0;if(!state.detail)state.returnScroll=browserScroll;cache();
    $("thalamusBrowserTitle").textContent=item.name;$("thalamusBrowserDomain").textContent=url.hostname;
    $("thalamusBrowserExternal").onclick=()=>openExternal(item);
    $("thalamusBrowserNote").onclick=()=>window.ArborNeuroScribe?.capture({title:item.name,url:url.toString(),menu:"Thalamus"},$("thalamusBrowserNote"));
    browserDialog.dataset.embedded=String(embedded);
    browserFrame.hidden=!embedded;
    browserMessage.textContent=embedded?"Viewer internal. Jika situs tetap kosong, meminta login, atau membatasi embedding, gunakan Buka di Browser Eksternal.":"Situs ini membatasi embedding, memerlukan browser terpisah, atau dukungan internalnya belum dapat dipastikan. Gunakan Buka di Browser Eksternal; Thalamus tetap tersedia saat Anda kembali.";
    if(embedded)browserFrame.src="/api/learning/thalamus/viewer?url="+encodeURIComponent(url.toString());
    browserDialog.showModal();
    $("thalamusBrowserBack").focus();
  }
  function mountBrowser(){
    browserDialog=node("dialog","thalamus-browser");browserDialog.id="thalamusBrowser";browserDialog.setAttribute("aria-label","Viewer situs Thalamus");
    const toolbar=node("div","thalamus-browser-toolbar"),back=node("button","button","Kembali"),external=node("button","button primary","Buka di Browser Eksternal"),heading=node("h3","","Situs sumber"),domain=node("p","thalamus-browser-domain","");
    const note=node("button","button ns-capture-icon");note.setAttribute("aria-label","Catat sumber ini");note.title="Catat sumber ini";note.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m16 3 5 5-12 12H4v-5L16 3Z M13 6l5 5"/></svg>';note.id="thalamusBrowserNote";note.type="button";
    back.id="thalamusBrowserBack";external.id="thalamusBrowserExternal";back.type=external.type="button";heading.id="thalamusBrowserTitle";domain.id="thalamusBrowserDomain";
    back.addEventListener("click",()=>closeBrowser());toolbar.append(back,note,external);
    browserMessage=node("p","thalamus-browser-message","");browserMessage.id="thalamusBrowserMessage";browserMessage.setAttribute("role","status");
    browserFrame=node("iframe","thalamus-browser-frame");browserFrame.id="thalamusBrowserFrame";browserFrame.title="Viewer situs Thalamus";browserFrame.referrerPolicy="no-referrer";browserFrame.setAttribute("sandbox","allow-scripts allow-same-origin allow-forms");browserFrame.hidden=true;
    browserFrame.addEventListener("error",()=>{browserDialog.dataset.embedded="false";browserFrame.hidden=true;browserMessage.textContent="Situs belum dapat ditampilkan. Gunakan Buka di Browser Eksternal atau kembali ke Thalamus.";});
    browserDialog.append(toolbar,heading,domain,browserMessage,browserFrame);$("learningThalamusPanel")?.append(browserDialog);
    browserDialog.addEventListener("cancel",event=>{event.preventDefault();closeBrowser();});
    window.addEventListener("popstate",()=>closeBrowser(),{capture:true});
  }
  function card(item){
    const root=node("article","thalamus-card"),main=node("div","thalamus-card-main"),body=node("div","thalamus-card-body"),top=node("div","thalamus-card-top"),actions=node("div","thalamus-card-actions");
    top.append(node("h4","",item.name),favoriteButton(item));
    body.append(top,node("p","thalamus-organization",item.organization),node("p","thalamus-card-meta",`${(item.specialties||[item.specialty]).join(" · ")} · ${item.type}`),node("p","thalamus-card-access",ACCESS[item.access]||"Unknown"));
    main.append(icon(item),body);
    const detail=node("button","button","Detail"),open=node("button","button primary","Buka");
    detail.type=open.type="button";detail.addEventListener("click",()=>showDetail(item.id,detail));open.addEventListener("click",()=>openResource(item));
    const note=node("button","button ns-capture-icon","✎");note.setAttribute("aria-label","Catat sumber ini");note.title="Catat sumber ini";note.type="button";note.addEventListener("click",()=>window.ArborNeuroScribe?.capture({title:item.name,url:item.url,menu:"Thalamus"},note));
    actions.append(detail,open,note);root.append(main,actions);return root;
  }
  function section(title,items,empty){
    const wrapper=node("section","thalamus-section"),heading=node("h3","",title),grid=node("div","thalamus-grid");
    if(items.length)for(const item of items)grid.append(card(item));else grid.append(node("p","thalamus-empty",empty));
    wrapper.append(heading,grid);return wrapper;
  }
  function renderFilters(){
    const root=$("thalamusFilters");if(!root)return;const scrollLeft=root.scrollLeft;root.replaceChildren();
    const choices=[{id:"all",name:"All"},...(state.catalog?.categories||[])];
    for(const item of choices){
      const button=node("button","thalamus-filter",item.name);button.type="button";button.dataset.subject=item.id;button.setAttribute("aria-pressed",String(item.id==="all"?!state.subjects.size:state.subjects.has(item.id)));
      button.addEventListener("click",()=>{if(item.id==="all")state.subjects.clear();else if(state.subjects.has(item.id))state.subjects.delete(item.id);else state.subjects.add(item.id);cache();render();root.querySelector(`[data-subject="${CSS.escape(item.id)}"]`)?.focus({preventScroll:true});});root.append(button);
    }
    const group=$("thalamusGroup"),groups=new Map((state.catalog?.resources||[]).filter(x=>x.published).map(x=>[x.group_id,x.group_label]));
    group.replaceChildren(new Option("Semua kelompok","all"));for(const [id,label] of groups)group.append(new Option(label,id));
    if(!groups.has(state.group))state.group="all";group.value=state.group;$("thalamusJurisdiction").value=state.jurisdiction;
    $("thalamusSearchClear").hidden=!state.query;
    root.scrollLeft=scrollLeft;
  }
  function render(){
    renderFilters();const root=$("thalamusList");if(!root)return;root.replaceChildren();
    if(!state.loaded){root.append(node("p","thalamus-empty","Belum ada katalog tersimpan."));return;}
    const matches=visibleResources(),favorites=matches.filter(item=>state.favorites.has(item.id)),others=matches.filter(item=>!state.favorites.has(item.id));
    if(favorites.length)root.append(section("Favorites",favorites,""));
    if(others.length||!matches.length)root.append(section("All Resources",others,"Tidak ada sumber yang cocok. Ubah pencarian atau filter."));
    if(state.detail)renderDetail();
  }
  function showDetail(id,trigger){state.detail=id;state.detailTrigger=trigger||null;state.returnScroll=window.scrollY||0;$("thalamusList")?.classList.add("hidden");$("thalamusFilters")?.classList.add("hidden");$("thalamusDetail")?.classList.remove("hidden");renderDetail();$("thalamusDetailTitle")?.focus();}
  function hideDetail(){state.detail="";$("thalamusDetail")?.classList.add("hidden");$("thalamusList")?.classList.remove("hidden");$("thalamusFilters")?.classList.remove("hidden");const target=state.detailTrigger;state.detailTrigger=null;requestAnimationFrame(()=>{window.scrollTo({top:state.returnScroll,behavior:"auto"});if(target?.isConnected)target.focus({preventScroll:true});else $("thalamusSearch")?.focus({preventScroll:true});});}
  function renderDetail(){
    const item=(state.catalog?.resources||[]).find(value=>value.id===state.detail&&value.published===true),root=$("thalamusDetailContent");
    if(!item||!root){hideDetail();return;}
    root.replaceChildren();const heading=node("h3","",item.name);heading.id="thalamusDetailTitle";heading.tabIndex=-1;
    const official=safeUrl(item.url),domain=official?.hostname||"Tidak terverifikasi";
    const fields=[["Organisasi",item.organization],["Bidang",(item.specialties||[item.specialty]).join(", ")],["Jenis",item.type],["Akses",ACCESS[item.access]||"Unknown"],["Domain",domain],["Verifikasi URL",item.verified_at?`Diperiksa ${item.verified_at}`:"Belum diverifikasi"]];
    const list=node("dl","thalamus-detail-list");for(const [label,value] of fields){list.append(node("dt","",label),node("dd","",value));}
    const actions=node("div","thalamus-card-actions"),open=node("button","button primary","Buka Website"),external=node("button","button","Buka di Browser Eksternal");open.type=external.type="button";open.addEventListener("click",()=>openResource(item));external.addEventListener("click",()=>openExternal(item));actions.append(favoriteButton(item),open,external);
    root.append(icon(item),heading,node("p","",item.description),list,node("p","thalamus-verification-note",item.verification_note||""),actions);
  }
  function currentUserChanged(event){
    const userId=event?.detail?.authenticated?event.detail.userId:"";
    if(!userId){resetForUser("");return;}
    if(userId!==state.userId)resetForUser(userId);
    if(!$("learningThalamusPanel")?.classList.contains("hidden"))void refresh();
  }
  function adminSelection(){
    const select=$("thalamusAdminSelect"),old=select.value;select.replaceChildren(new Option("Sumber baru",""));
    for(const item of state.catalog?.resources||[])select.append(new Option(item.name+(item.published?"":" (tidak terbit)"),item.id));
    select.value=old&&[...select.options].some(x=>x.value===old)?old:"";
    fillAdminForm();
  }
  function syncAdminCategoryOptions(selected){
    const category=$("thalamusAdminCategory"),chosen=selected??category.value;
    category.replaceChildren();
    for(const line of $("thalamusAdminCategories").value.split(/\r?\n/)){
      const [id,name]=line.split("|").map(x=>x?.trim());
      if(id&&name)category.append(new Option(name,id));
    }
    if([...category.options].some(x=>x.value===chosen))category.value=chosen;
  }
  function fillAdminForm(){
    const item=(state.catalog?.resources||[]).find(x=>x.id===$("thalamusAdminSelect").value)||{};
    const fields={Id:"id",Name:"name",Organization:"organization",Specialty:"specialty",Category:"category_id",Type:"type",Access:"access",Url:"url",Icon:"icon",Order:"order",Verified:"verified_at",Opening:"opening_mode",Description:"description",GroupId:"group_id",GroupLabel:"group_label",Jurisdiction:"jurisdiction",Verification:"verification_status",VerificationNote:"verification_note"};
    for(const [suffix,key] of Object.entries(fields)){const input=$("thalamusAdmin"+suffix);if(input)input.value=item[key]??(suffix==="Order"?50:suffix==="Access"?"unverified":suffix==="Opening"?"smart":suffix==="Icon"?"reference":"");}
    $("thalamusAdminSpecialties").value=(item.specialties||[]).join(", ");$("thalamusAdminFeatured").checked=item.featured===true;
    if(!item.id){$("thalamusAdminVerification").value="pending";$("thalamusAdminJurisdiction").value="International";}
    $("thalamusAdminId").readOnly=Boolean(item.id);$("thalamusAdminPublished").checked=item.published===true;
    $("thalamusAdminCategories").value=(state.catalog?.categories||[]).map(x=>`${x.id}|${x.name}|${x.order}`).join("\n");
    syncAdminCategoryOptions(item.category_id||state.catalog?.categories?.[0]?.id||"");
  }
  function toggleAdmin(show){
    if(!state.canManage)return;state.adminOpen=show;$("thalamusAdmin").classList.toggle("hidden",!show);
    if(show){adminSelection();$("thalamusAdminTitle")?.focus();}
  }
  async function saveAdmin(){
    if(!state.canManage||!state.catalog)return;
    const selected=$("thalamusAdminSelect").value,id=$("thalamusAdminId").value.trim().toLowerCase();
    const previous=state.catalog.resources.find(item=>item.id===selected),generation=state.generation;
    const data={...previous,id,name:$("thalamusAdminName").value,organization:$("thalamusAdminOrganization").value,
      specialty:$("thalamusAdminSpecialty").value,category_id:$("thalamusAdminCategory").value,type:$("thalamusAdminType").value,access:$("thalamusAdminAccess").value,
      url:$("thalamusAdminUrl").value,icon:$("thalamusAdminIcon").value,order:Number($("thalamusAdminOrder").value),
      verified_at:$("thalamusAdminVerified").value||null,opening_mode:$("thalamusAdminOpening").value,
      description:$("thalamusAdminDescription").value,published:$("thalamusAdminPublished").checked,
      group_id:$("thalamusAdminGroupId").value||"other",group_label:$("thalamusAdminGroupLabel").value||"Lainnya",jurisdiction:$("thalamusAdminJurisdiction").value,
      specialties:[...new Set([$("thalamusAdminSpecialty").value,...$("thalamusAdminSpecialties").value.split(",").map(x=>x.trim()).filter(Boolean)])],featured:$("thalamusAdminFeatured").checked,
      verification_status:$("thalamusAdminVerification").value,verification_note:$("thalamusAdminVerificationNote").value};
    if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)||!safeUrl(data.url)||![data.name,data.organization,data.specialty,data.type,data.description].every(Boolean)){
      setAdminStatus("Periksa ID, kolom wajib, dan URL HTTPS resmi.");return;
    }
    const lines=$("thalamusAdminCategories").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const categories=lines.map(line=>{const [categoryId,name,order]=line.split("|");return {id:String(categoryId||"").trim(),name:String(name||"").trim(),order:Number(order||0)};});
    const resources=state.catalog.resources.filter(item=>item.id!==selected&&item.id!==id);
    if(selected&&selected!==id){setAdminStatus("ID sumber yang sudah terbit tidak boleh diganti.");return;}
    if(previous&&previous.url!==data.url){data.verified_at=null;data.verification_status="pending";data.published=false;}
    if(data.published&&(!data.verified_at||data.verification_status!=="verified")){setAdminStatus("Verifikasi URL dan tanggal pemeriksaan diperlukan sebelum terbit.");return;}
    data.verification_history=[...(previous?.verification_history||[])];
    if(data.verified_at&&(previous?.verified_at!==data.verified_at||previous?.verification_status!==data.verification_status))data.verification_history.push({date:data.verified_at,url:data.url,status:data.verification_status,method:"administrator-review"});
    resources.push(data);
    const button=$("thalamusAdminSave");button.disabled=true;setAdminStatus("Menyimpan katalog…");
    try{
      const result=await request("/api/learning/thalamus/catalog",{method:"POST",body:{catalog:{categories,resources},expected_revision:state.catalog.revision||""}});
      if(generation!==state.generation)return;
      state.catalog=result.catalog;cache();render();adminSelection();$("thalamusAdminSelect").value=id;fillAdminForm();setAdminStatus("Katalog tersimpan.");
    }catch(error){setAdminStatus(error?.status===409?"Katalog telah berubah. Muat ulang halaman sebelum menyimpan.":"Katalog gagal disimpan. Periksa data dan koneksi.");}
    finally{button.disabled=false;}
  }
  function mount(){
    mountBrowser();
    $("thalamusSearch")?.addEventListener("input",event=>{state.query=event.target.value;cache();render();});
    $("thalamusSearchClear")?.addEventListener("click",()=>{state.query="";$("thalamusSearch").value="";cache();render();$("thalamusSearch").focus();});
    for(const [id,key] of [["thalamusGroup","group"],["thalamusJurisdiction","jurisdiction"]])$(id)?.addEventListener("change",event=>{state[key]=event.target.value;cache();render();});
    let scrollTimer;window.addEventListener("scroll",()=>{if(!state.detail&&!$("learningThalamusPanel")?.classList.contains("hidden")){state.returnScroll=window.scrollY||0;clearTimeout(scrollTimer);scrollTimer=setTimeout(cache,200);}},{passive:true});
    $("thalamusDetailBack")?.addEventListener("click",hideDetail);
    $("learningThalamusPanel")?.addEventListener("keydown",event=>{if(event.key==="Escape"&&state.detail){event.preventDefault();hideDetail();}});
    $("thalamusManageToggle")?.addEventListener("click",()=>toggleAdmin(!state.adminOpen));
    $("thalamusAdminSelect")?.addEventListener("change",fillAdminForm);
    $("thalamusAdminCategories")?.addEventListener("input",()=>syncAdminCategoryOptions());
    $("thalamusAdminSave")?.addEventListener("click",()=>void saveAdmin());
    $("thalamusAdminCancel")?.addEventListener("click",()=>toggleAdmin(false));
    try{$("thalamusOpeningPreference").value=localStorage.getItem("arbor.thalamus.opening.v1")||"smart";}catch{}
    $("thalamusOpeningPreference").addEventListener("change",event=>{try{localStorage.setItem("arbor.thalamus.opening.v1",event.target.value);}catch{}});
    window.addEventListener("acms:session-change",currentUserChanged);
    window.addEventListener("online",()=>{if(!$("learningThalamusPanel")?.classList.contains("hidden"))void refresh();});
    window.ArborThalamus=Object.freeze({onSectionChange:()=>{const userId=bridge()?.getCurrentUser?.()?.id||"";if(userId!==state.userId)resetForUser(userId);void refresh();requestAnimationFrame(()=>window.scrollTo({top:state.returnScroll,behavior:"auto"}));}});
    if(!$("learningThalamusPanel")?.classList.contains("hidden"))window.ArborThalamus.onSectionChange();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();

