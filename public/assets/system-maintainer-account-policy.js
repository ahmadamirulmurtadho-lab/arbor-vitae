(() => {
  "use strict";

  const VERSION="sys-maint-003-global-feature-ceiling";
  const PATH="/api/maintainer-account-policy";
  const $=(id)=>document.getElementById(id);
  const bridge=()=>window.ACMS_APP_BRIDGE;
  const stateIds=Object.freeze({
    fifi:"systemMaintainerFeatureFifi",
    fafa:"systemMaintainerFeatureFafa",
    dokter_ami:"systemMaintainerFeatureAmi",
    clinic:"systemMaintainerFeatureClinic",
    music:"systemMaintainerFeatureMusic"
  });
  let currentPolicy=null;
  let currentSource="";

  function badge(text,kind="neutral"){
    const node=$("systemMaintainerAccountPolicyBadge");if(!node)return;
    node.textContent=text;node.classList.remove("neutral","success","warning","danger");node.classList.add(kind);
  }
  function output(value){const node=$("systemMaintainerAccountPolicyOutput");if(node)node.value=String(value||"").slice(0,14000);}
  function sourceLabel(source){return source==="USER_OVERRIDE"?"Override user":"Default global";}
  function sourceNotice(source,globalEnforced=[]){const node=$("systemMaintainerAccountPolicySource");if(!node)return;const enforced=Array.isArray(globalEnforced)&&globalEnforced.length?` <strong>Global hard-pause:</strong> ${globalEnforced.join(", ")} — override tidak dapat melewati status ini.`:"";node.innerHTML=`<strong>Sumber kebijakan tersimpan:</strong> ${sourceLabel(source)}.${source==="USER_OVERRIDE"?" Override berlaku hanya selama fitur global Aktif.":" User ini mengikuti Pengaturan Default."}${enforced}`;}
  function targetUserId(){return String($("systemMaintainerTargetUserId")?.value||"").trim();}
  function policyFromForm(){
    const features={};for(const [key,id] of Object.entries(stateIds))features[key]=String($(id)?.value||"active");
    return {version:"acms.account-feature-policy.v1",features,clinic_citation_mode:String($("systemMaintainerClinicCitationMode")?.value||"generic")};
  }
  function fillForm(policy){
    if(!policy)return;
    for(const [key,id] of Object.entries(stateIds)){const node=$(id);if(node&&policy.features?.[key])node.value=policy.features[key];}
    const citation=$("systemMaintainerClinicCitationMode");if(citation&&policy.clinic_citation_mode)citation.value=policy.clinic_citation_mode;
  }
  function formatPolicy(label,policy){
    const f=policy?.features||{};
    return [
      `Target: ${label||"akun target"}`,
      `Fifi: ${f.fifi||"active"}`,
      `Fafa: ${f.fafa||"active"}`,
      `Dokter Ami: ${f.dokter_ami||"active"}`,
      `Klinik: ${f.clinic||"active"}`,
      `Musik: ${f.music||"active"}`,
      `Mode sitasi Klinik: ${policy?.clinic_citation_mode||"generic"}`,
      `Diperbarui: ${policy?.updated_at||"belum pernah / default"}`
    ].join("\n");
  }
  async function load(){
    badge("Memuat…");
    try{
      const target=targetUserId();
      const path=target?`${PATH}?target_user_id=${encodeURIComponent(target)}`:PATH;
      const response=await bridge()?.requestAIMaintainer?.(path,{method:"GET"});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Kebijakan akun gagal dimuat."),{status:response.status});
      currentPolicy=data.policy;currentSource=String(data.policy_source||"");fillForm(data.policy);sourceNotice(currentSource,data.global_enforced_features);output(`${formatPolicy(data.target_label,data.policy)}\nSumber tersimpan: ${sourceLabel(currentSource)}\n\nKEBIJAKAN EFEKTIF\n${formatPolicy(data.target_label,data.effective_policy||data.policy)}\nGlobal hard-pause: ${(data.global_enforced_features||[]).join(", ")||"tidak ada"}`);badge("Dimuat","success");return data;
    }catch(error){output(`Kebijakan belum dapat dimuat: ${String(error?.message||error)}`);badge(error?.status===403?"Terkunci":"Gagal","warning");return null;}
  }
  async function preview(){
    badge("Menyusun pratinjau…");
    try{
      const response=await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"preview",target_user_id:targetUserId(),policy:policyFromForm()}});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Pratinjau kebijakan gagal."),{status:response.status});
      const before=formatPolicy(data.preview?.target_label,data.preview?.current);
      const beforeEffective=formatPolicy(data.preview?.target_label,data.preview?.current_effective||data.preview?.current);
      const after=formatPolicy(data.preview?.target_label,data.preview?.next);
      const afterEffective=formatPolicy(data.preview?.target_label,data.preview?.next_effective||data.preview?.next);
      output(`PRATINJAU — belum ada perubahan yang diterapkan\n\nSEBELUM — KEBIJAKAN TERSIMPAN (${sourceLabel(data.preview?.current_source)})\n${before}\n\nSEBELUM — EFEKTIF\n${beforeEffective}\n\nSESUDAH — OVERRIDE TERSIMPAN\n${after}\n\nSESUDAH — EFEKTIF SETELAH GLOBAL CEILING\n${afterEffective}\nGlobal hard-pause: ${(data.preview?.next_global_enforced_features||[]).join(", ")||"tidak ada"}\n\nGunakan tombol Terapkan selama System Maintainer masih terbuka.`);
      badge("Pratinjau siap","success");return data;
    }catch(error){output(`Pratinjau gagal: ${String(error?.message||error)}`);badge("Pratinjau gagal","warning");return null;}
  }
  async function apply(){
    badge("Menerapkan…");
    try{
      const response=await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"apply",target_user_id:targetUserId(),policy:policyFromForm()}});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Kebijakan akun gagal diterapkan."),{status:response.status});
      currentPolicy=data.policy;currentSource=String(data.policy_source||"USER_OVERRIDE");fillForm(data.policy);sourceNotice(currentSource,data.global_enforced_features);
      output(`${formatPolicy(data.target_label,data.policy)}\nSumber tersimpan: ${sourceLabel(currentSource)}\n\nKEBIJAKAN EFEKTIF\n${formatPolicy(data.target_label,data.effective_policy||data.policy)}\nGlobal hard-pause: ${(data.global_enforced_features||[]).join(", ")||"tidak ada"}\n\nStatus: DITERAPKAN\nAudit log: ${data.audit_logged?"TERCATAT":"TIDAK TERKONFIRMASI"}`);
      badge("Diterapkan","success");
      if(!targetUserId())await window.ACMSAccountFeaturePolicy?.refresh?.();
      return data;
    }catch(error){output(`Perubahan TIDAK diterapkan: ${String(error?.message||error)}`);badge(error?.status===403?"Ditolak":"Gagal","warning");return null;}
  }
  async function useDefault(){
    badge("Menerapkan…");
    try{
      const response=await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"use_default",target_user_id:targetUserId()}});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Override akun gagal dihapus."),{status:response.status});
      currentPolicy=data.policy;currentSource=String(data.policy_source||"GLOBAL_DEFAULT");fillForm(data.policy);sourceNotice(currentSource,data.global_enforced_features);
      output(`${formatPolicy(data.target_label,data.policy)}
Sumber: ${sourceLabel(currentSource)}

Status: OVERRIDE DIHAPUS — mengikuti Pengaturan Default
Audit log: ${data.audit_logged?"TERCATAT":"TIDAK TERKONFIRMASI"}`);
      badge("Mengikuti default","success");
      if(!targetUserId())await window.ACMSAccountFeaturePolicy?.refresh?.();
      return data;
    }catch(error){output(`Override tidak dihapus: ${String(error?.message||error)}`);badge(error?.status===403?"Ditolak":"Gagal","warning");return null;}
  }
  async function loadAmiChatState(){
    const target=targetUserId(),node=$("systemMaintainerAmiChatStatus");
    if(!target){if(node)node.textContent="Masukkan User ID target terlebih dahulu.";return null;}
    if(node)node.textContent="Memeriksa metadata riwayat Klinik…";
    try{const response=await bridge()?.requestAIMaintainer?.(`/api/maintainer-ami-chat-vault?target_user_id=${encodeURIComponent(target)}`,{method:"GET"}),data=await response.json().catch(()=>null);if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Metadata riwayat Klinik gagal dimuat."),{status:response.status});const count=Number(data?.state?.message_count||0),last=data?.state?.last_message_at||"belum ada";if(node)node.textContent=`${count} pesan tersimpan • terakhir ${last}. Isi percakapan tidak ditampilkan kepada Administrator.`;return data;}catch(error){if(node)node.textContent=`Gagal: ${String(error?.message||error)}`;return null;}
  }
  async function clearAmiChat(){
    const target=targetUserId(),node=$("systemMaintainerAmiChatStatus");
    if(!target){if(node)node.textContent="Masukkan User ID target terlebih dahulu.";return null;}
    if(!window.confirm(`Bersihkan seluruh riwayat Klinik Dokter Ami untuk user ${target}? Administrator tidak membaca isi percakapan. Tindakan ini tidak dapat dibatalkan.`))return null;
    if(node)node.textContent="Membersihkan riwayat Klinik user…";
    try{const response=await bridge()?.requestAIMaintainer?.("/api/maintainer-ami-chat-vault",{method:"POST",body:{action:"CLEAR",target_user_id:target}}),data=await response.json().catch(()=>null);if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Riwayat Klinik gagal dibersihkan."),{status:response.status});if(node)node.textContent=`Riwayat Klinik dibersihkan: ${Number(data.deleted_messages||0)} pesan. Audit: ${data.audit_logged?"tercatat":"tidak terkonfirmasi"}.`;return data;}catch(error){if(node)node.textContent=`Gagal: ${String(error?.message||error)}`;return null;}
  }

  function bind(){
    $("loadSystemMaintainerAccountPolicyButton")?.addEventListener("click",()=>void load());
    $("previewSystemMaintainerAccountPolicyButton")?.addEventListener("click",()=>void preview());
    $("applySystemMaintainerAccountPolicyButton")?.addEventListener("click",()=>void apply());
    $("useSystemMaintainerAccountPolicyDefaultButton")?.addEventListener("click",()=>void useDefault());
    $("loadSystemMaintainerAmiChatButton")?.addEventListener("click",()=>void loadAmiChatState());
    $("clearSystemMaintainerAmiChatButton")?.addEventListener("click",()=>void clearAmiChat());
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
  window.ACMSSystemMaintainerAccountPolicy=Object.freeze({version:VERSION,load,preview,apply,useDefault,loadAmiChatState,clearAmiChat,getState:()=>Object.freeze({current_policy:currentPolicy,policy_source:currentSource})});
})();
