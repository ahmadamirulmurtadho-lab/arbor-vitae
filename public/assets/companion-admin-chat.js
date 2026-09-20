(() => {
  "use strict";
  const VERSION="admin-chat-002";
  const $=id=>document.getElementById(id);
  const bridge=()=>window.ACMS_APP_BRIDGE;
  const profileOwner=()=>window.ACMSCompanionAmiProfile;
  const wellnessEngine=()=>window.ACMSCompanionAmiWellnessEngine;
  let initialized=false,busy=false,openState=false,messages=[],wellnessEnabled=false,pendingWellnessSnapshot=null;

  function ownerId(){return String(bridge()?.getCurrentUser?.()?.id||"").trim();}
  function status(text,state=""){const node=$("amiAdminChatStatus");if(!node)return;node.textContent=String(text||"");if(state)node.dataset.state=state;else delete node.dataset.state;}
  function setBusy(active){busy=Boolean(active);for(const id of ["amiAdminChatInput","amiAdminChatSendButton","amiAdminChatRefreshButton","amiAdminChatWellnessToggle"]){const node=$(id);if(node)node.disabled=busy;}}
  function formatTime(value){const ms=Date.parse(String(value||""));if(!Number.isFinite(ms))return "";try{return new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short"}).format(new Date(ms));}catch{return String(value||"");}}
  function numberText(value,digits=1){if(value===null||value===undefined||!Number.isFinite(Number(value)))return"—";return new Intl.NumberFormat("id-ID",{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(value));}
  function sexLabel(value){return value==="male"?"Laki-laki":value==="female"?"Perempuan":"—";}
  function activityLabel(value){return wellnessEngine()?.activityLevels?.[value]?.label||String(value||"—");}

  function wellnessRows(snapshot){
    if(!snapshot||typeof snapshot!=="object")return [];
    const p=snapshot.profile||{},r=snapshot.results||{},records=p.records||{};
    const rows=[
      ["Usia",Number.isFinite(Number(p.age))?`${Number(p.age)} tahun`:"—"],
      ["Jenis kelamin",sexLabel(p.sex)],
      ["Berat badan",Number.isFinite(Number(p.weight_kg))?`${numberText(p.weight_kg,1)} kg`:"—"],
      ["Tinggi badan",Number.isFinite(Number(p.height_cm))?`${numberText(p.height_cm,1)} cm`:"—"],
      ["Aktivitas",activityLabel(p.activity_level)],
      ["BMI / IMT",Number.isFinite(Number(r.bmi))?`${numberText(r.bmi,1)}${r.bmi_category_label?` • ${r.bmi_category_label}`:""}`:"—"],
      ["BMR",Number.isFinite(Number(r.bmr_kcal))?`${numberText(r.bmr_kcal,0)} kcal/hari`:"—"],
      ["TDEE",Number.isFinite(Number(r.tdee_kcal))?`${numberText(r.tdee_kcal,0)} kcal/hari`:"—"],
      ["Tekanan darah",Number.isFinite(Number(records.systolic_bp))&&Number.isFinite(Number(records.diastolic_bp))?`${numberText(records.systolic_bp,0)}/${numberText(records.diastolic_bp,0)} mmHg`:"—"],
      ["Kolesterol total",Number.isFinite(Number(records.total_cholesterol))?`${numberText(records.total_cholesterol,0)} mg/dL`:"—"],
      ["LDL",Number.isFinite(Number(records.ldl))?`${numberText(records.ldl,0)} mg/dL`:"—"],
      ["HDL",Number.isFinite(Number(records.hdl))?`${numberText(records.hdl,0)} mg/dL`:"—"],
      ["Trigliserida",Number.isFinite(Number(records.triglycerides))?`${numberText(records.triglycerides,0)} mg/dL`:"—"],
      ["Tanggal pemeriksaan",records.examination_date||"—"]
    ];
    return rows.filter(([,value])=>value!=="—");
  }
  function appendWellnessCard(parent,snapshot,{compact=false}={}){
    if(!snapshot||typeof snapshot!=="object")return;
    const card=document.createElement("section");card.className=`ami-admin-chat-wellness-card${compact?" is-compact":""}`;
    const heading=document.createElement("strong");heading.textContent="Data Wellness disertakan";card.append(heading);
    const list=document.createElement("div");list.className="ami-admin-chat-wellness-card-grid";
    for(const [label,value] of wellnessRows(snapshot)){
      const row=document.createElement("div"),key=document.createElement("small"),val=document.createElement("span");key.textContent=label;val.textContent=value;row.append(key,val);list.append(row);
    }
    card.append(list);parent.append(card);
  }
  function renderWellnessPreview(snapshot){
    const root=$("amiAdminChatWellnessPreview");if(!root)return;root.replaceChildren();
    const rows=wellnessRows(snapshot);
    if(!rows.length){const p=document.createElement("p");p.textContent="Data Wellness belum tersedia.";root.append(p);return;}
    for(const [label,value] of rows){const row=document.createElement("div"),key=document.createElement("small"),val=document.createElement("strong");key.textContent=label;val.textContent=value;row.append(key,val);root.append(row);}
  }
  async function createWellnessSnapshot(){
    if(!profileOwner()?.load||!wellnessEngine()?.calculate)throw new Error("Modul Data Wellness belum tersedia.");
    const profile=await profileOwner().load();
    if(!profile)throw new Error("Belum ada Health Profile tersimpan. Isi dan simpan Data Wellness terlebih dahulu.");
    const result=wellnessEngine().calculate(profile);
    return Object.freeze({
      schema:"hcms.admin-chat.wellness.v1",
      profile:Object.freeze({age:profile.age,sex:profile.sex,weight_kg:profile.weight_kg,height_cm:profile.height_cm,activity_level:profile.activity_level,records:Object.freeze({...profile.records})}),
      results:Object.freeze({bmi:result.bmi,bmi_category_label:result.bmi_category_label,bmr_kcal:result.bmr_kcal,tdee_kcal:result.tdee_kcal,carbohydrate_g_min:result.carbohydrate_g_min,carbohydrate_g_max:result.carbohydrate_g_max,carbohydrate_percent_min:result.carbohydrate_percent_min,carbohydrate_percent_max:result.carbohydrate_percent_max,protein_g_min:result.protein_g_min,protein_g_max:result.protein_g_max,protein_percent_min:result.protein_percent_min,protein_percent_max:result.protein_percent_max,fat_g_min:result.fat_g_min,fat_g_max:result.fat_g_max,fat_percent_min:result.fat_percent_min,fat_percent_max:result.fat_percent_max,free_sugar_max_g:result.free_sugar_max_g,fibre_g:result.fibre_g,water_ml:result.water_ml,akg_group:result.akg?.status==="verified"?result.akg.group:null,akg_energy_kcal:result.akg?.status==="verified"?result.akg.energy_kcal:null,akg_protein_g:result.akg?.status==="verified"?result.akg.protein_g:null}),
      generated_at:new Date().toISOString(),source:"LOCAL_ENCRYPTED_HEALTH_PROFILE"
    });
  }
  function setWellnessEnabled(active){
    wellnessEnabled=Boolean(active);const toggle=$("amiAdminChatWellnessToggle"),state=$("amiAdminChatWellnessState");
    if(toggle)toggle.checked=wellnessEnabled;
    if(state)state.textContent=wellnessEnabled?"ON • otomatis pada pesan sesi ini":"OFF • hanya sesi ini";
    if(!wellnessEnabled)pendingWellnessSnapshot=null;
  }
  async function requestWellnessConsent(){
    if(busy)return false;
    status("Menyiapkan pratinjau Data Wellness…");
    try{
      pendingWellnessSnapshot=await createWellnessSnapshot();renderWellnessPreview(pendingWellnessSnapshot);
      $("amiAdminChatWellnessConsent")?.removeAttribute("hidden");status("Periksa data lalu berikan persetujuan.","warning");return true;
    }catch(error){setWellnessEnabled(false);$("amiAdminChatWellnessConsent")?.setAttribute("hidden","");status(error?.message||"Data Wellness belum dapat dibaca.","error");return false;}
  }
  function approveWellnessConsent(){
    if(!pendingWellnessSnapshot){setWellnessEnabled(false);return;}
    $("amiAdminChatWellnessConsent")?.setAttribute("hidden","");setWellnessEnabled(true);status("Data Wellness akan disertakan otomatis pada pesan selama sesi ini.","ready");
  }
  function cancelWellnessConsent(){
    $("amiAdminChatWellnessConsent")?.setAttribute("hidden","");setWellnessEnabled(false);status("Berbagi Data Wellness tetap OFF.","ready");
  }
  async function wellnessForSend(){
    if(!wellnessEnabled)return null;
    try{return await createWellnessSnapshot();}
    catch(error){setWellnessEnabled(false);throw new Error(`${error?.message||"Data Wellness gagal dibaca."} Opsi otomatis dimatikan; kirim ulang pesan jika ingin mengirim tanpa Data Wellness.`);}
  }

  function render(){
    const root=$("amiAdminChatMessages");if(!root)return;root.replaceChildren();
    if(!messages.length){
      const empty=document.createElement("article");empty.className="companion-chat-message is-system";
      const role=document.createElement("small");role.className="companion-chat-message-role";role.textContent="Chat Ami";
      const body=document.createElement("div");body.className="companion-chat-message-body";body.textContent="Belum ada percakapan. Pesan di sini dibaca langsung oleh Administrator dan tidak diproses oleh AI.";
      empty.append(role,body);root.append(empty);
    }else{
      for(const message of messages){
        const item=document.createElement("article"),isUser=message.sender_role!=="administrator";item.className=`companion-chat-message ${isUser?"is-user":"is-assistant"}`;
        const role=document.createElement("small");role.className="companion-chat-message-role";role.textContent=isUser?"Kamu":"Administrator";
        const body=document.createElement("div");body.className="companion-chat-message-body";body.textContent=String(message.body||"");
        if(message.wellness_snapshot)appendWellnessCard(body,message.wellness_snapshot,{compact:true});
        const time=document.createElement("small");time.className="ami-admin-chat-time";time.textContent=formatTime(message.created_at);
        item.append(role,body,time);root.append(item);
      }
    }
    root.scrollTop=root.scrollHeight;
  }
  async function load({silent=false}={}){
    if(!ownerId()){status("Login diperlukan untuk membuka Chat Ami.","error");return false;}
    if(bridge()?.isDemoMode?.()){status("Chat Ami tidak tersedia pada Mode Demo.","warning");return false;}
    if(!silent)status("Memuat percakapan…");
    try{
      const response=await bridge()?.requestAdminChat?.("/api/admin-chat?channel=AMI&limit=200",{method:"GET"});
      const data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Chat Ami gagal dimuat."),{status:response?.status});
      messages=Array.isArray(data.messages)?data.messages:[];render();status("Chat Ami siap • Administrator dapat membaca pesan ini.","ready");return true;
    }catch(error){status(error?.message||"Chat Ami belum dapat dimuat.","error");return false;}
  }
  async function send(text){
    const clean=String(text||"").trim();if(!clean||busy)return false;if(clean.length>2000){status("Pesan maksimal 2.000 karakter.","warning");return false;}
    setBusy(true);status("Mengirim ke Administrator…");
    try{
      const snapshot=await wellnessForSend();
      const response=await bridge()?.requestAdminChat?.("/api/admin-chat",{method:"POST",body:{message:clean,wellness_consent:Boolean(snapshot),wellness_snapshot:snapshot}});
      const data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Pesan gagal dikirim."),{status:response?.status});
      if(data.message)messages=[...messages,data.message];render();status(snapshot?"Pesan + Data Wellness terkirim ke Administrator.":"Pesan terkirim ke Administrator.","ready");return true;
    }catch(error){status(error?.message||"Pesan belum dapat dikirim.","error");return false;}
    finally{setBusy(false);}
  }
  function resetSurfaceScroll(){const surface=$("companionAppAmi");if(surface)surface.scrollTop=0;}
  function open(){
    init();openState=true;$("amiLocalShell")?.setAttribute("hidden","");$("amiChatShell")?.setAttribute("hidden","");$("amiAdminChatShell")?.removeAttribute("hidden");resetSurfaceScroll();void load();requestAnimationFrame(()=>$("amiAdminChatInput")?.focus?.({preventScroll:true}));
  }
  function close(){openState=false;$("amiAdminChatWellnessConsent")?.setAttribute("hidden","");if(!wellnessEnabled){pendingWellnessSnapshot=null;setWellnessEnabled(false);}$("amiAdminChatShell")?.setAttribute("hidden","");$("amiLocalShell")?.removeAttribute("hidden");resetSurfaceScroll();window.ACMSCompanionAmiUI?.onOpen?.();requestAnimationFrame(()=>$("amiAdminChatButton")?.focus?.({preventScroll:true}));}
  function resetSession(){messages=[];pendingWellnessSnapshot=null;setWellnessEnabled(false);setBusy(false);$("amiAdminChatWellnessConsent")?.setAttribute("hidden","");if(openState)close();else $("amiAdminChatShell")?.setAttribute("hidden","");}
  function init(){
    if(initialized||!$("amiAdminChatShell"))return;initialized=true;setWellnessEnabled(false);
    $("amiAdminChatForm")?.addEventListener("submit",event=>{event.preventDefault();const input=$("amiAdminChatInput"),value=input?.value||"";void send(value).then(sent=>{if(sent&&input)input.value="";});});
    $("amiAdminChatBackButton")?.addEventListener("click",event=>{event.preventDefault();close();});
    $("amiAdminChatRefreshButton")?.addEventListener("click",()=>void load());
    $("amiAdminChatWellnessToggle")?.addEventListener("change",event=>{if(event.currentTarget.checked){void requestWellnessConsent();}else{cancelWellnessConsent();}});
    $("amiAdminChatWellnessAllow")?.addEventListener("click",approveWellnessConsent);
    $("amiAdminChatWellnessCancel")?.addEventListener("click",cancelWellnessConsent);
    window.addEventListener("acms:session-change",resetSession);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
  window.ACMSCompanionAdminChat=Object.freeze({version:VERSION,open,close,load,send,requestWellnessConsent,getState:()=>Object.freeze({open:openState,busy,message_count:messages.length,server_persisted:true,administrator_readable:true,ai_processing:false,wellness_auto_share:wellnessEnabled,wellness_consent_scope:"SESSION_ONLY"})});
})();
