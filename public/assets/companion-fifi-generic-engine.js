(() => {
  "use strict";

  const VERSION = "r7-fifi-hybrid-confidence-arbitration-comp-multi-001-mem-fifi-001-corr-cal-001-r1-comp-music-001-arch-cleanup-001-comp-persona-013d";
  function actions(){ return window.ACMSCompanionActions; }
  function bridge(){ return window.ACMS_APP_BRIDGE; }
  function language(){ return window.ACMSCompanionLanguage; }
  function pageContext(){ return window.ACMSCompanionPageContext; }
  function generalConversation(){ return window.ACMSCompanionGeneralConversation; }
  function personas(){ return window.ACMSCompanionPersonas; }
  function memoryRetriever(){ return window.ACMSCompanionMemoryRetriever; }
  function store(){ return window.ACMSCompanionChatStore; }
  function safetyRouter(){ return window.ACMSCompanionSafetyRouter; }
  function transactionWrite(){ return window.ACMSCompanionTransactionWrite; }
  function coreFinancialWrite(){ return window.ACMSCompanionCoreFinancialWrite; }
  function calendarWrite(){ return window.ACMSCompanionCalendarWrite; }
  function universalCapabilities(){ return window.ACMSCompanionUniversalCapabilities; }
  function highRiskActions(){ return window.ACMSCompanionHighRiskActions; }
  function conversationContext(){ return window.ACMSCompanionContext; }
  function compoundPlanner(){ return window.ACMSCompanionCompoundPlanner; }

  function normalize(text){
    return language()?.normalize?.(text) || String(text||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}\s.-]/gu," ").replace(/\s+/g," ").trim();
  }

  const ARBITRATION_LANES=Object.freeze({LOCAL_AUTHORITATIVE:"LOCAL_AUTHORITATIVE",PROVIDER_PREFERRED:"PROVIDER_PREFERRED"});
  function arbitrationDecision(lane,reason,confidence,plan,routedText){
    return Object.freeze({lane,reason,confidence,plan:plan||null,routed_text:String(routedText||"")});
  }
  function safeBoolean(test){try{return Boolean(test());}catch(_){return false;}}
  function safeValue(test,fallback=null){try{return test()??fallback;}catch(_){return fallback;}}
  function hasPurePendingAction(text,route=null){
    // isPendingFollowUp is a read-only predicate. A confirm token probes whether a
    // module owns this exact session-local follow-up without invoking hasPending(), whose
    // stale cleanup can mutate state in some capability modules.
    return [transactionWrite(),coreFinancialWrite(),calendarWrite(),highRiskActions(),universalCapabilities()]
      .some((owner)=>{
        if(owner===calendarWrite()&&calendarPendingConflicts(text,route))return false;
        return safeBoolean(()=>owner?.isPendingFollowUp?.(text));
      });
  }
  function calendarPendingConflicts(text,route){
    const writer=calendarWrite();if(!safeBoolean(()=>writer?.hasPending?.()))return false;
    if(safeBoolean(()=>writer?.shouldHandle?.(text,route)))return true;
    if(isTransactionHistoryRead(text)
      || safeBoolean(()=>transactionWrite()?.shouldHandle?.(text,route))
      || safeBoolean(()=>coreFinancialWrite()?.shouldHandle?.(text,route))
      || safeBoolean(()=>highRiskActions()?.shouldHandle?.(text,route))
      || safeBoolean(()=>universalCapabilities()?.shouldHandle?.(text,route)))return true;
    const domain=String(route?.domain||"GENERAL").toUpperCase(),mode=String(route?.mode||"CONVERSATIONAL").toUpperCase();
    return !["GENERAL","CALENDAR","REMINDER"].includes(domain)&&mode!=="CONVERSATIONAL";
  }
  function isNativeIdentityQuestion(text){
    return safeBoolean(()=>personas()?.isNativeIdentityQuestion?.(text,"fifi"));
  }
  function isPersonaCoreBoundary(text){
    const n=normalize(text);
    return /\b(agama(?:mu| fifi)|keyakinan(?:mu| fifi)|kamu muslim|fifi muslim|percaya tuhan|percaya allah|nilai agama|religius|tujuan hidup(?:mu| fifi)|arah hidup(?:mu| fifi)|mau jadi apa|masa depan(?:mu| fifi)|apa yang kamu kejar|hidup buat apa|prinsip(?:mu| fifi)|pegangan hidup(?:mu| fifi)|nilai hidup(?:mu| fifi)|apa yang kamu pegang|standar hubungan(?:mu| fifi)|harga diri(?:mu| fifi)|self[ -]?esteem(?:mu| fifi)|nilai diri(?:mu| fifi))\b/.test(n);
  }
  function isBasicGreeting(text){
    const n=normalize(text).replace(/[.!?]+$/g,"").trim();
    return /^(?:hai+|halo+|hello+|hallo+)(?:\s+fifi+)?$/.test(n)
      || /^(?:hai+\s+|halo+\s+)?fifi+\s+(?:apa kabar|gimana kabarnya|gimana kabar|sehat|sehat ga|sehat gak)$/.test(n)
      || /^(?:apa kabar|gimana kabarnya|gimana kabar)\s+fifi+$/.test(n);
  }
  function isRecentRecallRequest(text){return /\b(tadi (?:aku|saya) bilang|apa saja yang tadi (?:aku|saya) suruh|tadi|barusan|yang tadi|berapa tadi|lanjut yang tadi|lanjutin yang tadi)\b/.test(normalize(text));}
  function isLongitudinalRecallRequest(text){return /\b(ingat\s+(?:nggak|ngga|gak|ga|ndak)|masih ingat|(?:aku|saya) pernah (?:bilang|cerita)|tadi (?:aku|saya) bilang|hari ini (?:aku|saya) (?:perintah|minta)(?:\s+kamu)?\s+apa saja|apa saja yang tadi (?:aku|saya) suruh|dulu (?:aku|saya) cerita|kemarin kita bahas|sebelumnya kita bahas|lanjut (?:yang tadi|yang kemarin|pembahasan sebelumnya)|waktu itu|yang pernah (?:aku|saya) ceritakan)\b/.test(normalize(text));}
  function isTransactionHistoryRead(text){
    if(typeof language()?.isTransactionHistoryRead==="function")return safeBoolean(()=>language().isTransactionHistoryRead(text));
    const n=normalize(text),transactionObject=/\b(transaksi|pengeluaran|pemasukan)\b/.test(n);
    const historyCue=/\b(riwayat|daftar|sebutkan|terakhir|apa saja)\b/.test(n)||/\byang\s+(?:sudah\s+|telah\s+|tadi\s+)?(?:kamu|aku|saya)\s+(?:catat|catet|rekam)\b/.test(n);
    const retrospective=/\b(?:tadi\s+)?(?:aku|saya)\s+(?:sudah\s+|telah\s+|pernah\s+|tadi\s+)?(?:catat|catet|rekam)\b.*\bapa\b/.test(n)||/\bapa(?:\s+saja)?\s+yang\s+(?:sudah\s+|telah\s+|tadi\s+)?(?:kamu|aku|saya)\s+(?:catat|catet|rekam)\b/.test(n);
    return retrospective||(transactionObject&&historyCue);
  }
  function musicCommand(text){
    const n=normalize(text);
    const subject=/\b(musik|music|lagu|audio latar|background music)\b/.test(n);
    if(!subject)return null;
    if(/\b(matikan|matiin|nonaktifkan|nonaktif|off|stop|berhenti(?:kan)?|jeda)\b/.test(n))return Object.freeze({kind:"set",enabled:false});
    if(/\b(nyalakan|nyalain|hidupkan|aktifkan|aktif|on|putar|mainkan|play|lanjutkan)\b/.test(n))return Object.freeze({kind:"set",enabled:true});
    if(/\b(status|aktif|nyala|hidup|mati|off|on|sedang|lagi)\b/.test(n))return Object.freeze({kind:"read"});
    return null;
  }

  async function answerMusicCommand(text){
    const command=musicCommand(text);if(!command)return null;
    if(command.kind==="read"){
      const state=await tool("music.get_state",{});
      return state.enabled
        ? `Musik aktif${state.currentTrack?` • ${state.currentTrack}`:""}${state.playing?" dan sedang diputar":state.waitingForGesture?"; browser menunggu interaksi sebelum audio mulai":""}.`
        : "Musik sedang nonaktif.";
    }
    const state=await tool("music.set_enabled",{enabled:Boolean(command.enabled)});
    if(!command.enabled)return "Musiknya udah dimatikan yaa 🎧✨";
    if(state.playing)return `Udah nyala nih 🎶${state.currentTrack?` ${state.currentTrack}`:""}`;
    if(state.waitingForGesture)return "Musiknya udah aktif 🎶 Browser menunggu satu sentuhan/interaksi sebelum audio mulai yaa.";
    return "Musiknya udah aku nyalain yaa 🎶✨";
  }

  function isDirectCurrentDataQuestion(text,route){
    const n=normalize(text),mode=String(route?.mode||"").toUpperCase();
    if(isLongitudinalRecallRequest(text)&&!/\b(sekarang|saat ini|terkini|hari ini|current|terbaru)\b/.test(n))return false;
    if(["ANALYZE","COMPARE","EXPLAIN","HOW_TO","TROUBLESHOOT"].includes(mode))return false;
    if(/\b(kenapa|mengapa|jelaskan|analisis|analisa|menurutmu|menurut kamu|sebaiknya|saran|strategi|rekomendasi)\b/.test(n))return false;
    const financeObject=/\b(saldo|treasury|transaksi|pengeluaran|pemasukan|cash flow|equity|utang|piutang|investasi|rekonsiliasi|rekening|akun|budget|potential income|potensi pemasukan|defisit pendanaan|perencanaan treasury|carry[- ]?forward)\b/.test(n)
      || /\bberapa\s+uang\b|\buang\s+(?:saya|aku)\b.*\b(?:berapa|tersisa|sekarang)\b/.test(n);
    const currentDataCue=/\b(berapa|saldo|total|jumlah|daftar|list|tampilkan|lihat|cek|transaksi terakhir|hari ini|bulan ini|periode ini|sekarang)\b/.test(n);
    return financeObject&&currentDataCue;
  }
  function assessArbitration(text,{plan=null,memory=null,prepared=null}={}){
    const clean=String(text||"").trim();
    const vocative=structuredVocativeTurn(clean);
    const routedText=vocative.structured?vocative.text:clean;
    const route=plan||vocative.plan||language()?.plan?.(routedText)||null;
    const local=(reason,confidence=0.99)=>arbitrationDecision(ARBITRATION_LANES.LOCAL_AUTHORITATIVE,reason,confidence,route,routedText);
    const providerPreferred=(reason="open_reasoning")=>arbitrationDecision(ARBITRATION_LANES.PROVIDER_PREFERRED,reason,0.8,route,routedText);
    if(!clean)return providerPreferred("empty");
    if(/\bfidaa?\b/i.test(clean))return local("protected_identity",1);
    if(safeBoolean(()=>safetyRouter()?.shouldHandle?.(routedText)))return local("safety",1);
    if(hasPurePendingAction(routedText,route)||pendingFinanceBalance)return local("pending_local_action",1);
    if(isLongitudinalRecallRequest(routedText)){
      if(memory?.layer==="historical_conversation"&&memory.mode==="exact_echo"&&memory.reply)return local("exact_historical_memory",Number(memory.score||0.95));
      if(memory?.layer==="historical_conversation"&&memory.mode==="contextual_echo")return providerPreferred("historical_memory_reasoning");
      return providerPreferred("historical_memory_retrieval");
    }
    if(prepared?.handled)return local("prepared_personal_flow",1);
    if(isTransactionHistoryRead(routedText))return local("canonical_transaction_history",1);
    if(isRecentRecallRequest(routedText))return local("fifi_session_recall",0.99);
    // 013D: identity questions are provider-preferred when a provider is available so current
    // conversation/scenario history can shape the answer. The local fallback still owns
    // answerCore() when providers are unavailable.
    if(isNativeIdentityQuestion(routedText))return providerPreferred("native_persona_identity");
    if(isPersonaCoreBoundary(routedText))return local("persona_core",0.99);
    if(route?.mode==="NAVIGATE")return local("navigation",1);
    if(musicCommand(routedText))return local("music_control",1);
    if(route?.mode!=="HOW_TO"&&safeBoolean(()=>highRiskActions()?.shouldHandle?.(routedText,route)))return local("high_risk_action",1);
    if(route?.mode!=="HOW_TO"&&safeBoolean(()=>universalCapabilities()?.shouldHandle?.(routedText,route)))return local("universal_action",1);
    // History reads have already returned above; retain the frozen WP01/COMP-MULTI writer seam verbatim.
    if(route?.mode!=="HOW_TO"&&safeBoolean(()=>transactionWrite()?.shouldHandle?.(routedText,route)))return local("transaction_write",1);
    if(route?.mode!=="HOW_TO"&&safeBoolean(()=>coreFinancialWrite()?.shouldHandle?.(routedText,route)))return local("finance_write",1);
    if(route?.mode!=="HOW_TO"&&safeBoolean(()=>calendarWrite()?.shouldHandle?.(routedText,route)))return local("calendar_write",1);
    if(route?.mode==="MUTATE")return local("mutation_guard",1);
    if(safeBoolean(()=>universalCapabilities()?.capabilityQuestion?.(routedText)))return local("capability_contract",0.99);
    if(isBasicGreeting(routedText))return local("basic_greeting",0.98);
    if(safeBoolean(()=>pageContext()?.shouldHandle?.(routedText,route)))return local("page_runtime_read",0.99);
    if(transactionTypeRequest(routedText)&&["READ","CONVERSATIONAL"].includes(route?.mode||"READ"))return local("canonical_transaction_semantics",0.99);
    const plannedFinance=safeValue(()=>window.ACMSCompanionFinanceQuery?.plan?.(routedText,route));
    const financeIntent=String(route?.legacyIntent||"").startsWith("finance_");
    if((plannedFinance||financeIntent)&&isDirectCurrentDataQuestion(routedText,route))return local("canonical_finance_read",1);
    const temporalRead=safeBoolean(()=>calendarWrite()?.resolveTemporalQuery?.(routedText));
    if((temporalRead&&/\b(reminder|pengingat|alarm|agenda|jadwal|kalender|kegiatan|ada apa)\b/.test(normalize(routedText)))
      || (["calendar","reminder","pomodoro","runtime_status","navigation"].includes(route?.legacyIntent)&&route?.mode==="READ"))return local("canonical_runtime_read",0.99);
    if(memory?.mode==="exact_echo"&&memory.reply&&(!route||route.domain==="GENERAL"||route.mode==="CONVERSATIONAL"))return local("exact_canonical_memory",Number(memory.score||0.95));
    return providerPreferred(memory?.mode==="contextual_echo"?"contextual_memory_reasoning":"open_reasoning");
  }

  function money(value){
    try{return bridge()?.formatMoney?.(Number(value)||0) || new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value)||0);}catch(_){return `Rp${Number(value||0).toLocaleString("id-ID")}`;}
  }

  function localDate(offset=0){
    const base=String(bridge()?.getNetworkDateISO?.()||"");
    const safe=/^\d{4}-\d{2}-\d{2}$/.test(base)?base:new Date().toISOString().slice(0,10);
    const d=new Date(`${safe}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+offset); return d.toISOString().slice(0,10);
  }

  function inferDate(text){
    const parsed=calendarWrite()?.parseDate?.(text);if(parsed?.date)return parsed.date;
    const n=normalize(text);
    if(/\b(besok|tomorrow)\b/.test(n))return localDate(1);
    if(/\b(kemarin|yesterday)\b/.test(n))return localDate(-1);
    if(/\b(hari ini|today|sekarang)\b/.test(n))return localDate(0);
    const m=n.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/); return m?m[0]:"";
  }

  function writeIntent(text){
    const n=normalize(text);
    return /\b(catat|catet|tambah|tambahkan|buat|bikin|simpan|masukkan|masukin|rekam)\b/.test(n) && /\b(transaksi|pengeluaran|pemasukan|transfer|utang|piutang|dividen|belanja|makan|bayar|gaji|saldo)\b/.test(n);
  }

  async function tool(name,args={}){
    const call={ call_id:`local-${Date.now()}-${Math.random().toString(16).slice(2)}`, tool:name, args };
    const result=await actions()?.executeTool?.(call);
    if(!result?.ok){
      const error=new Error(result?.error?.message||"Tool ACMS tidak dapat dijalankan.");
      error.code=result?.error?.code||"UNAVAILABLE"; throw error;
    }
    return result.data;
  }

  const personalFlow={triage:null,teach:null,clarification:null};
  let pendingFinanceBalance=null;
  let pendingAssistantPersonalMeta=null;
  let currentTurnUserMessage=null;

  function resetPersonalFlow(){personalFlow.triage=null;personalFlow.teach=null;personalFlow.clarification=null;pendingFinanceBalance=null;pendingAssistantPersonalMeta=null;currentTurnUserMessage=null;}
  function cancelPendingProtectedFlow(){personalFlow.triage=null;personalFlow.teach=null;personalFlow.clarification=null;pendingAssistantPersonalMeta=null;currentTurnUserMessage=null;return true;}
  function triageChoice(text){
    const n=normalize(text);
    if(/^(membaca|baca|mencari|cari|read)(?:\s|$)/.test(n))return"read";
    if(/^(menulis|tulis|catat|mencatat|ubah|mengubah|write)(?:\s|$)/.test(n))return"write";
    if(/^(percakapan sehari hari|percakapan sehari-hari|ngobrol|obrol|obrolan|casual|ngobrol biasa)(?:\s|$)/.test(n))return"casual";
    return null;
  }
  function extractTaughtReply(text){
    const raw=String(text||"").trim();if(!raw)return"";
    const quotes=[...raw.matchAll(/["“”]([^"“”]{1,2000})["“”]/g)];if(quotes.length)return String(quotes.at(-1)?.[1]||"").trim();
    const marker=raw.match(/\b(?:jawab|balas|bilang)\s*(?:aja|saja)?\s*(?:[:\-]\s*)?(.+)$/i);if(marker?.[1])return String(marker[1]).trim();
    return raw;
  }
  function preparePersonalTurn(text){
    const n=normalize(text);
    if(isLongitudinalRecallRequest(text)||isRecentRecallRequest(text))return null;
    const persistence=store()?.getPersistenceStatus?.("fifi")||{};
    if(personalFlow.teach){
      const pending=personalFlow.teach,taughtReply=extractTaughtReply(text);
      if(!taughtReply)return Object.freeze({handled:true,answer:"Fifi belum nangkep jawaban yang mau diajarin. Tulis jawaban yang seharusnya Fifi kasih yaa.",userMeta:{personal_memory_control:"teach-empty"},assistantMeta:{personal_memory_control:"teach-empty"}});
      personalFlow.teach=null;personalFlow.triage=null;personalFlow.clarification=null;
      if(!persistence.persistent)return Object.freeze({handled:true,answer:"Okii, Fifi nangkep maksud jawabanmu. Tapi Memori Percakapan sedang nonaktif, jadi pengajaran ini belum disimpan untuk percakapan berikutnya.",userMeta:{personal_memory_control:"teach-memory-off"},assistantMeta:{personal_memory_control:"teach-memory-off"}});
      if(window.ACMSCompanionIslamicCanonical?.isBlockedTeachingContent?.(pending.prompt,taughtReply,"fifi")){
        return Object.freeze({handled:true,answer:window.ACMSCompanionIslamicCanonical?.teachingBlockedReply?.("fifi")||"Pengajaran ini tidak disimpan.",userMeta:{personal_memory_control:"teach-rejected-protected-boundary"},assistantMeta:{personal_memory_control:"teach-rejected-protected-boundary"}});
      }
      const taught={schema:"ACMS_FIFI_USER_TAUGHT_V1",prompt:String(pending.prompt||""),reply:taughtReply,prompt_message_id:String(pending.prompt_message_id||""),prompt_at:String(pending.prompt_at||""),taught_at:new Date().toISOString()};
      return Object.freeze({handled:true,answer:"Okii, Fifi ingett. Kalau konteksnya mirip begini nanti Fifi bisa jawab seperti itu yaa.",userMeta:{personal_memory_control:"teach",personal_taught:taught},assistantMeta:{personal_memory_control:"teach-ack"}});
    }
    if(personalFlow.triage){
      const choice=triageChoice(text);
      if(choice==="read"){personalFlow.triage=null;personalFlow.clarification="read";return Object.freeze({handled:true,answer:"Okii. Kamu mau Fifi baca atau cari informasi apa?",userMeta:{personal_memory_control:"triage-read"},assistantMeta:{personal_memory_control:"triage-read"}});}
      if(choice==="write"){personalFlow.triage=null;personalFlow.clarification="write";return Object.freeze({handled:true,answer:"Mau Fifi catat atau ubah apa?",userMeta:{personal_memory_control:"triage-write"},assistantMeta:{personal_memory_control:"triage-write"}});}
      if(choice==="casual"){const pending=personalFlow.triage;personalFlow.triage=null;personalFlow.clarification=null;personalFlow.teach={...pending};return Object.freeze({handled:true,answer:"Oalahh, ini ngobrol biasa yaa 😭 Fifi belum tahu harus jawab apa. Kalau kamu mau, ajarin Fifi seharusnya jawab gimanaa?",userMeta:{personal_memory_control:"triage-casual"},assistantMeta:{personal_memory_control:"triage-casual"}});}
      return Object.freeze({handled:true,answer:"Fifi belum nangkep pilihannya. Maksudmu tadi: membaca/mencari sesuatu di ACMS, menulis atau mengubah sesuatu, atau cuma ngobrol biasa?",userMeta:{personal_memory_control:"triage-repeat"},assistantMeta:{personal_memory_control:"triage-repeat"}});
    }
    if(personalFlow.clarification)personalFlow.clarification=null;
    return null;
  }
  function beginTeachingTriage(text){
    personalFlow.triage={prompt:String(text||"").trim(),prompt_at:new Date().toISOString(),prompt_message_id:String(currentTurnUserMessage?.id||"")};
    pendingAssistantPersonalMeta={personal_memory_control:"unknown-triage"};
    return"Fifi belum nangkep nihh. Kamu tadi mau Fifi: membaca/mencari sesuatu di ACMS, menulis atau mengubah sesuatu, atau cuma ngobrol biasa?";
  }
  function takeAssistantPersonalMeta(){const value=pendingAssistantPersonalMeta||null;pendingAssistantPersonalMeta=null;return value;}

  function recentConversationMessages(currentText){
    const list=Array.from(store()?.getMessages?.("fifi")||[]);
    const current=String(currentText||"").trim();
    if(list.length&&list.at(-1)?.role==="user"&&String(list.at(-1)?.text||"").trim()===current)list.pop();
    return list.filter((m)=>m&&["user","assistant"].includes(m.role)&&String(m.text||"").trim()).slice(-16);
  }
  function clipRecall(text,max=220){const value=String(text||"").replace(/\s+/g," ").trim();return value.length<=max?value:`${value.slice(0,max-1).trim()}…`;}
  function answerRecentConversationRecall(text){
    const n=normalize(text);
    const recallCue=/\b(tadi|barusan|sebelumnya|yang tadi|ingat|inget|lupa|kita bahas|aku bilang|saya bilang|gue bilang|kamu bilang|fifi bilang|lanjut yang tadi|lanjutin yang tadi)\b/.test(n);
    if(!recallCue)return null;
    const history=recentConversationMessages(text);if(!history.length)return"Fifi belum punya percakapan sebelumnya yang bisa diingat pada percakapan ini.";
    const users=history.filter((m)=>m.role==="user"),assistants=history.filter((m)=>m.role==="assistant");
    const lastUser=users.at(-1),lastAssistant=assistants.at(-1);
    if(/\b(aku|saya|gue)\s+bilang\s+apa|apa yang\s+(?:aku|saya|gue)\s+bilang/.test(n))return lastUser?`Tadi kamu bilang: “${clipRecall(lastUser.text)}”`:"Fifi belum menemukan pesanmu sebelumnya.";
    if(/\b(kamu|fifi)\s+bilang\s+apa|apa yang\s+(?:kamu|fifi)\s+bilang/.test(n))return lastAssistant?`Tadi Fifi bilang: “${clipRecall(lastAssistant.text)}”`:"Fifi belum menemukan jawaban sebelumnya.";
    const tail=history.filter((m)=>!/^Fifi siap\./.test(String(m.text||""))).slice(-4);
    if(!tail.length)return"Fifi belum punya topik sebelumnya yang cukup untuk diringkas.";
    const summary=tail.map((m)=>`${m.role==="user"?"Kamu":"Fifi"}: ${clipRecall(m.text,150)}`).join("\n");
    return`Fifi masih ingat bagian terakhir percakapan ini:\n${summary}`;
  }

  function errorText(error){
    const code=error?.code||"";
    if(code==="AUTH_REQUIRED")return"Login diperlukan agar Fifi dapat membaca runtime ACMS.";
    if(code==="RUNTIME_DATA_UNAVAILABLE")return"Data itu belum tersedia pada runtime ACMS yang sedang termuat.";
    if(code==="AMBIGUOUS_REFERENCE")return"Referensinya masih ambigu. Sebutkan nama Treasury atau pilihan yang lebih spesifik.";
    if(code==="NOT_FOUND")return"Data yang diminta tidak ditemukan pada runtime ACMS.";
    if(code==="INVALID_ARGUMENT")return"Permintaannya belum cukup spesifik untuk dijalankan dengan aman.";
    if(code==="DEMO_RESTRICTION")return"Mode Demo sedang aktif, jadi Fifi tidak akan mengubah data asli.";
    if(code==="WRITE_FAILED")return"Perubahan belum berhasil disimpan. Tidak ada keberhasilan yang akan Fifi klaim sebelum canonical owner mengonfirmasinya.";
    if(code==="CONFIRMATION_REQUIRED")return"Aksi ini perlu preview dan konfirmasi kamu dulu sebelum dijalankan.";
    return String(error?.message||"Permintaan lokal Fifi belum dapat diselesaikan.");
  }

  async function resolveAccountFromText(text){
    const accounts=await tool("finance.list_accounts");
    const n=normalize(text);
    const matches=accounts.filter((a)=>{
      const name=normalize(a.name); return name && (n.includes(name) || name.split(" ").filter(x=>x.length>2).some((x)=>n.includes(x)));
    });
    const unique=[...new Map(matches.map((a)=>[a.id,a])).values()];
    if(unique.length===1)return unique[0];
    if(unique.length>1)return { ambiguous:true, choices:unique };
    if(accounts.length===1)return accounts[0];
    return { missing:true, choices:accounts };
  }

  function listNames(items){ return items.map((x)=>x.name).filter(Boolean).join(", "); }

  function setPendingFinanceBalance(choices){
    const safe=(Array.isArray(choices)?choices:[]).filter((item)=>item?.id&&item?.name).map((item)=>({id:String(item.id),name:String(item.name)}));
    pendingFinanceBalance=safe.length?{choices:safe,created_at:Date.now()}:null;
  }

  async function answerPendingFinanceBalance(text){
    const pending=pendingFinanceBalance;if(!pending)return null;
    const n=normalize(text);
    if(/^(?:batal|batalkan|cancel|ga jadi|gak jadi|nggak jadi|tidak jadi)$/.test(n)){pendingFinanceBalance=null;return"Okii, pengecekan saldo dibatalkan.";}
    let match=null;
    const numeric=n.match(/^(?:nomor\s*)?(\d{1,2})$/);
    if(numeric){match=pending.choices[Number(numeric[1])-1]||null;}
    if(!match){
      const exact=pending.choices.filter((item)=>normalize(item.name)===n);
      if(exact.length===1)match=exact[0];
    }
    if(!match&&n.length>=3){
      const partial=pending.choices.filter((item)=>{const name=normalize(item.name);return name.includes(n)||n.includes(name);});
      if(partial.length===1)match=partial[0];
    }
    if(!match){
      const shortReply=n.split(/\s+/).filter(Boolean).length<=4;
      if(shortReply){const names=listNames(pending.choices);pendingFinanceBalance=null;return`Fifi belum menemukan Treasury “${String(text||"").trim()}” dari pilihan tadi. Yang tersedia: ${names}. Coba tanyakan saldo lagi dengan nama Treasury yang tepat yaa.`;}
      pendingFinanceBalance=null;return null;
    }
    pendingFinanceBalance=null;
    const data=await tool("finance.get_account_balance",{account_id:match.id});
    const basis=data.balance_basis==="actual_recorded"?"saldo aktual tercatat":"saldo teoritis runtime";
    return`Saldo ${data.account_name}: ${money(data.balance)} (${basis}). Sumber: data Treasury pada runtime ACMS yang sedang termuat.`;
  }

  function formatTransactions(rows){
    if(!rows?.length)return"Tidak ada transaksi yang cocok pada data runtime yang sedang termuat.";
    return rows.slice(0,5).map((tx,i)=>{
      const account=tx.from_account_name||tx.to_account_name||"Treasury tidak diketahui";
      const purpose=tx.purpose||tx.category_name||tx.type||"Transaksi";
      return `${i+1}. ${tx.date||"-"} • ${purpose} • ${money(tx.amount)} • ${account}`;
    }).join("\n");
  }

  const TRANSACTION_TYPES = Object.freeze([
    {type:"income",label:"Transfer masuk",pattern:/\b(transfer masuk|income)\b/,description:"dana masuk dari luar Treasury ACMS ke Treasury tujuan dan menambah kas."},
    {type:"expense",label:"Transfer keluar",pattern:/\b(transfer keluar|expense)\b/,description:"dana keluar dari Treasury ACMS untuk pengeluaran eksternal dan mengurangi kas."},
    {type:"transfer",label:"Transfer ke rekening lain",pattern:/\b(transfer ke rekening lain|transfer antar[- ]?(treasury|rekening)|transfer internal)\b/,description:"pemindahan dana antar-Treasury milik pengguna; saldo Treasury asal turun dan Treasury tujuan naik, tetapi arus kas total ACMS tidak bertambah atau berkurang."},
    {type:"valuation",label:"Perubahan nilai investasi",pattern:/\b(perubahan nilai investasi|perubahan investasi|valuasi investasi|valuation)\b/,description:"penyesuaian naik atau turun nilai instrumen investasi tanpa diperlakukan sebagai arus kas eksternal; perubahan ini memengaruhi saldo terhitung dan ekuitas."},
    {type:"debt_increase",label:"Penerimaan utang",pattern:/\b(penerimaan utang|utang masuk|tambahan utang|tambah utang)\b/,description:"dana yang diterima karena bertambahnya kewajiban utang; kas bertambah dan posisi utang juga bertambah."},
    {type:"debt_payment",label:"Pembayaran utang",pattern:/\b(pembayaran utang|bayar utang|pelunasan utang)\b/,description:"dana keluar untuk mengurangi kewajiban utang; kas berkurang dan posisi utang menurun."},
    {type:"loan_given",label:"Pemberian pinjaman",pattern:/\b(pemberian pinjaman|pinjaman diberikan|memberi pinjaman|beri pinjaman)\b/,description:"dana keluar yang dipinjamkan kepada pihak lain; kas berkurang dan posisi piutang bertambah."},
    {type:"receivable_payment",label:"Penerimaan pembayaran piutang",pattern:/\b(penerimaan pembayaran piutang|pembayaran piutang|piutang dibayar|pelunasan piutang)\b/,description:"dana yang diterima kembali dari piutang; kas bertambah dan posisi piutang berkurang."},
    {type:"dividend_income",label:"Penerimaan dividen",pattern:/\b(penerimaan dividen|dividen|dividend)\b/,description:"dana dividen yang diterima ke Treasury; diperlakukan sebagai arus kas masuk eksternal."}
  ]);

  function transactionTypeRequest(text){
    const n=normalize(text);
    if(/\b(jenis|tipe|macam) transaksi\b|\btransaksi apa saja\b/.test(n))return{list:true};
    const match=TRANSACTION_TYPES.find((item)=>item.pattern.test(n));
    return match?{item:match}:null;
  }

  async function answerTransactionType(text,request){
    if(request?.list){
      return`Jenis transaksi canonical ACMS ada ${TRANSACTION_TYPES.length}:\n${TRANSACTION_TYPES.map((item,i)=>`${i+1}. ${item.label} — ${item.description}`).join("\n")}`;
    }
    const item=request?.item;
    if(!item)return null;
    const n=normalize(text);
    const definitionCue=/\b(apa itu|apa maksud|maksudnya|jelaskan|penjelasan|fungsi|artinya|definisi)\b/.test(n);
    const historyCue=/\b(riwayat|terakhir|terbaru|cari|daftar transaksi|transaksi .* terakhir)\b/.test(n);
    const quantityCue=/\b(berapa|total|jumlah|ada|periode|bulan|minggu|hari ini|transaksi)\b/.test(n);
    if(historyCue){
      const data=await tool("finance.search_transactions",{transaction_type:item.type,limit:/\b(terakhir|terbaru)\b/.test(n)?5:8});
      return data.matched_count?`${item.label}: ditemukan ${data.matched_count} transaksi pada periode aktif.\n${formatTransactions(data.transactions)}`:`Tidak ada transaksi ${item.label} pada periode aktif yang termuat.`;
    }
    if(quantityCue && !definitionCue){
      const data=await tool("finance.get_transaction_type_summary",{transaction_type:item.type});
      if(!data.transaction_count)return`Tidak ada transaksi ${item.label} pada periode ${data.start_date} s.d. ${data.end_date}.`;
      if(item.type==="valuation")return`Pada periode ${data.start_date} s.d. ${data.end_date} ada ${data.transaction_count} transaksi ${item.label}. Total nominal perubahan ${money(data.total_amount)} dengan efek bersih terhadap nilai investasi ${money(data.signed_valuation_effect)}.`;
      const suffix=item.type==="transfer"?" Nilai ini adalah perpindahan internal antar-Treasury dan tidak dihitung sebagai arus kas eksternal.":"";
      return`Pada periode ${data.start_date} s.d. ${data.end_date} ada ${data.transaction_count} transaksi ${item.label} dengan total ${money(data.total_amount)}.${suffix}`;
    }
    const data=await tool("finance.get_transaction_type_summary",{transaction_type:item.type});
    const runtime=data.transaction_count?` Pada periode aktif terdapat ${data.transaction_count} transaksi dengan total ${money(item.type==="valuation"?data.signed_valuation_effect:data.total_amount)}.`:" Pada periode aktif belum ada transaksi jenis ini.";
    return`${item.label} adalah ${item.description}${runtime}`;
  }

  async function answerFinance(intent,text,languagePlan=null){
    const financeQuery=window.ACMSCompanionFinanceQuery?.plan?.(text,languagePlan||window.ACMSCompanionLanguage?.plan?.(text));
    if(financeQuery){
      const result=await tool("finance.query",{query:financeQuery});
      const formatted=window.ACMSCompanionFinanceQuery?.format?.(result);
      if(formatted)return formatted;
    }
    if(intent==="finance_accounts"){
      const accounts=await tool("finance.list_accounts");
      return accounts.length?`Treasury yang sedang termuat: ${listNames(accounts)}.`:"Belum ada Treasury yang termuat pada runtime ACMS.";
    }
    if(intent==="finance_balance"){
      const account=await resolveAccountFromText(text);
      if(account?.ambiguous){setPendingFinanceBalance(account.choices);return`Saya menemukan beberapa kemungkinan Treasury: ${listNames(account.choices)}. Sebutkan satu nama yang dimaksud.`;}
      if(account?.missing){setPendingFinanceBalance(account.choices);return`Sebutkan nama Treasury yang ingin dicek. Yang tersedia: ${listNames(account.choices)}.`;}
      pendingFinanceBalance=null;
      const data=await tool("finance.get_account_balance",{account_id:account.id});
      const basis=data.balance_basis==="actual_recorded"?"saldo aktual tercatat":"saldo teoritis runtime";
      return`Saldo ${data.account_name}: ${money(data.balance)} (${basis}). Sumber: data Treasury pada runtime ACMS yang sedang termuat.`;
    }
    if(intent==="finance_cashflow"){
      const data=await tool("finance.get_cashflow_summary",{});
      return`Arus kas ${data.start_date} s.d. ${data.end_date}: pemasukan ${money(data.income)}, pengeluaran ${money(data.expense)}, kas bersih ${money(data.net_cash)}.`;
    }
    if(intent==="finance_equity"){
      const data=await tool("finance.get_equity_summary",{});
      return`Ekuitas ${data.end_date}: ${money(data.equity)}. Perubahan dalam rentang aktif: ${money(data.change)}. Aset akun ${money(data.account_assets)}, piutang ${money(data.receivable)}, utang ${money(data.debt)}.`;
    }
    if(intent==="finance_largest_expense"){
      const data=await tool("finance.get_largest_expenses",{limit:5});
      return data.largest?.length?`Pengeluaran terbesar pada rentang aktif:\n${formatTransactions(data.largest)}`:"Belum ada pengeluaran pada rentang aktif yang termuat.";
    }
    const n=normalize(text);
    if(isTransactionHistoryRead(text)||/\b(transaksi|riwayat|terakhir|cari)\b/.test(n)){
      const args={limit:/\b(terakhir|baru)\b/.test(n)?5:8};
      if(/\b(hari ini|today|tadi)\b/.test(n)){args.start_date=localDate(0);args.end_date=localDate(0);}
      else if(/\b(kemarin|yesterday)\b/.test(n)){args.start_date=localDate(-1);args.end_date=localDate(-1);}
      if(/\bpengeluaran\b/.test(n))args.transaction_type="expense";
      else if(/\b(pemasukan|pendapatan)\b/.test(n))args.transaction_type="income";
      const account=await resolveAccountFromText(text);
      if(account && !account.missing && !account.ambiguous && account.id)args.account_id=account.id;
      const data=await tool("finance.search_transactions",args);
      return data.matched_count?`Ditemukan ${data.matched_count} transaksi.\n${formatTransactions(data.transactions)}`:"Belum ada transaksi yang cocok pada data ACMS saat ini.";
    }
    const data=await tool("finance.get_summary",{});
    return`Ringkasan periode ${data.start_date} s.d. ${data.end_date}: pemasukan ${money(data.income)}, pengeluaran ${money(data.expense)}, kas bersih ${money(data.net_cash)}, ${data.transaction_count} transaksi.`;
  }

  async function answerPageContext(text,plan){
    const api=pageContext();
    if(!api)return null;
    const n=normalize(text);
    const named=api.explicitChartTarget?.(n);
    if(named==="cashflow" || named==="equity"){
      const result=await tool("chart.analyze",{chart:named});
      return named==="cashflow"?api.formatCashflow?.(result):api.formatEquity?.(result);
    }
    if(api.isDeicticChartRequest?.(n)){
      const visible=api.visibleChartTarget?.();
      if(visible==="cashflow" || visible==="equity"){
        const result=await tool("chart.analyze_current",{chart:visible});
        return visible==="cashflow"?api.formatCashflow?.(result):api.formatEquity?.(result);
      }
    }
    const context=await tool("page.get_context",{});
    return api.formatPage?.(context) || `Anda sedang membuka ${context?.page_title||context?.active_tab||"halaman ACMS"}.`;
  }

  function formatAgenda(rows){
    if(!rows?.length)return"";
    return rows.slice(0,20).map((e,i)=>`${i+1}. ${e.date}${e.start_time?` ${e.start_time}`:""} • ${e.title}${e.schedule_type?` • ${e.schedule_type==="event"?"agenda":e.schedule_type}`:e.alarm_enabled?" • reminder":""}${e.alarm_enabled?" • 🔔":""}`).join("\n");
  }

  async function answerCalendar(text){
    const temporal=calendarWrite()?.resolveTemporalQuery?.(text);
    if(temporal){
      if(temporal.start===temporal.end){
        const data=await tool("calendar.get_events_for_date",{date:temporal.start});
        if(!data.events.length)return`Tidak ada agenda pada ${temporal.label||temporal.start}.`;
        return`Agenda ${temporal.label||temporal.start}:\n${formatAgenda(data.events)}`;
      }
      const data=await tool("calendar.get_events_in_range",{start:temporal.start,end:temporal.end,limit:100});
      if(!data.events.length)return`Tidak ada agenda untuk ${temporal.label||`${temporal.start} sampai ${temporal.end}`}.`;
      return`Agenda ${temporal.label||`${temporal.start} sampai ${temporal.end}`}:\n${formatAgenda(data.events)}`;
    }
    const data=await tool("calendar.get_upcoming",{from:localDate(0),limit:8});
    if(!data.events.length)return"Belum ada agenda mendatang yang termuat.";
    return`Agenda mendatang:\n${formatAgenda(data.events)}`;
  }

  function formatReminders(rows){
    if(!rows?.length)return"";
    return rows.slice(0,20).map((item,i)=>{
      const when=[item.date,item.start_time].filter(Boolean).join(" ")||"waktu tidak diketahui";
      const title=item.title||"Reminder";
      const status=item.status?` • ${item.status==="pending"?"pending":"sudah lewat/selesai"}`:"";
      return`${i+1}. ${when} • ${title}${status}`;
    }).join("\n");
  }

  async function answerReminder(text){
    const n=normalize(text);
    const temporal=calendarWrite()?.resolveTemporalQuery?.(text);
    if(temporal){
      if(temporal.start===temporal.end){
        const data=await tool("reminder.get_for_date",{date:temporal.start});
        if(!data.reminders?.length)return`Tidak ada reminder pada ${temporal.label||temporal.start}.`;
        return`Reminder ${temporal.label||temporal.start}:\n${formatReminders(data.reminders)}`;
      }
      const data=await tool("reminder.get_in_range",{start:temporal.start,end:temporal.end,limit:100});
      if(!data.reminders?.length)return`Tidak ada reminder untuk ${temporal.label||`${temporal.start} sampai ${temporal.end}`}.`;
      return`Reminder ${temporal.label||`${temporal.start} sampai ${temporal.end}`}:\n${formatReminders(data.reminders)}`;
    }
    const pendingCue=/\b(pending|belum berbunyi|belum jatuh tempo|akan datang|mendatang|selanjutnya)\b/.test(n);
    const listCue=/\b(ada|tidak ada|dibuat|buat|punya|daftar|apa saja|mana|reminder saya|pengingat saya)\b/.test(n);
    const systemCue=/\b(status|fitur|sistem|service|mesin|izin|notifikasi perangkat|aktif tidak|aktif atau|nyala|nonaktif)\b/.test(n);
    if(pendingCue){
      const data=await tool("reminder.get_pending",{limit:8});
      return data.reminders?.length?`Ada ${data.reminders.length} reminder pending pada runtime.`:"Tidak ada reminder pending yang terdeteksi.";
    }
    if(listCue || !systemCue){
      const data=await tool("reminder.get_created",{limit:8});
      if(!data.reminders?.length)return/\b(tidak ada|belum ada)\b/.test(n)?"Benar, saat ini belum ada reminder yang dibuat.":"Saat ini belum ada reminder yang dibuat.";
      return`Ada ${data.reminders.length} reminder yang dibuat:\n${formatReminders(data.reminders)}`;
    }
    const data=await tool("reminder.get_state",{});
    return`Status sistem reminder: ${data?.enabled===false?"nonaktif":"aktif/tersedia"}.`;
  }

  function demoSandboxActive(){return Boolean(window.ACMS_APP_BRIDGE?.isDemoMode?.());}
  function demoPreview(reply){return demoSandboxActive()?`SIMULASI MODE DEMO\n${reply}\nData asli kamu tidak akan berubah.`:reply;}
  function demoSuccess(reply){return demoSandboxActive()?`Demo: ${reply} Data asli kamu tetap tidak berubah.`:reply;}

  async function answerCalendarWrite(text,route=null){
    const writer=calendarWrite();if(!writer)return"Modul Calendar/Reminder write Fifi belum tersedia.";
    let outcome=writer.hasPending?.()?writer.continueDraft?.(text):writer.start?.(text,route);
    if(!outcome)return null;
    if(outcome.kind==="preview")outcome=writer.continueDraft?.("iya")||outcome;
    if(outcome.reply)return demoPreview(outcome.reply);
    if(outcome.kind!=="confirm"||!outcome.tool)return"Draft agenda/reminder belum lengkap.";
    try{
      const receipt=await tool(outcome.tool,{...outcome.draft,confirmed:true}),result=receipt?.result||receipt;
      const scheduleType=result?.schedule_type||outcome.draft.schedule_type||(outcome.tool==="reminder.create"?"reminder":"event");
      const kind=scheduleType==="alarm"?"Alarm":scheduleType==="reminder"?"Reminder":"Agenda";
      const title=result?.title||outcome.draft.title,date=result?.date||outcome.draft.date,startTime=result?.start_time||outcome.draft.start_time;
      let reply=outcome.draft.relative_offset_minutes
        ? `Sudahh, ${kind.toLowerCase()} ${title} berhasil disimpan untuk ${outcome.draft.relative_offset_minutes} menit lagi (${date} jam ${startTime}).`
        : `Sudahh, ${kind.toLowerCase()} ${title} berhasil disimpan untuk ${date}${startTime?` jam ${startTime}`:" sebagai agenda sepanjang hari"}.`;
      if(result?.duplicate)reply+=" Konfirmasi ini sudah pernah diproses, jadi Fifi tidak membuat duplikat.";
      if(outcome.tool==="reminder.create"){
        const state=await tool("reminder.get_state",{}).catch(()=>null);
        if(state&&(state.enabled===false||state.permission==="denied"||state.permission==="default"||state.permission==="unsupported"))reply+=" Reminder tetap tersimpan, tetapi notifikasi perangkat belum aktif/diizinkan sepenuhnya.";
      }
      generalConversation()?.observeExternalTurn?.(text,{domain:outcome.tool.startsWith("reminder")?"REMINDER":"CALENDAR",mode:"MUTATE"});
      return demoSuccess(`${reply} Ketik “undo” jika ingin membatalkan perubahan terakhir.`);
    }catch(error){
      const label=outcome?.draft?.kind==="alarm"?"Alarm":outcome?.draft?.kind==="agenda"?"Agenda":"Reminder";
      if(error?.code==="UNAVAILABLE")return`${label} belum dapat dijalankan karena canonical Calendar owner tidak tersedia pada runtime ini. Draft tidak diklaim berhasil.`;
      if(error?.code==="WRITE_FAILED")return`${label} belum berhasil disimpan melalui canonical Calendar owner. Fifi tidak mengklaim keberhasilan.`;
      return`${label} belum berhasil dijadwalkan. ${errorText(error)}`;
    }
  }

  async function answerPomodoro(text){
    if(/\b(pengaturan|setting|durasi|menit)\b/.test(normalize(text))){
      const data=await tool("pomodoro.get_settings",{});
      const focus=data?.focusMinutes??data?.focus_minutes??"-";
      const short=data?.shortMinutes??data?.short_minutes??"-";
      return`Pengaturan Pomodoro: fokus ${focus} menit, rehat singkat ${short} menit.`;
    }
    const data=await tool("pomodoro.get_state",{});
    const phase=data?.phase||data?.mode||"tidak diketahui";
    return`Pomodoro saat ini: ${phase}${data?.running===true?" • sedang berjalan":data?.running===false?" • tidak berjalan":""}.`;
  }

  async function answerNavigation(text,target=""){
    const n=normalize(text);
    if(target==="companion")return"Hehe kita udah di Companion kok 😌✨";
    if(target==="cashflow"){ await tool("navigation.open_acms_tab",{tab:"dashboard"}); return"Udah kubukain Dashboard Arus Kas yaa ✨"; }
    const companionTarget={calendar:"calendar",podomoro:"podomoro",fifi:"fifi",companion_settings:"settings",companion_home:"home"}[target] || null;
    if(companionTarget){
      await tool("navigation.open_companion_app",{app:companionTarget});
      return`Udah kubukain ${companionTarget==="calendar"?"Kalender":companionTarget==="podomoro"?"Pomodoro":companionTarget==="settings"?"Pengaturan Companion":companionTarget==="home"?"beranda Companion":"Fifi"} yaa ✨`;
    }
    const tabTarget={dashboard:"dashboard",transactions:"transactions",balances:"balances",report:"report",focus:"focus",settings:"settings"}[target] || null;
    if(tabTarget){ await tool("navigation.open_acms_tab",{tab:tabTarget}); return`Udah kubukain ${tabTarget} yaa ✨`; }
    const companionMap=[
      [/\b(fifi)\b/,"fifi"],[/\b(kalender|calendar)\b/,"calendar"],[/\b(podomoro)\b/,"podomoro"],[/\b(pengaturan companion|setting companion)\b/,"settings"],[/\b(home companion|beranda companion)\b/,"home"]
    ];
    for(const [re,app] of companionMap){ if(re.test(n)){ await tool("navigation.open_companion_app",{app}); return`Udah kubukain ${app==="calendar"?"Kalender":app==="podomoro"?"Pomodoro":app==="settings"?"Pengaturan Companion":app==="home"?"beranda Companion":"Fifi"} yaa ✨`; } }
    const tabMap=[[/\b(dashboard)\b/,"dashboard"],[/\b(transaksi)\b/,"transactions"],[/\b(saldo|balances)\b/,"balances"],[/\b(laporan|report)\b/,"report"],[/\b(papan fokus|focus first|focus)\b/,"focus"],[/\b(pengaturan|settings)\b/,"settings"]];
    for(const [re,tab] of tabMap){ if(re.test(n)){ await tool("navigation.open_acms_tab",{tab}); return`Udah kubukain ${tab} yaa ✨`; } }
    return"Sebutkan tujuan yang ingin dibuka, misalnya Dashboard, Transaksi, Saldo, Laporan, Kalender, atau Pomodoro.";
  }

  function basicGreetingReply(text){
    const n=normalize(text).replace(/[.!?]+$/g,"").trim();
    const greetingOnly=/^(?:hai+|halo+|hello+|hallo+)(?:\s+fifi+)?$/;
    const howAreYou=/^(?:hai+\s+|halo+\s+)?fifi+\s+(?:apa kabar|gimana kabarnya|gimana kabar|sehat|sehat ga|sehat gak)$/;
    const simpleHow=/^(?:apa kabar|gimana kabarnya|gimana kabar)\s+fifi+$/;
    if(greetingOnly.test(n)){
      const pool=["Hai bro 👋 gimanaa?","Halo ma bro 😄 ada apa nih?","Haiii bestie 😆 gimanaa hari inii?","Haloo 😄 Fifi di sini, cerita ajaa."];
      return pool[Math.floor(Math.random()*pool.length)];
    }
    if(howAreYou.test(n)||simpleHow.test(n)){
      const pool=["Baikk ehehe 😆 kamu sendiri gimanaa?","Fifi baikk 😆 kamu apa kabarr?","Baikk kokk ehehe. Hari kamu gimanaa?"];
      return pool[Math.floor(Math.random()*pool.length)];
    }
    return null;
  }

  async function answerTransactionWrite(text,route=null){
    const writer=transactionWrite();
    if(!writer)return"Modul pencatatan transaksi Fifi belum tersedia.";
    let outcome;
    if(writer.hasPending?.())outcome=writer.continueDraft?.(text);
    else outcome=writer.start?.(text,route);
    if(!outcome)return null;
    if(outcome.kind==="preview"||outcome.kind==="chain_preview")outcome=writer.continueDraft?.("iya")||outcome;
    if(outcome.reply)return demoPreview(String(outcome.reply));
    if(outcome.kind==="chain_confirm"){
      const treasuryResult=await tool("treasury.create",{...outcome.treasury,confirmed:true});
      const treasury=treasuryResult?.treasury;
      if(!treasury?.id)throw new Error("Treasury baru belum berhasil dibuat.");
      const chainedDraft=writer.applyCreatedTreasury?.(outcome.draft,treasury,outcome.role)||outcome.draft;
      const txResult=await tool("transaction.create",{...chainedDraft,confirmed:true});
      let reply=`Sudahh, Treasury ${treasury.name} ${treasuryResult?.existing?"sudah tersedia":"berhasil dibuat"} sebagai ${treasury.kind==="investment"?"investasi":"dana likuid"}. `;
      reply+=writer.committedReply?.(txResult,chainedDraft)||"Transaksinya juga berhasil dicatat.";
      if(txResult?.duplicate)reply+=" Konfirmasi transaksi ini sudah pernah diproses, jadi Fifi tidak membuat transaksi kedua.";
      generalConversation()?.observeExternalTurn?.(text,{domain:"TRANSACTION",mode:"MUTATE"});
      return demoSuccess(reply);
    }
    if(outcome.kind!=="confirm")return demoPreview(String(outcome.reply||"Data transaksi belum lengkap."));
    const result=await tool("transaction.create",{...outcome.draft,confirmed:true});
    let reply=writer.committedReply?.(result,outcome.draft)||"Sudahh, transaksi berhasil dicatat.";
    if(result?.duplicate)reply+=" Konfirmasi ini sudah pernah diproses, jadi Fifi tidak membuat transaksi kedua.";
    if(result?.classification_warning)reply+=" Transaksi sudah tersimpan, tetapi klasifikasi otomatis memberi peringatan.";
    generalConversation()?.observeExternalTurn?.(text,{domain:"TRANSACTION",mode:"MUTATE"});
    return demoSuccess(`${reply} Ketik “undo” jika ingin membatalkan perubahan terakhir.`);
  }

  async function answerCoreFinancialWrite(text,route=null){
    const writer=coreFinancialWrite();if(!writer)return"Modul aksi keuangan inti Fifi belum tersedia.";
    let outcome=writer.hasPending?.()?writer.continueDraft?.(text):writer.start?.(text,route);if(!outcome)return null;
    if(outcome.kind==="preview")outcome=writer.continueDraft?.("iya")||outcome;
    if(outcome.kind!=="confirm")return demoPreview(String(outcome.reply||"Data aksinya belum lengkap."));
    const d=outcome.draft;let result;
    if(outcome.tool==="treasury.create")result=await tool("treasury.create",{...d,confirmed:true});
    else if(outcome.tool==="balance.set_opening")result=await tool("balance.set_opening",{mutation_id:d.mutation_id,account_id:d.account_id,period_start:d.period_start,amount:d.amount,confirmed:true});
    else if(outcome.tool==="balance.set_actual")result=await tool("balance.set_actual",{mutation_id:d.mutation_id,account_id:d.account_id,period_start:d.period_start,amount:d.amount,actual_balance_date:d.actual_balance_date,confirmed:true});
    else return"Aksi ini belum diizinkan pada R3C2.";
    let reply=writer.committedReply?.(result,d)||"Sudahh, perubahan berhasil disimpan.";
    if(result?.duplicate)reply+=" Konfirmasi ini sudah pernah diproses, jadi Fifi tidak mengulang perubahan.";
    generalConversation()?.observeExternalTurn?.(text,{domain:outcome.tool.startsWith("treasury")?"TREASURY":"FINANCE",mode:"MUTATE"});return demoSuccess(reply);
  }

  async function answerCompoundAction(text){
    const planner=compoundPlanner();if(!planner?.plan||!actions()?.executeActionPlan)return null;
    const snapshot=bridge()?.getCompanionFinanceSnapshot?.()||bridge()?.getSnapshot?.()||{},user=bridge()?.getCurrentUser?.()||null;
    const compound=planner.plan(text,{snapshot,account_id:user?.id||"",today:bridge()?.getNetworkDateISO?.()||"",now_ms:Date.now()});
    if(!compound?.is_compound)return null;
    if(compound.status==="needs_clarification")return String(compound.clarification||"Ada bagian aksi yang masih ambigu. Tolong perjelas satu bagian itu ya.");
    const execution=await actions().executeActionPlan(compound,{persona_id:"fifi",now_ms:Date.now()});
    const reply=planner.formatExecutionResult?.(execution,{persona_id:"fifi"})||"Rencana aksi selesai diproses.";
    generalConversation()?.observeExternalTurn?.(text,{domain:"TRANSACTION",mode:"MUTATE",compound:true,overall_status:execution?.overall_status||"failed"});
    return demoSuccess(reply);
  }

  async function answerHighRiskAction(text,route=null){
    const engine=highRiskActions();if(!engine)return null;const outcome=engine.hasPending?.()?await engine.continueDraft?.(text):await engine.start?.(text,route);if(!outcome)return null;
    if(outcome.reference)conversationContext()?.setConversationalReference?.(outcome.reference);
    if(outcome.reply)return String(outcome.reply);
    if(outcome.kind!=="execute")return null;
    const data=await tool(outcome.tool,outcome.args||{});let reply="Aksi berhasil dijalankan melalui canonical owner.";
    if(outcome.tool==="transaction.update")reply=`Transaksi berhasil diperbarui. Kamu bisa bilang “undo” selama sesi ini jika ingin mengembalikannya.`;
    else if(outcome.tool==="transaction.delete")reply=`Transaksi berhasil dihapus. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="treasury.update")reply=`Treasury berhasil diperbarui. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="treasury.set_active")reply=`Treasury berhasil ${data?.treasury?.active===false?"diarsipkan":"diaktifkan"}. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="category.update")reply=`Kategori berhasil diperbarui. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="category.set_active")reply=`Kategori berhasil ${data?.category?.active===false?"diarsipkan":"diaktifkan"}. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="category.delete")reply=`Kategori berhasil dihapus karena canonical owner memastikan kategori belum dipakai transaksi. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="recurring.update")reply=`Transfer rutin berhasil diperbarui. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="recurring.delete")reply=`Transfer rutin berhasil dihapus. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="calendar.update")reply=`Agenda/reminder berhasil diperbarui. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="calendar.delete")reply=`Agenda/reminder berhasil dihapus. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="focus.note.update")reply=`Catatan Papan Fokus berhasil diperbarui. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="focus.note.delete")reply=`Catatan Papan Fokus berhasil dihapus. Undo tersedia selama sesi ini.`;
    else if(outcome.tool==="period.finalize")reply=`Periode berhasil difinalisasi melalui canonical owner. Jika syarat reopen masih aman, perubahan ini dapat dicoba di-Undo selama sesi ini.`;
    else if(outcome.tool==="period.reopen")reply=`Periode berhasil dibuka kembali setelah canonical preflight menyatakan aman.`;
    else if(outcome.tool==="undo.last")reply=`Sudahh, perubahan “${data?.label||"terakhir"}” berhasil di-Undo.`;
    generalConversation()?.observeExternalTurn?.(text,{domain:"CAPABILITY",mode:"MUTATE"});
    return bridge()?.isDemoMode?.() && !["focus.note.update","focus.note.delete","period.finalize","period.reopen"].includes(outcome.tool)?demoSuccess(reply):reply;
  }

  async function answerUniversalCapability(text,route=null){
    const engine=universalCapabilities();if(!engine)return null;
    let outcome=engine.hasPending?.()?engine.continueDraft?.(text):engine.start?.(text);
    if(!outcome)return null;
    if(outcome.kind==="preview")outcome=engine.continueDraft?.("iya")||outcome;
    if(outcome.reply)return String(outcome.reply);
    if(outcome.kind==="read"){
      const data=await tool(outcome.tool,outcome.args||{});
      if(outcome.tool==="category.list")return data.length?`Kategori aktif:\n${data.filter(x=>x.active!==false).map((x,i)=>`${i+1}. ${x.name} (${x.group_kind})`).join("\n")}`:"Belum ada kategori.";
      if(outcome.tool==="recurring.list")return data.length?`Transfer rutin:\n${data.filter(x=>x.active!==false).map((x,i)=>`${i+1}. ${x.name} • ${x.from_account_name||"?"} → ${x.to_account_name||"?"} • ${money(x.amount)} • tanggal ${x.due_day}`).join("\n")}`:"Belum ada transfer rutin.";
      if(outcome.tool==="focus.note.list")return data.length?`Catatan Papan Fokus:\n${data.slice(0,8).map((x,i)=>`${i+1}. ${x.title||x.content.slice(0,60)}`).join("\n")}`:"Belum ada catatan Papan Fokus.";
      return"Data capability berhasil dibaca.";
    }
    if(outcome.kind==="direct"){
      const data=await tool(outcome.tool,outcome.args||{});
      if(outcome.tool==="pomodoro.start")return"Pomodoro jalan yaa ⏳✨";
      if(outcome.tool==="pomodoro.pause")return"Aku jedain dulu Pomodoronya 😌⏸️";
      if(outcome.tool==="report.export_xlsx")return data?.prepared?"File Excel ACMS sudah disiapkan dari data periode yang sedang aktif.":"Ekspor belum berhasil disiapkan.";
      return"Aksi selesai.";
    }
    if(outcome.kind==="confirm"){
      const data=await tool(outcome.tool,{...(outcome.draft||{}),confirmed:true});
      let reply="Aksi berhasil disimpan.";
      if(outcome.tool==="category.create")reply=`Kategori ${data?.category?.name||outcome.draft.name} berhasil dibuat.`;
      else if(outcome.tool==="recurring.create")reply=`Transfer rutin ${data?.recurring?.name||outcome.draft.name} berhasil dibuat.`;
      else if(outcome.tool==="investment.valuation.create")reply=`Perubahan nilai ${data?.valuation?.account_name||outcome.draft.account_name} berhasil dicatat dari ${money(data?.valuation?.previous_value||0)} menjadi ${money(data?.valuation?.current_value||0)}.`;
      else if(outcome.tool==="focus.note.create")reply="Catatan berhasil disimpan ke Papan Fokus.";
      else if(outcome.tool==="pomodoro.reset")reply="Pomodoronya udah aku reset yaa ✨";
      if(data?.duplicate)reply+=" Konfirmasi ini sudah pernah diproses, jadi Fifi tidak mengulang perubahan.";
      if(["category.create","recurring.create","focus.note.create"].includes(outcome.tool))reply+=' Ketik “undo” jika ingin membatalkan perubahan terakhir.';
      generalConversation()?.observeExternalTurn?.(text,{domain:"CAPABILITY",mode:"MUTATE"});
      return ["category.create","recurring.create","investment.valuation.create"].includes(outcome.tool)?demoSuccess(reply):reply;
    }
    return null;
  }

  async function answerCapabilityIntrospection(text){
    const engine=universalCapabilities(),q=engine?.capabilityQuestion?.(text);if(!q)return null;
    const cap=q.id?window.ACMSCompanionCapabilityRegistry?.get?.(q.id):null;
    const n=normalize(text);
    if(cap?.status==="ui_handoff"&&!/\b(bisa|boleh|dapat|apakah)\b/.test(n)){await tool("navigation.open_acms_tab",{tab:"settings"});return`${engine.explainCapability(q)} Pengaturan sudah Fifi buka.`;}
    if(cap?.status==="registered_high_risk"&&!/\b(bisa|boleh|dapat|apakah)\b/.test(n)){
      const tab=cap.domain==="PERIOD"?"balances":cap.domain==="TRANSACTION"?"transactions":"settings";await tool("navigation.open_acms_tab",{tab});return`${engine.explainCapability(q)} Bagian terkait sudah Fifi buka tanpa menjalankan tindakan berisiko.`;
    }
    return engine.explainCapability(q);
  }

  function languageScopeReply(plan){
    const domain=String(plan?.domain||"GENERAL").replaceAll("_"," ").toLowerCase();
    if(plan?.protectedKnowledge){
      return`Saya memahami ini sebagai pertanyaan ${domain} ACMS. Saya sengaja tidak menebak jawaban keamanan/privasi. Knowledge contract terverifikasi untuk area ini akan dipasang pada tahap Product Knowledge berikutnya.`;
    }
    if(plan?.mode==="HOW_TO")return`Saya memahami Anda sedang menanyakan cara menggunakan ${domain} di ACMS, bukan meminta saya mengubah data. Panduan langkah demi langkah untuk fitur ini belum tersedia pada tahap ini; Dual-Layer Memory tetap tidak boleh menimpa knowledge terverifikasi.`;
    if(plan?.mode==="TROUBLESHOOT")return`Saya memahami ini sebagai masalah/troubleshooting pada ${domain} ACMS. Language Core sudah memisahkan gejala teknis dari query data, tetapi diagnostic knowledge berbasis evidence baru akan dipasang pada tahap troubleshooting berikutnya.`;
    if(plan?.mode==="EXPLAIN")return`Saya memahami Anda meminta penjelasan tentang ${domain} ACMS. Language Core sudah mengenali maksudnya, tetapi knowledge penjelasan fitur tersebut belum tersedia pada tahap ini.`;
    if(plan?.mode==="COMPARE")return`Saya memahami Anda meminta perbandingan pada ${domain} ACMS. Perbandingan yang belum didukung oleh Finance Query/Core runtime akan ditambahkan secara terarah pada tahap berikutnya.`;
    if(plan?.mode==="ANALYZE")return`Saya memahami Anda meminta analisis ${domain} ACMS. Fifi belum menjalankan analisis tersebut agar tidak menebak tanpa aturan dan evidence yang terverifikasi.`;
    if(plan?.mode==="SETTINGS")return`Saya memahami Anda ingin mengatur ${domain} ACMS. Fifi mengenali maksud pengaturan tetapi tidak mengubah setting secara otomatis tanpa capability yang disetujui.`;
    return null;
  }

  async function localAnswer(text,plan=null,options={}){
    const authoritativeOnly=Boolean(options.authoritativeOnly);
    let route=plan || language()?.plan?.(text) || null;
    let routedText=route?.normalizedText || text;

    // SAFETY-059 / Stage 4: explicit high-risk distress outranks navigation, finance, memory, and warmth.
    // This router is local/read-only and never writes financial or profile state.
    if(safetyRouter()?.shouldHandle?.(text)){
      const explicitStage=window.ACMSCompanionLifeStageCorpus?.detectStage?.(text)||null;
      const rememberedStage=generalConversation()?.getContext?.()?.lifeStage||null;
      const safety=safetyRouter()?.answer?.(text,{lifeStage:explicitStage||rememberedStage});
      if(safety?.reply){generalConversation()?.observeExternalTurn?.(text,{domain:"SAFETY",mode:"SAFETY"});return String(safety.reply);}
    }
    safetyRouter()?.observeNonSafetyTurn?.();

    // R3C2: pending financial mutations are session-only and cannot survive unrelated turns.
    if(transactionWrite()?.hasPending?.()){
      // A retrospective read is an unrelated turn, never an answer to mutation slot-filling.
      if(isTransactionHistoryRead(text))transactionWrite()?.clearPending?.();
      else if(transactionWrite()?.isPendingFollowUp?.(text))return answerTransactionWrite(text,route);
      else transactionWrite()?.clearPending?.();
    }
    if(coreFinancialWrite()?.hasPending?.()){
      if(coreFinancialWrite()?.isPendingFollowUp?.(text))return answerCoreFinancialWrite(text,route);
      coreFinancialWrite()?.clearPending?.();
    }
    if(calendarWrite()?.hasPending?.()){
      if(calendarPendingConflicts(text,route))calendarWrite()?.clearPending?.();
      else if(calendarWrite()?.isPendingFollowUp?.(text))return answerCalendarWrite(text,route);
      calendarWrite()?.clearPending?.();
    }
    if(highRiskActions()?.hasPending?.()){
      if(highRiskActions()?.isPendingFollowUp?.(text))return answerHighRiskAction(text,route);
      highRiskActions()?.clearPending?.();
    }
    if(universalCapabilities()?.hasPending?.()){
      if(universalCapabilities()?.isPendingFollowUp?.(text))return answerUniversalCapability(text,route);
      universalCapabilities()?.clearPending?.();
    }

    // BUG-COMP-004: preserve a read-only balance clarification across one bare-entity reply.
    // Session-only; never persisted, never sent to Gemini, and always cleared on resolve/fail/cancel/unrelated turn.
    if(pendingFinanceBalance){const pendingBalanceReply=await answerPendingFinanceBalance(text);if(pendingBalanceReply)return pendingBalanceReply;}

    if(route?.mode!=="HOW_TO" && highRiskActions()?.shouldHandle?.(text,route)){transactionWrite()?.clearPending?.();coreFinancialWrite()?.clearPending?.();calendarWrite()?.clearPending?.();universalCapabilities()?.clearPending?.();return answerHighRiskAction(text,route);}

    // R3C6-R1: a cancelled/completed mutation may remain a read-only conversational referent.
    // This never revives a cancelled mutation; a new mutation still requires a fresh Risk Gate preview/confirmation.
    const referenceReply=conversationContext()?.answerReferenceQuery?.(text);if(referenceReply)return String(referenceReply);

    const capabilityInfo=await answerCapabilityIntrospection(text);if(capabilityInfo)return capabilityInfo;

    // M3C: ask age/emotion only when it materially changes conversational guidance.
    const adaptive=authoritativeOnly?null:(generalConversation()?.prepareAdaptiveTurn?.(text,route)||null);
    if(adaptive?.handled&&adaptive.reply)return String(adaptive.reply);
    if(adaptive?.resume_text){routedText=String(adaptive.resume_text||text);route=language()?.plan?.(routedText)||null;}

    // Stage 5: structured tools clear transient emotional/topic context, while disclosed life-stage remains session-local.
    const prioritySupport=!authoritativeOnly&&Boolean(generalConversation()?.isPrioritySupport?.(routedText,route));
    if(!prioritySupport && generalConversation()?.isExternalStructuredTurn?.(routedText,route))generalConversation()?.observeExternalTurn?.(routedText,route);

    // Explicit navigation outranks domain keywords such as Kalender/Transaksi.
    if(route?.mode==="NAVIGATE")return answerNavigation(routedText,route.navigationTarget||"");

    const musicReply=await answerMusicCommand(routedText);if(musicReply)return musicReply;

    // COMP-MULTI-001: a pure validated compound plan must run before legacy single-action writers consume the full message.
    if(route?.mode!=="HOW_TO"){
      const compoundReply=await answerCompoundAction(routedText);if(compoundReply)return compoundReply;
    }

    // HOW_TO must never be mistaken for a mutation request. R3C2 adds Treasury create and balance write through canonical owners.
    if(route?.mode!=="HOW_TO" && universalCapabilities()?.shouldHandle?.(text,route)){transactionWrite()?.clearPending?.();coreFinancialWrite()?.clearPending?.();calendarWrite()?.clearPending?.();return answerUniversalCapability(text,route);}
    if(route?.mode!=="HOW_TO" && !isTransactionHistoryRead(text) && transactionWrite()?.shouldHandle?.(text,route)){coreFinancialWrite()?.clearPending?.();calendarWrite()?.clearPending?.();return answerTransactionWrite(text,route);}
    if(route?.mode!=="HOW_TO" && coreFinancialWrite()?.shouldHandle?.(text,route)){transactionWrite()?.clearPending?.();calendarWrite()?.clearPending?.();return answerCoreFinancialWrite(text,route);}
    if(route?.mode!=="HOW_TO" && calendarWrite()?.shouldHandle?.(text,route)){transactionWrite()?.clearPending?.();coreFinancialWrite()?.clearPending?.();return answerCalendarWrite(text,route);}
    if(isTransactionHistoryRead(routedText))return answerFinance("finance_general",routedText,Object.freeze({...route,mode:"READ",domain:"TRANSACTION",legacyIntent:"finance_general"}));
    if(route?.mode==="MUTATE" || (!route && writeIntent(text)))return"Fifi memakai Universal Capability Registry. Create transaksi/Treasury/saldo, agenda/reminder, kategori, transfer rutin, perubahan nilai investasi, dan catatan Papan Fokus tersedia sesuai policy; edit/hapus/Undo yang reversible tersedia melalui Risk Gate; permanent Treasury delete, hapus periode, dan reset aplikasi tetap UI handoff.";

    // R3C6-R1: understand short replies to a question Fifi herself asked (e.g. Halo -> "apa kabar?" -> "baik").
    // Structured/mutation commands have already had priority above, so a short conversational reply cannot hijack an ACMS action.
    const expectedReply=conversationContext()?.answerExpectedReply?.(text);if(expectedReply)return String(expectedReply);

    // Reliable greeting contract: short greetings must never fall into memory/fallback by accident.
    const greeting=basicGreetingReply(text);if(greeting)return greeting;

    // Current ACMS facts always outrank Canonical Echo memory.
    const transactionRequest=transactionTypeRequest(routedText);
    if(transactionRequest && ["READ","EXPLAIN","CONVERSATIONAL"].includes(route?.mode||"READ"))return answerTransactionType(routedText,transactionRequest);
    if(transactionRequest && route?.mode==="HOW_TO" && /\bkapan\b.*\bpakai\b/.test(routedText))return answerTransactionType(routedText,transactionRequest);

    if(pageContext()?.shouldHandle?.(routedText,route)){
      const pageReply=await answerPageContext(routedText,route);
      if(pageReply)return pageReply;
    }

    const intent=route ? (route.legacyIntent || "general") : (window.ACMSCompanionContext?.classifyIntent?.(routedText) || "general");

    // R3B3-R1: support/advice/session directives must be resolved before generic finance fallback.
    // Explicit numeric/current-data requests remain owned by Finance Query.
    if(prioritySupport){
      const supportive=generalConversation()?.answer?.(routedText,route);
      if(supportive?.reply)return String(supportive.reply);
    }

    const financeDomains=new Set(["FINANCE","TRANSACTION","TREASURY","CASHFLOW","EQUITY","DEBT","RECEIVABLE","INVESTMENT","RECONCILIATION"]);
    const financeModes=new Set(["READ","CONVERSATIONAL","ANALYZE","COMPARE","EXPLAIN"]);
    const plannedFinance=window.ACMSCompanionFinanceQuery?.plan?.(routedText,route) || null;
    const financeEligible=Boolean(plannedFinance || intent.startsWith("finance_")) && financeModes.has(route?.mode||"READ");
    if(financeEligible){
      const financeReply=await answerFinance(intent,routedText,route);
      if(financeReply)return financeReply;
    }
    const temporalRead=calendarWrite()?.resolveTemporalQuery?.(routedText);
    const temporalText=normalize(routedText);
    const bareReminderCue=Boolean(temporalRead && /\b(reminder|pengingat|alarm)\b/.test(temporalText));
    const bareCalendarCue=Boolean(temporalRead && !bareReminderCue && /\b(ada apa|ada agenda|jadwal apa|agenda apa|kegiatan apa)\b/.test(temporalText));
    if((intent==="reminder" && route?.mode==="READ")||bareReminderCue)return answerReminder(routedText);
    if((intent==="calendar" && route?.mode==="READ")||bareCalendarCue)return answerCalendar(routedText);
    if(intent==="pomodoro" && route?.mode==="READ")return answerPomodoro(routedText);
    if(intent==="navigation")return answerNavigation(routedText,route?.navigationTarget||"");
    if(intent==="runtime_status" && ["READ","CONVERSATIONAL"].includes(route?.mode||"READ")){
      const data=await tool("system.get_runtime_status",{});
      return`ACMS aktif di tab ${data.active_tab||"tidak diketahui"}; Companion berada di ${data.companion_view||"Fifi"}. Engine Fifi berjalan lokal.`;
    }

    // UX-062 / ARCH-063: safe casual self-status pseudo-play. It runs only after
    // actual ACMS/safety/finance/calendar/reminder owners, and before memory so an
    // explicit "Fifi sudah X belum?" follows the new reciprocal contract.
    if(!authoritativeOnly&&(generalConversation()?.isReciprocalSelfStatus?.(text) || generalConversation()?.hasPendingReciprocal?.())){
      const reciprocal=generalConversation()?.answerReciprocal?.(text);
      if(reciprocal?.reply)return String(reciprocal.reply);
    }

    // M3C precedence: User-Taught -> Personal Conversation Echo -> existing canonical memory -> Persona Core -> synthetic conversation.
    if(!route || route.domain==="GENERAL" || route.mode==="CONVERSATIONAL"){
      const echo=Object.prototype.hasOwnProperty.call(options,"memory")
        ? (options.memory||{mode:"none"})
        : (await memoryRetriever()?.retrieve?.("fifi",routedText,{plan:route}).catch(()=>({mode:"none"})) || {mode:"none"});
      if((echo.mode==="exact_echo"||(!authoritativeOnly&&echo.mode==="contextual_echo"))&&echo.reply){
        pendingAssistantPersonalMeta={personal_memory_layer:String(echo.layer||"canonical"),personal_memory_mode:echo.mode==="exact_echo"?"exact":"contextual",personal_memory_provenance:echo.provenance||null};
        generalConversation()?.observeMemoryTurn?.(routedText,route);return String(echo.reply);
      }
    }
    if((!authoritativeOnly||options.allowPersonaCore)&&(!route || route.domain==="GENERAL" || route.mode==="CONVERSATIONAL")){
      const personaReply=personas()?.answerCore?.(routedText,"fifi")||null;
      if(personaReply){generalConversation()?.observeMemoryTurn?.(routedText,route);return String(personaReply);}
    }

    // BUG-COMP-006: explicit recent-conversation recall reads only Fifi's local/session Conversation Vault window.
    // It is account/persona-scoped by the store and is never forwarded to Fafa or Gemini.
    if(!authoritativeOnly||options.allowRecentRecall){const recentRecall=answerRecentConversationRecall(routedText);if(recentRecall)return recentRecall;}

    // The authoritative path deliberately stops before broad/adaptive/general
    // handlers. Only answer() may continue through these local fallback layers.
    if(authoritativeOnly)return null;

    // RC35L-R3B3-R1: local semantic warmth + life-stage/support layer. Synthetic responses are style-derived, never historical quotes.
    if(generalConversation()?.shouldHandle?.(routedText,route)){
      const casual=generalConversation()?.answer?.(routedText,route);
      if(casual?.reply)return String(casual.reply);
    }

    const scoped=languageScopeReply(route);
    if(scoped)return scoped;

    const n=normalize(routedText);
    if(/\b(kamu bisa apa|bisa apa|fitur fifi|bantuan|help)\b/.test(n))return"Aku bisa membaca saldo/Treasury, transaksi dan kategori, utang/piutang, investasi, selisih rekonsiliasi, Cash Flow, Equity, halaman aktif, agenda, reminder, Pomodoro, serta membantu navigasi ACMS secara lokal. Aku juga sudah punya General Conversation, Warmth, Life-stage & Emotional Support Intelligence untuk ngobrol santai dan memberi advice keuangan umum tanpa menimpa data ACMS. Pencatatan transaksi baru, pembuatan Treasury, saldo awal/aktual, serta pembuatan agenda/reminder aktif dan langsung dijalankan bila datanya lengkap; Fifi juga dapat membaca agenda/reminder berdasarkan tanggal atau rentang. Edit reversible langsung dijalankan bila target/perubahannya jelas dan Undo tersedia; hapus berisiko tinggi tetap melalui Risk Gate; aksi irreversible tetap UI handoff.";
    return beginTeachingTriage(routedText);
  }

  function structuredVocativeTurn(text){
    const raw=String(text||"").trim();
    const match=raw.match(/^\s*(?:fifi|fi)\s*(?:(?:[,.:;!?-]+\s*)|\s+)(?:tolong\s+)?(.+)$/i);
    if(!match?.[1])return {text:raw,plan:null,structured:false};
    const candidate=String(match[1]||"").trim();
    if(!candidate)return {text:raw,plan:null,structured:false};
    const plan=language()?.plan?.(candidate)||null;
    const domain=String(plan?.domain||"GENERAL").toUpperCase();
    const mode=String(plan?.mode||"").toUpperCase();
    const normalized=normalize(candidate);
    const structuredByPlan=Boolean(plan&&(domain!=="GENERAL"||["MUTATE","READ","HOW_TO","SETTINGS","ANALYZE","COMPARE","EXPLAIN","TROUBLESHOOT","NAVIGATE"].includes(mode)));
    const structuredByIntent=writeIntent(candidate)||/\b(?:saldo|treasury|transaksi|kategori|utang|piutang|investasi|cash flow|equity|agenda|reminder|ingatkan|kalender|podomoro|musik|music|lagu|papan fokus|buka|edit|ubah|hapus|undo|transfer rutin|laporan)\b/.test(normalized);
    return structuredByPlan||structuredByIntent ? {text:candidate,plan,structured:true} : {text:raw,plan:null,structured:false};
  }

  async function authoritativeAnswer(text,{userMessage=null,plan=null,memory=undefined,assessment=null}={}){
    const clean=String(text||"").trim();
    if(!clean)return Object.freeze({handled:false,reply:null});
    const decision=assessment||assessArbitration(clean,{plan,memory});
    if(decision.lane!==ARBITRATION_LANES.LOCAL_AUTHORITATIVE)return Object.freeze({handled:false,reply:null,plan:decision.plan,arbitration:decision});
    currentTurnUserMessage=userMessage||null;
    try{
      conversationContext()?.observeUserTurn?.();
      const options={authoritativeOnly:true,allowPersonaCore:decision.reason==="persona_core",allowRecentRecall:decision.reason==="fifi_session_recall"};
      if(memory!==undefined)options.memory=memory;
      const reply=await localAnswer(decision.routed_text||clean,decision.plan,options);
      if(reply===null||reply===undefined||String(reply).trim()==="")return Object.freeze({handled:false,reply:null,plan:decision.plan,arbitration:decision});
      if(decision.plan)language()?.commit?.(decision.plan);
      conversationContext()?.observeAssistantReply?.(reply);
      return Object.freeze({handled:true,reply:String(reply),plan:decision.plan,engine:"acms-local-authoritative",arbitration:decision});
    }catch(error){
      const reply=errorText(error);
      return Object.freeze({handled:true,reply:String(reply),error_code:error?.code||"LOCAL_ENGINE_ERROR",engine:"acms-local-authoritative",arbitration:decision});
    }finally{currentTurnUserMessage=null;}
  }

  async function answer(text,{userMessage=null,plan:providedPlan=null,memory=undefined}={}){
    const clean=String(text||"").trim();
    if(!clean)return Object.freeze({handled:false,reply:null});
    currentTurnUserMessage=userMessage||null;
    try{
      conversationContext()?.observeUserTurn?.();
      const vocative=structuredVocativeTurn(clean);
      const routed=vocative.structured?vocative.text:clean;
      const plan=providedPlan||vocative.plan || language()?.plan?.(routed) || null;
      const options={};if(memory!==undefined)options.memory=memory;
      const reply=await localAnswer(routed,plan,options);
      if(reply===null||reply===undefined||String(reply).trim()==="")return Object.freeze({handled:false,reply:null,plan});
      if(plan)language()?.commit?.(plan);
      conversationContext()?.observeAssistantReply?.(reply);
      return Object.freeze({handled:true,reply:String(reply),plan,engine:"acms-generic-local"});
    }catch(error){
      const reply=errorText(error);
      return Object.freeze({handled:true,reply:String(reply),error_code:error?.code||"LOCAL_ENGINE_ERROR",engine:"acms-generic-local"});
    }finally{currentTurnUserMessage=null;}
  }

  function reset(){
    resetPersonalFlow();
    language()?.resetContext?.();
    generalConversation()?.resetContext?.();
    safetyRouter()?.resetContext?.();
    conversationContext()?.resetConversationState?.();
    transactionWrite()?.clearPending?.();
    coreFinancialWrite()?.clearPending?.();
    calendarWrite()?.clearPending?.();
    universalCapabilities()?.clearPending?.();
    highRiskActions()?.clearPending?.();
    window.ACMSCompanionUndoJournal?.clear?.();
  }

  window.ACMSCompanionFifiGenericEngine=Object.freeze({
    version:VERSION, answer, authoritativeAnswer, assessArbitration, arbitrationLanes:ARBITRATION_LANES, reset, preparePersonalTurn, takeAssistantPersonalMeta, cancelPendingProtectedFlow,
    getState:()=>Object.freeze({ready:true,provider_optional:true,arbitration:"hybrid-confidence",memory_layer:"fifi_personal_plus_canonical",persona_core:true,fafa_memory_isolated:true,capability_registry:window.ACMSCompanionCapabilityRegistry?.userSummary?.()||null})
  });
})();
