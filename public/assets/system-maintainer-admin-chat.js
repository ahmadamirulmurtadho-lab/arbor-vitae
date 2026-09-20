(() => {
  "use strict";
  const VERSION="admin-chat-004-one-password";
  const PATH="/api/maintainer-admin-chat";
  const $=id=>document.getElementById(id);
  const bridge=()=>window.ACMS_APP_BRIDGE;
  let initialized=false,selectedUserId="",threads=[],messages=[],busy=false,replyContext={channel:"AMI",topic:null,reference_id:null};

  function badge(text,kind="neutral"){const node=$("systemMaintainerAdminChatBadge");if(!node)return;node.textContent=text;node.classList.remove("neutral","success","warning","danger");node.classList.add(kind);}
  function output(text){const node=$("systemMaintainerAdminChatOutput");if(node)node.value=String(text||"").slice(0,18000);}
  function updateControls(){for(const id of ["systemMaintainerAdminChatLoad","systemMaintainerAdminChatRefresh","systemMaintainerAdminChatReplyButton"]){const node=$(id);if(node)node.disabled=busy;}const clear=$("systemMaintainerAdminChatClear");if(clear)clear.disabled=busy||!selectedUserId;}
  function setBusy(active){busy=Boolean(active);updateControls();}
  function syncReplyContextControls(){const channel=$("systemMaintainerAdminChatReplyChannel"),topic=$("systemMaintainerAdminChatReplyTopic"),reference=$("systemMaintainerAdminChatReplyReference");if(channel)channel.value=replyContext.channel||"AMI";if(topic){topic.value=replyContext.topic||"PAYOUT";topic.disabled=(channel?.value||"AMI")!=="ACMS_REWARD";}if(reference){reference.value=replyContext.reference_id||"";reference.disabled=(channel?.value||"AMI")!=="ACMS_REWARD";}}
  function labelThread(thread){return String(thread.display_name||thread.email||thread.user_id||"Akun").trim();}
  function formatTime(value){const ms=Date.parse(String(value||""));if(!Number.isFinite(ms))return "";try{return new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short"}).format(new Date(ms));}catch{return String(value||"");}}
  function numberText(value,digits=1){if(value===null||value===undefined||!Number.isFinite(Number(value)))return"—";return new Intl.NumberFormat("id-ID",{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(value));}
  function sexLabel(value){return value==="male"?"Laki-laki":value==="female"?"Perempuan":"—";}
  function activityLabel(value){return ({sedentary:"Sedentary / sangat ringan",light:"Ringan",moderate:"Sedang",high:"Tinggi",very_high:"Sangat tinggi"})[value]||String(value||"—");}
  function macroRangeText(min,max,pctMin,pctMax,legacy=null){if(Number.isFinite(Number(min))&&Number.isFinite(Number(max))){const pct=Number.isFinite(Number(pctMin))&&Number.isFinite(Number(pctMax))?` (${numberText(pctMin,0)}–${numberText(pctMax,0)}% energi)`:"";return `${numberText(min,1)}–${numberText(max,1)} g/hari${pct}`;}return Number.isFinite(Number(legacy))?`${numberText(legacy,1)} g/hari • snapshot lama`:"—";}
  function wellnessRows(snapshot){
    if(!snapshot||typeof snapshot!=="object")return[];const p=snapshot.profile||{},r=snapshot.results||{},records=p.records||{};
    return [
      ["Usia",Number.isFinite(Number(p.age))?`${Number(p.age)} tahun`:"—"],["Jenis kelamin",sexLabel(p.sex)],
      ["Berat badan",Number.isFinite(Number(p.weight_kg))?`${numberText(p.weight_kg,1)} kg`:"—"],["Tinggi badan",Number.isFinite(Number(p.height_cm))?`${numberText(p.height_cm,1)} cm`:"—"],
      ["Aktivitas",activityLabel(p.activity_level)],["BMI / IMT",Number.isFinite(Number(r.bmi))?`${numberText(r.bmi,1)}${r.bmi_category_label?` • ${r.bmi_category_label}`:""}`:"—"],
      ["BMR",Number.isFinite(Number(r.bmr_kcal))?`${numberText(r.bmr_kcal,0)} kcal/hari`:"—"],["TDEE",Number.isFinite(Number(r.tdee_kcal))?`${numberText(r.tdee_kcal,0)} kcal/hari`:"—"],
      ["Karbohidrat",macroRangeText(r.carbohydrate_g_min,r.carbohydrate_g_max,r.carbohydrate_percent_min,r.carbohydrate_percent_max,r.carbohydrate_g)],["Protein",macroRangeText(r.protein_g_min,r.protein_g_max,r.protein_percent_min,r.protein_percent_max,r.protein_g)],
      ["Lemak",macroRangeText(r.fat_g_min,r.fat_g_max,r.fat_percent_min,r.fat_percent_max,r.fat_g)],["Gula bebas maks.",Number.isFinite(Number(r.free_sugar_max_g))?`${numberText(r.free_sugar_max_g,1)} g/hari`:"—"],
      ["Serat",Number.isFinite(Number(r.fibre_g))?`${numberText(r.fibre_g,0)} g/hari`:"—"],["Air",Number.isFinite(Number(r.water_ml))?`${numberText(r.water_ml,0)} mL/hari`:"—"],
      ["Tekanan darah",Number.isFinite(Number(records.systolic_bp))&&Number.isFinite(Number(records.diastolic_bp))?`${numberText(records.systolic_bp,0)}/${numberText(records.diastolic_bp,0)} mmHg`:"—"],
      ["Kolesterol total",Number.isFinite(Number(records.total_cholesterol))?`${numberText(records.total_cholesterol,0)} mg/dL`:"—"],["LDL",Number.isFinite(Number(records.ldl))?`${numberText(records.ldl,0)} mg/dL`:"—"],
      ["HDL",Number.isFinite(Number(records.hdl))?`${numberText(records.hdl,0)} mg/dL`:"—"],["Trigliserida",Number.isFinite(Number(records.triglycerides))?`${numberText(records.triglycerides,0)} mg/dL`:"—"],
      ["Tanggal pemeriksaan",records.examination_date||"—"],["Kelompok AKG",r.akg_group||"—"]
    ].filter(([,value])=>value!=="—");
  }
  function appendWellnessCard(article,snapshot){
    if(!snapshot)return;const card=document.createElement("section");card.className="system-maintainer-admin-chat-wellness";
    const title=document.createElement("strong");title.textContent="Data Wellness — dibagikan pengguna";card.append(title);
    const grid=document.createElement("div");grid.className="system-maintainer-admin-chat-wellness-grid";
    for(const [label,value] of wellnessRows(snapshot)){const row=document.createElement("div"),key=document.createElement("small"),val=document.createElement("span");key.textContent=label;val.textContent=value;row.append(key,val);grid.append(row);}card.append(grid);article.append(card);
  }
  function renderThreads(){
    const root=$("systemMaintainerAdminChatThreadList");if(!root)return;root.replaceChildren();
    if(!threads.length){const empty=document.createElement("p");empty.className="field-help";empty.textContent="Belum ada percakapan Chat Administrator.";root.append(empty);return;}
    for(const thread of threads){
      const button=document.createElement("button");button.type="button";button.className="system-maintainer-admin-chat-thread";if(thread.user_id===selectedUserId)button.classList.add("is-active");
      const title=document.createElement("strong");title.textContent=`${thread.unread_for_administrator?"● ":""}${labelThread(thread)}`;
      const meta=document.createElement("small");const last=thread.last_sender_role==="user"?"Pesan terakhir dari pengguna":"Balasan Administrator";meta.textContent=`${last}${thread.last_message_at?` • ${formatTime(thread.last_message_at)}`:""}`;
      if(Array.isArray(thread.channels)&&thread.channels.length)meta.textContent+=` • ${thread.channels.map(channel=>channel==="ACMS_REWARD"?"ACMS Reward":"Klinik Ami").join(" + ")}`;
      const preview=document.createElement("span");preview.textContent=String(thread.last_message_preview||"");
      button.append(title,meta,preview);button.addEventListener("click",()=>void selectThread(thread.user_id));root.append(button);
    }
  }
  function renderMessages(thread={}){
    const title=$("systemMaintainerAdminChatThreadTitle");if(title)title.textContent=selectedUserId?`${labelThread(thread)}${thread.email&&thread.display_name?` • ${thread.email}`:""}`:"Pilih percakapan";
    const root=$("systemMaintainerAdminChatMessages");if(!root)return;root.replaceChildren();updateControls();
    if(!selectedUserId){const p=document.createElement("p");p.className="field-help";p.textContent="Pilih akun dari daftar percakapan.";root.append(p);return;}
    if(!messages.length){const p=document.createElement("p");p.className="field-help";p.textContent="Percakapan belum memiliki pesan.";root.append(p);return;}
    for(const message of messages){
      const article=document.createElement("article");article.className=`system-maintainer-admin-chat-message ${message.sender_role==="administrator"?"is-admin":"is-user"}`;
      const role=document.createElement("small");role.textContent=message.sender_role==="administrator"?"Administrator":"Pengguna";
      const context=document.createElement("small");context.textContent=message.channel==="ACMS_REWARD"?`ACMS Reward • ${message.topic||"OTHER"}${message.reference_id?` • Ref ${String(message.reference_id).slice(0,8)}`:""}`:"Klinik Ami";
      const body=document.createElement("div");body.textContent=String(message.body||"");
      const time=document.createElement("time");time.textContent=formatTime(message.created_at);article.append(role,context,body);if(message.wellness_snapshot)appendWellnessCard(article,message.wellness_snapshot);article.append(time);root.append(article);
    }
    root.scrollTop=root.scrollHeight;
  }
  async function loadThreads(){
    setBusy(true);badge("Memuat…");try{
      const response=await bridge()?.requestAIMaintainer?.(PATH,{method:"GET"}),data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Daftar Chat Administrator gagal dimuat."),{status:response?.status});
      threads=Array.isArray(data.threads)?data.threads:[];renderThreads();badge(`${threads.length} percakapan`,"success");output(`Chat Administrator\nPercakapan: ${threads.length}${data.truncated?" (daftar dibatasi)":""}\nKanal: Klinik Ami + ACMS Reward. Data Wellness hanya muncul jika pengguna memberikan persetujuan eksplisit pada sesi Chat Ami.`);
      if(selectedUserId&&threads.some(item=>item.user_id===selectedUserId))await selectThread(selectedUserId,{skipThreadReload:true});
      else if(selectedUserId){selectedUserId="";messages=[];renderMessages();}
      return true;
    }catch(error){badge(error?.status===403?"Terkunci":"Gagal","warning");output(error?.message||"Daftar Chat Ami gagal dimuat.");return false;}
    finally{setBusy(false);}
  }
  async function selectThread(userId,{skipThreadReload=false}={}){
    const target=String(userId||"").trim();if(!target)return false;selectedUserId=target;renderThreads();setBusy(true);badge("Memuat chat…");
    try{
      const response=await bridge()?.requestAIMaintainer?.(`${PATH}?user_id=${encodeURIComponent(target)}&limit=200`,{method:"GET"}),data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Percakapan gagal dimuat."),{status:response?.status});
      messages=Array.isArray(data.messages)?data.messages:[];const latest=[...messages].reverse().find(item=>item.sender_role==="user")||messages.at(-1);replyContext={channel:latest?.channel||"AMI",topic:latest?.topic||null,reference_id:latest?.reference_id||null};syncReplyContextControls();renderMessages(data.thread||{user_id:target});badge("Chat dimuat","success");
      const targetField=$("systemMaintainerTargetUserId");if(targetField)targetField.value=target;
      await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{action:"MARK_READ",target_user_id:target}}).catch(()=>null);
      if(!skipThreadReload){const i=threads.findIndex(item=>item.user_id===target);if(i>=0&&data.thread)threads[i]={...threads[i],...data.thread};renderThreads();}
      return true;
    }catch(error){messages=[];renderMessages({user_id:target});badge(error?.status===403?"Terkunci":"Gagal","warning");output(error?.message||"Percakapan Chat Ami gagal dimuat.");return false;}
    finally{setBusy(false);}
  }
  async function reply(){
    if(!selectedUserId){output("Pilih percakapan sebelum membalas.");return false;}
    const input=$("systemMaintainerAdminChatReply"),message=String(input?.value||"").trim();if(!message){output("Balasan masih kosong.");return false;}if(message.length>2000){output("Balasan maksimal 2.000 karakter.");return false;}
    const channel=String($("systemMaintainerAdminChatReplyChannel")?.value||"AMI"),topic=channel==="ACMS_REWARD"?String($("systemMaintainerAdminChatReplyTopic")?.value||"OTHER"):null,reference_id=channel==="ACMS_REWARD"?(String($("systemMaintainerAdminChatReplyReference")?.value||"").trim()||null):null;replyContext={channel,topic,reference_id};
    setBusy(true);badge("Mengirim…");try{
      const response=await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{action:"REPLY",target_user_id:selectedUserId,message,...replyContext}}),data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Balasan gagal dikirim."),{status:response?.status});
      if(input)input.value="";if(data.message)messages=[...messages,data.message];const thread=threads.find(item=>item.user_id===selectedUserId)||{user_id:selectedUserId};renderMessages(thread);badge("Balasan terkirim","success");output(`Balasan Chat Administrator terkirim.\nKanal: ${replyContext.channel==="ACMS_REWARD"?"ACMS Reward":"Klinik Ami"}\nTarget: ${labelThread(thread)}\nWaktu: ${data.message?.created_at||"-"}`);await loadThreads();return true;
    }catch(error){badge(error?.status===403?"Ditolak":"Gagal","warning");output(error?.message||"Balasan belum dapat dikirim.");return false;}
    finally{setBusy(false);}
  }
  async function clearThread(){
    if(!selectedUserId){output("Pilih percakapan yang akan dibersihkan.");return false;}
    const thread=threads.find(item=>item.user_id===selectedUserId)||{user_id:selectedUserId};
    const target=selectedUserId;setBusy(true);badge("Membersihkan…","warning");
    try{
      const response=await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{action:"CLEAR_THREAD",target_user_id:target}}),data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Chat Ami gagal dibersihkan."),{status:response?.status});
      selectedUserId="";messages=[];renderMessages();output(`Chat Ami DIBERSIHKAN\nTarget: ${labelThread(thread)}\nPesan R2 dihapus: ${data.deleted_messages||0}\nThread index: ${data.deleted_thread_index?"dihapus":"tidak ada"}\nHealth Profile lokal pengguna, akun, Treasury, transaksi, dan Chat Dokter Ami tidak diubah.`);badge("Chat dibersihkan","success");await loadThreads();return true;
    }catch(error){badge(error?.status===403?"Ditolak":"Gagal","warning");output(error?.message||"Chat Ami belum dapat dibersihkan.");return false;}
    finally{setBusy(false);}
  }
  function init(){
    if(initialized||!$("systemMaintainerCardAdminChat"))return;initialized=true;updateControls();
    $("systemMaintainerAdminChatLoad")?.addEventListener("click",()=>void loadThreads());
    $("systemMaintainerAdminChatRefresh")?.addEventListener("click",()=>selectedUserId?void selectThread(selectedUserId):void loadThreads());
    $("systemMaintainerAdminChatClear")?.addEventListener("click",()=>void clearThread());
    $("systemMaintainerAdminChatReplyChannel")?.addEventListener("change",()=>{replyContext.channel=String($("systemMaintainerAdminChatReplyChannel")?.value||"AMI");if(replyContext.channel!=="ACMS_REWARD"){replyContext.topic=null;replyContext.reference_id=null;}syncReplyContextControls();});
    $("systemMaintainerAdminChatReplyForm")?.addEventListener("submit",event=>{event.preventDefault();void reply();});
    window.addEventListener("acms:system-maintainer-card-change",event=>{if(event?.detail?.card_id==="systemMaintainerCardAdminChat")void loadThreads();});
    window.addEventListener("acms:session-change",()=>{selectedUserId="";threads=[];messages=[];renderThreads();renderMessages();badge("Belum dimuat");});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
  window.ACMSSystemMaintainerAdminChat=Object.freeze({version:VERSION,loadThreads,selectThread,reply,clearThread,getState:()=>Object.freeze({selected_user_id:selectedUserId,thread_count:threads.length,message_count:messages.length,busy})});
})();
