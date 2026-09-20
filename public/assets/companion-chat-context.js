(() => {
  "use strict";

  const VERSION = "m3a-integrated-context-r1-fast-exec-c2-comp-music-001";
  const REFERENCE_TTL_MS = 5 * 60 * 1000;
  const REFERENCE_MAX_TURNS = 8;
  const EXPECTED_TTL_MS = 3 * 60 * 1000;
  const conversation = { turn:0, expected:null, reference:null };

  function capturedAt() { return new Date().toISOString(); }
  function norm(value){
    return String(value||"").normalize("NFKC").toLocaleLowerCase("id-ID")
      .replace(/[’']/g,"'").replace(/[^\p{L}\p{N}\s.!?'-]/gu," ").replace(/\s+/g," ").trim();
  }
  function money(value){
    const n=Number(value)||0;
    try{return bridge()?.formatMoney?.(n)||`Rp${n.toLocaleString("id-ID")}`;}catch(_){return`Rp${n.toLocaleString("id-ID")}`;}
  }
  function bridge() {
    const value = window.ACMS_APP_BRIDGE;
    if (!value) throw Object.assign(new Error("Runtime ACMS belum tersedia."), { code:"RUNTIME_DATA_UNAVAILABLE" });
    return value;
  }
  function safeBridge(){try{return window.ACMS_APP_BRIDGE||null;}catch(_){return null;}}

  function classifyIntent(text) {
    const value=String(text||"").toLocaleLowerCase("id-ID");
    if (/\b(saldo|balance)\b/.test(value)) return "finance_balance";
    if (/\b(treasury|rekening|akun keuangan)\b/.test(value) && /\b(apa|mana|daftar|list|punya|saya|aku)\b/.test(value)) return "finance_accounts";
    if (/\b(arus kas|cash\s*flow)\b/.test(value)) return "finance_cashflow";
    if (/\b(ekuitas|equity)\b/.test(value)) return "finance_equity";
    if (/\b(pengeluaran terbesar|pengeluaran paling besar|largest expense)\b/.test(value)) return "finance_largest_expense";
    if (/\b(pemasukan|pengeluaran|transaksi|keuangan|dividen|utang|piutang|investasi)\b/.test(value)) return "finance_general";
    if (/\b(layar|halaman|tab apa|sedang buka|lagi buka|posisi aplikasi)\b/.test(value)) return "runtime_status";
    if (/\b(jadwal|agenda|kalender|calendar)\b/.test(value)) return "calendar";
    if (/\b(laporan|report|ekspor|export|excel|xlsx|audit laporan|audit keuangan)\b/.test(value)) return "report";
    if (/\b(grafik|chart|diagram|analisis grafik|analisis chart)\b/.test(value)) return "chart";
    if (/\b(reminder|pengingat|notifikasi)\b/.test(value)) return "reminder";
    if (/\b(podomoro|pomodoro|fokus timer|timer fokus)\b/.test(value)) return "pomodoro";
    if (/\b(musik|music|lagu|audio latar|background music)\b/.test(value)) return "music";
    if (/\b(buka|pindah|navigasi)\b/.test(value)) return "navigation";
    return "general";
  }

  function getRuntimeStatus() {
    const app = bridge();
    const user = app.getCurrentUser?.() || null;
    const companion = window.ACMSFocusCompanion?.getState?.() || null;
    return Object.freeze({
      authenticated: Boolean(user?.id),
      demo_mode: Boolean(app.isDemoMode?.()),
      active_tab: app.getActiveTab?.() || null,
      companion_view: companion?.currentView || null,
      captured_at: capturedAt(),
      source: "acms-runtime"
    });
  }

  function getFinanceContext() {
    const app = bridge();
    const snapshot = app.getCompanionFinanceSnapshot?.();
    if (!snapshot) throw Object.assign(new Error("Snapshot keuangan runtime belum tersedia."), { code:"RUNTIME_DATA_UNAVAILABLE" });
    return snapshot;
  }

  async function getCalendarContext(date) {
    if (!window.ACMSFocusCalendar) throw Object.assign(new Error("Kalender Companion belum tersedia."), { code:"UNAVAILABLE" });
    return window.ACMSFocusCalendar.getEventsForDate?.(date) || [];
  }

  function getReminderContext() { return window.ACMSReminder?.getState?.() || null; }
  function getPomodoroContext() { return { state:window.ACMSFocusPomodoro?.getState?.() || null, settings:window.ACMSFocusPomodoro?.getSettings?.() || null }; }

  // RC35L-R3C6-R1 — session-only conversational continuity.
  function observeUserTurn(){
    conversation.turn+=1;
    if(conversation.reference && (Date.now()-conversation.reference.created_at>REFERENCE_TTL_MS || conversation.turn-conversation.reference.turn>REFERENCE_MAX_TURNS))conversation.reference=null;
    if(conversation.expected && Date.now()-conversation.expected.created_at>EXPECTED_TTL_MS)conversation.expected=null;
  }
  function expectReply(kind,meta={}){
    conversation.expected={kind:String(kind||""),topic:String(meta.topic||""),question:String(meta.question||""),created_at:Date.now(),turn:conversation.turn};
  }
  function clearExpectedReply(){conversation.expected=null;}
  function observeAssistantReply(reply){
    const value=norm(reply);
    if(!value.includes("?"))return;
    if(/\b(apa kabar+|kamu(?: sendiri)? gimana+|hari kamu gimana+|gimana+ hari ini+)\b/.test(value)){
      expectReply("USER_WELLBEING",{topic:"wellbeing",question:String(reply||"")});
    }
  }
  function answerExpectedReply(text){
    const e=conversation.expected;if(!e)return null;
    if(Date.now()-e.created_at>EXPECTED_TTL_MS){conversation.expected=null;return null;}
    const n=norm(text).replace(/[.!?]+$/g,"").trim();
    if(e.kind!=="USER_WELLBEING")return null;
    const commandCue=/\b(catat|buat|bikin|hapus|delete|ubah|edit|saldo|treasury|rekening|reminder|agenda|transfer|transaksi|buka|finalisasi|undo|arsipkan)\b/;
    if(commandCue.test(n))return null;
    let reply=null;
    if(/^(?:alhamdulillah\s+)?(?:baik|baik kok|baik banget|oke|aman|sehat|fine|lumayan baik)$/.test(n)){
      const pool=["Syukurlahh 😆 seneng dengernyaa. Hari ini lagi santai atau ada yang dikerjain?","Alhamdulillahh, seneng dengernyaa 😆 hari ini lagi sibuk apa santai?","Goodd ehehe 😆 ada cerita seru hari ini nggak?"];
      reply=pool[(conversation.turn+String(text||"").length)%pool.length];
    }else if(/^(?:lumayan|biasa aja|biasa saja|gitu gitu aja|gitu-gitu aja)$/.test(n)){
      reply="Lumayann yaa 😆 ada yang bikin harinya biasa aja atau memang lagi santai?";
    }else if(/^(?:nggak|ga|gak|enggak|tidak)\s+(?:baik|oke)$|^(?:buruk|capek|capek banget|lelah|berat|kacau)$/.test(n)){
      reply="Aduhh :( kenapaa? Kalau mau cerita, Fifi dengerin kokk.";
    }
    if(reply)conversation.expected=null;
    return reply;
  }

  function cleanEntity(entity){
    if(!entity||typeof entity!=="object")return null;
    const out={};
    for(const [k,v] of Object.entries(entity)){
      if(["string","number","boolean"].includes(typeof v)||v===null)out[k]=v;
    }
    return out;
  }
  function setConversationalReference(reference){
    if(!reference||typeof reference!=="object")return null;
    const entity=cleanEntity(reference.entity||reference.target||reference);
    if(!entity)return null;
    conversation.reference={type:String(reference.type||reference.entity_type||"entity"),action:String(reference.action||""),entity,created_at:Date.now(),turn:conversation.turn};
    return getConversationalReference();
  }
  function getConversationalReference(){
    const ref=conversation.reference;
    if(!ref)return null;
    if(Date.now()-ref.created_at>REFERENCE_TTL_MS || conversation.turn-ref.turn>REFERENCE_MAX_TURNS){conversation.reference=null;return null;}
    return Object.freeze({type:ref.type,action:ref.action,entity:Object.freeze({...ref.entity}),created_at:ref.created_at,turn:ref.turn});
  }
  function clearConversationalReference(){conversation.reference=null;}
  function accountName(id){
    if(!id)return"";
    const snap=safeBridge()?.getSnapshot?.()||safeBridge()?.getCompanionFinanceSnapshot?.()||{};
    return (snap.accounts||[]).find(x=>String(x.id)===String(id))?.name||"";
  }
  function transactionSummary(entity){
    const purpose=entity.purpose||entity.category_name||entity.transaction_type||"transaksi";
    const from=entity.from_account_name||accountName(entity.from_account_id);
    const to=entity.to_account_name||accountName(entity.to_account_id);
    const flow=from&&to?`${from} ke ${to}`:from?`dari ${from}`:to?`ke ${to}`:"";
    const date=entity.transaction_date||entity.date||"";
    return `${purpose}${entity.amount!=null?` ${money(entity.amount)}`:""}${flow?` ${flow}`:""}${date?` tanggal ${date}`:""}`.replace(/\s+/g," ").trim();
  }
  function describeConversationalReference(reference=getConversationalReference()){
    if(!reference)return"";const e=reference.entity||{};
    if(reference.type==="transaction")return transactionSummary(e);
    if(reference.type==="treasury")return `Treasury ${e.name||"tersebut"}`;
    if(reference.type==="category")return `kategori ${e.name||"tersebut"}`;
    if(reference.type==="recurring")return `transfer rutin ${e.name||"tersebut"}${e.amount!=null?` ${money(e.amount)}`:""}`;
    if(reference.type==="calendar")return `${e.alarmEnabled?"reminder":"agenda"} ${e.title||"tersebut"}${e.date?` tanggal ${e.date}`:""}${e.startTime?` jam ${e.startTime}`:""}`;
    if(reference.type==="focus")return `catatan Papan Fokus ${e.title||e.content||"tersebut"}`;
    return"hal yang tadi";
  }
  function answerReferenceQuery(text){
    const ref=getConversationalReference();if(!ref)return null;
    const n=norm(text).replace(/[.!?]+$/g,"").trim();
    const cue=/\b(yang tadi|tadi|itu|tersebut|berapa tadi|tanggal berapa|kapan|rekening mana|treasury mana|belanja apa|belanjanya apa|apa belanjanya|buat apa|untuk apa|kepentingan|keperluan|kategori apa|dari mana|ke mana)\b/;
    if(!cue.test(n))return null;
    const e=ref.entity||{};
    if(ref.type==="transaction"){
      if(/\b(belanja apa|belanjanya apa|apa belanjanya|buat apa|untuk apa|kepentingan|keperluan|apa memangnya)\b/.test(n))return`Kepentingannya tercatat sebagai “${e.purpose||e.category_name||e.transaction_type||"tidak ada keterangan"}”.`;
      if(/\b(tanggal berapa|kapan|tanggalnya)\b/.test(n))return`Tanggal transaksi yang tadi ${e.transaction_date||e.date||"tidak tercatat"}.`;
      if(/\b(berapa|nominal)\b/.test(n))return`Nominal transaksi yang tadi ${money(e.amount)}.`;
      if(/\b(kategori apa|kategorinya)\b/.test(n))return`Kategorinya ${e.category_name?`“${e.category_name}”`:"belum tercatat"}.`;
      if(/\b(dari.*(?:rekening|treasury|mana)|pakai.*(?:rekening|treasury)|asalnya)\b/.test(n))return`Transaksi yang tadi berasal dari ${e.from_account_name||accountName(e.from_account_id)||"Treasury yang tidak teridentifikasi"}.`;
      if(/\b(ke.*(?:rekening|treasury|mana)|tujuannya)\b/.test(n))return`Tujuan transaksi yang tadi ${e.to_account_name||accountName(e.to_account_id)||"tidak memiliki Treasury tujuan"}.`;
      return`Yang tadi adalah transaksi ${transactionSummary(e)}.`;
    }
    if(ref.type==="treasury")return`Yang tadi adalah Treasury ${e.name||"tersebut"}${e.kind?` (${e.kind==="investment"?"Investasi":"Dana likuid"})`:""}.`;
    if(ref.type==="category")return`Yang tadi adalah kategori ${e.name||"tersebut"}${e.group_kind?` dengan jenis ${e.group_kind}`:""}.`;
    if(ref.type==="recurring")return`Yang tadi adalah transfer rutin ${e.name||"tersebut"}${e.amount!=null?` sebesar ${money(e.amount)}`:""}${e.due_day?` setiap tanggal ${e.due_day}`:""}.`;
    if(ref.type==="calendar")return`Yang tadi adalah ${e.alarmEnabled?"reminder":"agenda"} “${e.title||"tanpa judul"}”${e.date?` tanggal ${e.date}`:""}${e.startTime?` jam ${e.startTime}`:""}.`;
    if(ref.type==="focus")return`Yang tadi adalah catatan Papan Fokus “${e.title||e.content||"tanpa judul"}”.`;
    return`Yang tadi adalah ${describeConversationalReference(ref)}.`;
  }
  function resetConversationState(){conversation.turn=0;conversation.expected=null;conversation.reference=null;}
  function getConversationState(){return Object.freeze({turn:conversation.turn,expected:conversation.expected?Object.freeze({...conversation.expected}):null,reference:getConversationalReference()});}

  window.ACMSCompanionContext = Object.freeze({
    version:VERSION, classifyIntent, getRuntimeStatus, getFinanceContext, getCalendarContext, getReminderContext, getPomodoroContext,
    observeUserTurn,observeAssistantReply,expectReply,clearExpectedReply,answerExpectedReply,
    setConversationalReference,getConversationalReference,clearConversationalReference,describeConversationalReference,answerReferenceQuery,
    resetConversationState,getConversationState
  });
})();
