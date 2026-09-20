(() => {
  "use strict";
  const VERSION="media-music-admin-001";
  const $=(id)=>document.getElementById(id),bridge=()=>window.ACMS_APP_BRIDGE;
  let state=null,busy=false;

  function escapeHtml(value){return String(value??"").replace(/[&<>'"]/g,(char)=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"})[char]);}
  function badge(text,kind="neutral"){const node=$("systemMaintainerSharedMusicBadge");if(!node)return;node.textContent=text;node.classList.remove("neutral","success","warning","danger");node.classList.add(kind);}
  function status(text){const node=$("systemMaintainerSharedMusicStatus");if(node)node.textContent=String(text||"");}
  async function req({method="GET",body=null}={}){const response=await bridge()?.requestAIMaintainer?.("/api/maintainer-shared-music",{method,body}),data=await response?.json?.().catch(()=>null);if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||`Shared music HTTP ${response?.status||0}`),{status:response?.status||0,code:data?.error?.code||""});return data;}
  function isDefault(item){return state?.global_default?.kind==="shared"&&state.global_default.music_id===item.music_id;}
  function render(){
    const root=$("systemMaintainerSharedMusicList");if(!root)return;const items=Array.isArray(state?.items)?state.items:[];
    root.innerHTML=items.length?items.map((item)=>`<article class="system-maintainer-shared-music-row" data-shared-music-id="${escapeHtml(item.music_id)}" data-shared-music-status="${escapeHtml(item.status)}"><div><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.mime)} · ${(Number(item.size||0)/(1024*1024)).toLocaleString("id-ID",{maximumFractionDigits:2})} MB · ${escapeHtml(item.status)}${isDefault(item)?" · GLOBAL DEFAULT":""}</small><small>Uploader ${escapeHtml(item.uploader_role||"ADMIN")} · ${item.created_at?new Date(item.created_at).toLocaleString("id-ID"):"—"}</small></div>${item.status==="ACTIVE"?`<label>Judul<input maxlength="120" data-shared-music-title value="${escapeHtml(item.title)}"/></label><div class="settings-actions"><button class="button" type="button" data-shared-music-save>Simpan metadata</button><button class="button" type="button" data-shared-music-default>Set Global Default</button><button class="button danger" type="button" data-shared-music-delete>Hapus</button></div>`:""}</article>`).join(""):"<p class=\"field-help\">Belum ada musik shared.</p>";
  }
  async function load(){
    if(busy)return state;busy=true;badge("Memuat…");try{state=await req();render();badge("Katalog siap","success");status(`Global Default: ${state.global_default?.title||"Bawaan"}. Musik shared persisten sampai Administrator menghapusnya.`);return state;}catch(error){badge(error?.status===403?"Tidak diizinkan":"Gagal","warning");status(error?.message||"Katalog belum dapat dimuat.");return null;}finally{busy=false;}
  }
  async function upload(){
    const file=$("systemMaintainerSharedMusicFile")?.files?.[0]||null,title=String($("systemMaintainerSharedMusicTitle")?.value||"").trim();if(!file){status("Pilih file audio.");return;}if(!title){status("Isi judul aman yang akan tampil ke pengguna.");return;}if(file.size>20*1024*1024){status("Ukuran musik maksimal 20 MB.");return;}
    const form=new FormData();form.set("action","UPLOAD");form.set("title",title);form.set("file",file,file.name);badge("Mengunggah…");
    try{await req({method:"POST",body:form});if($("systemMaintainerSharedMusicFile"))$("systemMaintainerSharedMusicFile").value="";if($("systemMaintainerSharedMusicTitle"))$("systemMaintainerSharedMusicTitle").value="";bridge()?.notify?.("Musik shared tersimpan persisten.","success");await load();window.dispatchEvent(new CustomEvent("acms:shared-music-catalog-change"));}catch(error){badge("Upload gagal","warning");status(error?.message||"Musik belum dapat diunggah.");}
  }
  async function action(body,success){await req({method:"POST",body});bridge()?.notify?.(success,"success");await load();window.dispatchEvent(new CustomEvent("acms:shared-music-catalog-change"));}
  async function rowAction(event){
    const row=event.target?.closest?.("[data-shared-music-id]");if(!row)return;const musicId=row.dataset.sharedMusicId;
    try{
      if(event.target.closest("[data-shared-music-save]")){const title=String(row.querySelector("[data-shared-music-title]")?.value||"").trim();await action({action:"UPDATE_METADATA",music_id:musicId,title},"Metadata musik diperbarui.");}
      else if(event.target.closest("[data-shared-music-default]"))await action({action:"SET_DEFAULT",kind:"shared",music_id:musicId},"Global Default musik diperbarui.");
      else if(event.target.closest("[data-shared-music-delete]")){if(!confirm("Hapus musik shared ini? Pengguna yang memilihnya akan kembali ke Global Default/fallback."))return;await action({action:"DELETE",music_id:musicId},"Musik shared dihapus dan fallback tetap aman.");}
    }catch(error){bridge()?.notify?.(error?.message||"Tindakan shared music gagal.","error",6500);}
  }
  function bind(){
    $("systemMaintainerSharedMusicUpload")?.addEventListener("click",()=>void upload());$("systemMaintainerSharedMusicRefresh")?.addEventListener("click",()=>void load());$("systemMaintainerSharedMusicBuiltinDefault")?.addEventListener("click",()=>void action({action:"SET_DEFAULT",kind:"builtin",music_id:"default"},"Musik bawaan menjadi Global Default.").catch((error)=>bridge()?.notify?.(error?.message||"Global Default gagal diperbarui.","error")));$("systemMaintainerSharedMusicList")?.addEventListener("click",rowAction);
    window.addEventListener("acms:system-maintainer-unlock-change",(event)=>{if(event?.detail?.unlocked)void load();else{state=null;render();}});if(bridge()?.isSystemMaintainerUnlocked?.())void load();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
  window.ACMSSystemMaintainerSharedMusic=Object.freeze({version:VERSION,load,getState:()=>state});
})();
