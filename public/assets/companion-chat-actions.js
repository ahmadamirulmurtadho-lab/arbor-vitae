(() => {
  "use strict";

  const VERSION = "r4-financial-interpretation-r1-fast-exec-c2-comp-multi-001-cal-001-comp-music-001-arch-cleanup-001";
  const MAX_TRANSACTION_RESULTS = 40;
  const registry = () => window.ACMSCompanionCapabilityRegistry;
  const PROVIDER_TO_CANONICAL = registry()?.providerToCanonical?.() || {};
  const CANONICAL = registry()?.canonicalTools?.() || new Set();
  const INFLOW_TYPES = new Set(["income","debt_increase","receivable_payment","dividend_income"]);
  const OUTFLOW_TYPES = new Set(["expense","debt_payment","loan_given"]);
  const VALID_TX_TYPES = new Set(["income","expense","transfer","valuation","debt_increase","debt_payment","loan_given","receivable_payment","dividend_income"]);
  const VALID_TABS = new Set(["focus","dashboard","transactions","balances","report","settings"]);
  const VALID_COMPANION_APPS = new Set(["home","fifi","fafa","podomoro","calendar","settings"]);
  const providerPending = { fifi:null, fafa:null };
  let actionEpoch=0;
  function actionIdentity(){return {owner:String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||""),demo:Boolean(window.ACMS_APP_BRIDGE?.isDemoMode?.()),generation:window.ACMS_APP_BRIDGE?.getSessionGeneration?.(),epoch:actionEpoch};}
  function sameActionIdentity(identity){const current=actionIdentity();return identity&&identity.owner===current.owner&&identity.demo===current.demo&&identity.generation===current.generation&&identity.epoch===current.epoch;}
  function assertActionIdentity(identity){if(!sameActionIdentity(identity))throw acmsError("SESSION_CHANGED","Akun atau sesi berubah. Ulangi permintaan dari akun yang sedang masuk.");}
  function invalidateActions(){actionEpoch++;providerPending.fifi=null;providerPending.fafa=null;actionPlanLedger.clear();}
  const ACTION_PLAN_RETRY_WINDOW_MS = 120000;
  const MAX_ACTION_PLAN_LEDGER = 40;
  const actionPlanLedger = new Map();
  const CONFIRM_RE = /^(iya|ya|yes|oke|ok|sip|gas|lanjut|konfirmasi|setuju|simpan|catat|jalankan|lakukan|iya simpan|ya simpan|oke simpan)$/i;
  const STRONG_CONFIRM_RE = /^(konfirmasi|konfirmasi hapus|konfirmasi finalisasi|konfirmasi buka kembali|ya,? lanjut|iya,? lanjut|lanjutkan)$/i;
  const CANCEL_RE = /^(batal|cancel|jangan|tidak jadi|ga jadi|gak jadi|nggak jadi|stop)$/i;

  function now() { return new Date().toISOString(); }
  function num(value) { const n = Number(value); return Number.isFinite(n) ? n : 0; }
  function iso(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : ""; }
  function compareISO(a,b) { return String(a || "").localeCompare(String(b || "")); }
  function clampLimit(value, fallback = 10, max = MAX_TRANSACTION_RESULTS) {
    const n = Math.trunc(Number(value));
    return Number.isFinite(n) ? Math.max(1, Math.min(max, n)) : fallback;
  }
  function cleanText(value, max = 200) { return String(value || "").trim().slice(0,max); }

  function acmsError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function contextMeta(capturedAt = null) {
    return Object.freeze({ captured_at:capturedAt || now(), source:"acms-runtime", network_refetch:false });
  }

  function ok(call, canonical, data, capturedAt = null) {
    return Object.freeze({
      kind:"tool_result",
      call_id:String(call.call_id || ""),
      provider_name:String(call.tool || ""),
      tool:canonical,
      ok:true,
      data,
      error:null,
      context:contextMeta(capturedAt)
    });
  }

  function fail(call, canonical, error, capturedAt = null) {
    const code = CANONICAL.has(canonical) ? (error?.code || "UNAVAILABLE") : "TOOL_NOT_ALLOWED";
    const messageByCode = {
      AUTH_REQUIRED:"Login diperlukan untuk menggunakan Companion.",
      INVALID_ARGUMENT:"Argumen tool tidak valid.",
      TOOL_NOT_ALLOWED:"Tool tidak diizinkan oleh ACMS.",
      RUNTIME_DATA_UNAVAILABLE:"Data yang diminta belum tersedia pada runtime ACMS yang sedang termuat.",
      NOT_FOUND:"Data yang diminta tidak ditemukan pada runtime ACMS.",
      AMBIGUOUS_REFERENCE:"Referensi terlalu ambigu. Minta pengguna memperjelas pilihan.",
      UNAVAILABLE:"Fitur yang diminta belum tersedia.",
      DEMO_RESTRICTION:"Aksi ini dibatasi pada Mode Demo.",
      WRITE_FAILED:"Perubahan gagal disimpan melalui canonical owner.",
      CONFIRMATION_REQUIRED:"Aksi ini memerlukan preview dan konfirmasi eksplisit sebelum dijalankan.",
      STRONG_CONFIRMATION_REQUIRED:"Aksi berisiko tinggi ini memerlukan konfirmasi kedua yang eksplisit.",
      HAS_REFERENCES:"Data ini masih dipakai oleh data lain dan tidak aman dihapus.",
      REOPEN_NOT_ALLOWED:"Periode ini tidak aman untuk dibuka kembali."
    };
    return Object.freeze({
      kind:"tool_result",
      call_id:String(call.call_id || ""),
      provider_name:String(call.tool || ""),
      tool:canonical || String(call.tool || ""),
      ok:false,
      data:null,
      error:Object.freeze({ code, message:messageByCode[code] || "Tool ACMS tidak dapat dijalankan." }),
      context:contextMeta(capturedAt)
    });
  }

  function financeSnapshot() {
    const snapshot = window.ACMSCompanionContext?.getFinanceContext?.();
    if (!snapshot?.period) throw acmsError("RUNTIME_DATA_UNAVAILABLE", "Snapshot finance tidak tersedia.");
    return snapshot;
  }

  function runtimeStatus() {
    const status = window.ACMSCompanionContext?.getRuntimeStatus?.();
    if (!status?.authenticated) throw acmsError("AUTH_REQUIRED", "Login diperlukan.");
    return status;
  }

  function normalize(value) { return cleanText(value,160).toLocaleLowerCase("id-ID"); }

  function resolveByIdOrName(items, { id, name }, label) {
    const list = Array.isArray(items) ? items : [];
    if (id) {
      const exact = list.find((item) => String(item.id) === String(id));
      if (!exact) throw acmsError("NOT_FOUND", `${label} tidak ditemukan.`);
      return exact;
    }
    const query = normalize(name);
    if (!query) throw acmsError("INVALID_ARGUMENT", `${label} wajib ditentukan.`);
    const exact = list.filter((item) => normalize(item.name) === query);
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) throw acmsError("AMBIGUOUS_REFERENCE", `${label} ambigu.`);
    const partial = list.filter((item) => normalize(item.name).includes(query) || query.includes(normalize(item.name)));
    if (partial.length === 1) return partial[0];
    if (partial.length > 1) throw acmsError("AMBIGUOUS_REFERENCE", `${label} ambigu.`);
    throw acmsError("NOT_FOUND", `${label} tidak ditemukan.`);
  }

  function resolveAccount(snapshot, args = {}) {
    return resolveByIdOrName(snapshot.accounts, {
      id: args.account_id || args.accountId,
      name: args.account_name || args.account || args.accountName
    }, "Treasury");
  }

  function resolveCategory(snapshot, args = {}) {
    const id = args.category_id || args.categoryId;
    const name = args.category_name || args.category || args.categoryName;
    if (!id && !name) return null;
    return resolveByIdOrName(snapshot.categories, { id, name }, "Kategori");
  }

  function requestedRange(args, snapshot) {
    const period = snapshot.period;
    const start = iso(args.start_date || args.startDate) || period.start;
    const end = iso(args.end_date || args.endDate) || period.end;
    if (!start || !end || compareISO(start,end) > 0) throw acmsError("INVALID_ARGUMENT", "Rentang tanggal tidak valid.");
    const loaded = snapshot.loaded_transaction_range || { start:period.start, end:period.end };
    if ((loaded.start && compareISO(start,loaded.start) < 0) || (loaded.end && compareISO(end,loaded.end) > 0)) {
      throw acmsError("RUNTIME_DATA_UNAVAILABLE", "Rentang transaksi belum termuat di runtime.");
    }
    return { start, end };
  }

  function accountName(snapshot, id) { return snapshot.accounts?.find((item) => item.id === id)?.name || null; }
  function categoryName(snapshot, id) { return snapshot.categories?.find((item) => item.id === id)?.name || null; }

  function minimalTransaction(snapshot, tx) {
    return Object.freeze({
      id: tx.id,
      date: tx.transaction_date || null,
      type: tx.transaction_type || null,
      amount: num(tx.amount),
      from_account_id: tx.from_account_id || null,
      from_account_name: accountName(snapshot, tx.from_account_id),
      to_account_id: tx.to_account_id || null,
      to_account_name: accountName(snapshot, tx.to_account_id),
      category_id: tx.category_id || null,
      category_name: categoryName(snapshot, tx.category_id),
      purpose: tx.purpose ? cleanText(tx.purpose,220) : null
    });
  }

  function filteredTransactions(snapshot, args = {}) {
    const range = requestedRange(args, snapshot);
    const account = (args.account || args.account_id || args.account_name) ? resolveAccount(snapshot,args) : null;
    const category = (args.category || args.category_id || args.category_name) ? resolveCategory(snapshot,args) : null;
    const type = cleanText(args.transaction_type || args.type,60);
    if (type && !VALID_TX_TYPES.has(type)) throw acmsError("INVALID_ARGUMENT", "Jenis transaksi tidak valid.");
    const query = normalize(args.text);
    return (snapshot.transactions || []).filter((tx) => {
      const date = tx.transaction_date || "";
      if (compareISO(date,range.start) < 0 || compareISO(date,range.end) > 0) return false;
      if (type && tx.transaction_type !== type) return false;
      if (account && tx.from_account_id !== account.id && tx.to_account_id !== account.id) return false;
      if (category && tx.category_id !== category.id) return false;
      if (query) {
        const haystack = normalize([tx.purpose,tx.notes,tx.evaluation,tx.reconciliation_plan,categoryName(snapshot,tx.category_id),accountName(snapshot,tx.from_account_id),accountName(snapshot,tx.to_account_id)].filter(Boolean).join(" "));
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }

  function summarize(snapshot, args = {}) {
    const transactions = filteredTransactions(snapshot,args);
    let income = 0, expense = 0, valuation = 0;
    const categories = new Map();
    for (const tx of transactions) {
      const amount = num(tx.amount);
      if (INFLOW_TYPES.has(tx.transaction_type)) income += amount;
      if (OUTFLOW_TYPES.has(tx.transaction_type)) expense += amount;
      if (tx.transaction_type === "valuation") valuation += amount * num(tx.valuation_direction || 1);
      const name = categoryName(snapshot,tx.category_id) || "Tanpa kategori";
      if (!categories.has(name)) categories.set(name,{ category:name, income:0, expense:0, count:0 });
      const row = categories.get(name); row.count += 1;
      if (INFLOW_TYPES.has(tx.transaction_type)) row.income += amount;
      if (OUTFLOW_TYPES.has(tx.transaction_type)) row.expense += amount;
    }
    const out = {
      start_date: requestedRange(args,snapshot).start,
      end_date: requestedRange(args,snapshot).end,
      income,
      expense,
      net_cash: income - expense,
      valuation_effect: valuation,
      transaction_count: transactions.length
    };
    if (String(args.group_by || "") === "category") out.category_breakdown = [...categories.values()].sort((a,b) => b.expense-a.expense || b.income-a.income);
    return out;
  }

  function undoJournal(){return window.ACMSCompanionUndoJournal;}
  function mutationId(prefix="mut"){try{return `${prefix}-${crypto.randomUUID()}`;}catch(_){return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;}}
  function recordOwnedUndo(capabilityId,entityType,entityId,result,label,meta={}){if(result?.duplicate)return null;const before=result?.before??null;if(!before)return null;return undoJournal()?.record?.({capabilityId,entityType,entityId,before,after:result?.after??result?.transaction??result?.treasury??result?.category??result?.recurring??result?.calendar_event??result?.note??null,label,meta});}
  function recordOwnedCreateUndo(capabilityId,entityType,entityId,result,label,meta={}){if(result?.duplicate||!entityId)return null;return undoJournal()?.record?.({capabilityId,entityType,entityId,before:{__created:true},after:result?.transaction??result?.category??result?.recurring??result?.calendar_event??result?.note??result,label,meta});}
  async function executeUndo(args={}){
    const identity=actionIdentity();
    const filter={};if(args.entity_type)filter.entityType=cleanText(args.entity_type,40);if(args.capability_id)filter.capabilityId=cleanText(args.capability_id,80);
    const entry=undoJournal()?.latest?.(filter);if(!entry)throw acmsError("NOT_FOUND","Tidak ada perubahan yang masih dapat di-Undo pada sesi ini.");
    let result=null;const b=entry.before||{},app=window.ACMS_APP_BRIDGE;
    switch(entry.capabilityId){
      case "transaction.create": result=await app?.deleteTransactionCanonical?.({mutation_id:mutationId("undo-tx-create"),transaction_id:entry.entityId});break;
      case "calendar.create_event": result=await window.ACMSFocusCalendar?.deleteEventCanonical?.({mutation_id:mutationId("undo-calendar-create"),event_id:entry.entityId});break;
      case "reminder.create": result=await window.ACMSFocusCalendar?.deleteEventCanonical?.({mutation_id:mutationId("undo-reminder-create"),event_id:entry.entityId});break;
      case "category.create": result=await app?.deleteCategoryCanonical?.({mutation_id:mutationId("undo-category-create"),category_id:entry.entityId});break;
      case "recurring.create": result=await app?.deleteRecurringCanonical?.({mutation_id:mutationId("undo-recurring-create"),recurring_id:entry.entityId});break;
      case "focus.note.create": result=await window.ACMSFocusBoard?.deleteNoteCanonical?.({mutation_id:mutationId("undo-focus-create"),note_id:entry.entityId});break;
      case "transaction.update": result=await app?.updateTransactionCanonical?.({mutation_id:mutationId("undo-tx-update"),transaction_id:entry.entityId,...b});break;
      case "transaction.delete": result=await app?.restoreTransactionCanonical?.({snapshot:b});break;
      case "treasury.update": result=await app?.updateTreasuryCanonical?.({mutation_id:mutationId("undo-treasury-update"),account_id:entry.entityId,name:b.name,kind:b.kind});break;
      case "treasury.set_active": result=await app?.setTreasuryActiveCanonical?.({mutation_id:mutationId("undo-treasury-active"),account_id:entry.entityId,active:b.active!==false});break;
      case "category.update": result=await app?.updateCategoryCanonical?.({mutation_id:mutationId("undo-category-update"),category_id:entry.entityId,name:b.name,group_kind:b.group_kind});break;
      case "category.set_active": result=await app?.setCategoryActiveCanonical?.({mutation_id:mutationId("undo-category-active"),category_id:entry.entityId,active:b.active!==false});break;
      case "category.delete": result=await app?.restoreCategoryCanonical?.({snapshot:b,mappings:entry.meta?.mappings||[]});break;
      case "recurring.update": result=await app?.updateRecurringCanonical?.({mutation_id:mutationId("undo-recurring-update"),recurring_id:entry.entityId,name:b.name,from_account_id:b.from_account_id,to_account_id:b.to_account_id,amount:b.amount,due_day:b.due_day,active:b.active!==false});break;
      case "recurring.delete": result=await app?.restoreRecurringCanonical?.({snapshot:b});break;
      case "calendar.update": result=await window.ACMSFocusCalendar?.updateEventCanonical?.({mutation_id:mutationId("undo-calendar-update"),event_id:entry.entityId,date:b.date,title:b.title,note:b.note,start_time:b.start_time,end_time:b.end_time,alarm_enabled:b.alarm_enabled,alarm_lead_minutes:b.alarm_lead_minutes});break;
      case "calendar.delete": result=await window.ACMSFocusCalendar?.restoreEventCanonical?.({snapshot:b});break;
      case "focus.note.update": result=await window.ACMSFocusBoard?.updateNoteCanonical?.({note_id:entry.entityId,title:b.title,content:b.content,color:b.color,is_pinned:b.is_pinned});break;
      case "focus.note.delete": result=await window.ACMSFocusBoard?.restoreNoteCanonical?.({snapshot:b});break;
      case "period.finalize": result=await window.ACMS_V13?.reopenPeriodCanonical?.({period_start:entry.meta?.period_start||entry.entityId});break;
      default: throw acmsError("UNAVAILABLE","Jenis perubahan ini belum memiliki handler Undo yang aman.");
    }
    assertActionIdentity(identity);
    if(!result)throw acmsError("WRITE_FAILED","Undo tidak dikonfirmasi oleh canonical owner.");undoJournal()?.consume?.(entry.id);return{undone:true,entry_id:entry.id,capability_id:entry.capabilityId,entity_type:entry.entityType,entity_id:entry.entityId,label:entry.label,result};
  }

  async function executeCanonical(canonical, args = {}) {
    const identity=actionIdentity();
    const recordUndo=(...values)=>{assertActionIdentity(identity);return recordOwnedUndo(...values);};
    const recordCreateUndo=(...values)=>{assertActionIdentity(identity);return recordOwnedCreateUndo(...values);};
    const status = runtimeStatus();
    switch (canonical) {
      case "system.get_runtime_status":
        return { ...status, persona:window.ACMSCompanionChatStore?.getPersona?.() || null, local_engine:true, consent:window.ACMSCompanionConsent?.getState?.() || null };

      case "finance.get_active_period": {
        const snapshot = financeSnapshot();
        return { ...snapshot.period, loaded_transaction_range:snapshot.loaded_transaction_range || null };
      }
      case "finance.list_accounts": {
        const snapshot = financeSnapshot();
        return (snapshot.accounts || []).map((account) => ({ id:account.id, name:account.name, kind:account.kind || null, active:account.active !== false }));
      }
      case "finance.get_account_balance": {
        const snapshot = financeSnapshot();
        const account = resolveAccount(snapshot,args);
        const metric = snapshot.summary?.metrics?.find((item) => item.account?.id === account.id);
        if (!metric) throw acmsError("RUNTIME_DATA_UNAVAILABLE", "Metric saldo belum tersedia.");
        const display = metric.actual !== null && metric.actual !== undefined ? num(metric.actual) : num(metric.theoretical);
        return {
          account_id:account.id,
          account_name:account.name,
          balance:display,
          balance_basis:metric.actual !== null && metric.actual !== undefined ? "actual_recorded" : "theoretical_runtime",
          theoretical_balance:num(metric.theoretical),
          actual_balance:metric.actual === null || metric.actual === undefined ? null : num(metric.actual),
          actual_balance_date:metric.actualDate || null,
          period:snapshot.period
        };
      }
      case "finance.get_summary": {
        const snapshot = financeSnapshot();
        return summarize(snapshot,args);
      }
      case "transaction.create": {
        runtimeStatus();
        const writer = window.ACMS_APP_BRIDGE?.createTransactionCanonical;
        if (typeof writer !== "function") throw acmsError("UNAVAILABLE", "Canonical Transaction Write Bridge belum tersedia.");
        const result=await writer(args);
        recordCreateUndo("transaction.create","transaction",result?.transaction?.id,result,"Buat transaksi");
        return result;
      }
      case "transaction.update": {
        runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.updateTransactionCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical transaction update owner belum tersedia.");
        const result=await writer({mutation_id:cleanText(args.mutation_id,160),transaction_id:cleanText(args.transaction_id||args.id,120),transaction_date:iso(args.transaction_date)||undefined,transaction_type:cleanText(args.transaction_type,40)||undefined,amount:args.amount===undefined?undefined:Number(args.amount),from_account_id:args.from_account_id===undefined?undefined:cleanText(args.from_account_id,120),to_account_id:args.to_account_id===undefined?undefined:cleanText(args.to_account_id,120),category_id:args.category_id===undefined?undefined:cleanText(args.category_id,120),purpose:args.purpose===undefined?undefined:cleanText(args.purpose,240),notes:args.notes===undefined?undefined:cleanText(args.notes,1200)});
        recordUndo("transaction.update","transaction",result?.transaction?.id,result,"Edit transaksi");return result;
      }
      case "transaction.delete": {
        runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.deleteTransactionCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical transaction delete owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),transaction_id:cleanText(args.transaction_id||args.id,120)});recordUndo("transaction.delete","transaction",result?.transaction_id,result,"Hapus transaksi");return result;
      }
      case "treasury.update": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.updateTreasuryCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Treasury update owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),account_id:cleanText(args.account_id||args.id,120),name:args.name===undefined?undefined:cleanText(args.name,120),kind:args.kind===undefined?undefined:cleanText(args.kind,20)});recordUndo("treasury.update","treasury",result?.treasury?.id,result,"Ubah Treasury");return result;}
      case "treasury.set_active": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.setTreasuryActiveCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Treasury status owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),account_id:cleanText(args.account_id||args.id,120),active:Boolean(args.active)});recordUndo("treasury.set_active","treasury",result?.treasury?.id,result,result?.treasury?.active===false?"Arsipkan Treasury":"Aktifkan Treasury");return result;}
      case "category.update": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.updateCategoryCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical category update owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),category_id:cleanText(args.category_id||args.id,120),name:args.name===undefined?undefined:cleanText(args.name,120),group_kind:args.group_kind===undefined?undefined:cleanText(args.group_kind,20)});recordUndo("category.update","category",result?.category?.id,result,"Ubah kategori");return result;}
      case "category.set_active": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.setCategoryActiveCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical category status owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),category_id:cleanText(args.category_id||args.id,120),active:Boolean(args.active)});recordUndo("category.set_active","category",result?.category?.id,result,result?.category?.active===false?"Arsipkan kategori":"Aktifkan kategori");return result;}
      case "category.delete": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.deleteCategoryCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical category delete owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),category_id:cleanText(args.category_id||args.id,120)});recordUndo("category.delete","category",result?.category_id,result,"Hapus kategori",{mappings:result?.mappings||[]});return result;}
      case "recurring.update": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.updateRecurringCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical recurring update owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),recurring_id:cleanText(args.recurring_id||args.id,120),name:args.name===undefined?undefined:cleanText(args.name,160),from_account_id:args.from_account_id===undefined?undefined:cleanText(args.from_account_id,120),to_account_id:args.to_account_id===undefined?undefined:cleanText(args.to_account_id,120),amount:args.amount===undefined?undefined:Number(args.amount),due_day:args.due_day===undefined?undefined:Number(args.due_day),active:args.active===undefined?undefined:Boolean(args.active)});recordUndo("recurring.update","recurring",result?.recurring?.id,result,"Ubah transfer rutin");return result;}
      case "recurring.delete": {runtimeStatus();const writer=window.ACMS_APP_BRIDGE?.deleteRecurringCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical recurring delete owner belum tersedia.");const result=await writer({mutation_id:cleanText(args.mutation_id,160),recurring_id:cleanText(args.recurring_id||args.id,120)});recordUndo("recurring.delete","recurring",result?.recurring_id,result,"Hapus transfer rutin");return result;}
      case "calendar.update": {runtimeStatus();const api=window.ACMSFocusCalendar;if(!api?.updateEventCanonical)throw acmsError("UNAVAILABLE","Canonical Calendar update owner belum tersedia.");const result=await api.updateEventCanonical({mutation_id:cleanText(args.mutation_id,160),event_id:cleanText(args.event_id||args.id,120),title:args.title===undefined?undefined:cleanText(args.title,160),note:args.note===undefined?undefined:cleanText(args.note,1200),date:args.date===undefined?undefined:iso(args.date),start_time:args.start_time===undefined?undefined:cleanText(args.start_time,5),end_time:args.end_time===undefined?undefined:cleanText(args.end_time,5),alarm_enabled:args.alarm_enabled===undefined?undefined:Boolean(args.alarm_enabled),alarm_lead_minutes:args.alarm_lead_minutes===undefined?undefined:Number(args.alarm_lead_minutes),schedule_type:args.schedule_type===undefined?undefined:cleanText(args.schedule_type,16)});recordUndo("calendar.update","calendar",result?.id,result,"Ubah agenda/reminder");return result;}
      case "calendar.delete": {runtimeStatus();const api=window.ACMSFocusCalendar;if(!api?.deleteEventCanonical)throw acmsError("UNAVAILABLE","Canonical Calendar delete owner belum tersedia.");const result=await api.deleteEventCanonical({mutation_id:cleanText(args.mutation_id,160),event_id:cleanText(args.event_id||args.id,120)});recordUndo("calendar.delete","calendar",result?.id,result,"Hapus agenda/reminder");return result;}
      case "focus.note.update": {runtimeStatus();const api=window.ACMSFocusBoard;if(!api?.updateNoteCanonical)throw acmsError("UNAVAILABLE","Canonical Focus update owner belum tersedia.");const result=await api.updateNoteCanonical({mutation_id:cleanText(args.mutation_id,160),note_id:cleanText(args.note_id||args.id,120),title:args.title===undefined?undefined:cleanText(args.title,160),content:args.content===undefined?undefined:cleanText(args.content,4000),color:args.color===undefined?undefined:cleanText(args.color,20),is_pinned:args.is_pinned===undefined?undefined:Boolean(args.is_pinned)});recordUndo("focus.note.update","focus_note",result?.note?.id,result,"Ubah catatan Papan Fokus");return result;}
      case "focus.note.delete": {runtimeStatus();const api=window.ACMSFocusBoard;if(!api?.deleteNoteCanonical)throw acmsError("UNAVAILABLE","Canonical Focus delete owner belum tersedia.");const result=await api.deleteNoteCanonical({mutation_id:cleanText(args.mutation_id,160),note_id:cleanText(args.note_id||args.id,120)});recordUndo("focus.note.delete","focus_note",result?.note_id,result,"Hapus catatan Papan Fokus");return result;}
      case "period.finalize": {runtimeStatus();const api=window.ACMS_V13;if(!api?.finalizePeriodCanonical)throw acmsError("UNAVAILABLE","Canonical period finalize owner belum tersedia.");return await api.finalizePeriodCanonical(args);}
      case "period.reopen": {runtimeStatus();const api=window.ACMS_V13;if(!api?.reopenPeriodCanonical)throw acmsError("UNAVAILABLE","Canonical period reopen owner belum tersedia.");return await api.reopenPeriodCanonical({...args,period_start:iso(args.period_start)});}
      case "undo.last": {runtimeStatus();return await executeUndo(args);}

      case "finance.search_transactions": {
        const snapshot = financeSnapshot();
        const all = filteredTransactions(snapshot,args).sort((a,b) => compareISO(b.transaction_date,a.transaction_date) || String(b.created_at||"").localeCompare(String(a.created_at||"")));
        const limit = clampLimit(args.limit,12);
        return { transactions:all.slice(0,limit).map((tx)=>minimalTransaction(snapshot,tx)), matched_count:all.length, truncated:all.length>limit };
      }
      case "finance.get_transaction_type_summary": {
        const snapshot = financeSnapshot();
        const type = cleanText(args.transaction_type || args.type,60);
        if (!type || !VALID_TX_TYPES.has(type)) throw acmsError("INVALID_ARGUMENT", "Jenis transaksi tidak valid.");
        const transactions = filteredTransactions(snapshot,{ ...args, transaction_type:type });
        const range = requestedRange(args,snapshot);
        const totalAmount = transactions.reduce((sum,tx)=>sum+num(tx.amount),0);
        const signedValuationEffect = type === "valuation"
          ? transactions.reduce((sum,tx)=>sum+num(tx.amount)*num(tx.valuation_direction || 1),0)
          : null;
        return {
          transaction_type:type,
          start_date:range.start,
          end_date:range.end,
          transaction_count:transactions.length,
          total_amount:totalAmount,
          signed_valuation_effect:signedValuationEffect
        };
      }
      case "finance.get_largest_expenses": {
        const snapshot = financeSnapshot();
        const all = filteredTransactions(snapshot,args).filter((tx)=>OUTFLOW_TYPES.has(tx.transaction_type)).sort((a,b)=>num(b.amount)-num(a.amount));
        const limit = clampLimit(args.limit,5,12);
        const range = requestedRange(args,snapshot);
        return { start_date:range.start, end_date:range.end, total_expense:all.reduce((sum,tx)=>sum+num(tx.amount),0), largest:all.slice(0,limit).map((tx)=>minimalTransaction(snapshot,tx)) };
      }
      case "finance.get_cashflow_summary": {
        const api = window.ACMSDashboardHotfix7H;
        if (!api?.getCompanionCashflowSummary) throw acmsError("UNAVAILABLE", "Ringkasan Cash Flow belum tersedia.");
        return api.getCompanionCashflowSummary(args);
      }
      case "finance.get_equity_summary": {
        const api = window.ACMSDashboardHotfix7I;
        if (!api?.getCompanionEquitySummary) throw acmsError("UNAVAILABLE", "Ringkasan Equity belum tersedia.");
        return api.getCompanionEquitySummary(args);
      }
      case "finance.get_planning": {
        const planning=window.ACMS_FINANCE_PLANNING?.getPlanningSnapshot?.();
        if(!planning)throw acmsError("UNAVAILABLE","Finance Planning belum tersedia.");
        return planning;
      }
      case "finance.query": {
        const snapshot = financeSnapshot();
        const engine = window.ACMSCompanionFinanceQuery;
        if (!engine?.execute || !engine?.plan) throw acmsError("UNAVAILABLE", "Finance Query Intelligence belum tersedia.");

        // R4: Gemini sends the user's natural-language finance question here.
        // Convert it to the deterministic local finance plan first instead of treating
        // a raw string as an already-compiled query object. This keeps runtime data
        // authoritative while allowing Gemini to reason over the result.
        const naturalText = cleanText(
          args.text || (typeof args.query === "string" ? args.query : ""),
          800
        );
        const planned = args.query && typeof args.query === "object"
          ? args.query
          : (naturalText ? engine.plan(naturalText,{}) : null);

        if (planned?.kind) {
          const result = engine.execute(planned,snapshot);
          const answerHint = typeof engine.format === "function" ? engine.format(result) : null;
          return {
            ...result,
            requested_text:naturalText || null,
            answer_hint:answerHint || null,
            semantic_state:
              planned.kind === "debt_position" && num(result?.position) === 0 ? "no_debt_recorded" :
              planned.kind === "receivable_position" && num(result?.position) === 0 ? "no_receivable_recorded" :
              null
          };
        }

        // If a finance question is outside the deterministic phrase catalogue, do not
        // fail with "data tidak ditemukan". Give Gemini a compact, authoritative
        // financial runtime context so it can explain the state without inventing data.
        const rich = engine.execute({ kind:"rich_summary" },snapshot);
        const accountRows = (snapshot.summary?.metrics || []).map((metric) => ({
          id:metric.account?.id || null,
          name:metric.account?.name || null,
          kind:metric.account?.kind || null,
          balance:metric.actual !== null && metric.actual !== undefined ? num(metric.actual) : num(metric.theoretical),
          balance_basis:metric.actual !== null && metric.actual !== undefined ? "actual_recorded" : "theoretical_runtime"
        }));
        const typeTotals = {};
        for (const tx of snapshot.summary?.transactions || []) {
          const type = String(tx.transaction_type || "unknown");
          const row = typeTotals[type] || (typeTotals[type] = { count:0, total_amount:0 });
          row.count += 1; row.total_amount += num(tx.amount);
        }
        return {
          query_kind:"general_finance_context",
          requested_text:naturalText || null,
          source:"acms-runtime",
          network_refetch:false,
          period:{...snapshot.period},
          summary:rich,
          accounts:accountRows,
          transaction_type_totals:typeTotals,
          categories:(snapshot.categories || []).map((c)=>({id:c.id,name:c.name,group_kind:c.group_kind,active:c.active!==false})),
          recurring:(window.ACMS_APP_BRIDGE?.getRecurringSnapshot?.() || []).map((r)=>({id:r.id,name:r.name,amount:num(r.amount),due_day:num(r.due_day),active:r.active!==false,from_account_id:r.from_account_id,to_account_id:r.to_account_id})),
          planning:window.ACMS_FINANCE_PLANNING?.getPlanningSnapshot?.() || null,
          interpretation_rule:"Nilai 0, count 0, atau array kosong adalah kondisi runtime yang valid. Jelaskan sebagai tidak ada/tidak memiliki data tercatat, bukan kegagalan membaca."
        };
      }
      case "finance.planning.set": {
        runtimeStatus();
        const writer=window.ACMS_FINANCE_PLANNING?.savePlan;
        if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Finance Planning Write Bridge belum tersedia.");
        const payload={
          account_id:cleanText(args.account_id,120),
          period_start:iso(args.period_start),
          ...(Object.prototype.hasOwnProperty.call(args,"mode")?{mode:cleanText(args.mode,20)}:{}),
          ...(Object.prototype.hasOwnProperty.call(args,"budget_amount")?{budget_amount:Number(args.budget_amount)}:{}),
          ...(Object.prototype.hasOwnProperty.call(args,"budget_is_set")?{budget_is_set:Boolean(args.budget_is_set)}:{}),
          ...(Object.prototype.hasOwnProperty.call(args,"potential_income_amount")?{potential_income_amount:Number(args.potential_income_amount)}:{}),
          ...(Object.prototype.hasOwnProperty.call(args,"potential_income_is_set")?{potential_income_is_set:Boolean(args.potential_income_is_set)}:{})
        };
        return await writer(payload);
      }
      case "treasury.create": {
        runtimeStatus();
        const writer = window.ACMS_APP_BRIDGE?.createTreasuryCanonical;
        if (typeof writer !== "function") throw acmsError("UNAVAILABLE", "Canonical Treasury Write Bridge belum tersedia.");
        const result = await writer({
          mutation_id:cleanText(args.mutation_id,160), name:cleanText(args.name,120), kind:cleanText(args.kind,20)
        });
        if (!result?.treasury?.id) throw acmsError("WRITE_FAILED", "Treasury gagal disimpan melalui canonical owner.");
        return result;
      }
      case "balance.set_opening": {
        runtimeStatus();
        const writer = window.ACMS_APP_BRIDGE?.setOpeningBalanceCanonical;
        if (typeof writer !== "function") throw acmsError("UNAVAILABLE", "Canonical Opening Balance Write Bridge belum tersedia.");
        const result = await writer({
          mutation_id:cleanText(args.mutation_id,160), account_id:cleanText(args.account_id,120), period_start:iso(args.period_start), amount:Number(args.amount)
        });
        if (!result?.balance?.account_id) throw acmsError("WRITE_FAILED", "Saldo awal gagal disimpan melalui canonical owner.");
        return result;
      }
      case "balance.set_actual": {
        runtimeStatus();
        const writer = window.ACMS_APP_BRIDGE?.setActualBalanceCanonical;
        if (typeof writer !== "function") throw acmsError("UNAVAILABLE", "Canonical Actual Balance Write Bridge belum tersedia.");
        const result = await writer({
          mutation_id:cleanText(args.mutation_id,160), account_id:cleanText(args.account_id,120), period_start:iso(args.period_start), amount:Number(args.amount), actual_balance_date:iso(args.actual_balance_date)
        });
        if (!result?.balance?.account_id) throw acmsError("WRITE_FAILED", "Saldo aktual gagal disimpan melalui canonical owner.");
        return result;
      }
      case "category.list": {
        const rows=window.ACMS_APP_BRIDGE?.getCategorySnapshot?.();
        if(!Array.isArray(rows))throw acmsError("UNAVAILABLE","Snapshot kategori belum tersedia.");
        return rows.map(c=>({id:c.id,name:cleanText(c.name,120),group_kind:c.group_kind||"other",active:c.active!==false}));
      }
      case "category.create": {
        runtimeStatus();
        const writer=window.ACMS_APP_BRIDGE?.createCategoryCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Category Write Bridge belum tersedia.");
        const result=await writer({mutation_id:cleanText(args.mutation_id,160),name:cleanText(args.name,120),group_kind:cleanText(args.group_kind||args.group,20)});
        recordCreateUndo("category.create","category",result?.category?.id,result,"Buat kategori");
        return result;
      }
      case "recurring.list": {
        const rows=window.ACMS_APP_BRIDGE?.getRecurringSnapshot?.();
        if(!Array.isArray(rows))throw acmsError("UNAVAILABLE","Snapshot transfer rutin belum tersedia.");
        const snap=financeSnapshot();
        return rows.map(r=>({id:r.id,name:cleanText(r.name,160),from_account_id:r.from_account_id,to_account_id:r.to_account_id,from_account_name:accountName(snap,r.from_account_id),to_account_name:accountName(snap,r.to_account_id),amount:num(r.amount),due_day:num(r.due_day),active:r.active!==false}));
      }
      case "recurring.create": {
        runtimeStatus();
        const writer=window.ACMS_APP_BRIDGE?.createRecurringCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Recurring Write Bridge belum tersedia.");
        const result=await writer({mutation_id:cleanText(args.mutation_id,160),name:cleanText(args.name,160),from_account_id:cleanText(args.from_account_id,120),to_account_id:cleanText(args.to_account_id,120),amount:Number(args.amount),due_day:Number(args.due_day)});
        recordCreateUndo("recurring.create","recurring",result?.recurring?.id,result,"Buat transfer rutin");
        return result;
      }
      case "investment.valuation.create": {
        runtimeStatus();
        const writer=window.ACMS_V13?.createInvestmentValuationCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Investment Valuation owner belum tersedia.");
        return await writer({mutation_id:cleanText(args.mutation_id,160),period_start:args.period_start,expected_revision:args.expected_revision,account_id:cleanText(args.account_id,120),transaction_date:iso(args.transaction_date||args.date),current_value:args.current_value==null?NaN:Number(args.current_value),percent:Number(args.percent),direction:Number(args.direction)});
      }
      case "focus.note.list": {
        runtimeStatus();
        const rows=await window.ACMSFocusBoard?.listNotes?.();if(!Array.isArray(rows))throw acmsError("UNAVAILABLE","Papan Fokus belum tersedia.");return rows;
      }
      case "focus.note.create": {
        runtimeStatus();
        const writer=window.ACMSFocusBoard?.createNoteCanonical;if(typeof writer!=="function")throw acmsError("UNAVAILABLE","Canonical Focus Note owner belum tersedia.");
        const result=await writer({mutation_id:cleanText(args.mutation_id,160),title:cleanText(args.title,160),content:cleanText(args.content,4000),color:cleanText(args.color,20),is_pinned:Boolean(args.is_pinned)});
        recordCreateUndo("focus.note.create","focus_note",result?.note?.id,result,"Buat catatan Papan Fokus");
        return result;
      }
      case "report.export_xlsx": {
        runtimeStatus();
        const exporter=window.ACMS_APP_BRIDGE?.exportTransactionsXlsxCanonical;if(typeof exporter!=="function")throw acmsError("UNAVAILABLE","Canonical report export owner belum tersedia.");return exporter({kind:cleanText(args.kind,20)});
      }
      case "pomodoro.start": { const api=window.ACMSFocusPomodoro;if(!api?.start)throw acmsError("UNAVAILABLE","Pomodoro belum tersedia.");api.start();return{started:true,state:api.getState?.()||null}; }
      case "pomodoro.pause": { const api=window.ACMSFocusPomodoro;if(!api?.pause)throw acmsError("UNAVAILABLE","Pomodoro belum tersedia.");api.pause();return{paused:true,state:api.getState?.()||null}; }
      case "pomodoro.reset": { const api=window.ACMSFocusPomodoro;if(!api?.reset)throw acmsError("UNAVAILABLE","Pomodoro belum tersedia.");api.reset();return{reset:true,state:api.getState?.()||null}; }
      case "music.get_state": {
        runtimeStatus();
        const api=window.ACMS_MUSIC;if(typeof api?.getState!=="function")throw acmsError("UNAVAILABLE","Kontrol musik belum tersedia.");
        return api.getState();
      }
      case "music.set_enabled": {
        runtimeStatus();
        const api=window.ACMS_MUSIC;if(typeof api?.setEnabled!=="function")throw acmsError("UNAVAILABLE","Kontrol musik belum tersedia.");
        if(typeof args.enabled!=="boolean")throw acmsError("INVALID_ARGUMENT","Status musik wajib boolean.");
        return await api.setEnabled(args.enabled,{userGesture:false});
      }
      case "page.get_context": {
        const api = window.ACMSCompanionPageContext;
        if (!api?.getPageContext) throw acmsError("UNAVAILABLE", "Page Context belum tersedia.");
        return api.getPageContext();
      }
      case "chart.get_current_context": {
        const api = window.ACMSCompanionPageContext;
        if (!api) throw acmsError("UNAVAILABLE", "Chart Context belum tersedia.");
        const target = cleanText(args.chart || args.target,40).toLowerCase() || api.currentChartTarget?.("");
        if (target === "cashflow") return api.getCashflowView?.();
        if (target === "equity") return api.getEquityView?.();
        throw acmsError("NOT_FOUND", "Tidak ada grafik Cash Flow/Equity aktif yang dapat dibaca.");
      }
      case "chart.analyze_current": {
        const api = window.ACMSCompanionPageContext;
        if (!api) throw acmsError("UNAVAILABLE", "Chart Intelligence belum tersedia.");
        const target = cleanText(args.chart || args.target,40).toLowerCase() || api.currentChartTarget?.("");
        if (target === "cashflow") return api.analyzeCashflow?.(api.getCashflowView?.());
        if (target === "equity") return api.analyzeEquity?.(api.getEquityView?.());
        throw acmsError("NOT_FOUND", "Tidak ada grafik Cash Flow/Equity aktif yang dapat dianalisis.");
      }
      case "chart.get_model": {
        const api = window.ACMSCompanionPageContext;
        if (!api) throw acmsError("UNAVAILABLE", "Chart Model belum tersedia.");
        const target = cleanText(args.chart || args.target,40).toLowerCase();
        if (target === "cashflow") return api.getCashflowModel?.(args);
        if (target === "equity") return api.getEquityModel?.(args);
        throw acmsError("INVALID_ARGUMENT", "Chart harus ditentukan sebagai cashflow atau equity.");
      }
      case "chart.analyze": {
        const api = window.ACMSCompanionPageContext;
        if (!api) throw acmsError("UNAVAILABLE", "Chart Intelligence belum tersedia.");
        const target = cleanText(args.chart || args.target,40).toLowerCase();
        if (target === "cashflow") return api.analyzeCashflow?.(api.getCashflowModel?.(args));
        if (target === "equity") return api.analyzeEquity?.(api.getEquityModel?.(args));
        throw acmsError("INVALID_ARGUMENT", "Chart harus ditentukan sebagai cashflow atau equity.");
      }
      case "calendar.get_events_for_date": {
        const date = iso(args.date);
        if (!date) throw acmsError("INVALID_ARGUMENT", "Tanggal agenda tidak valid.");
        const events = await window.ACMSFocusCalendar?.getEventsForDate?.(date);
        if (!Array.isArray(events)) throw acmsError("UNAVAILABLE", "Kalender belum tersedia.");
        return { date, events:events.map((event)=>({ id:event.id,date:event.date,title:cleanText(event.title,120),start_time:event.startTime||null,end_time:event.endTime||null,alarm_enabled:Boolean(event.alarmEnabled),schedule_type:event.scheduleKind||(event.alarmEnabled?"reminder":"event") })) };
      }
      case "calendar.get_events_in_range": {
        const start=iso(args.start||args.from), end=iso(args.end||args.to)||start;
        if(!start||!end||start>end)throw acmsError("INVALID_ARGUMENT","Rentang tanggal agenda tidak valid.");
        const limit=clampLimit(args.limit,50,200);
        const events=await window.ACMSFocusCalendar?.getEventsInRange?.({start,end,limit});
        if(!Array.isArray(events))throw acmsError("UNAVAILABLE","Kalender belum tersedia.");
        return {start,end,events:events.map((event)=>({id:event.id,date:event.date,title:cleanText(event.title,120),start_time:event.startTime||null,end_time:event.endTime||null,alarm_enabled:Boolean(event.alarmEnabled),alarm_lead_minutes:num(event.alarmLeadMinutes),schedule_type:event.scheduleKind||(event.alarmEnabled?"reminder":"event")}))};
      }
      case "calendar.get_upcoming": {
        const from = iso(args.from) || window.ACMS_APP_BRIDGE?.getNetworkDateISO?.();
        if (!iso(from)) throw acmsError("INVALID_ARGUMENT", "Tanggal awal agenda tidak valid.");
        const limit = clampLimit(args.limit,8,20);
        const events = await window.ACMSFocusCalendar?.getUpcoming?.({ from, limit });
        if (!Array.isArray(events)) throw acmsError("UNAVAILABLE", "Kalender belum tersedia.");
        return { from, events:events.map((event)=>({ id:event.id,date:event.date,title:cleanText(event.title,120),start_time:event.startTime||null,end_time:event.endTime||null,alarm_enabled:Boolean(event.alarmEnabled),schedule_type:event.scheduleKind||(event.alarmEnabled?"reminder":"event") })) };
      }
      case "calendar.get_event_by_id": {
        const id = cleanText(args.id,120);
        if (!id) throw acmsError("INVALID_ARGUMENT", "ID agenda wajib diisi.");
        const event = await window.ACMSFocusCalendar?.getEventById?.(id);
        if (!event) throw acmsError("NOT_FOUND", "Agenda tidak ditemukan.");
        return { id:event.id,date:event.date,title:cleanText(event.title,120),note:args.include_note ? cleanText(event.note,600) : undefined,start_time:event.startTime||null,end_time:event.endTime||null,alarm_enabled:Boolean(event.alarmEnabled),alarm_lead_minutes:num(event.alarmLeadMinutes),schedule_type:event.scheduleKind||(event.alarmEnabled?"reminder":"event") };
      }
      case "calendar.create_event": {
        const api=window.ACMSFocusCalendar;
        if(!api?.createEventCanonical)throw acmsError("UNAVAILABLE","Canonical Calendar write bridge belum tersedia.");
        try{const result=await api.createEventCanonical({
          mutation_id:cleanText(args.mutation_id,160),title:cleanText(args.title,160),note:cleanText(args.note,1200),date:iso(args.date),
          start_time:cleanText(args.start_time,5),end_time:cleanText(args.end_time,5),alarm_enabled:false,alarm_lead_minutes:0,schedule_type:"event"
        });recordCreateUndo("calendar.create_event","calendar",result?.id,result,"Buat agenda");return result;}catch(error){if(error?.code)throw error;throw acmsError("WRITE_FAILED",error?.message||"Agenda gagal disimpan.");}
      }
      case "reminder.get_state": {
        const reminder = window.ACMSReminder?.getState?.();
        if (!reminder) throw acmsError("UNAVAILABLE", "Reminder belum tersedia.");
        return reminder;
      }
      case "reminder.get_pending": {
        const limit = clampLimit(args.limit,8,20);
        const reminders = await window.ACMSFocusCalendar?.pendingReminders?.();
        if (!Array.isArray(reminders)) throw acmsError("UNAVAILABLE", "Reminder Kalender belum tersedia.");
        return { reminders:reminders.slice(0,limit).map((item)=>({ id:item.id,source:item.source||"calendar",due_at:item.dueAt||null,date:item.date||null })) };
      }
      case "reminder.get_created": {
        const limit = clampLimit(args.limit,8,20);
        const reminders = await window.ACMSFocusCalendar?.getReminders?.({limit});
        if (!Array.isArray(reminders)) throw acmsError("UNAVAILABLE", "Daftar reminder Kalender belum tersedia.");
        return { reminders:reminders.map((item)=>({
          id:item.id, source:item.source||"calendar", title:cleanText(item.title,120), date:item.date||null,
          start_time:item.startTime||null, due_at:item.dueAt||null, fired_at:item.firedAt||null, status:item.status||null
        })) };
      }
      case "reminder.get_for_date": {
        const date=iso(args.date);if(!date)throw acmsError("INVALID_ARGUMENT","Tanggal reminder tidak valid.");
        const events=await window.ACMSFocusCalendar?.getEventsForDate?.(date);
        if(!Array.isArray(events))throw acmsError("UNAVAILABLE","Kalender belum tersedia.");
        return {date,reminders:events.filter(event=>event.alarmEnabled).map(event=>({id:event.id,title:cleanText(event.title,120),date:event.date,start_time:event.startTime||null,alarm_lead_minutes:num(event.alarmLeadMinutes),due_at:Number.isFinite(event.alarmAt)?event.alarmAt:null}))};
      }
      case "reminder.get_in_range": {
        const start=iso(args.start||args.from),end=iso(args.end||args.to)||start;if(!start||!end||start>end)throw acmsError("INVALID_ARGUMENT","Rentang reminder tidak valid.");
        const limit=clampLimit(args.limit,50,200);
        const events=await window.ACMSFocusCalendar?.getEventsInRange?.({start,end,limit});
        if(!Array.isArray(events))throw acmsError("UNAVAILABLE","Kalender belum tersedia.");
        return {start,end,reminders:events.filter(event=>event.alarmEnabled).map(event=>({id:event.id,title:cleanText(event.title,120),date:event.date,start_time:event.startTime||null,alarm_lead_minutes:num(event.alarmLeadMinutes),due_at:Number.isFinite(event.alarmAt)?event.alarmAt:null}))};
      }
      case "reminder.create": {
        const api=window.ACMSFocusCalendar;if(!api?.createEventCanonical)throw acmsError("UNAVAILABLE","Canonical Calendar write bridge belum tersedia.");
        try{const result=await api.createEventCanonical({
          mutation_id:cleanText(args.mutation_id,160),title:cleanText(args.title,160),note:cleanText(args.note,1200),date:iso(args.date),
          start_time:cleanText(args.start_time,5),end_time:cleanText(args.end_time,5),alarm_enabled:true,alarm_lead_minutes:Math.max(0,Math.min(10080,Math.trunc(num(args.alarm_lead_minutes)))),schedule_type:["alarm","reminder"].includes(cleanText(args.schedule_type,16))?cleanText(args.schedule_type,16):"reminder"
        });recordCreateUndo("reminder.create","calendar",result?.id,result,"Buat reminder");return result;}catch(error){if(error?.code)throw error;throw acmsError("WRITE_FAILED",error?.message||"Reminder gagal disimpan.");}
      }
      case "pomodoro.get_state": {
        const value = window.ACMSFocusPomodoro?.getState?.();
        if (!value) throw acmsError("UNAVAILABLE", "Pomodoro belum tersedia.");
        return value;
      }
      case "pomodoro.get_settings": {
        const value = window.ACMSFocusPomodoro?.getSettings?.();
        if (!value) throw acmsError("UNAVAILABLE", "Pengaturan Pomodoro belum tersedia.");
        return value;
      }
      case "navigation.open_companion_app": {
        const app = cleanText(args.app,40).toLowerCase();
        if (!VALID_COMPANION_APPS.has(app)) throw acmsError("INVALID_ARGUMENT", "Aplikasi Companion tidak valid.");
        const opened = window.ACMSFocusCompanion?.openApp?.(app);
        if (opened === false) throw acmsError("UNAVAILABLE", "Companion belum dalam keadaan aktif.");
        return { opened:true, app };
      }
      case "navigation.open_acms_tab": {
        const tab = cleanText(args.tab,40).toLowerCase();
        if (!VALID_TABS.has(tab)) throw acmsError("INVALID_ARGUMENT", "Tab ACMS tidak valid.");
        window.ACMS_APP_BRIDGE?.setTab?.(tab);
        return { opened:true, tab };
      }
      default:
        throw acmsError("TOOL_NOT_ALLOWED", "Tool tidak diizinkan.");
    }
  }

  function pendingPersona(value){ return value === "fafa" ? "fafa" : "fifi"; }
  function previewValue(value){
    if(value===null||value===undefined||value==="")return"";
    if(typeof value==="number")return new Intl.NumberFormat("id-ID").format(value);
    return cleanText(value,240);
  }
  function mutationPreview(canonical,args={}){
    const rows=[];
    const labels={
      "transaction.create":"Catat transaksi","transaction.update":"Ubah transaksi","transaction.delete":"Hapus transaksi",
      "treasury.create":"Buat Treasury","treasury.update":"Ubah Treasury","treasury.set_active":"Ubah status Treasury",
      "balance.set_opening":"Ubah saldo awal","balance.set_actual":"Catat saldo aktual","category.create":"Buat kategori",
      "category.update":"Ubah kategori","category.set_active":"Ubah status kategori","category.delete":"Hapus kategori",
      "recurring.create":"Buat transfer rutin","recurring.update":"Ubah transfer rutin","recurring.delete":"Hapus transfer rutin",
      "investment.valuation.create":"Catat perubahan nilai investasi","calendar.create_event":"Buat agenda","calendar.update":"Ubah agenda",
      "calendar.delete":"Hapus agenda","reminder.create":"Buat reminder","pomodoro.reset":"Reset Pomodoro",
      "focus.note.create":"Buat catatan Papan Fokus","focus.note.update":"Ubah catatan Papan Fokus","focus.note.delete":"Hapus catatan Papan Fokus",
      "period.finalize":"Finalisasi periode","period.reopen":"Buka kembali periode","undo.last":"Undo perubahan terakhir"
    };
    rows.push(labels[canonical]||canonical);
    const ordered=[["transaction_type","Jenis"],["amount","Nominal"],["transaction_date","Tanggal"],["from_account_id","Treasury asal ID"],["to_account_id","Treasury tujuan ID"],["category_id","Kategori ID"],["purpose","Kepentingan"],["name","Nama"],["kind","Jenis"],["title","Judul"],["content","Isi"],["date","Tanggal"],["start_time","Jam"],["due_day","Tanggal rutin"],["active","Aktif"]];
    for(const [key,label] of [...ordered,['period_start','Periode'],['expected_revision','Revisi data'],['account_id','Treasury ID'],['current_value','Nilai investasi'],['percent','Persentase'],['direction','Arah']]){if(args[key]!==undefined&&args[key]!==null&&args[key]!=="")rows.push(`${label}: ${previewValue(args[key])}`);}
    if(canonical==='period.finalize')for(const row of args.preview_balances||[])rows.push(`${previewValue(row.name)}: saldo awal ${previewValue(row.opening_balance)}, terhitung ${previewValue(row.theoretical_closing_balance)}, aktual ${row.actual_closing_balance==null?'belum diisi':previewValue(row.actual_closing_balance)}`);
    return rows.join("\n");
  }
  function pendingResult(call,canonical,cap,args,persona){
    const safeArgs={...args};
    delete safeArgs.confirmed; delete safeArgs.confirmation; delete safeArgs.strong_confirmed; delete safeArgs.strongConfirmed;
    if(!safeArgs.mutation_id)safeArgs.mutation_id=mutationId(`gemini-${canonical.replace(/[^a-z0-9]+/gi,"-")}`);
    providerPending[persona]={canonical,args:safeArgs,cap,identity:actionIdentity(),createdAt:Date.now(),providerName:String(call?.tool||canonical)};
    const strong=cap?.confirmationPolicy==="strong_confirm";
    return Object.freeze({kind:"tool_result",call_id:String(call.call_id||""),provider_name:String(call.tool||""),tool:canonical,ok:false,data:Object.freeze({preview:mutationPreview(canonical,safeArgs),confirmation:strong?"strong":"normal",pending:true}),error:Object.freeze({code:strong?"STRONG_CONFIRMATION_REQUIRED":"CONFIRMATION_REQUIRED",message:strong?"Aksi sudah disiapkan. Minta konfirmasi kuat pengguna sebelum eksekusi.":"Aksi sudah disiapkan. Minta konfirmasi pengguna sebelum eksekusi."}),context:contextMeta()});
  }
  function undoHintFor(canonical){
    return new Set(["transaction.create","calendar.create_event","reminder.create","category.create","recurring.create","focus.note.create","transaction.update","treasury.update","treasury.set_active","category.update","category.set_active","recurring.update","calendar.update","focus.note.update","undo.last"]).has(String(canonical||""));
  }
  function formatMutationSuccess(canonical,result){
    let base="Berhasil. Perubahan sudah diterapkan di ACMS.";
    if(canonical==="transaction.create")base=`Berhasil. Transaksi ${previewValue(result?.transaction?.amount||0)} sudah dicatat di ACMS.`;
    else if(canonical==="calendar.create_event")base=`Berhasil. Agenda ${previewValue(result?.title||"")} sudah dibuat.`;
    else if(canonical==="reminder.create")base=`Berhasil. Reminder ${previewValue(result?.title||"")} sudah dibuat.`;
    else if(canonical==="report.export_xlsx")base="Berhasil. Laporan sudah disiapkan.";
    else if(canonical==="navigation.open_acms_tab"||canonical==="navigation.open_companion_app")base="Sudah dibuka.";
    else if(canonical==="undo.last")base="Berhasil. Perubahan Companion terakhir sudah di-Undo.";
    return undoHintFor(canonical)&&canonical!=="undo.last"?`${base} Ketik “undo” jika ingin membatalkan perubahan terakhir.`:base;
  }
  function executionReceipt(canonical,result){
    return Object.freeze({executed:true,tool:String(canonical||""),message:formatMutationSuccess(canonical,result),undo_available:undoHintFor(canonical)});
  }
  async function continuePendingAction(personaId,text){
    const persona=pendingPersona(personaId),pending=providerPending[persona];
    if(!pending)return Object.freeze({handled:false});
    if(!sameActionIdentity(pending.identity)){providerPending[persona]=null;return Object.freeze({handled:true,ok:false,reply:"Draft dibatalkan karena akun atau sesi berubah."});}
    if(Date.now()-pending.createdAt>5*60*1000){providerPending[persona]=null;return Object.freeze({handled:true,ok:false,reply:"Draft aksi tadi sudah kedaluwarsa. Tolong minta lagi ya."});}
    const clean=String(text||"").trim();
    if(CANCEL_RE.test(clean)){providerPending[persona]=null;return Object.freeze({handled:true,ok:true,cancelled:true,reply:"Oke, dibatalkan. Tidak ada perubahan yang dijalankan."});}
    const strong=pending.cap?.confirmationPolicy==="strong_confirm";
    if(!CONFIRM_RE.test(clean)&&!(strong&&STRONG_CONFIRM_RE.test(clean)))return Object.freeze({handled:false,pending:true});
    if(strong&&!STRONG_CONFIRM_RE.test(clean))return Object.freeze({handled:true,ok:false,pending:true,reply:`Aksi ini berisiko tinggi. Jika benar ingin lanjut, balas \"KONFIRMASI\".\n\n${mutationPreview(pending.canonical,pending.args)}`});
    const policy=registry()?.executionPolicy?.(pending.canonical,{demo:Boolean(window.ACMS_APP_BRIDGE?.isDemoMode?.()),confirmed:true,strongConfirmed:strong});
    if(policy&&!policy.allowed){providerPending[persona]=null;return Object.freeze({handled:true,ok:false,reply:fail({call_id:"",tool:pending.providerName},pending.canonical,acmsError(policy.code||"UNAVAILABLE","Capability policy menolak eksekusi.")).error.message});}
    try{
      const result=await executeCanonical(pending.canonical,pending.args);assertActionIdentity(pending.identity);if(providerPending[persona]===pending)providerPending[persona]=null;
      return Object.freeze({handled:true,ok:true,result,reply:formatMutationSuccess(pending.canonical,result)});
    }catch(error){if(providerPending[persona]===pending)providerPending[persona]=null;return Object.freeze({handled:true,ok:false,reply:error?.message||"Perubahan gagal dijalankan."});}
  }

  function actionPlanHash(value){
    const helper=window.ACMSCompanionCompoundPlanner?.stableHash;if(typeof helper==="function")return helper(value);
    const input=String(value||"");let hash=0x811c9dc5;for(let i=0;i<input.length;i++)hash=Math.imul(hash^input.charCodeAt(i),0x01000193);return(hash>>>0).toString(36);
  }
  function clonePlanValue(value){return value===undefined?undefined:JSON.parse(JSON.stringify(value));}
  function actionPlanScope(){return String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||"anonymous-runtime");}
  function actionPlanKey(plan){return `${actionPlanScope()}|${String(plan?.semantic_key||plan?.plan_id||"")}`;}
  function cleanupActionPlanLedger(at){
    for(const [key,entry] of actionPlanLedger){if(at-entry.lastTouched>=ACTION_PLAN_RETRY_WINDOW_MS)actionPlanLedger.delete(key);}
    while(actionPlanLedger.size>MAX_ACTION_PLAN_LEDGER){const first=actionPlanLedger.keys().next().value;actionPlanLedger.delete(first);}
  }
  function canonicalForPlanAction(action){return PROVIDER_TO_CANONICAL[String(action||"")]||(CANONICAL.has(String(action||""))?String(action):"");}
  function isPlanMutation(action){const cap=registry()?.getByTool?.(canonicalForPlanAction(action));return Boolean(registry()?.isMutation?.(cap));}
  function actionPlanSessionId(plan,at){return `cmp-${actionPlanHash(`${actionPlanScope()}|${plan?.semantic_key||plan?.plan_id||"plan"}|${at}`)}-${at.toString(36)}`.slice(0,110);}
  function createPlanExecution(plan,at,key){
    const definitions=clonePlanValue(Array.isArray(plan?.steps)?plan.steps:[]),states=new Map();
    for(const definition of definitions)states.set(String(definition.step_id),{status:"pending",result_reference:null,error:null,tool_result:null,reused:false,mutation_id:null});
    return{key,scope:actionPlanScope(),semantic_key:String(plan?.semantic_key||plan?.plan_id||""),plan_id:String(plan?.plan_id||""),action_session_id:actionPlanSessionId(plan,at),createdAt:at,lastTouched:at,context:clonePlanValue(plan?.context||{}),definitions,states,explicit_repeat:Boolean(plan?.explicit_repeat),source_text:String(plan?.source_text||"")};
  }
  function mergePlanExecution(execution,plan){
    const incoming=clonePlanValue(Array.isArray(plan?.steps)?plan.steps:[]),byId=new Map(execution.definitions.map((step,index)=>[String(step.step_id),{step,index}]));
    const remapped=new Map(),claimed=new Set();
    for(const definition of incoming){
      const original=String(definition.step_id);if(byId.has(original)||!definition.provider_call_id)continue;
      const candidate=[...byId.values()].reverse().find(({step})=>!claimed.has(String(step.step_id))&&step.provider_call_id&&String(step.action)===String(definition.action)&&["failed","blocked","skipped"].includes(execution.states.get(String(step.step_id))?.status));
      if(candidate){const effective=String(candidate.step.step_id);definition.step_id=effective;remapped.set(original,effective);claimed.add(effective);}
    }
    for(const definition of incoming)definition.depends_on=(definition.depends_on||[]).map((id)=>remapped.get(String(id))||String(id));
    for(const definition of incoming){
      const id=String(definition.step_id),prior=byId.get(id),state=execution.states.get(id);
      if(prior){
        if(state?.status!=="success")execution.definitions[prior.index]=definition;
        else if(definition.provider_call_id)execution.definitions[prior.index]={...prior.step,provider_call_id:definition.provider_call_id,provider_name:definition.provider_name||prior.step.provider_name};
        if(state&&["failed","blocked","skipped"].includes(state.status)){state.status="pending";state.error=null;state.tool_result=null;state.reused=false;}
      }else{execution.definitions.push(definition);execution.states.set(id,{status:"pending",result_reference:null,error:null,tool_result:null,reused:false,mutation_id:null});}
    }
    execution.context={...execution.context,...clonePlanValue(plan?.context||{})};return execution;
  }
  function planExecutionFor(plan,{at,merge_steps=false}={}){
    cleanupActionPlanLedger(at);const baseKey=actionPlanKey(plan),key=plan?.explicit_repeat?`${baseKey}|repeat|${at}|${Math.random()}`:baseKey;
    let execution=!plan?.explicit_repeat?actionPlanLedger.get(baseKey):null,retry=false;
    if(execution&&at-execution.createdAt<ACTION_PLAN_RETRY_WINDOW_MS){retry=true;execution.lastTouched=at;if(merge_steps)mergePlanExecution(execution,plan);else for(const state of execution.states.values())if(["failed","blocked","skipped"].includes(state.status)){state.status="pending";state.error=null;state.tool_result=null;state.reused=false;}}
    else{execution=createPlanExecution(plan,at,key);actionPlanLedger.set(key,execution);cleanupActionPlanLedger(at);}
    return{execution,retry};
  }
  function stateReference(path,states){
    const clean=String(path||"").replace(/^\$steps\./,"").replace(/^\$/,"");const parts=clean.split(".").filter(Boolean),state=states.get(parts.shift()||"");
    if(!state)return{resolved:false,value:undefined};let value=state.result_reference;
    for(const part of parts){if(value===null||value===undefined||typeof value!=="object"||!(part in value))return{resolved:false,value:undefined};value=value[part];}
    return{resolved:true,value};
  }
  function resolvePlanValue(value,states){
    if(Array.isArray(value)){const rows=[];for(const item of value){const resolved=resolvePlanValue(item,states);if(!resolved.resolved)return resolved;rows.push(resolved.value);}return{resolved:true,value:rows};}
    if(value&&typeof value==="object"){
      if(Object.keys(value).length===1&&value.$ref)return stateReference(value.$ref,states);
      const out={};for(const [key,item] of Object.entries(value)){const resolved=resolvePlanValue(item,states);if(!resolved.resolved)return resolved;out[key]=resolved.value;}return{resolved:true,value:out};
    }
    return{resolved:true,value};
  }
  function conditionAllows(condition,states){
    if(!condition)return{resolved:true,allowed:true};const resolved=stateReference(condition.$ref,states);if(!resolved.resolved)return{resolved:false,allowed:false};return{resolved:true,allowed:Object.is(resolved.value,condition.equals)};
  }
  function currentPlanSnapshot(){const snapshot=window.ACMS_APP_BRIDGE?.getSnapshot?.()||{};return{accounts:Array.isArray(snapshot.accounts)?snapshot.accounts:[],categories:Array.isArray(snapshot.categories)?snapshot.categories:[]};}
  function validatePlanSlots(action,args){
    const canonical=canonicalForPlanAction(action);if(!canonical)throw acmsError("TOOL_NOT_ALLOWED","Tool rencana tidak terdaftar.");
    const snapshot=currentPlanSnapshot(),active=(item)=>item?.active!==false&&item?.is_active!==false;
    if(canonical==="treasury.create"&&!new Set(["cash","investment"]).has(String(args.kind||"")))throw acmsError("INVALID_ARGUMENT","Jenis Treasury tidak didukung.");
    if(canonical==="transaction.create"){
      const valid=new Set(["income","expense","transfer","debt_increase","debt_payment","loan_given","receivable_payment","dividend_income"]),type=String(args.transaction_type||"");
      if(!valid.has(type))throw acmsError("INVALID_ARGUMENT","Jenis transaksi tidak didukung.");
      for(const id of [args.from_account_id,args.to_account_id].filter(Boolean))if(!snapshot.accounts.some((account)=>String(account.id)===String(id)&&active(account)))throw acmsError("NOT_FOUND","Treasury transaksi tidak ditemukan pada runtime aktif.");
      if(args.category_id&&!snapshot.categories.some((category)=>String(category.id)===String(args.category_id)&&active(category)))throw acmsError("NOT_FOUND","Kategori transaksi tidak valid atau tidak aktif.");
    }
    if(["balance.set_opening","balance.set_actual"].includes(canonical)&&!snapshot.accounts.some((account)=>String(account.id)===String(args.account_id)&&active(account)))throw acmsError("NOT_FOUND","Treasury saldo tidak ditemukan pada runtime aktif.");
    return canonical;
  }
  function resolveTreasuryReference(definition,toolResult){
    const rows=Array.isArray(toolResult?.data)?toolResult.data:[],query=normalize(definition?.resolve?.name),activeRows=rows.filter((item)=>item?.active!==false);
    let matches=activeRows.filter((item)=>normalize(item.name)===query);
    if(!matches.length)matches=activeRows.filter((item)=>normalize(item.name).includes(query)||query.includes(normalize(item.name)));
    if(matches.length>1)throw acmsError("AMBIGUOUS_REFERENCE","Treasury pada rencana ambigu.");
    const item=matches[0]||null;return item?{found:true,account_id:item.id,id:item.id,name:item.name,kind:item.kind||null}:{found:false,account_id:null,id:null,name:definition?.resolve?.name||null,kind:null};
  }
  function planResultReference(definition,toolResult){
    if(definition?.resolve?.entity==="treasury")return resolveTreasuryReference(definition,toolResult);
    const payload=toolResult?.data?.result??toolResult?.data;
    const treasury=payload?.treasury;if(treasury)return{account_id:treasury.id,id:treasury.id,name:treasury.name,kind:treasury.kind||null,existing:Boolean(payload?.existing),duplicate:Boolean(payload?.duplicate)};
    const balance=payload?.balance;if(balance)return{account_id:balance.account_id,period_start:balance.period_start,opening_balance:balance.opening_balance,actual_closing_balance:balance.actual_closing_balance??null,duplicate:Boolean(payload?.duplicate)};
    const transaction=payload?.transaction;if(transaction)return{id:transaction.id,transaction_id:transaction.id,amount:Number(transaction.amount||0),transaction_type:transaction.transaction_type,from_account_id:transaction.from_account_id||null,to_account_id:transaction.to_account_id||null,category_id:transaction.category_id||null,purpose:transaction.purpose||null,duplicate:Boolean(payload?.duplicate)};
    return clonePlanValue(payload??null);
  }
  function blockedToolResult(definition,code,message){return Object.freeze({kind:"tool_result",call_id:String(definition?.provider_call_id||definition?.step_id||""),provider_name:String(definition?.provider_name||definition?.action||""),tool:canonicalForPlanAction(definition?.action)||String(definition?.action||""),ok:false,data:null,error:Object.freeze({code,message}),context:contextMeta()});}
  function remapToolResult(toolResult,definition){return Object.freeze({...toolResult,call_id:String(definition?.provider_call_id||toolResult?.call_id||definition?.step_id||""),provider_name:String(definition?.provider_name||toolResult?.provider_name||definition?.action||"")});}
  function deriveOverallStatus(definitions,states){
    const mutationStates=definitions.filter((definition)=>isPlanMutation(definition.action)).map((definition)=>states.get(String(definition.step_id))?.status||"pending"),allStates=definitions.map((definition)=>states.get(String(definition.step_id))?.status||"pending");
    const successMutations=mutationStates.filter((status)=>status==="success").length,hasFailed=allStates.includes("failed"),hasBlocked=allStates.includes("blocked");
    if(!hasFailed&&!hasBlocked)return"success";if(successMutations>0)return"partial";if(hasFailed)return"failed";return"blocked";
  }
  function publicPlanStep(definition,state){return Object.freeze({step_id:String(definition.step_id),action:String(definition.action),status:state?.status||"pending",result_reference:clonePlanValue(state?.result_reference??null),error:state?.error?Object.freeze({...state.error}):null,reused:Boolean(state?.reused),mutation_id:state?.mutation_id||null,provider_call_id:definition?.provider_call_id||null});}
  async function executeActionPlan(plan,options={}){
    const identity=actionIdentity();
    const at=Number(options.now_ms)||Date.now();
    if(!plan?.is_compound||plan?.status==="needs_clarification")return Object.freeze({plan_id:String(plan?.plan_id||""),action_session_id:null,semantic_key:String(plan?.semantic_key||""),overall_status:"blocked",clarification:String(plan?.clarification||"Rencana aksi belum cukup jelas."),context:Object.freeze({...plan?.context}),steps:Object.freeze([]),provider_results:Object.freeze([]),retry_reused:false});
    const {execution,retry}=planExecutionFor(plan,{at,merge_steps:Boolean(options.merge_steps)}),incomingCallIds=new Set((plan.steps||[]).map((step)=>String(step.provider_call_id||"")).filter(Boolean));
    for(const definition of execution.definitions){
      assertActionIdentity(identity);
      const id=String(definition.step_id),state=execution.states.get(id);if(!state)continue;
      const mutation=isPlanMutation(definition.action);
      if(state.status==="success"&&mutation){state.reused=retry||state.reused;continue;}
      if(state.status==="success")state.status="pending";
      const dependencyStates=(definition.depends_on||[]).map((dependency)=>execution.states.get(String(dependency))?.status||"pending");
      if(dependencyStates.some((status)=>["failed","blocked"].includes(status))){state.status="blocked";state.error={code:"DEPENDENCY_BLOCKED",message:"Langkah prasyarat gagal."};state.tool_result=blockedToolResult(definition,state.error.code,state.error.message);continue;}
      const condition=conditionAllows(definition.condition,execution.states);
      if(!condition.resolved){state.status="blocked";state.error={code:"UNRESOLVED_DEPENDENCY",message:"Hasil prasyarat belum tersedia."};state.tool_result=blockedToolResult(definition,state.error.code,state.error.message);continue;}
      if(!condition.allowed){
        if(canonicalForPlanAction(definition.action)==="treasury.create"&&definition.condition?.$ref&&condition.resolved){
          const source=stateReference(String(definition.condition.$ref).replace(/\.found$/,"").replace(/^\$steps\./,""),execution.states);
          if(source.resolved&&source.value?.found){state.status="success";state.result_reference={...clonePlanValue(source.value),existing:true};state.error=null;state.reused=true;state.tool_result=blockedToolResult(definition,"REUSED_EXISTING","Treasury sudah ada dan digunakan kembali tanpa mutasi.");continue;}
        }
        state.status="skipped";state.error=null;state.tool_result=blockedToolResult(definition,"CONDITION_SKIPPED","Langkah tidak diperlukan pada state runtime saat ini.");continue;
      }
      const resolved=resolvePlanValue(definition.slots||{},execution.states);
      if(!resolved.resolved){state.status="blocked";state.error={code:"UNRESOLVED_DEPENDENCY",message:"Referensi hasil langkah sebelumnya tidak tersedia."};state.tool_result=blockedToolResult(definition,state.error.code,state.error.message);continue;}
      const args={...resolved.value};
      try{
        validatePlanSlots(definition.action,args);
        if(mutation){state.mutation_id=`${execution.action_session_id}:${id}`.slice(0,160);args.mutation_id=state.mutation_id;}
        state.status="running";
        const toolResult=await executeTool({call_id:String(definition.provider_call_id||`${execution.action_session_id}:${id}`),tool:String(definition.action),args,persona_id:options.persona_id});
        assertActionIdentity(identity);
        state.tool_result=toolResult;
        if(!toolResult?.ok){state.status="failed";state.error={...(toolResult?.error||{code:"UNAVAILABLE",message:"Langkah gagal dijalankan."})};continue;}
        state.result_reference=planResultReference(definition,toolResult);state.status="success";state.error=null;state.reused=false;
      }catch(error){state.status="failed";state.error={code:error?.code||"UNAVAILABLE",message:error?.message||"Langkah gagal dijalankan."};state.tool_result=blockedToolResult(definition,state.error.code,state.error.message);}
    }
    execution.lastTouched=at;
    const steps=execution.definitions.map((definition)=>publicPlanStep(definition,execution.states.get(String(definition.step_id)))),providerResults=[];
    for(const definition of execution.definitions){if(!definition.provider_call_id||!incomingCallIds.has(String(definition.provider_call_id)))continue;const state=execution.states.get(String(definition.step_id));providerResults.push(remapToolResult(state?.tool_result||blockedToolResult(definition,"UNAVAILABLE","Langkah tidak menghasilkan receipt."),definition));}
    return Object.freeze({plan_id:execution.plan_id,action_session_id:execution.action_session_id,semantic_key:execution.semantic_key,overall_status:deriveOverallStatus(execution.definitions,execution.states),clarification:null,context:Object.freeze({...execution.context}),steps:Object.freeze(steps),provider_results:Object.freeze(providerResults),retry_reused:retry,created_at:new Date(execution.createdAt).toISOString(),updated_at:new Date(at).toISOString()});
  }
  function clearActionPlanLedger(){actionPlanLedger.clear();}
  function getActionPlanLedger(){return Object.freeze([...actionPlanLedger.values()].map((entry)=>Object.freeze({scope:entry.scope,semantic_key:entry.semantic_key,plan_id:entry.plan_id,action_session_id:entry.action_session_id,created_at:new Date(entry.createdAt).toISOString(),last_touched:new Date(entry.lastTouched).toISOString(),step_count:entry.definitions.length})));}

  async function executeTool(call) {
    const identity=actionIdentity();
    const providerName = String(call?.tool || "");
    const canonical = PROVIDER_TO_CANONICAL[providerName] || (CANONICAL.has(providerName) ? providerName : "");
    let capturedAt = null;
    try {
      let rawArgs=call?.args || {};
      const cap=registry()?.getByTool?.(canonical)||null;
      const persona=pendingPersona(call?.persona_id);
      if(['period.finalize','period.reopen','investment.valuation.create'].includes(canonical)){
        const prepare=window.ACMS_APP_BRIDGE?.prepareFinanceMutation;
        if(!prepare)throw acmsError('FINANCE_NOT_READY','Buka Finance untuk menyiapkan tindakan ini.');
        const snapshot=await prepare(canonical);assertActionIdentity(identity);
        if(rawArgs.period_start&&rawArgs.period_start!==snapshot.period_start)throw acmsError('REVISION_CONFLICT','Pilih periode yang dimaksud di Finance terlebih dahulu.');
        rawArgs={...rawArgs,...snapshot};
      }
      if(cap&&registry()?.isMutation?.(cap)&&registry()?.requiresConfirmation?.(cap))return pendingResult(call,canonical,cap,rawArgs,persona);
      const args={...rawArgs};
      if(cap&&registry()?.isMutation?.(cap)&&!args.mutation_id)args.mutation_id=mutationId(`fast-${canonical.replace(/[^a-z0-9]+/gi,"-")}`);
      const policy=registry()?.executionPolicy?.(canonical,{demo:Boolean(window.ACMS_APP_BRIDGE?.isDemoMode?.()),confirmed:false,strongConfirmed:false});
      if(policy && !policy.allowed)throw acmsError(policy.code||"UNAVAILABLE","Capability policy menolak eksekusi.");
      capturedAt = canonical.startsWith("finance.") ? financeSnapshot()?.captured_at : now();
      const data = await executeCanonical(canonical, args);
      assertActionIdentity(identity);
      if(cap&&registry()?.isMutation?.(cap))return ok(call,canonical,{result:data,receipt:executionReceipt(canonical,data)},capturedAt);
      return ok(call,canonical,data,capturedAt);
    } catch (error) {
      return fail(call,canonical,error,capturedAt);
    }
  }

  window.ACMSCompanionActions = Object.freeze({
    version: VERSION,
    executeTool, executeActionPlan, formatMutationSuccess, executionReceipt, continuePendingAction, clearPendingAction:(persona)=>{providerPending[pendingPersona(persona)]=null;}, getPendingAction:(persona)=>{const pending=providerPending[pendingPersona(persona)];return pending&&sameActionIdentity(pending.identity)?Object.freeze({...pending,args:Object.freeze({...pending.args})}):null;},
    actionPlanRetryWindowMs:ACTION_PLAN_RETRY_WINDOW_MS, clearActionPlanLedger, getActionPlanLedger,
    getAvailableTools: () => Object.freeze([...CANONICAL]),
    getCapabilityMatrix: () => Object.freeze(registry()?.all?.() || [])
  });
  window.addEventListener?.("acms:session-change",invalidateActions);
  window.addEventListener?.("acms:demo-mode-change",invalidateActions);
})();
