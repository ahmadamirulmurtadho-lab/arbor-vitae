(() => {
  "use strict";
  const VERSION="admin-invite-notify-001";
  const $=(id)=>document.getElementById(id);
  const bridge=()=>window.ACMS_APP_BRIDGE;
  let lastState=null,invitePrompted="";

  function html(value){return String(value??"").replace(/[&<>'"]/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"})[c]);}
  function setBadge(text,kind="neutral"){const n=$("systemMaintainerAdministratorBadge");if(!n)return;n.textContent=text;n.classList.remove("neutral","success","warning","danger");n.classList.add(kind);}
  function founderControls(show){const n=$("systemMaintainerAdministratorFounderControls");if(n)n.hidden=!show;}
  async function req(path,{method="GET",body=null,unlock=true}={}){const response=await bridge()?.requestAIMaintainer?.(path,{method,body,unlockToken:unlock?undefined:""});const data=await response?.json?.().catch(()=>null);if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||`Administrator HTTP ${response?.status||0}`),{status:response?.status||0,code:data?.error?.code||"",details:data});return data;}

  function ensureInviteDialog(){
    let d=$("administratorInviteAcceptDialog");if(d)return d;
    d=document.createElement("dialog");d.id="administratorInviteAcceptDialog";d.className="ephemeral-voice-preview";
    d.innerHTML=`<div class="ephemeral-voice-preview-card"><div class="panel-heading"><div><small>UNDANGAN ADMINISTRATOR</small><h3>Anda diundang menjadi Administrator ACMS</h3><p id="administratorInviteAcceptText">Administrator Utama mengundang akun ini untuk membantu operasional ACMS.</p></div></div><div class="notice"><strong>Batas kewenangan:</strong> Anda dapat menjalankan operasional yang diizinkan dan approval terkait, tetapi tidak dapat mengundang/mencabut Administrator lain, mengubah komisi Administrator, atau mengambil alih otoritas Administrator Utama.</div><div class="settings-actions"><button class="button danger" id="administratorInviteRejectButton" type="button">Tolak</button><button class="button" id="administratorInviteLaterButton" type="button">Nanti</button><button class="button primary" id="administratorInviteAcceptButton" type="button">Terima</button></div><small id="administratorInviteAcceptStatus" aria-live="polite"></small></div>`;
    document.body.appendChild(d);$("administratorInviteLaterButton")?.addEventListener("click",()=>d.close?.());return d;
  }
  async function checkSelfInvite(){
    if(!bridge()?.getCurrentUser?.()?.id)return;
    try{
      const data=await req("/api/administrator/me",{unlock:false}),pending=data.pending_invite,key=pending?`${pending.invite_id}:${pending.notification_sequence||1}`:"";if(!pending||key===invitePrompted)return;invitePrompted=key;
      const d=ensureInviteDialog(),txt=$("administratorInviteAcceptText"),status=$("administratorInviteAcceptStatus"),button=$("administratorInviteAcceptButton"),reject=$("administratorInviteRejectButton");if(txt)txt.textContent=`Administrator Utama mengundang akun ${pending.email} dengan komisi referral personal ${Number(pending.referral_reward_percent||0).toLocaleString("id-ID",{maximumFractionDigits:2})}%. Undangan berlaku sampai ${pending.expires_at?new Date(pending.expires_at).toLocaleString("id-ID"):"batas waktu undangan"}. Notifikasi: in-app aktif; email ${pending.email_delivery_status==="NOT_CONFIGURED"?"belum dikonfigurasi":pending.email_delivery_status||"—"}.`;
      if(status)status.textContent="";if(button)button.onclick=async()=>{button.disabled=true;if(status)status.textContent="Mengaktifkan role Administrator…";try{await req("/api/administrator/invite/accept",{method:"POST",unlock:false});if(status)status.textContent="Role Administrator aktif. Halaman akan dimuat ulang agar seluruh akses diperbarui.";setTimeout(()=>location.reload(),900);}catch(error){if(status)status.textContent=error.message||"Undangan belum dapat diterima.";button.disabled=false;}};
      if(reject)reject.onclick=async()=>{if(!confirm("Tolak undangan Administrator ini?"))return;reject.disabled=true;if(status)status.textContent="Menolak undangan…";try{await req("/api/administrator/invite/reject",{method:"POST",unlock:false});if(status)status.textContent="Undangan ditolak.";setTimeout(()=>d.close?.(),650);}catch(error){if(status)status.textContent=error.message||"Undangan belum dapat ditolak.";reject.disabled=false;}};
      if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");
    }catch{}
  }

  function renderFounder(data){
    const list=$("systemMaintainerAdministratorList"),invites=$("systemMaintainerAdministratorInviteList");if(!list||!invites)return;
    const admins=Array.isArray(data.administrators)?data.administrators:[];
    list.innerHTML=`<h4>Administrator Aktif</h4>${admins.length?admins.map((a)=>`<article class="system-maintainer-administrator-row" data-admin-user="${html(a.user_id)}"><div><strong>${html(a.display_name||a.email||a.user_id)}</strong><small>${html(a.email||a.user_id)} · ${html(a.status)}</small></div><label>Komisi referral (%)<input type="number" min="0" max="100" step="0.01" value="${Number(a.referral_reward_percent||0)}" data-admin-commission/></label><div class="settings-actions"><button class="button" type="button" data-admin-save-rate>Simpan komisi</button><button class="button danger" type="button" data-admin-revoke>Cabut Administrator</button></div></article>`).join(""):"<p class=\"field-help\">Belum ada Administrator undangan aktif.</p>"}`;
    const history=Array.isArray(data.invites)?data.invites:[];
    invites.innerHTML=`<h4>Status Undangan</h4>${history.length?history.map((x)=>`<article class="system-maintainer-administrator-row" data-admin-invite="${html(x.invite_id)}"><div><strong>${html(x.email)}</strong><small>Status ${html(x.status)} · komisi referral ${Number(x.referral_reward_percent||0).toLocaleString("id-ID",{maximumFractionDigits:2})}% · in-app ${html(x.in_app_delivery_status||"AVAILABLE")} · email ${html(x.email_delivery_status||"NOT_CONFIGURED")}${x.last_notification_at?` · notifikasi ${new Date(x.last_notification_at).toLocaleString("id-ID")}`:""}</small></div>${x.status==="PENDING"?`<div class="settings-actions"><button class="button" type="button" data-admin-resend-invite>Kirim ulang notifikasi</button><button class="button danger" type="button" data-admin-cancel-invite>Batalkan</button></div>`:""}</article>`).join(""):"<p class=\"field-help\">Belum ada riwayat undangan.</p>"}`;
  }
  function renderDelegated(data){
    const list=$("systemMaintainerAdministratorList"),invites=$("systemMaintainerAdministratorInviteList"),a=data.administrator||{};if(list)list.innerHTML=`<article class="system-maintainer-administrator-row"><div><strong>${html(a.display_name||a.email||"Administrator")}</strong><small>Administrator undangan · aktif</small></div><div><span class="field-help">Komisi referral personal</span><strong>${Number(a.referral_reward_percent||0).toLocaleString("id-ID",{maximumFractionDigits:2})}%</strong></div></article>`;if(invites)invites.innerHTML="";
  }

  async function loadManagement(){
    setBadge("Memuat…","neutral");
    try{
      const data=await req("/api/maintainer-administrators");lastState=data;const founder=Boolean(data.administrator?.is_founder);founderControls(founder);const notice=$("systemMaintainerAdministratorRoleNotice");if(notice)notice.innerHTML=founder?"<strong>Administrator Utama</strong><p>Anda dapat mengundang Administrator, mencabut role, dan menentukan komisi referral personal.</p>":`<strong>Administrator Undangan</strong><p>Anda dapat membantu operasional yang diizinkan. Pengelolaan struktur Administrator dan komisi tetap hanya Administrator Utama.</p>`;if(founder)renderFounder(data);else renderDelegated(data);setBadge(founder?"Administrator Utama":"Administrator","success");
    }catch(error){setBadge(error?.status===403?"Tidak diizinkan":"Gagal memuat","warning");}
  }
  async function createInvite(){
    const email=String($("systemMaintainerAdministratorInviteEmail")?.value||"").trim(),rate=Number($("systemMaintainerAdministratorInviteCommission")?.value);if(!email)return;
    try{await req("/api/maintainer-administrator-invite",{method:"POST",body:{action:"CREATE",email,referral_percent:rate}});if($("systemMaintainerAdministratorInviteEmail"))$("systemMaintainerAdministratorInviteEmail").value="";bridge()?.notify?.("Undangan Administrator tersedia sebagai notifikasi in-app. Email belum dikonfigurasi.","success",6500);await loadManagement();}catch(error){bridge()?.notify?.(error.message||"Undangan belum dapat dibuat.","error",7000);}
  }
  async function rowAction(event){
    const save=event.target?.closest?.("[data-admin-save-rate]"),revoke=event.target?.closest?.("[data-admin-revoke]"),cancel=event.target?.closest?.("[data-admin-cancel-invite]"),resend=event.target?.closest?.("[data-admin-resend-invite]");
    try{
      if(save){const row=save.closest("[data-admin-user]"),rate=Number(row?.querySelector("[data-admin-commission]")?.value);await req("/api/maintainer-administrator-action",{method:"POST",body:{action:"SET_COMMISSION",user_id:row?.dataset.adminUser,referral_percent:rate}});bridge()?.notify?.("Komisi referral Administrator diperbarui.","success");await loadManagement();}
      if(revoke){const row=revoke.closest("[data-admin-user]");if(!confirm("Cabut hak Administrator untuk akun ini? Akun user tidak akan dihapus."))return;await req("/api/maintainer-administrator-action",{method:"POST",body:{action:"REVOKE",user_id:row?.dataset.adminUser}});bridge()?.notify?.("Hak Administrator dicabut.","success");await loadManagement();}
      if(cancel){const row=cancel.closest("[data-admin-invite]");if(!confirm("Batalkan undangan Administrator ini?"))return;await req("/api/maintainer-administrator-invite",{method:"POST",body:{action:"CANCEL",invite_id:row?.dataset.adminInvite}});bridge()?.notify?.("Undangan dibatalkan.","success");await loadManagement();}
      if(resend){const row=resend.closest("[data-admin-invite]");await req("/api/maintainer-administrator-invite",{method:"POST",body:{action:"RESEND",invite_id:row?.dataset.adminInvite}});bridge()?.notify?.("Notifikasi in-app dikirim ulang. Email belum dikonfigurasi.","success",6000);await loadManagement();}
    }catch(error){bridge()?.notify?.(error.message||"Tindakan Administrator gagal.","error",7000);}
  }
  function bind(){
    $("systemMaintainerAdministratorInviteButton")?.addEventListener("click",()=>void createInvite());$("systemMaintainerAdministratorRefreshButton")?.addEventListener("click",()=>void loadManagement());$("systemMaintainerAdministratorList")?.addEventListener("click",rowAction);$("systemMaintainerAdministratorInviteList")?.addEventListener("click",rowAction);
    window.addEventListener("acms:system-maintainer-unlock-change",(event)=>{if(event?.detail?.unlocked)void loadManagement();});window.addEventListener("acms:session-change",()=>{lastState=null;invitePrompted="";void checkSelfInvite();});
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void checkSelfInvite();});setInterval(()=>void checkSelfInvite(),60000);setTimeout(()=>void checkSelfInvite(),400);if(bridge()?.isSystemMaintainerUnlocked?.())void loadManagement();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
  window.ACMSSystemMaintainerAdministrators=Object.freeze({version:VERSION,load:loadManagement,getState:()=>lastState});
})();
