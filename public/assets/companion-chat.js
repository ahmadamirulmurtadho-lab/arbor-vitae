(() => {
  "use strict";

  const VERSION = "r7-fifi-hybrid-confidence-arbitration-comp-multi-001-mem-fifi-001-comp-ux-004-comp-persona-013d";
  const MAX_TOOL_ROUNDS = 6;
  const $ = (id) => document.getElementById(id);
  const busy = { fifi:false, fafa:false };
  let providerState = Object.freeze({ state:"unknown", configured:false });
  let fifiConsentPromptOpen=false;
  let sessionEpoch=0;
  let pendingConversationImportMode="merge";

  function pid(value){ return value === "fafa" ? "fafa" : "fifi"; }
  function personas(){ return window.ACMSCompanionPersonas; }
  function store(){ return window.ACMSCompanionChatStore; }
  function consent(){ return window.ACMSCompanionConsent; }
  function provider(){ return window.ACMSCompanionGeminiProvider; }
  function actions(){ return window.ACMSCompanionActions; }
  function compoundPlanner(){ return window.ACMSCompanionCompoundPlanner; }
  function fifiEngine(){ return window.ACMSCompanionFifiGenericEngine; }
  function language(){ return window.ACMSCompanionLanguage; }
  function conversationTransfer(){ return window.ACMSCompanionConversationTransfer; }
  function persona(value){ return personas()?.get?.(pid(value)) || {id:pid(value),name:pid(value)==="fafa"?"Fafa":"Fifi"}; }

  function ui(value){
    const p=pid(value), P=p==="fafa"?"Fafa":"Fifi";
    return {
      persona:p,
      messages:$(`companion${P}Messages`), main:$(`companion${P}Main`), status:$(`companion${P}Status`),
      input:$(`companion${P}Input`), send:$(`companion${P}SendButton`), form:$(`companion${P}Form`),
      clear:$(`companion${P}ClearButton`), revoke:$(`companion${P}RevokeConsentButton`),
      consentCard:$(`companion${P}ConsentCard`), allow:$(`companion${P}ConsentAllow`), decline:$(`companion${P}ConsentDecline`),
      guide:$(`companion${P}GuideButton`), guidePanel:$(`companion${P}GuidePanel`)
    };
  }

  function setStatus(p,text,kind=""){ const node=ui(p).status; if(node){node.textContent=String(text||"");node.dataset.kind=kind;} }
  function setBusy(p,active,label=""){
    const id=pid(p); busy[id]=Boolean(active); const nodes=ui(id);
    window.dispatchEvent(new CustomEvent("acms:companion-busy-change",{detail:{persona:id,busy:busy[id]}}));
    const blocked=id==="fafa" && Boolean(consent()?.requiresConsent?.());
    if(nodes.input)nodes.input.disabled=busy[id]||blocked; if(nodes.send)nodes.send.disabled=busy[id]||blocked;
    if(active)setStatus(id,label||`${persona(id).name} sedang berpikir…`,"busy");
  }

  function setGuideOpen(personaId,open,{focusButton=false}={}){
    const p=pid(personaId),nodes=ui(p),panel=nodes.guidePanel,button=nodes.guide;
    if(!panel||!button)return false;
    const active=Boolean(open); panel.hidden=!active; button.setAttribute("aria-expanded",String(active));
    if(active){ requestAnimationFrame(()=>$(`companion${p==="fafa"?"Fafa":"Fifi"}GuideClose`)?.focus?.()); }
    else if(focusButton){ button.focus?.(); }
    return active;
  }

  async function sendGuideExample(personaId,text){
    const p=pid(personaId),clean=String(text||"").trim(),nodes=ui(p);
    if(!clean||busy[p])return false;
    if(nodes.input)nodes.input.value=clean;
    setGuideOpen(p,false);
    setStatus(p,"Contoh Panduan dikirim ke Companion…","busy");
    const sent=await sendMessage(clean,p);
    if(nodes.input)nodes.input.value="";
    return sent;
  }

  const PROTECTED_IDENTITY_RE=/\bfidaa?\b/giu;
  function protectAssistantText(text){
    return String(text||"").replace(PROTECTED_IDENTITY_RE,"seseorang yang istimewa");
  }
  function protectedIdentityReply(text,personaId){
    const raw=String(text||"");
    PROTECTED_IDENTITY_RE.lastIndex=0;
    if(!PROTECTED_IDENTITY_RE.test(raw))return null;
    const p=pid(personaId);
    return p==="fafa"
      ? "Kalau yang kamu maksud seseorang yang punya tempat khusus itu, biarkan namanya tetap tidak disebut. Kalau kamu mau, Fafa bisa membantu membaca perasaan, cerita, atau hal yang ingin kamu sampaikan tentang dia dengan bahasa yang lebih tersirat."
      : "Kalau yang kamu maksud seseorang yang cukup istimewa itu, biarkan namanya tetap menjadi bagian yang tidak perlu disebut. Mungkin ada perasaan yang ingin kamu jujurkan sedikit demi sedikit; Fifi bisa menemanimu membahasnya lewat kiasan tanpa membuka identitasnya.";
  }

  function messageNode(p,message){
    const article=document.createElement("article"); article.className=`companion-chat-message is-${message.role}`;
    const name=document.createElement("span"); name.className="companion-chat-message-role"; name.textContent=message.role==="user"?"Anda":message.role==="assistant"?persona(p).name:"ACMS";
    const body=document.createElement("div"); body.className="companion-chat-message-body"; body.textContent=message.role==="assistant"?protectAssistantText(message.text):message.text;
    article.append(name,body); return article;
  }

  function renderMessages(p){ const nodes=ui(p); if(!nodes.messages)return; nodes.messages.replaceChildren(); for(const msg of store()?.getMessages?.(p)||[])nodes.messages.appendChild(messageNode(p,msg)); requestAnimationFrame(()=>{nodes.messages.scrollTop=nodes.messages.scrollHeight;}); }

  async function memoryReady(){ try{return Boolean((await window.ACMSCompanionMemoryRetriever?.getStatus?.())?.ready);}catch(_){return false;} }
  async function ensureIntro(p){
    if((store()?.getMessages?.(p)||[]).length)return;
    const who=persona(p); const ready=await memoryReady();
    const memoryText=ready?" Memori canonical lokal aktif.":" Memori canonical belum diimpor; fitur runtime tetap tersedia.";
    const intro=p==="fifi"
      ? `Fifi siap. Hybrid Confidence Arbitration menjaga kasus deterministic/aplikasi pada pemilik lokal canonical dan memakai Gemini untuk reasoning terbuka saat diizinkan serta tersedia; ACMS Generic tetap menjadi fallback. Penulisan tetap melalui pemilik canonical dan gerbang konfirmasi.${memoryText}`
      : `${who.name} siap menemani Anda. Saya dapat membaca state ACMS yang sudah termuat melalui tool lokal.${memoryText}`;
    store()?.appendMessage?.("assistant",intro,{},p); renderMessages(p);
  }

  async function hydrateFifiConversation(epoch=sessionEpoch){
    if(!window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id)return false;
    try{await store()?.restoreRecent?.({persona:"fifi"});}
    catch(error){
      console.error("[ACMS Conversation Vault] Riwayat Fifi gagal dipulihkan.",error);
      if(epoch===sessionEpoch)setStatus("fifi","Riwayat percakapan lokal belum dapat dipulihkan pada sesi ini.","warning");
    }
    if(epoch!==sessionEpoch)return false;
    await ensureIntro("fifi");
    if(epoch!==sessionEpoch)return false;
    renderMessages("fifi");
    return true;
  }

  function formatConversationBytes(value){
    const bytes=Math.max(0,Number(value)||0);
    if(bytes<1024)return `${bytes.toLocaleString("id-ID")} B`;
    if(bytes<1024*1024)return `${(bytes/1024).toLocaleString("id-ID",{maximumFractionDigits:1})} KB`;
    return `${(bytes/(1024*1024)).toLocaleString("id-ID",{maximumFractionDigits:1})} MB`;
  }

  function formatConversationDate(value){
    if(!value)return "—";
    const date=new Date(value);
    if(Number.isNaN(date.getTime()))return String(value);
    return new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(date);
  }

  async function refreshConversationMemorySettings(){
    const status=$("companionConversationMemoryStatus"),toggle=$("companionConversationMemoryToggle"),stats=$("companionConversationMemoryStats");
    const deleteButton=$("companionConversationMemoryDeleteButton"),exportButton=$("companionConversationExportButton");
    const importMergeButton=$("companionConversationImportMergeButton"),importReplaceButton=$("companionConversationImportReplaceButton");
    const persistence=store()?.getPersistenceStatus?.("fifi")||{};
    const summary=await store()?.getVaultSummary?.().catch(()=>null);
    if(persistence.demo){
      if(status){status.textContent="Session-only di Mode Demo";status.dataset.state="off";}
      if(toggle){toggle.disabled=true;toggle.textContent="Tidak tersedia di Mode Demo";toggle.setAttribute("aria-pressed","false");}
      if(deleteButton)deleteButton.disabled=true;if(exportButton)exportButton.disabled=true;if(importMergeButton)importMergeButton.disabled=true;if(importReplaceButton)importReplaceButton.disabled=true;
      if(stats)stats.textContent="Mode Demo tidak membaca atau menulis Conversation Vault.";return;
    }
    if(!persistence.authenticated){
      if(status){status.textContent="Login diperlukan";status.dataset.state="off";}
      if(toggle){toggle.disabled=true;toggle.textContent="Login diperlukan";toggle.setAttribute("aria-pressed","false");}
      if(deleteButton)deleteButton.disabled=true;if(exportButton)exportButton.disabled=true;if(importMergeButton)importMergeButton.disabled=true;if(importReplaceButton)importReplaceButton.disabled=true;
      if(stats)stats.textContent="Statistik memori percakapan tersedia setelah login.";return;
    }
    const enabled=persistence.memory_enabled!==false;
    if(status){status.textContent=`${enabled?"Aktif":"Nonaktif"} • terenkripsi lokal`;status.dataset.state=enabled?"ready":"off";}
    if(toggle){toggle.disabled=false;toggle.textContent=enabled?"Nonaktifkan memori percakapan":"Aktifkan memori percakapan";toggle.setAttribute("aria-pressed",String(enabled));}
    const count=Number(summary?.message_count||0),threads=Number(summary?.thread_count||0);
    if(deleteButton)deleteButton.disabled=count===0;if(exportButton)exportButton.disabled=count===0;if(importMergeButton)importMergeButton.disabled=false;if(importReplaceButton)importReplaceButton.disabled=false;
    if(stats)stats.textContent=`Pesan tersimpan: ${count.toLocaleString("id-ID")} • Perkiraan ukuran: ${formatConversationBytes(summary?.estimated_bytes||0)} • Percakapan: ${threads.toLocaleString("id-ID")} • Tertua: ${formatConversationDate(summary?.oldest_at)} • Terbaru: ${formatConversationDate(summary?.newest_at)}`;
  }

  async function deleteConversationMemory(){
    const persistence=store()?.getPersistenceStatus?.("fifi")||{};
    if(!persistence.authenticated||persistence.demo)return false;
    const typed=window.prompt('Hapus seluruh memori percakapan Fifi pada akun ini di perangkat ini?\n\nTindakan ini permanen dan tidak dapat dipulihkan dari backup lokal karena ACMS tidak membuat backup lokal kedua.\n\nKetik HAPUS untuk melanjutkan.','');
    if(String(typed||'').trim().toUpperCase()!=="HAPUS")return false;
    const deleted=await store()?.deleteAllForCurrentAccount?.();if(!deleted)return false;
    fifiEngine()?.reset?.();await ensureIntro("fifi");renderMessages("fifi");await refreshConversationMemorySettings();
    setStatus("fifi","Seluruh Memori percakapan Fifi pada perangkat ini telah dihapus.","ready");
    window.ACMS_APP_BRIDGE?.notify?.("Memori percakapan Fifi telah dihapus dari perangkat ini.","success",6500);return true;
  }

  async function exportConversationTxt(){
    const persistence=store()?.getPersistenceStatus?.("fifi")||{};if(!persistence.authenticated||persistence.demo)return false;
    try{
      const result=await conversationTransfer()?.exportTxt?.();if(!result)return false;
      setStatus("fifi",`Riwayat percakapan diekspor ke TXT plaintext (${Number(result.message_count||0).toLocaleString("id-ID")} pesan).`,"ready");
      window.ACMS_APP_BRIDGE?.notify?.("Riwayat Percakapan Fifi berhasil diekspor sebagai TXT plaintext. Simpan file dengan hati-hati karena tidak terenkripsi.","success",8000);return true;
    }catch(error){const message=String(error?.message||error||"Ekspor riwayat percakapan gagal.");setStatus("fifi",message,"error");window.ACMS_APP_BRIDGE?.notify?.(message,"error",8000);return false;}
  }

  function chooseConversationImport(mode){
    const persistence=store()?.getPersistenceStatus?.("fifi")||{};if(!persistence.authenticated||persistence.demo)return false;
    const normalized=String(mode||"merge").toLowerCase();if(!["merge","replace"].includes(normalized))return false;
    if(normalized==="replace"){
      const typed=window.prompt('Ganti seluruh Memori percakapan Fifi dengan isi file TXT?\n\nRiwayat lokal saat ini akan dihapus dari IndexedDB lalu diganti dengan isi file impor. Tidak ada backup lokal kedua.\n\nKetik GANTI untuk memilih file dan melanjutkan.','');
      if(String(typed||'').trim().toUpperCase()!=="GANTI")return false;
    }
    pendingConversationImportMode=normalized;const input=$("companionConversationImportFile");if(!input)return false;input.value="";input.click();return true;
  }

  async function importConversationTxtFile(file){
    const mode=pendingConversationImportMode;pendingConversationImportMode="merge";if(!file)return false;
    try{
      const result=await conversationTransfer()?.importTxt?.(file,{mode});if(!result)return false;
      fifiEngine()?.reset?.();renderMessages("fifi");await refreshConversationMemorySettings();
      const action=result.mode==="replace"?"diganti":"digabungkan";
      const summary=`Riwayat ${action}: ${Number(result.imported||0).toLocaleString("id-ID")} pesan baru • ${Number(result.duplicates||0).toLocaleString("id-ID")} duplikat dilewati • ${Number(result.conflicts||0).toLocaleString("id-ID")} konflik tidak diubah.`;
      setStatus("fifi",summary,result.conflicts?"warning":"ready");window.ACMS_APP_BRIDGE?.notify?.(summary,result.conflicts?"warning":"success",9000);return true;
    }catch(error){
      const message=String(error?.message||error||"Impor riwayat percakapan gagal.");setStatus("fifi",message,"error");
      window.ACMS_APP_BRIDGE?.notify?.(`${message} Conversation Vault lama tetap utuh karena file divalidasi sebelum perubahan.`,"error",9000);return false;
    }
  }

  async function toggleConversationMemory(){
    const persistence=store()?.getPersistenceStatus?.("fifi")||{};if(!persistence.authenticated||persistence.demo)return false;
    const next=!(persistence.memory_enabled!==false),changed=store()?.setMemoryEnabled?.(next);if(!changed)return false;
    await refreshConversationMemorySettings();window.ACMS_APP_BRIDGE?.notify?.(next?"Memori percakapan aktif untuk pesan Fifi berikutnya. Riwayat lama yang masih tersimpan tetap tersedia.":"Memori percakapan Fifi dinonaktifkan. Riwayat yang sudah tersimpan tidak dihapus.","success",6500);return true;
  }

  function providerLabel(){
    if(providerState.state==="not_configured")return"Belum ada provider eksternal yang siap digunakan oleh router ACMS.";
    if(providerState.state==="server_auth_not_configured")return"Konfigurasi server Companion belum lengkap. Supabase server binding perlu diperiksa.";
    if(providerState.state==="unavailable")return"Status provider belum dapat diperiksa. Koneksi layanan mungkin sedang tidak tersedia.";
    if(providerState.state==="checking"||providerState.state==="unknown")return"Memeriksa router provider…";
    return"";
  }

  function syncConsentUI(p){
    const state=consent()?.getState?.()||{allowed:false}; const nodes=ui(p);
    const providerReady=providerState.state==="ready";
    if(p==="fifi"){
      if(nodes.consentCard)nodes.consentCard.hidden=state.allowed||!fifiConsentPromptOpen;
      if(nodes.main)nodes.main.classList.remove("is-consent-blocked");
      if(nodes.revoke){nodes.revoke.hidden=false;nodes.revoke.textContent=state.allowed?"Cabut izin AI eksternal":"Aktifkan AI eksternal";}
      if(nodes.input)nodes.input.disabled=busy[p]; if(nodes.send)nodes.send.disabled=busy[p];
      if(!busy[p]){
        if(state.allowed&&providerReady)setStatus(p,"Fifi siap • Hybrid arbitration • Router provider tersedia","ready");
        else if(state.allowed&&!providerReady)setStatus(p,"Fifi ACMS Generic siap • Provider eksternal sedang tidak tersedia","warning");
        else setStatus(p,"Fifi ACMS Generic lokal siap • AI eksternal belum diaktifkan","ready");
      }
      return;
    }
    if(nodes.consentCard)nodes.consentCard.hidden=state.allowed; if(nodes.main)nodes.main.classList.toggle("is-consent-blocked",!state.allowed||!providerReady); if(nodes.revoke)nodes.revoke.hidden=!state.allowed;
    if(nodes.input)nodes.input.disabled=busy[p]||!state.allowed||!providerReady; if(nodes.send)nodes.send.disabled=busy[p]||!state.allowed||!providerReady;
    const pLabel=providerLabel();
    if(pLabel)setStatus(p,pLabel,providerState.state==="not_configured"||providerState.state==="server_auth_not_configured"?"warning":"error");
    else if(!state.allowed)setStatus(p,"Layanan AI eksternal tersedia, tetapi persetujuan belum diberikan pada akun/perangkat ini.","warning");
    else if(!busy[p])setStatus(p,"Router provider siap • runtime-first • memory-local","ready");
  }
  function syncAllConsent(){ syncConsentUI("fifi"); syncConsentUI("fafa"); }

  async function refreshProviderStatus(){
    providerState=Object.freeze({state:"checking",configured:false}); syncAllConsent();
    try{ providerState=await provider()?.checkStatus?.() || Object.freeze({state:"unavailable",configured:false}); }
    catch(_){ providerState=Object.freeze({state:"unavailable",configured:false}); }
    syncAllConsent(); return providerState;
  }

  function safeErrorMessage(error){
    const code=error?.code||"";
    if(code==="SERVER_CONFIG_MISSING")return"Konfigurasi server Companion belum lengkap.";
    if(code==="CONSENT_REQUIRED")return error.message||"Persetujuan AI perlu diperbarui. Baca dan setujui kembali kartu izin yang ditampilkan.";
    if(code==="AUTH_REQUIRED")return"Sesi login tidak tersedia. Masuk kembali ke ACMS.";
    if(code==="AUTH_UNAVAILABLE")return"Verifikasi sesi Companion sedang tidak tersedia.";
    if(code==="PROVIDER_RATE_LIMIT")return"Provider sedang membatasi permintaan dan fallback belum berhasil. Coba lagi nanti.";
    if(code==="PROVIDER_TIMEOUT"||code==="PROVIDER_NETWORK"||code==="PROVIDER_UNAVAILABLE"||code==="PROVIDER_ERROR")return"Provider eksternal sedang tidak dapat dijangkau. Data ACMS Anda tidak dihapus.";
    if(code==="LOCAL_FALLBACK_REQUIRED")return"Provider eksternal gagal dan jalur lokal Companion sedang digunakan.";
    if(code==="PROVIDER_POLICY_UNAVAILABLE")return"Kebijakan provider akun belum dapat diverifikasi. Routing ditahan sementara.";
    if(code==="RUNTIME_DATA_UNAVAILABLE")return"Data yang diminta belum tersedia pada runtime ACMS saat ini.";
    return"Permintaan Companion belum dapat diselesaikan.";
  }

  async function runToolLoop(initial,p,memoryContext,turnContext={}){
    let response=initial,rounds=0,lastMutationStep="",lastPlanResult=null;
    while(response.function_calls?.length){
      if(++rounds>MAX_TOOL_ROUNDS)throw Object.assign(new Error("Batas tool tercapai."),{code:"PROVIDER_ERROR"});
      setStatus(p,`${persona(p).name} membaca data ACMS yang relevan…`,"busy");
      const calls=response.function_calls||[];
      const matrix=actions()?.getCapabilityMatrix?.()||[];
      const byAlias=new Map(matrix.filter(x=>x?.providerAlias).map(x=>[x.providerAlias,x]));
      const isMutationCall=(call)=>["CREATE","UPDATE","DELETE","FINALIZE","REOPEN"].includes(byAlias.get(call?.tool)?.operation||"");
      const allReadOnly=calls.length>1&&calls.every(call=>!isMutationCall(call));
      let resultRows;
      if(allReadOnly){
        resultRows=await Promise.all(calls.map(async(call)=>({call_id:call.call_id,provider_name:call.tool,result:await actions()?.executeTool?.({...call,persona_id:p})})));
      }else if(calls.some(isMutationCall)&&compoundPlanner()?.providerPlan&&actions()?.executeActionPlan){
        const semanticKey=`provider|${String(turnContext.turn_id||"turn")}`,batchPlan=compoundPlanner().providerPlan(calls,{plan_id:`provider-${String(turnContext.turn_id||"turn")}`,semantic_key:semanticKey,source_text:String(turnContext.source_text||""),depends_on:lastMutationStep});
        lastPlanResult=await actions().executeActionPlan(batchPlan,{persona_id:p,merge_steps:true});
        const lastMutationCall=[...calls].reverse().find(isMutationCall),lastMutationReceipt=[...(lastPlanResult.steps||[])].reverse().find((step)=>String(step.provider_call_id||"")===String(lastMutationCall?.call_id||""));lastMutationStep=lastMutationReceipt?.step_id||batchPlan.last_mutation_step||lastMutationStep;
        const byCall=new Map((lastPlanResult.provider_results||[]).map((item)=>[String(item.call_id||""),item]));
        resultRows=calls.map((call)=>({call_id:call.call_id,provider_name:call.tool,result:byCall.get(String(call.call_id||""))||{kind:"tool_result",call_id:call.call_id,provider_name:call.tool,tool:call.tool,ok:false,data:null,error:{code:"UNAVAILABLE",message:"Rencana provider tidak menghasilkan receipt."}}}));
      }else{
        resultRows=await (async()=>{const rows=[];for(const call of calls)rows.push({call_id:call.call_id,provider_name:call.tool,result:await actions()?.executeTool?.({...call,persona_id:p})});return rows;})();
      }
      const allMutation=calls.length>0&&calls.every(isMutationCall);
      const allMutationSucceeded=allMutation&&resultRows.every(row=>row.result?.ok===true&&row.result?.data?.receipt?.executed===true);
      if(allMutationSucceeded&&!turnContext.compound_expected){
        const planned=lastPlanResult&&compoundPlanner()?.formatExecutionResult?.(lastPlanResult,{persona_id:p});
        const message=planned||resultRows.map(row=>row.result.data.receipt.message).filter(Boolean).join("\n");
        return Object.freeze({...response,function_calls:Object.freeze([]),output_text:message||"Berhasil. Perubahan sudah diterapkan di ACMS."});
      }
      response=await provider()?.continueWithToolResults?.({persona_id:p,history:response.history,tool_results:resultRows,memory_context:memoryContext});
      store()?.setProviderHistory?.(response.history,p);
    }
    if(lastPlanResult&&(lastPlanResult.overall_status!=="success"||turnContext.compound_expected))return Object.freeze({...response,function_calls:Object.freeze([]),output_text:compoundPlanner()?.formatExecutionResult?.(lastPlanResult,{persona_id:p})||"Rencana aksi tidak selesai sepenuhnya."});
    return response;
  }

  function recentConversationContext(p,currentText){
    const messages=store()?.getMessages?.(p)||[];
    const recent=messages.slice(-16).filter((m)=>m&&["user","assistant"].includes(m.role)).map((m)=>({role:m.role,text:(m.role==="assistant"?protectAssistantText(String(m.content||m.text||"")):String(m.content||m.text||"")).slice(0,900)}));
    if(recent.length&&recent[recent.length-1].role==="user"&&recent[recent.length-1].text.trim()===String(currentText||"").trim())recent.pop();
    return recent.slice(-14);
  }
  function mergeMemoryContext(echo,p,currentText){
    let base=null;
    if(echo?.memory_context&&(echo?.mode==="exact_echo"||echo?.mode==="contextual_echo"||echo?.mode==="personality_echo"))base={...echo.memory_context};
    else if(echo?.mode==="contextual_echo"||echo?.mode==="personality_echo")base={...(echo.memory_context||{})};
    else if(echo?.mode==="exact_echo"&&echo?.reply)base={mode:"contextual_echo",instruction:"Gunakan pola/jawaban canonical ini bila relevan, tetapi runtime facts dan tool results tetap menang.",samples:[{source_role:"canonical",score:Number(echo.score||1),prompt:String(currentText||"").slice(0,500),reply:String(echo.reply||"").slice(0,700)}]};
    if(!base)base={mode:"personality",instruction:`Pertahankan karakter ${p==="fafa"?"Fafa":"Fifi"} dan kontinuitas percakapan.`};
    const recent=recentConversationContext(p,currentText);
    base.recent_conversation=recent;
    if(p==="fifi"){
      const imported=echo?.layer==="user_imported_conversation";
      if(imported){
        base.instruction=String((base.instruction||"")+" Histori impor adalah precedent percakapan personal utama untuk bahasa dan karakter. Jangan menimpanya dengan gaya canonical Fifi kecuali histori tidak memberi sinyal yang cukup. Fakta runtime dan instruksi user saat ini tetap menang.").slice(0,900);
      }else{
        const userTurns=recent.filter((item)=>item.role==="user").length;
        const settled=userTurns>=5 && recent.length>=8;
        const stageRule=settled
          ? " Percakapan sudah cukup mengalir. Boleh biarkan familiarity, ritme, humor, dan nuansa relationship-memory canonical Fifi muncul secara subtil bila topiknya relevan; jangan dump riwayat pribadi, jangan tiba-tiba mengungkit masa lalu, dan Protected Identity tetap mutlak."
          : " Percakapan masih fase awal. Gunakan canonical Fifi terutama untuk gaya hangat, ritme, sapaan, dan personality; jangan keluarkan konteks hubungan lama atau confession secara spontan.";
        const styleRule=" Gaya Fifi harus natural dan personal: utamakan aku/kamu, hangat, spontan, ekspresif, sedikit centil/playful bila konteks santai, dan boleh memakai 1–2 emoji secara natural. Untuk kontrol ringan, jawab satu kalimat pendek. Jangan korporat atau terlalu formal kecuali saat preview/konfirmasi aksi berisiko.";
        base.instruction=String((base.instruction||"Pertahankan personality canonical Fifi.")+styleRule+stageRule).slice(0,900);
      }
    }
    const islamic=window.ACMSCompanionIslamicCanonical?.memoryContext?.(currentText,p)||null;
    if(islamic)base.islamic_context=islamic;
    return base;
  }

  function applyIslamicReminder(reply,text,p){
    const base=String(reply||"");
    const reminder=window.ACMSCompanionIslamicCanonical?.contextualReminder?.(text,p)||"";
    if(!reminder||!base||base.includes(reminder.trim()))return base;
    return `${base}${reminder}`.slice(0,4000);
  }

  async function sendMessage(text,personaId){
    const p=pid(personaId),clean=String(text||"").trim(),attachment=window.ACMSCompanionEphemeralMedia?.getAttachmentTurn?.(p)||null,attachmentOnly=!clean&&Boolean(attachment); if((!clean&&!attachment)||busy[p])return false;
    const visibleText=clean||(attachment?.label||"📄 Lampiran"),modelText=clean||"Baca dan pahami lampiran yang baru saya kirim. Jika belum ada pertanyaan spesifik, konfirmasi secara natural bahwa lampiran sudah terbaca dan tawarkan untuk membahas isinya.";
    if(window.ACMSAccountFeaturePolicy?.allows?.(p)===false){setStatus(p,window.ACMSAccountFeaturePolicy?.notifyBlocked?.(p)||`${persona(p).name} sedang tidak tersedia.`,"warning");return false;}
    store()?.setPersona?.(p);
    if(!window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id){store()?.appendMessage?.("system","Login diperlukan untuk menggunakan Companion.",{},p);renderMessages(p);return false;}

    const boundary=clean?(window.ACMSCompanionIslamicCanonical?.assessInput?.(clean,p)||{action:"allow"}):{action:"allow"};
    if(boundary.action==="block"||boundary.action==="redirect_clinical"){
      if(p==="fifi")fifiEngine()?.cancelPendingProtectedFlow?.();
      const reply=window.ACMSCompanionIslamicCanonical?.boundaryReply?.(p,boundary)||"Topik ini tidak dilanjutkan di Companion ini.";
      store()?.appendMessage?.("assistant",reply,{engine:"comp-guard-001",boundary_action:boundary.action,boundary_reason:boundary.reason||null,raw_user_text_stored:false},p);
      renderMessages(p);setStatus(p,boundary.action==="block"?`${persona(p).name} • Batas percakapan`:`${persona(p).name} • Arahkan ke Dokter Ami`,boundary.action==="block"?"warning":"ready");return true;
    }

    const readerContext=window.ArborDocumentReader?.getDiscussionContext?.()||null;
    if(readerContext&&!consent()?.getState?.()?.allowed){window.dispatchEvent(new CustomEvent('acms:request-companion-consent',{detail:{persona:p,source:'reader_discussion'}}));setStatus(p,'Persetujuan layanan AI diperlukan untuk membahas bagian buku.','warning');return false;}
    const mediaContext=window.ACMSCompanionEphemeralMedia?.peekContext?.(p)||null;
    const earlyConsentState=consent()?.getState?.()||{allowed:false};if(mediaContext&&!earlyConsentState.allowed){window.dispatchEvent(new CustomEvent("acms:request-companion-consent",{detail:{persona:p,source:"temporary_media_chat"}}));setStatus(p,"Media sudah siap sementara. Berikan persetujuan AI eksternal agar Companion dapat menggunakannya.","warning");return false;}
    const preparedFifi=p==="fifi"&&!attachmentOnly?(fifiEngine()?.preparePersonalTurn?.(modelText)||null):null;
    const initialArbitration=p==="fifi"?(fifiEngine()?.assessArbitration?.(modelText,{prepared:preparedFifi})||null):null;
    const preparedPlan=p==="fifi"?(initialArbitration?.plan||language()?.plan?.(modelText)||null):null;
    const preparedMeta=p==="fifi"?{language_plan:preparedPlan?{mode:preparedPlan.mode,domain:preparedPlan.domain,legacy_intent:preparedPlan.legacyIntent}:null,...(preparedFifi?.userMeta||{})}:{};
    const attachmentMeta=attachment?{attachment:Object.freeze({media_id:attachment.media_id,kind:attachment.kind,display_name:attachment.display_name,expires_at:attachment.expires_at,temporary:true})}:{};const userMessage=store()?.appendMessage?.("user",visibleText,{...preparedMeta,...attachmentMeta},p);renderMessages(p);setBusy(p,true,`${persona(p).name} sedang memahami permintaan…`);
    try{
      const appearanceResult=clean?window.ACMSCompanionAppearance?.handleChatCommand?.(clean,{persona:p}):null;
      if(appearanceResult?.handled){
        store()?.appendMessage?.("assistant",appearanceResult.reply,{engine:"companion-appearance",appearance_mode:appearanceResult.mode||null},p);
        renderMessages(p);setStatus(p,`${persona(p).name} • Tampilan Companion`,`ready`);return true;
      }
      const protectedReply=clean?protectedIdentityReply(clean,p):null;
      if(protectedReply){store()?.appendMessage?.("assistant",protectedReply,{engine:"protected-identity-layer"},p);renderMessages(p);setStatus(p,`${persona(p).name} • Protected Identity`,`ready`);return true;}
      const pendingResult=clean?await actions()?.continuePendingAction?.(p,clean):null;
      if(pendingResult?.handled){
        store()?.appendMessage?.("assistant",protectAssistantText(pendingResult.reply|| (pendingResult.ok?"Berhasil.":"Aksi tidak dijalankan.")),{engine:"acms-action-gate",action_result:Boolean(pendingResult.ok)},p);
        renderMessages(p);setStatus(p,pendingResult.ok?"Aksi ACMS selesai":"Menunggu perintah berikutnya",pendingResult.ok?"ready":"warning");return Boolean(pendingResult.ok);
      }

      let arbitration=mediaContext||readerContext?Object.freeze({...(initialArbitration||{}),lane:"PROVIDER_PREFERRED",reason:readerContext?"reader_discussion":"temporary_media_attached"}):initialArbitration;
      let fifiEcho;
      if(p==="fifi"&&!mediaContext&&!readerContext){
        if(arbitration?.lane!=="LOCAL_AUTHORITATIVE"){
          fifiEcho=await window.ACMSCompanionMemoryRetriever?.retrieve?.("fifi",modelText,{plan:preparedPlan}).catch(()=>({mode:"none"}))||{mode:"none"};
          arbitration=fifiEngine()?.assessArbitration?.(clean,{plan:preparedPlan,memory:fifiEcho,prepared:preparedFifi})||arbitration;
        }
        if(arbitration?.lane==="LOCAL_AUTHORITATIVE"){
          if(preparedFifi?.handled&&preparedFifi.answer){
            store()?.appendMessage?.("assistant",protectAssistantText(applyIslamicReminder(preparedFifi.answer,clean,p)),{engine:"acms-local-authoritative",arbitration_lane:arbitration.lane,arbitration_reason:arbitration.reason,...(preparedFifi.assistantMeta||{})},p);
            renderMessages(p);setStatus(p,"Fifi • Lokal canonical","ready");return true;
          }
          const localOptions={userMessage,plan:preparedPlan,assessment:arbitration};if(fifiEcho!==undefined)localOptions.memory=fifiEcho;
          const local=await fifiEngine()?.authoritativeAnswer?.(modelText,localOptions);
          if(local?.handled&&local.reply){
            const personalMeta=fifiEngine()?.takeAssistantPersonalMeta?.()||null;
            store()?.appendMessage?.("assistant",protectAssistantText(applyIslamicReminder(local.reply,modelText,p)),{engine:local.engine||"acms-local-authoritative",language_plan:local.plan||null,error_code:local.error_code||null,arbitration_lane:arbitration.lane,arbitration_reason:arbitration.reason,...(personalMeta||{})},p);
            renderMessages(p);setStatus(p,"Fifi • Lokal canonical","ready");return true;
          }
          arbitration=Object.freeze({...arbitration,lane:"PROVIDER_PREFERRED",reason:"authoritative_no_reply"});
          if(fifiEcho===undefined)fifiEcho=await window.ACMSCompanionMemoryRetriever?.retrieve?.("fifi",modelText,{plan:preparedPlan}).catch(()=>({mode:"none"}))||{mode:"none"};
        }
      }

      const state=consent()?.getState?.()||{allowed:false};
      if(state.allowed&&providerState.state!=="ready")await refreshProviderStatus();
      const providerEligible=state.allowed&&providerState.state==="ready";
      // 013D: Fafa keeps a minimal deterministic native self-identity even when the
      // external reasoning provider is unavailable. This does not create a second
      // general-conversation engine and does not bypass consent for arbitrary chat.
      if(!providerEligible&&p==="fafa"&&!mediaContext&&personas()?.isNativeIdentityQuestion?.(modelText,"fafa")){
        const nativeIdentity=personas()?.answerCore?.(modelText,"fafa")||null;
        if(nativeIdentity){store()?.appendMessage?.("assistant",protectAssistantText(String(nativeIdentity)),{engine:"acms-native-persona-013d",persona_core:"identity"},p);renderMessages(p);setStatus(p,"Fafa • Identitas native","ready");return true;}
      }
      if(mediaContext&&!state.allowed){window.dispatchEvent(new CustomEvent("acms:request-companion-consent",{detail:{persona:p,source:"temporary_media_chat"}}));setStatus(p,"Media sudah siap sementara. Berikan persetujuan AI eksternal agar Companion dapat menggunakannya.","warning");return false;}

      // Provider-preferred turns use the server-authoritative provider router when consent and runtime are ready.
      // Local-authoritative Fifi turns have already returned above without touching external providers.
      if(providerEligible){
        const prePlan=p==="fifi"?(preparedPlan||language()?.plan?.(modelText)||null):null;
        const echo=p==="fifi"?(fifiEcho||{mode:"none"}):(await window.ACMSCompanionMemoryRetriever?.retrieve?.(p,modelText,{plan:prePlan}).catch(()=>({mode:"none"}))||{mode:"none"});
        const baseMemoryContext=mergeMemoryContext(echo,p,modelText);
        const memoryContext=mediaContext?Object.freeze({...baseMemoryContext,ephemeral_media_context:mediaContext}):baseMemoryContext;
        const intent=window.ACMSCompanionContext?.classifyIntent?.(modelText)||"general";
        const runtimeBridge=window.ACMS_APP_BRIDGE,providerCompoundPlan=compoundPlanner()?.plan?.(modelText,{snapshot:runtimeBridge?.getCompanionFinanceSnapshot?.()||runtimeBridge?.getSnapshot?.()||{},account_id:runtimeBridge?.getCurrentUser?.()?.id||"",today:runtimeBridge?.getNetworkDateISO?.()||"",now_ms:Date.now()});
        try{
          let response=await provider()?.sendTurn?.({persona_id:p,message:modelText,history:store()?.getProviderHistory?.(p)||[],intent_hint:intent,memory_context:memoryContext});
          store()?.setProviderHistory?.(response.history,p);response=await runToolLoop(response,p,memoryContext,{turn_id:userMessage?.id||`${Date.now()}`,source_text:modelText,compound_expected:Boolean(providerCompoundPlan?.is_compound)});
          const answer=protectAssistantText(applyIslamicReminder(String(response.output_text||"").trim(),modelText,p));
          const runtime=response.provider_runtime||null;
          const providerId=String(runtime?.final_provider||"provider");
          const labels={gemini:"Gemini",mistral:"Mistral",cloudflare_workers_ai:"Workers AI",local_deterministic:"Lokal"};
          const activeLabel=labels[providerId]||providerId;
          const providerMeta={engine:"provider-router-001d",persona:p,provider_id:providerId,provider_fallback_used:Boolean(runtime?.fallback_used),provider_attempts:Array.isArray(runtime?.attempts)?runtime.attempts.map((x)=>({provider_id:x.provider_id,ok:x.ok,error_code:x.error_code||null,latency_ms:x.latency_ms??null})):[]};
          if(p==="fifi"){providerMeta.arbitration_lane=arbitration?.lane||"PROVIDER_PREFERRED";providerMeta.arbitration_reason=arbitration?.reason||"open_reasoning";}
          store()?.appendMessage?.("assistant",answer||"Permintaan selesai, tetapi provider tidak mengembalikan teks jawaban.",providerMeta,p);
          renderMessages(p);setStatus(p,`${persona(p).name} • ${activeLabel}${runtime?.fallback_used?" (fallback)":""}${response.function_calls?.length?" • ACMS tools aktif":""}`,"ready");return true;
        }catch(providerError){
          if(p==="fafa"||readerContext)throw providerError;
          setStatus(p,"Provider eksternal gagal • Fifi beralih ke ACMS Generic lokal","warning");
        }
      }

      if(readerContext)throw Error('Layanan AI belum tersedia untuk membahas bagian buku. PDF tetap dapat dibaca.');
      // Local Fifi remains the resilient terminal fallback when external providers are off/unavailable.
      if(p==="fifi"){
        const prepared=preparedFifi;
        const prePlan=preparedPlan||(!prepared?language()?.plan?.(modelText)||null:null);
        if(prepared?.handled&&prepared.answer){store()?.appendMessage?.("assistant",protectAssistantText(prepared.answer),{engine:"acms-generic-local",...(prepared.assistantMeta||{})},p);renderMessages(p);setStatus(p,"Fifi ACMS Generic siap","ready");return true;}
        const fallbackOptions={userMessage,plan:prePlan};if(fifiEcho!==undefined)fallbackOptions.memory=fifiEcho;
        const local=await fifiEngine()?.answer?.(modelText,fallbackOptions);
        if(local?.handled&&local.reply){const personalMeta=fifiEngine()?.takeAssistantPersonalMeta?.()||null;store()?.appendMessage?.("assistant",protectAssistantText(applyIslamicReminder(local.reply,modelText,p)),{engine:"acms-generic-local",language_plan:local.plan||null,error_code:local.error_code||null,arbitration_lane:arbitration?.lane||"PROVIDER_PREFERRED",arbitration_reason:arbitration?.reason||"provider_fallback",...(personalMeta||{})},p);renderMessages(p);setStatus(p,"Fifi ACMS Generic siap","ready");return true;}
        const echo=fifiEcho||(await window.ACMSCompanionMemoryRetriever?.retrieve?.(p,modelText,{plan:prePlan}).catch(()=>({mode:"none"}))||{mode:"none"});
        if(echo.mode==="exact_echo"&&echo.reply){store()?.appendMessage?.("assistant",protectAssistantText(echo.reply),{echo:"canonical",score:echo.score,provenance:echo.provenance},p);renderMessages(p);setStatus(p,"Fifi lokal • Canonical Echo","ready");return true;}
        const fallback="Fifi lokal belum punya jawaban yang cukup pasti. Aktifkan layanan AI eksternal bila kamu ingin reasoning dan kontrol situs web yang lebih luas.";
        store()?.appendMessage?.("assistant",fallback,{engine:"acms-generic-local-fallback"},p);renderMessages(p);setStatus(p,"Fifi ACMS Generic siap","ready");return true;
      }

      syncConsentUI(p);return false;
    }catch(error){store()?.appendMessage?.("system",safeErrorMessage(error),{},p);renderMessages(p);setStatus(p,safeErrorMessage(error),"error");return false;}
    finally{setBusy(p,false);syncConsentUI(p);}
  }

  async function resetSession(p,{announce=true}={}){
    const id=pid(p);
    if(id==="fifi"){await store()?.beginNewConversation?.({persona:"fifi"});fifiEngine()?.reset?.();await ensureIntro("fifi");renderMessages("fifi");await refreshConversationMemorySettings();if(announce)setStatus("fifi","Percakapan baru dimulai. Riwayat lama tetap tersimpan di memori percakapan sampai Anda menghapusnya.","ready");return;}
    store()?.clearSession?.({persona:"fafa"});await ensureIntro("fafa");renderMessages("fafa");if(announce)setStatus("fafa","Riwayat sesi Fafa dibersihkan. Fafa tetap session-only pada tahap ini.","ready");
  }

  async function onOpen(personaId){
    const p=pid(personaId);store()?.setPersona?.(p);syncConsentUI(p);await refreshProviderStatus();
    if(p==="fifi"){await hydrateFifiConversation(sessionEpoch);await refreshConversationMemorySettings();}
    else {await ensureIntro("fafa");renderMessages("fafa");}
  }

  function bindPersona(p){
    const nodes=ui(p);
    nodes.allow?.addEventListener("click",()=>{try{consent()?.grant?.();if(p==="fifi")fifiConsentPromptOpen=false;syncAllConsent();void ensureIntro(p);void refreshProviderStatus();}catch(_){setStatus(p,"Persetujuan layanan AI eksternal gagal disimpan pada perangkat ini.","error");}});
    nodes.decline?.addEventListener("click",()=>{consent()?.revoke?.();if(p==="fifi")fifiConsentPromptOpen=false;syncAllConsent();setStatus(p,p==="fifi"?"Fifi tetap aktif secara lokal. Layanan AI eksternal tidak diaktifkan.":"Layanan AI eksternal tidak diaktifkan. Companion tidak mengirim data ke provider eksternal.",p==="fifi"?"ready":"warning");});
    nodes.revoke?.addEventListener("click",()=>{
      const state=consent()?.getState?.()||{allowed:false};
      if(p==="fifi"&&!state.allowed){fifiConsentPromptOpen=true;syncConsentUI("fifi");return;}
      consent()?.revoke?.();if(p==="fifi")fifiConsentPromptOpen=false;void resetSession(p,{announce:false});syncAllConsent();
    });
    nodes.clear?.addEventListener("click",()=>void resetSession(p));
    nodes.form?.addEventListener("submit",(event)=>{event.preventDefault();const value=nodes.input?.value||"";if(nodes.input)nodes.input.value="";void sendMessage(value,p);});
  }

  function bind(){
    bindPersona("fifi");bindPersona("fafa");
    for(const p of ["fifi","fafa"]){
      const P=p==="fafa"?"Fafa":"Fifi";
      $(`companion${P}GuideButton`)?.addEventListener("click",()=>{const panel=$(`companion${P}GuidePanel`);setGuideOpen(p,Boolean(panel?.hidden));});
      $(`companion${P}GuideClose`)?.addEventListener("click",()=>setGuideOpen(p,false,{focusButton:true}));
      $(`companion${P}GuidePanel`)?.addEventListener("click",(event)=>{const attr=p==="fafa"?"data-fafa-guide-example":"data-fifi-guide-example";const target=event.target?.closest?.(`[${attr}]`);if(target){event.preventDefault();void sendGuideExample(p,target.getAttribute(attr));}});
    }
    document.addEventListener("keydown",(event)=>{if(event.key!=="Escape")return;for(const p of ["fifi","fafa"]){const P=p==="fafa"?"Fafa":"Fifi";if(!$(`companion${P}GuidePanel`)?.hidden)setGuideOpen(p,false,{focusButton:true});}});
    $("companionConversationNewButton")?.addEventListener("click",()=>void resetSession("fifi"));
    $("companionConversationMemoryToggle")?.addEventListener("click",()=>void toggleConversationMemory());
    $("companionConversationMemoryDeleteButton")?.addEventListener("click",()=>void deleteConversationMemory());
    $("companionConversationExportButton")?.addEventListener("click",()=>void exportConversationTxt());
    $("companionConversationImportMergeButton")?.addEventListener("click",()=>chooseConversationImport("merge"));
    $("companionConversationImportReplaceButton")?.addEventListener("click",()=>chooseConversationImport("replace"));
    $("companionConversationImportFile")?.addEventListener("change",(event)=>{const file=event.currentTarget?.files?.[0]||null;void importConversationTxtFile(file);});
    $("openCompanionSettingsApp")?.addEventListener("click",()=>void refreshConversationMemorySettings());
    window.addEventListener("acms:companion-consent-change",syncAllConsent);
    window.addEventListener("acms:request-companion-consent",(event)=>{const raw=String(event?.detail?.persona||"");if(!["fifi","fafa"].includes(raw))return;const requested=raw;if(requested==="fifi")fifiConsentPromptOpen=true;syncConsentUI(requested);const card=$(requested==="fifi"?"companionFifiConsentCard":"companionFafaConsentCard");card?.removeAttribute?.("hidden");card?.scrollIntoView?.({block:"nearest",behavior:"smooth"});});
    window.addEventListener("acms:session-change",()=>{setGuideOpen("fifi",false);setGuideOpen("fafa",false);const epoch=++sessionEpoch;store()?.resetRuntime?.({all:true});renderMessages("fifi");renderMessages("fafa");fifiEngine()?.reset?.();void hydrateFifiConversation(epoch);void refreshConversationMemorySettings();void refreshProviderStatus();});
    window.addEventListener("acms:companion-memory-change",()=>{if(!(store()?.getMessages?.("fifi")||[]).length)void ensureIntro("fifi");store()?.clearSession?.({persona:"fafa"});void ensureIntro("fafa");});
    window.addEventListener("acms:conversation-memory-change",()=>void refreshConversationMemorySettings());
    syncAllConsent();void refreshProviderStatus();void hydrateFifiConversation(sessionEpoch);void refreshConversationMemorySettings();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();

  window.ACMSCompanionChat=Object.freeze({version:VERSION,onOpen,sendMessage,resetSession,getState:()=>Object.freeze({persona:store()?.getPersona?.()||"fifi",busy:{...busy},consent:consent()?.getState?.()||null,message_count:store()?.getSessionCounts?.()||{fifi:0,fafa:0},provider:providerState,fifi_engine:fifiEngine()?.getState?.()||null})});
})();
