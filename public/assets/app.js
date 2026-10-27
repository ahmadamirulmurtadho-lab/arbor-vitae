(() => {
  "use strict";

  const SAFE_LOCAL_ERROR_PATTERNS = [
    /^(?:Pilih|Isi|Masukkan|Tambahkan|Tanggal|Jumlah|Nilai|Nama|Awal periode|Akhir periode|Rentang periode|Treasury|Kategori|Saldo awal|Ukuran logo|Logo harus|Kolom pemilihan|Saat ini ACMS|Koneksi aplikasi belum siap)[^<>{}\[\]]{0,220}$/i
  ];

  function createErrorReference() {
    const bytes = new Uint8Array(6);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
    return `ERR-${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }

  function errorStatus(error) {
    const candidates = [error?.status, error?.statusCode, error?.response?.status];
    const status = candidates.map(Number).find((value) => Number.isInteger(value) && value >= 100 && value <= 599);
    return status || null;
  }

  function classifyError(error, operation = "general") {
    const status = errorStatus(error);
    const name = typeof error?.name === "string" ? error.name : "";
    const code = typeof error?.code === "string" ? error.code.toUpperCase() : "";
    if (status === 401 || /AUTH|TOKEN|SESSION|JWT/.test(code)) return "authentication";
    if (status === 403) return "forbidden";
    if (status === 409 || /CONFLICT|DUPLICATE|UNIQUE/.test(code)) return "conflict";
    if (status === 429) return "rate_limit";
    if (name === "AbortError" || status === 408 || status === 504) return "network";
    const message = typeof error?.message === "string" ? error.message : "";
    const fetchNetworkFailure = name === "TypeError"
      && /(?:failed to fetch|networkerror|network request failed|load failed|fetch failed)/i.test(message);
    if (!status && (/NETWORK|FETCH/.test(code) || fetchNetworkFailure)) return "network";
    if (/storage|asset|logo|background|stamp/i.test(operation)) return "storage";
    if (/print|report|laporan/i.test(operation)) return "report";
    return "unexpected";
  }

  function safeLocalErrorMessage(error) {
    if (errorStatus(error) || error?.code) return "";
    const message = typeof error?.message === "string" ? error.message.trim() : "";
    if (!message || /[\r\n]/.test(message)) return "";
    if (/^(?:\s*[\[{])|(?:[\]}]\s*)$/.test(message)) return "";
    if (/\b(?:constraint|schema|table|column|database|postgres|sql|rpc|jwt|token|authorization|bearer|supabase|storage|bucket|policy|payload|ciphertext|https?|url|path|query)\b/i.test(message)) return "";
    if (/(?:[?#&](?:access_token|refresh_token|token|code|state|signature|sig|expires|key)=)|(?:x-amz-|x-goog-|signature=)|https?:\/\//i.test(message)) return "";
    if (/\b(?:eyJ[A-Za-z0-9_-]{12,}|[A-Za-z0-9_-]{28,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|[A-Fa-f0-9]{40,}|[A-Za-z0-9+/_=-]{48,})\b/.test(message)) return "";
    return SAFE_LOCAL_ERROR_PATTERNS.some((pattern) => pattern.test(message)) ? message : "";
  }

  function safeUserMessage(error, operation = "general", fallback = "") {
    if(error?.code==="LEGACY_KEY_UNAVAILABLE")return "Data lama masih terenkripsi dan kuncinya tidak tersedia di browser ini. Buka pada browser yang pernah digunakan. Data asal tetap tersimpan; hubungi administrator jika browser tersebut tidak tersedia.";
    if(error?.uncertain)return "Server belum mengonfirmasi penyimpanan. Periksa data saat koneksi pulih sebelum mencatat ulang.";
    const localMessage = safeLocalErrorMessage(error);
    if (localMessage) return localMessage;
    const category = classifyError(error, operation);
    const messages = {
      authentication: "Autentikasi gagal. Silakan masuk kembali.",
      network: "Koneksi bermasalah. Periksa jaringan lalu coba kembali.",
      forbidden: "Akses ditolak untuk operasi ini.",
      conflict: "Data telah berubah atau mengalami konflik. Muat ulang lalu coba kembali.",
      rate_limit: "Terlalu banyak permintaan. Coba kembali beberapa saat lagi.",
      storage: "Penyimpanan aset gagal. Periksa file lalu coba kembali.",
      report: "Proses laporan gagal. Coba kembali.",
      unexpected: fallback || "Terjadi kesalahan tidak terduga."
    };
    return messages[category];
  }

  function reportError(operation, error, fallback = "") {
    const referenceId = createErrorReference();
    const knownCodes=new Set(['ACMS_AUTH_SESSION_CHANGED','ACMS_AUTH_NETWORK_TIMEOUT','ACMS_AUTH_REFRESH_UNAVAILABLE','FINANCE_READ_UNAVAILABLE','REVISION_CONFLICT','MIGRATION_REQUIRED','FINANCE_NOT_READY','READBACK_REQUIRED','LEGACY_KEY_UNAVAILABLE','NOTES_KEY_UNAVAILABLE','NOTES_KEY_STORE_UNAVAILABLE','NOTES_KEY_INVALID','NOTES_CRYPTO_UNAVAILABLE','NOTES_READ_UNAVAILABLE','NOTES_WRITE_UNCERTAIN','NOTES_SOURCE_UNAVAILABLE','NOTES_REVISION_CONFLICT']);
    const diagnostic = Object.freeze({
      referenceId,
      operation: String(operation || "general").slice(0, 64),
      category: classifyError(error, operation),
      status: errorStatus(error),
      code:knownCodes.has(error?.code)?error.code:null,
      timestamp: new Date().toISOString()
    });
    console.error("[ACMS]", diagnostic);
    return { ...diagnostic, message: safeUserMessage(error, operation, fallback) };
  }

  function formatErrorReport(report) {
    return `${report.message} Referensi: ${report.referenceId}`;
  }

  function safeErrorText(operation, error, fallback = "") {
    return formatErrorReport(reportError(operation, error, fallback));
  }


  const SOURCE_CONFIG = window.ACMS_CONFIG || {};
  const CONFIG = {
    ...SOURCE_CONFIG,
    supabasePublishableKey: String(SOURCE_CONFIG.supabasePublishableKey || SOURCE_CONFIG.supabaseAnonKey || "").trim()
  };
  const isConfigPlaceholder = (value) => /^(?:ISI_|YOUR_|GANTI_|CHANGE_|PUBLISHABLE_KEY|ANON_KEY|SUPABASE_)/i.test(String(value || "").trim());
  const SESSION_KEY = "acms_supabase_session_v2";
  const REQUEST_TIMEOUT_MS = 18000;
  const AUTH_VERIFY_RETRY_DELAYS_MS = Object.freeze([1200,3000,7000]);
  const ACCESS_NETWORK_RETRY_DELAY_MS = 650;
  const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)", "var(--chart-7)", "var(--chart-8)", "var(--chart-9)", "var(--chart-10)"];
  const ICONS = [
    ["generic", "Ikon treasury generik", "catalog/generic-treasury.svg"],
    ["acms", "ACMS — Pohon Finansial", "acms-founder-finance-tree-20260917-640.webp"],
    ["jago", "Bank Jago", "catalog/jago.png"],
    ["wondr", "wondr by BNI", "catalog/wondr.webp"],
    ["bsi", "BYOND by BSI", "catalog/bsi.png"],
    ["bibit", "Bibit / RDN Wallet", "catalog/bibit.webp"],
    ["stockbit", "Stockbit", "catalog/stockbit.webp"],
    ["gopay", "GoPay", "catalog/gopay.webp"],
    ["shopeepay", "ShopeePay", "catalog/shopeepay.webp"],
    ["cash", "Uang tunai", "catalog/cash.webp"],
    ["education", "Pendidikan (ikon generik)", "catalog/generic-treasury.svg"],
    ["business", "Bisnis (ikon generik)", "catalog/generic-treasury.svg"],
    ["bca", "BCA", "catalog/bca.png"],
    ["brimo", "BRImo", "catalog/brimo.webp"],
    ["brimo-alt", "BRImo alternatif", "catalog/brimo-alt.png"],
    ["mandiri", "Bank Mandiri", "catalog/mandiri.webp"],
    ["qris", "QRIS", "catalog/qris.png"],
    ["seabank", "SeaBank", "catalog/generic-treasury.svg"],
    ["dana", "DANA", "catalog/dana.webp"],
    ["ovo", "OVO", "catalog/ovo.webp"],
    ["ajaib", "Ajaib", "catalog/ajaib.webp"],
    ["keluarga", "Kebutuhan Keluarga", "catalog/keluarga.png"],
    ["ketahanan-pangan", "Ketahanan Pangan Nasional", "catalog/ketahanan-pangan.webp"],
    ["pdip", "PDI Perjuangan", "catalog/pdip.webp"],
    ["gerindra", "Gerindra", "catalog/gerindra.webp"],
    ["pan", "PAN", "catalog/pan.webp"],
    ["prabowo", "Prabowo", "catalog/prabowo.webp"],
    ["jokowi", "Presiden Jokowi", "catalog/jokowi.png"],
    ["anies", "Anies Baswedan", "catalog/anies.webp"]
  ];

  const state = {
    api: null, session: null, user: null, settings: null, access: null, launcherAppearance: null, launcherAppearanceSource: null, learningSection: "home", learningReturnSection: null, learningCatalog: null, libraryBooks: null, libraryBooksError: false, learningBlockId: "", learningSubject: null,
    accounts: [], categories: [], recurring: [], transactions: [], periodBalances: [], periods: [],
    assetUrls: new Map(), transactionCache: new Map(),
    activeTab: "focus", currentPeriodStart: null, editingTransactionId: null,
    networkTodayISO: null, networkTimeSource: "local-fallback",
    demoMode: false, demoDataset: null, demoReturnPeriodStart: null, realApi: null,
    transactionVisibleCount: 50, loadingCount: 0,
    openAccountEditorId: null,
    reportDeleteStatus: new Map(), reportDeleteLoading: new Set(), periodChangeDraft: null, periodDeleteDraft: null
  };

  // MIG-M2-001: ephemeral idempotency receipts for canonical Companion writes.
  // Runtime-only: cleared with live session/runtime state; never persisted.
  const companionMutationReceipts = new Map();

  const el = (id) => document.getElementById(id);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const num = (value) => Number(value ?? 0) || 0;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#039;",'"':"&quot;"}[char]));
  const money = (value) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(num(value));
  const uid = () => globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const compareISO = (a, b) => String(a || "").localeCompare(String(b || ""));
  const isoToUtcDate = (iso) => { const [y,m,d] = String(iso).split("-").map(Number); return new Date(Date.UTC(y,m-1,d)); };
  const utcDateToISO = (date) => [date.getUTCFullYear(), String(date.getUTCMonth()+1).padStart(2,"0"), String(date.getUTCDate()).padStart(2,"0")].join("-");
  const addDaysISO = (iso, days) => { const date = isoToUtcDate(iso); date.setUTCDate(date.getUTCDate()+days); return utcDateToISO(date); };
  const shiftMonthsISO = (iso, months) => { const date = isoToUtcDate(iso); const day = date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth()+months); date.setUTCDate(day); return utcDateToISO(date); };
  const localTodayISO = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"); };
  const dateToLocalISO = (d) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  const currentNetworkDateISO = () => state.networkTodayISO || localTodayISO();
  async function refreshNetworkTodayISO(){
    const fallback=localTodayISO(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2800);
    try{
      const url=new URL(window.location.href);url.searchParams.set("acms_network_time",String(Date.now()));
      const response=await fetch(url.toString(),{method:"HEAD",cache:"no-store",credentials:"same-origin",signal:controller.signal});
      const header=response.headers.get("date"),instant=header?new Date(header):null;
      if(instant&&!Number.isNaN(instant.getTime())){state.networkTodayISO=dateToLocalISO(instant);state.networkTimeSource="network";return state.networkTodayISO;}
    }catch{}finally{clearTimeout(timer);}
    state.networkTodayISO=fallback;state.networkTimeSource="local-fallback";return fallback;
  }
  const periodOverrideKey = () => state.demoMode ? `acms:v1.6:demo:period-override` : `acms:v1.6:period-override:${state.user?.id || "guest"}`;
  function loadPeriodOverrideStart(){try{return localStorage.getItem(periodOverrideKey())||"";}catch{return "";}}
  function savePeriodOverrideStart(start){try{if(start)localStorage.setItem(periodOverrideKey(),start);else localStorage.removeItem(periodOverrideKey());}catch{}}
  function clearPeriodOverride(){savePeriodOverrideStart("");}

  const demoSessionKey = () => `acms:v1.6:demo-mode:${state.user?.id || "guest"}`;
  function loadDemoModeFlag(){try{return sessionStorage.getItem(demoSessionKey())==="1";}catch{return false;}}
  function saveDemoModeFlag(active){try{if(active)sessionStorage.setItem(demoSessionKey(),"1");else sessionStorage.removeItem(demoSessionKey());}catch{}}
  function demoBridgeUser(){return state.demoMode?{id:window.ACMS_DEMO_MODE?.DEMO_USER_ID||"00000000-0000-4000-8000-00000000d016",email:state.user?.email||"demo@acms.local"}:(state.user?{id:state.user.id,email:state.user.email||""}:null);}
  function updateDemoSettingsCard(){
    const status=el("demoModeStatus"),enter=el("enterDemoModeButton"),exit=el("exitDemoModeButton");
    if(status){status.textContent=state.demoMode?"Aktif":"Nonaktif";status.className=`status-badge ${state.demoMode?"good":"neutral"}`;}
    if(enter)enter.disabled=state.demoMode;
    if(exit)exit.disabled=!state.demoMode;
    document.body.classList.toggle("acms-demo-mode",state.demoMode);
  }
  function isDemoAllowedControl(node){
    if(!node)return false;
    if(node.matches?.('input[name="cashflowDataDateMode"], #cashflowManualDataDate'))return true;
    return false;
  }
  function applyDemoReadOnlyUi(){
    updateDemoSettingsCard();
    const roots=["transactionForm","transactionTable","monthlyBalanceTable","addAccountForm","addCategoryForm","addRecurringForm","accountSettingsList","categorySettingsList","recurringSettingsList","spendingCharacterSettingsList","planningStatusSettingsList","identityAppearanceForm","animeSettingsPanel","focusNoteForm","focusNotesGrid","investmentValuationForm","debtSummaryForm","periodChangeModal","periodDeleteModal"];
    roots.forEach((id)=>{const root=el(id);if(!root)return;root.querySelectorAll("input,select,textarea,button").forEach((node)=>{if(state.demoMode&&!isDemoAllowedControl(node)){node.dataset.demoLocked="1";node.disabled=true;}else if(node.dataset.demoLocked==="1"){node.disabled=false;delete node.dataset.demoLocked;}});});
    ["saveOpeningBalancesButton","saveActualBalancesButton","finalizePeriodButton","deleteReportPeriodButton","openAppResetButton","addFocusNoteButton","restoreHelpPanelsButton","toggleInterfaceNotesButton","openInvestmentValuationButton","reopenPeriodButton"].forEach((id)=>{const node=el(id);if(!node)return;if(state.demoMode){node.dataset.demoLocked="1";node.disabled=true;}else if(node.dataset.demoLocked==="1"){node.disabled=false;delete node.dataset.demoLocked;}});
    const form=el("generalSettingsForm");
    form?.querySelectorAll("input,select,textarea,button").forEach((node)=>{if(isDemoAllowedControl(node))return;if(state.demoMode){node.dataset.demoLocked="1";node.disabled=true;}else if(node.dataset.demoLocked==="1"){node.disabled=false;delete node.dataset.demoLocked;}});
    const note=el("demoModeReadOnlyNotice");if(note)note.classList.toggle("hidden",!state.demoMode);
  }
  function ensureDemoApi(){
    if(!state.demoMode)return;
    if(!window.ACMS_DEMO_MODE)throw new Error("Modul Mode Demo tidak tersedia.");
    if(!state.realApi)state.realApi=state.api?.__acmsDemoApi?state.api.__realApi:state.api;
    const anchor=currentNetworkDateISO();
    if(!state.demoDataset||state.demoDataset.anchorDate.slice(0,7)!==anchor.slice(0,7))state.demoDataset=window.ACMS_DEMO_MODE.buildDataset(anchor,state.user?.id||"");
    if(!state.api?.__acmsDemoApi)state.api=window.ACMS_DEMO_MODE.createReadOnlyApi(state.realApi,state.demoDataset);
  }
  async function enterDemoMode({silent=false}={}){
    if(state.demoMode)return;
    state.demoReturnPeriodStart=state.currentPeriodStart;state.demoMode=true;saveDemoModeFlag(true);state.transactionCache.clear();state.currentPeriodStart=null;
    await refreshNetworkTodayISO();ensureDemoApi();
    await loadAllData({keepPeriod:false});setTab("focus");
    window.dispatchEvent(new CustomEvent("acms:session-change",{detail:{authenticated:true,userId:demoBridgeUser()?.id||null}}));
    window.dispatchEvent(new CustomEvent("acms:demo-mode-change",{detail:{active:true}}));
    if(!silent)toast("Mode Demo aktif. Dataset contoh bersifat read-only; hanya periode/cut-off grafik dapat diubah.","success",6500);
  }
  async function exitDemoMode({silent=false}={}){
    if(!state.demoMode)return;
    const returnStart=state.demoReturnPeriodStart;state.demoMode=false;saveDemoModeFlag(false);
    if(state.realApi)state.api=state.realApi;state.realApi=null;state.demoDataset=null;state.transactionCache.clear();state.currentPeriodStart=returnStart||null;
    await loadAllData({keepPeriod:Boolean(returnStart)});setTab("settings");
    window.dispatchEvent(new CustomEvent("acms:session-change",{detail:{authenticated:true,userId:state.user?.id||null}}));
    window.dispatchEvent(new CustomEvent("acms:demo-mode-change",{detail:{active:false}}));
    if(!silent)toast("Mode Demo dinonaktifkan. Data asli Anda kembali tanpa perubahan.","success",6000);
  }
  const transactionDateOverrideKey = (periodStart) => `${state.demoMode ? "acms:v1.6:demo:transaction-date-override" : `acms:v1.6:transaction-date-override:${state.user?.id || "guest"}`}:${periodStart || "none"}`;
  function loadTransactionDateOverride(periodStart){try{return localStorage.getItem(transactionDateOverrideKey(periodStart))||"";}catch{return "";}}
  function saveTransactionDateOverride(date,periodStart){try{if(date)localStorage.setItem(transactionDateOverrideKey(periodStart),date);else localStorage.removeItem(transactionDateOverrideKey(periodStart));}catch{}}
  function applyTransactionDateDefault({force=false}={}){
    const input=el("transactionDate");if(!input||state.editingTransactionId)return;
    if(!force&&input.value)return;
    const period=selectedPeriod(),override=loadTransactionDateOverride(period?.start);
    input.value=override||currentNetworkDateISO();
  }
  const formatDate = (iso) => { if(!iso) return "—"; const [y,m,d]=iso.split("-").map(Number); return new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(y,m-1,d)); };
  const LOCAL_ICON_FILES = Object.fromEntries(ICONS.map(([key,,file])=>[key,file]));
  const LOCAL_ICON_PATH = (key) => encodeURI(`./assets/logos/${LOCAL_ICON_FILES[ICONS.some(([id])=>id===key)?key:"acms"] || LOCAL_ICON_FILES.acms}`);
  const iconLabel = (key) => ICONS.find(([id])=>id===key)?.[1] || "ACMS (logo umum)";
  const assetKey = (bucket,path) => `${bucket}:${path || ""}`;
  const revokeBlobUrl = (url) => { if(typeof url === "string" && url.startsWith("blob:")){ try{ URL.revokeObjectURL(url); }catch{} } };
  const cachedAssetUrl = (bucket,path) => path ? (state.assetUrls.get(assetKey(bucket,path))?.url || "") : "";
  const forgetAssetUrl = (bucket,path) => {
    if(!path)return;
    const key=assetKey(bucket,path),entry=state.assetUrls.get(key);
    revokeBlobUrl(entry?.url);
    state.assetUrls.delete(key);
  };
  const clearAssetUrls = () => {
    for(const entry of state.assetUrls.values())revokeBlobUrl(entry?.url);
    state.assetUrls.clear();
  };
  const accountLogoUrl = (accountOrKey) => {
    if(accountOrKey && typeof accountOrKey === "object" && accountOrKey.custom_logo_path) return cachedAssetUrl("acms-logos",accountOrKey.custom_logo_path) || LOCAL_ICON_PATH(accountOrKey.icon_key || "acms");
    const key = typeof accountOrKey === "string" ? accountOrKey : accountOrKey?.icon_key;
    return LOCAL_ICON_PATH(key || "acms");
  };
  const acmsLogoUrl = () => state.settings?.acms_logo_path ? (cachedAssetUrl("acms-logos",state.settings.acms_logo_path) || LOCAL_ICON_PATH("acms")) : LOCAL_ICON_PATH("acms");
  const fallbackIconPath = (accountOrKey) => {
    const key = typeof accountOrKey === "string" ? accountOrKey : accountOrKey?.icon_key || "acms";
    if (accountOrKey && typeof accountOrKey === "object" && accountOrKey.custom_logo_path) {
      return LOCAL_ICON_PATH(key || "acms");
    }
    return key === "generic" ? LOCAL_ICON_PATH("acms") : LOCAL_ICON_PATH("generic");
  };
  const iconImg = (accountOrKey, alt="", className="account-logo") => {
    const key = typeof accountOrKey === "string" ? accountOrKey : accountOrKey?.icon_key || "acms";
    const loading=className.includes("settings")?"lazy":"eager";
    return `<img class="${className} brand-${escapeHtml(key)}" src="${accountLogoUrl(accountOrKey)}" alt="${escapeHtml(alt)}" data-fallback="${fallbackIconPath(accountOrKey)}" onerror="if(this.dataset.fallback&&this.src!==this.dataset.fallback){this.src=this.dataset.fallback;}this.onerror=null;" loading="${loading}" decoding="${loading==="lazy"?"async":"sync"}"/>`;
  };
  const validateLogoFile = (file) => {
    if(!file) return;
    const allowed=["image/png","image/jpeg","image/webp","image/svg+xml"];
    if(!allowed.includes(file.type)) throw new Error("Logo harus berupa PNG, JPG, WEBP, atau SVG.");
    if(file.size > 2*1024*1024) throw new Error("Ukuran logo maksimal 2 MB.");
  };
  const updateFileLabel = (input, emptyText="Pilih logo") => {
    const label=input?.closest(".file-input-label");
    const text=label?.querySelector(".file-label-text") || label?.querySelector("span");
    if(text) text.textContent=input?.files?.[0]?.name || emptyText;
    label?.classList.toggle("has-file", Boolean(input?.files?.[0]));
  };
  const safeFilename = (name) => String(name||"logo").replace(/[^a-z0-9._-]+/gi,"-").replace(/^-+|-+$/g,"") || "logo";
  const sidebarStateKey = () => `acms:v1.5:sidebar:${state.user?.id || "guest"}`;
  const normalizePeriod = (row) => row ? ({
    ...row,
    start: row.period_start || row.start,
    end: row.period_end || row.end,
    nextStart: addDaysISO(row.period_end || row.end, 1),
    custom: row.period_kind === "transition"
  }) : null;
  function sortedPeriods(){ return state.periods.map(normalizePeriod).filter(Boolean).sort((a,b)=>compareISO(a.start,b.start)); }
  function periodByStart(start){ return sortedPeriods().find(period=>period.start===start) || null; }
  function sourceLabel(source){ return ({actual:"Saldo aktual",calculated:"Saldo terhitung sementara",manual:"Manual",carry_forward:"Dibawa dari periode sebelumnya",legacy:"Data lama"})[source] || "Belum diketahui"; }
  function applySidebarState(collapsed){
    const app=el("appView"); if(!app) return;
    const next=Boolean(collapsed), previous=app.classList.contains("sidebar-collapsed");
    app.classList.toggle("sidebar-collapsed", next);
    el("sidebarExpandButton")?.classList.toggle("hidden", !next);
    if(previous!==next){
      window.dispatchEvent(new CustomEvent("acms:sidebar-state-change",{detail:{collapsed:next,state:next?"closed":"open",viewport:window.matchMedia("(min-width:981px)").matches?"desktop":"mobile"}}));
    }
  }
  function setSidebarCollapsed(collapsed){ try{ localStorage.setItem(sidebarStateKey(), collapsed?"1":"0"); }catch{} applySidebarState(collapsed); }
  function loadSidebarCollapsed(){ try{ return localStorage.getItem(sidebarStateKey())==="1"; }catch{return false;} }

  function showLoading(message="Memuat data…") { state.loadingCount++; el("loadingText").textContent=message; el("loadingOverlay").classList.remove("hidden"); }
  function hideLoading() { state.loadingCount=Math.max(0,state.loadingCount-1); if(!state.loadingCount) el("loadingOverlay").classList.add("hidden"); }
  function toast(message,type="success",duration=3500) { const node=el("toast"); node.textContent=message; node.className=`toast ${type}`; clearTimeout(toast.timer); toast.timer=setTimeout(()=>node.classList.add("hidden"),duration); }
  function setButtonBusy(button,busy,label="Memproses…") {
    if(!button)return;
    if(button.classList.contains('portal-hitbox')){
      if(busy)button.dataset.portalWasDisabled=String(button.disabled);
      button.setAttribute('aria-busy',String(busy));
      button.disabled=busy||button.dataset.portalWasDisabled==='true'||button.dataset.acmsAllowed==='false'||button.dataset.learningAllowed==='false';
      if(!busy)delete button.dataset.portalWasDisabled;
      return;
    }
    if(busy){button.dataset.originalText=button.textContent;button.textContent=label;button.disabled=true;}else{button.textContent=button.dataset.originalText||button.textContent;button.disabled=false;}
  }

  function calendarPeriodForDate(dateISO) {
    const date=isoToUtcDate(dateISO);
    const y=date.getUTCFullYear(),m=date.getUTCMonth();
    const start=utcDateToISO(new Date(Date.UTC(y,m,1))); const nextStart=utcDateToISO(new Date(Date.UTC(y,m+1,1)));
    return {start,end:addDaysISO(nextStart,-1),nextStart,period_kind:"regular",status:"draft",is_active:false,custom:false};
  }
  function periodForDate(dateISO) {
    return sortedPeriods().find(period=>compareISO(dateISO,period.start)>=0&&compareISO(dateISO,period.end)<=0) || calendarPeriodForDate(dateISO);
  }
  function selectedPeriod() {
    return periodByStart(state.currentPeriodStart)
      || sortedPeriods().find(period=>compareISO(currentNetworkDateISO(),period.start)>=0&&compareISO(currentNetworkDateISO(),period.end)<=0)
      || sortedPeriods().find(period=>period.is_active)
      || periodForDate(currentNetworkDateISO());
  }
  function dateForDueDay(period,dueDay) {
    const requestedDay=clamp(Number(dueDay||1),1,31);
    const startDate=isoToUtcDate(period.start),endDate=isoToUtcDate(period.end);
    let year=startDate.getUTCFullYear(),month=startDate.getUTCMonth();
    const endYear=endDate.getUTCFullYear(),endMonth=endDate.getUTCMonth();
    while(year<endYear || (year===endYear&&month<=endMonth)){
      const lastDay=new Date(Date.UTC(year,month+1,0)).getUTCDate();
      const candidate=utcDateToISO(new Date(Date.UTC(year,month,Math.min(requestedDay,lastDay))));
      if(compareISO(candidate,period.start)>=0&&compareISO(candidate,period.end)<=0)return candidate;
      month++;if(month>11){month=0;year++;}
    }
    return period.end;
  }

  function validateAuthConfig() {
    const url=String(CONFIG.supabaseUrl||"").trim(),key=String(CONFIG.supabasePublishableKey||"").trim();
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return "supabaseUrl belum diisi dengan URL proyek Supabase Auth yang valid.";
    if(!key||isConfigPlaceholder(key)||key.length<20) return "Publishable key Supabase Auth belum diisi. Periksa config.js.";
    return null;
  }

  function validateDataConfig() {
    const dataUrl=String(CONFIG.neonDataApiUrl||"").trim();
    if(!/^https:\/\//i.test(dataUrl)||isConfigPlaceholder(dataUrl)) return "neonDataApiUrl belum diisi dengan endpoint Neon Data API yang valid.";
    return null;
  }

  class AcmsHybridDataClient {
    constructor(authBaseUrl,publishableKey,dataBaseUrl){this.baseUrl=authBaseUrl.replace(/\/$/,"");this.key=publishableKey;this.dataBaseUrl=String(dataBaseUrl||"").replace(/\/$/,"");this.refreshPromise=null;}
    async fetchJson(url,options={}){
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),REQUEST_TIMEOUT_MS);
      try{
        const response=await fetch(url,{...options,signal:controller.signal}); const text=await response.text(); let data=null;
        if(text){try{data=JSON.parse(text);}catch{data=text;}}
        if(!response.ok){const message=data?.message||data?.msg||data?.error_description||data?.error||`HTTP ${response.status}`;const error=new Error(message);error.status=response.status;error.details=data;throw error;}
        return {data,response};
      }catch(error){if(error.name==="AbortError")throw Object.assign(new Error("Permintaan ke layanan ACMS melewati batas waktu."),{code:"ACMS_AUTH_NETWORK_TIMEOUT"});throw error;}finally{clearTimeout(timeout);}
    }
    authErrorCode(error){return String(error?.details?.error_code||error?.details?.code||error?.code||"").trim().toLowerCase();}
    shouldRefreshAfterAuthError(error){const status=Number(error?.status||0),code=this.authErrorCode(error),message=String(error?.message||"").toLowerCase();return status===401||(status===403&&(/bad_jwt|jwt.*expired|token.*expired|expired.*token/.test(`${code} ${message}`)));}
    async signIn(email,password){const {data}=await this.fetchJson(`${this.baseUrl}/auth/v1/token?grant_type=password`,{method:"POST",headers:{apikey:this.key,"Content-Type":"application/json"},body:JSON.stringify({email,password})});return this.normalizeSession(data);}
    normalizeSession(data,fallback={}){return {access_token:data?.access_token||fallback?.access_token||"",refresh_token:data?.refresh_token||fallback?.refresh_token||"",expires_at:Number(data?.expires_at||Math.floor(Date.now()/1000)+Number(data?.expires_in||3600)),user:data?.user||fallback?.user||null};}
    async refreshSession(refreshToken,fallback=state.session){const {data}=await this.fetchJson(`${this.baseUrl}/auth/v1/token?grant_type=refresh_token`,{method:"POST",headers:{apikey:this.key,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:refreshToken})});const refreshed=this.normalizeSession(data,fallback||{});if(!refreshed.access_token||!refreshed.refresh_token)throw Object.assign(new Error("Sesi baru dari layanan login tidak lengkap."),{code:"ACMS_AUTH_REFRESH_INCOMPLETE"});return refreshed;}
    async forceRefreshSession(){
      const base=state.session,owner=base?.user?.id||state.user?.id,epoch=authSessionEpoch;
      if(!base?.refresh_token)throw Object.assign(new Error("Sesi login tidak dapat diperbarui."),{code:"ACMS_AUTH_REFRESH_UNAVAILABLE"});
      if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Object.assign(Error('Sesi tetap tersimpan. Layanan online menunggu jaringan.'),{code:'ACMS_AUTH_OFFLINE',status:0});
      if(this.refreshBackoff?.session===base&&this.refreshBackoff.epoch===epoch&&this.refreshBackoff.until>Date.now())throw this.refreshBackoff.error;
      if(this.refreshFlight?.session===base)return this.refreshFlight.promise;
      const flight={session:base};this.refreshFlight=flight;
      flight.promise=(async()=>{
        const refreshed=await this.refreshSession(base.refresh_token,base);
        if(state.session!==base||epoch!==authSessionEpoch||!owner||refreshed.user?.id!==owner)throw Object.assign(new Error("Sesi berubah saat diperbarui."),{code:"ACMS_AUTH_SESSION_CHANGED"});
        this.refreshBackoff=null;state.session=refreshed;state.user=refreshed.user;saveSession(refreshed);
        window.dispatchEvent(new CustomEvent("acms:session-refreshed",{detail:{expiresAt:refreshed.expires_at}}));return refreshed;
      })().catch(error=>{
        if(state.session!==base||epoch!==authSessionEpoch)throw Object.assign(Error('Sesi berubah saat diperbarui.'),{code:'ACMS_AUTH_SESSION_CHANGED'});
        const status=Number(error?.status||0);
        if(state.session===base&&epoch===authSessionEpoch&&(!status||[408,429,500,502,503,504].includes(status)))this.refreshBackoff={session:base,epoch,until:Date.now()+30000,error};
        throw error;
      }).finally(()=>{if(this.refreshFlight===flight){this.refreshFlight=null;this.refreshPromise=null;}});
      this.refreshPromise=flight.promise;return flight.promise;
    }
    async ensureFreshSession({force=false}={}){if(!state.session)throw Object.assign(new Error("Sesi login tidak tersedia."),{code:"ACMS_AUTH_SESSION_MISSING"});if(!force&&Number(state.session.expires_at||0)-Math.floor(Date.now()/1000)>300)return state.session;return this.forceRefreshSession();}
    async getUser(token){const request=async(accessToken)=>{const {data}=await this.fetchJson(`${this.baseUrl}/auth/v1/user`,{headers:{apikey:this.key,Authorization:`Bearer ${accessToken}`}});return data;};try{return await request(token);}catch(error){if(!this.shouldRefreshAfterAuthError(error)||!state.session?.refresh_token||token!==state.session?.access_token)throw error;const refreshed=await this.ensureFreshSession({force:true});return request(refreshed.access_token);}}
    async signOut(token){try{await this.fetchJson(`${this.baseUrl}/auth/v1/logout`,{method:"POST",headers:{apikey:this.key,Authorization:`Bearer ${token}`}});}catch(error){reportError("auth.signOut",error);}}
    async withSessionRetry(operation){
      const owner=state.session?.user?.id||state.user?.id,epoch=authSessionEpoch;
      const current=()=>{if(!owner||epoch!==authSessionEpoch||(state.session?.user?.id||state.user?.id)!==owner)throw Object.assign(Error("Identitas sesi berubah."),{code:"ACMS_AUTH_SESSION_CHANGED"});};
      let session=await this.ensureFreshSession();current();
      try{const result=await operation(session);current();return result;}
      catch(error){current();if(!this.shouldRefreshAfterAuthError(error))throw error;session=await this.ensureFreshSession({force:true});current();const result=await operation(session);current();return result;}
    }
    async rawRestRequest(path,{method="GET",query={},body=null,headers={}}={}){
      const url=new URL(`${this.dataBaseUrl}/${path}`); Object.entries(query).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=="")url.searchParams.set(k,String(v));});
      return this.withSessionRetry((session)=>this.fetchJson(url.toString(),{method,headers:{Authorization:`Bearer ${session.access_token}`,"Content-Type":"application/json",...headers},body:body===null?undefined:JSON.stringify(body)}));
    }
    async restRequest(path,options={}){
      if(path==="acms_focus_notes")return this.focusNotesRequest(options);
      const server=await window.ACMS_FINANCE_SYNC?.rest?.(path,options);if(server)return server;
      let prepared={...options};
      if(prepared.body && window.ACMSAdminFees){
        if(path==="acms_settings"){
          const retain=row=>Object.hasOwn(row,"report_note")?{...row,admin_fee_presets:row.admin_fee_presets||state.settings?.admin_fee_presets||window.ACMSAdminFees.defaults}:row;
          prepared.body=Array.isArray(prepared.body)?prepared.body.map(retain):retain(prepared.body);
        }
        prepared.body=window.ACMSAdminFees.encode(path,prepared.body);
      }
      const rpcName=String(path||"").startsWith("rpc/")?String(path).slice(4):"";
      if(!rpcName&&window.ACMS_PRIVACY?.requiresVault?.(path)&&!window.ACMS_PRIVACY.isUnlocked?.(state.user?.id))await window.ACMS_PRIVACY.unlock(this,state.user);
      if(!rpcName&&window.ACMS_PRIVACY)prepared=await window.ACMS_PRIVACY.prepareRequest(path,prepared);
      const result=await this.rawRestRequest(path,prepared);
      if(!rpcName&&window.ACMS_PRIVACY)result.data=await window.ACMS_PRIVACY.processResponse(path,result.data);
      if(!rpcName&&window.ACMSAdminFees)result.data=window.ACMSAdminFees.decode(path,result.data);
      return result;
    }
    async focusNotesRequest(options={}){
      const owner=state.user?.id,epoch=authSessionEpoch;
      const current=()=>{if(!owner||state.user?.id!==owner||authSessionEpoch!==epoch)throw Object.assign(Error("Akun catatan berubah."),{code:"ACMS_AUTH_SESSION_CHANGED"});};
      const unavailable=()=>{current();noteServerStatus={owner,epoch,state:'unavailable',verified_at:null};window.dispatchEvent(new CustomEvent('acms:notes-storage-change'));};
      const request=async payload=>this.withSessionRetry(async session=>{
        current();if(session.user?.id!==owner)throw Object.assign(Error("Sesi catatan berubah."),{code:"ACMS_AUTH_SESSION_CHANGED"});
        let response;
        try{response=await fetch('/api/focus-notes',{method:'POST',cache:'no-store',credentials:'same-origin',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});}
        catch{unavailable();throw Object.assign(Error(payload.method==='GET'?'Catatan belum dapat dimuat.':'Penyimpanan catatan belum terkonfirmasi.'),{code:payload.method==='GET'?'NOTES_READ_UNAVAILABLE':'WRITE_UNCERTAIN',uncertain:payload.method!=='GET'});}
        const result=await response.json().catch(()=>null);current();
        if(!response.ok||!result){unavailable();throw Object.assign(Error(result?.error||'NOTES_RESPONSE_INVALID'),{status:response.status,code:result?.error||'NOTES_RESPONSE_INVALID',uncertain:result?.error==='NOTES_WRITE_UNCERTAIN'});}
        return result;
      });
      const method=String(options.method||'GET').toUpperCase(),query=options.query||{},range=String(options.headers?.Range||'0-499').split('-').map(Number);
      if(['PATCH','DELETE'].includes(method)){
        if(!/^eq\.[0-9a-f-]{36}$/i.test(query.id||''))throw Object.assign(Error('Pilih catatan yang akan diubah.'),{code:'NOTES_ID_REQUIRED'});
        const existing=(await request({method:'GET',query:{id:query.id,limit:1}})).data?.[0];
        if(existing?.legacy_locked){
          if(!String(existing.content_cipher||'').startsWith('v1.'))throw Object.assign(Error('Format catatan lama memerlukan pemeriksaan.'),{code:'LEGACY_KEY_UNAVAILABLE'});
          await window.ACMS_PRIVACY?.unlock?.(this,state.user);current();
          const decoded=await window.ACMS_PRIVACY.processResponse('acms_focus_notes',existing);current();
          const values={};for(const key of ['title','content','color','is_pinned','sort_order'])values[key]=decoded[key];
          const migrated=await request({method:'MIGRATE',query:{id:query.id},expected_updated_at:existing.updated_at,body:{...values,...(method==='PATCH'?options.body:{})}});
          if(method==='PATCH')return migrated;
        }
      }
      const result=await request({method,query,range,body:options.body});
      noteServerStatus={owner,epoch,state:'ready',verified_at:new Date().toISOString()};
      window.dispatchEvent(new CustomEvent('acms:notes-storage-change'));
      if(method==='GET'&&result.data?.some(row=>row.legacy_locked)){
        await window.ACMS_PRIVACY?.unlock?.(this,state.user);current();
        result.data=await Promise.all(result.data.map(async row=>{
          if(!row.legacy_locked)return row;
          try{if(!String(row.content_cipher||'').startsWith('v1.'))throw Object.assign(Error('Legacy format unavailable'),{code:'LEGACY_KEY_UNAVAILABLE'});const decoded=await window.ACMS_PRIVACY.processResponse('acms_focus_notes',row);current();return {...decoded,legacy_locked:false};}
          catch(error){current();const locked={...row,title:'Catatan lama terenkripsi',content:'Catatan ini memerlukan pemulihan kunci lama. Catatan baru tetap dapat dibuat tanpa PIN.',legacy_error:error.code==='LEGACY_KEY_UNAVAILABLE'?'LEGACY_KEY_UNAVAILABLE':'LEGACY_DECRYPT_FAILED'};delete locked.title_cipher;delete locked.content_cipher;return locked;}
        }));
      }
      return result;
    }
    async selectAll(table,query={}){const pageSize=500,result=[];let revision;for(let start=0;start<100000;start+=pageSize){const response=await this.restRequest(table,{query,headers:{"Range-Unit":"items",Range:`${start}-${start+pageSize-1}`}});if(start&&revision!==response.revision)throw Object.assign(Error('Data berubah saat dimuat.'),{code:'REVISION_CONFLICT'});revision=response.revision;const rows=Array.isArray(response.data)?response.data:[];result.push(...rows);if(rows.length<pageSize)break;}Object.defineProperty(result,'serverRevision',{value:revision});return result;}
    async selectAllMany(queries){return window.ACMS_FINANCE_SYNC?.isEnabled?.()?window.ACMS_FINANCE_SYNC.selectAllMany(queries):Promise.all(queries.map(item=>this.selectAll(item.table,item.query)));}
    async insert(table,rows){const {data}=await this.restRequest(table,{method:"POST",body:rows,headers:{Prefer:"return=representation"}});return Array.isArray(data)?data:[];}
    async update(table,id,patch){const {data}=await this.restRequest(table,{method:"PATCH",query:{id:`eq.${id}`},body:patch,headers:{Prefer:"return=representation"}});return Array.isArray(data)?data[0]:null;}
    async delete(table,id){await this.restRequest(table,{method:"DELETE",query:{id:`eq.${id}`},headers:{Prefer:"return=minimal"}});}
    async upsert(table,rows,conflictColumns){const {data}=await this.restRequest(table,{method:"POST",query:{on_conflict:conflictColumns},body:rows,headers:{Prefer:"resolution=merge-duplicates,return=representation"}});return Array.isArray(data)?data:[];}
    async rpc(name,body){const {data}=await this.restRequest(`rpc/${name}`,{method:"POST",body});return data;}
    async assetRequest(endpoint,{method="GET",bucket="acms-logos",path="",paths=null,file=null}={}){
      let body,baseHeaders={};
      if(file){baseHeaders["Content-Type"]=file.type||"application/octet-stream";baseHeaders["X-ACMS-Asset-Bucket"]=bucket;baseHeaders["X-ACMS-Asset-Path"]=path;body=file;}
      else if(paths){baseHeaders["Content-Type"]="application/json";body=JSON.stringify({bucket,paths});}
      return this.withSessionRetry(async(session)=>{const response=await fetch(endpoint,{method,credentials:"same-origin",headers:{...baseHeaders,Authorization:`Bearer ${session.access_token}`},body});if(!response.ok){let data=null;try{data=await response.json();}catch{}const error=new Error(data?.error?.message||data?.message||`HTTP ${response.status}`);error.status=response.status;error.details=data;throw error;}return response;});
    }
    async uploadLogo(path,file){const response=await this.assetRequest("/api/assets/upload",{method:"POST",bucket:"acms-logos",path,file});return response.json();}
    async removeAssets(bucket,paths){const clean=(paths||[]).filter(Boolean);if(!clean.length)return;await this.assetRequest("/api/assets/delete",{method:"POST",bucket,paths:clean});}
    async removeLogos(paths){return this.removeAssets("acms-logos",paths);}
    async createSignedUrl(bucket,path,expiresIn=3600){
      if(!path)return "";
      const url=new URL("/api/assets/object",location.origin);url.searchParams.set("bucket",bucket);url.searchParams.set("path",path);
      return this.withSessionRetry(async(session)=>{const result=await fetch(url.toString(),{headers:{Authorization:`Bearer ${session.access_token}`},credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(10000)});if(!result.ok){let data=null;try{data=await result.json();}catch{}const error=new Error(data?.error?.message||"Aset privat tidak dapat dibaca.");error.status=result.status;error.details=data;throw error;}return URL.createObjectURL(await result.blob());});
    }
  }

  let memorySession=null;
  let authSessionEpoch=0;
  let noteServerStatus=null;
  let maintainerUnlockToken="";
  function parseStoredSession(raw){if(!raw)return null;try{const parsed=JSON.parse(raw);return parsed&&typeof parsed==="object"?parsed:null;}catch{return null;}}
  function trustedMeta(){return window.ACMS_PRIVACY?.getTrustedDeviceMeta?.()||null;}
  function shouldPersistSession(session){const meta=trustedMeta(),userId=session?.user?.id||state.user?.id||null;return Boolean(meta?.enabled&&meta?.userId&&userId&&meta.userId===userId);}
  function saveSession(session){
    if(memorySession?.user?.id!==session?.user?.id)authSessionEpoch++;
    memorySession=session;
    let raw="";try{raw=JSON.stringify(session);}catch(error){reportError("session.serialize",error);return;}
    try{sessionStorage.setItem(SESSION_KEY,raw);}catch(error){reportError("session.save.tab",error);}
    if(shouldPersistSession(session)){try{localStorage.setItem(SESSION_KEY,raw);}catch(error){reportError("session.save.persistent",error);}}
    else{try{localStorage.removeItem(SESSION_KEY);}catch{}}
  }
  function loadSavedSession(){
    const meta=trustedMeta();
    if(meta?.enabled&&meta?.userId){
      let persistentRaw="";try{persistentRaw=localStorage.getItem(SESSION_KEY)||"";}catch{}
      const saved=parseStoredSession(persistentRaw);
      const savedUserId=saved?.user?.id||null;
      if(saved&&savedUserId===meta.userId){memorySession=saved;try{sessionStorage.setItem(SESSION_KEY,persistentRaw);}catch{}return saved;}
      if(persistentRaw){try{localStorage.removeItem(SESSION_KEY);}catch{}}
    }else{try{localStorage.removeItem(SESSION_KEY);}catch{}}
    let tabRaw="";try{tabRaw=sessionStorage.getItem(SESSION_KEY)||"";}catch{}
    const saved=parseStoredSession(tabRaw);
    if(saved){memorySession=saved;return saved;}
    if(tabRaw){try{sessionStorage.removeItem(SESSION_KEY);}catch{}}
    return memorySession;
  }
  function setTrustedSessionPersistence(enabled){
    if(!state.session)return false;
    let raw="";try{raw=JSON.stringify(state.session);}catch{return false;}
    try{sessionStorage.setItem(SESSION_KEY,raw);}catch{}
    if(enabled&&shouldPersistSession(state.session)){try{localStorage.setItem(SESSION_KEY,raw);}catch{return false;}}
    else{try{localStorage.removeItem(SESSION_KEY);}catch{}}
    return true;
  }
  function clearSession(){
    authSessionEpoch++;
    if(state.demoMode)saveDemoModeFlag(false);
    if(state.realApi)state.api=state.realApi;
    state.demoMode=false;state.demoDataset=null;state.demoReturnPeriodStart=null;state.realApi=null;
    window.ACMS_PRIVACY?.lock?.();
    memorySession=null;maintainerUnlockToken="";pendingAuthVerification=null;pendingAuthVerificationPromise=null;registrationResumeEmail="";
    try{localStorage.removeItem(SESSION_KEY);}catch{}
    try{sessionStorage.removeItem(SESSION_KEY);}catch{}
    state.session=null;state.user=null;state.settings=null;state.access=null;state.launcherAppearance=null;state.launcherAppearanceSource=null;state.learningSection="home";state.learningReturnSection=null;state.learningCatalog=null;state.learningBlockId="";state.learningSubject=null;
    state.accounts=[];state.categories=[];state.recurring=[];state.transactions=[];state.periodBalances=[];state.periods=[];state.periodChangeDraft=null;state.periodDeleteDraft=null;
    state.editingTransactionId=null;state.transactionVisibleCount=50;clearAssetUrls();state.transactionCache.clear();companionMutationReceipts.clear();
    ["summaryCards","accountCards","balancePieChart","expenseBarChart","dailyLineChart","recurringCompliance","recentTransactions","transactionTable","monthlyBalanceTable","reportContent","accountSettingsList","categorySettingsList","recurringSettingsList","personalizationWelcomeBanner","periodStatusBanner","planningStatusNotice","debtSummaryCard"].forEach(id=>el(id)?.replaceChildren());
    el("transactionForm")?.reset();el("generalSettingsForm")?.reset();
    if(el("transactionId"))el("transactionId").value="";
    if(el("userEmail"))el("userEmail").textContent=""; if(el("sidebarUserEmail"))el("sidebarUserEmail").textContent="";
  }
  function clearRuntimeForTrustedExit(){
    authSessionEpoch++;
    if(state.demoMode)saveDemoModeFlag(false);
    if(state.realApi)state.api=state.realApi;
    state.demoMode=false;state.demoDataset=null;state.demoReturnPeriodStart=null;state.realApi=null;
    window.ACMS_PRIVACY?.lock?.();
    // Keep the persistent trusted session in localStorage, but remove all live/tab credentials
    // and decrypted application data from memory before returning to the ACMS power screen.
    memorySession=null;maintainerUnlockToken="";
    try{sessionStorage.removeItem(SESSION_KEY);}catch{}
    state.session=null;state.user=null;state.settings=null;state.access=null;state.launcherAppearance=null;state.launcherAppearanceSource=null;state.learningSection="home";state.learningReturnSection=null;
    state.accounts=[];state.categories=[];state.recurring=[];state.transactions=[];state.periodBalances=[];state.periods=[];state.periodChangeDraft=null;state.periodDeleteDraft=null;
    state.editingTransactionId=null;state.transactionVisibleCount=50;clearAssetUrls();state.transactionCache.clear();companionMutationReceipts.clear();
    ["summaryCards","accountCards","balancePieChart","expenseBarChart","dailyLineChart","recurringCompliance","recentTransactions","transactionTable","monthlyBalanceTable","reportContent","accountSettingsList","categorySettingsList","recurringSettingsList","personalizationWelcomeBanner","periodStatusBanner","planningStatusNotice","debtSummaryCard"].forEach(id=>el(id)?.replaceChildren());
    el("transactionForm")?.reset();el("generalSettingsForm")?.reset();
    if(el("transactionId"))el("transactionId").value="";
    if(el("userEmail"))el("userEmail").textContent="";if(el("sidebarUserEmail"))el("sidebarUserEmail").textContent="";
  }

  async function restoreTrustedAccess(){
    if(!await restoreSession({trustedStartup:true}))throw Object.assign(new Error("Login tersimpan sudah kedaluwarsa. Silakan masuk kembali."),{code:"ACMS_TRUSTED_SESSION_INVALID"});
    state.demoMode=loadDemoModeFlag();
    await enterAuthenticatedLauncher({silent:true});
    return true;
  }

  async function runTrustedPowerStartup(){
    try{
      await window.ACMSTrustedDevice.runStartupBoot(restoreTrustedAccess);
      return true;
    }catch(error){
      if(error?.code==="ACMS_TRUSTED_SESSION_TEMPORARY"){
        showLogin();
        const notice=el("loginNotice");if(notice){notice.textContent="Koneksi sementara tidak tersedia. Simpan login tetap aktif; coba buka ACMS kembali saat koneksi stabil.";notice.classList.remove("hidden");}
        toast("Simpan login tetap aktif. Sesi lokal tidak dihapus karena gangguan jaringan sementara.","warning",7500);
        return false;
      }
      if(isExplicitSessionRejection(error))clearSession();
      showLogin();
      const notice=el("loginNotice");if(notice){notice.textContent=isExplicitSessionRejection(error)?(error?.message||"Login tersimpan tidak dapat digunakan. Silakan masuk kembali."):"Sesi login tidak dihapus karena gangguan di luar layanan autentikasi. Coba kembali saat koneksi stabil.";notice.classList.remove("hidden");}
      return false;
    }
  }

  function emitSessionState(){window.dispatchEvent(new CustomEvent("acms:session-change",{detail:{authenticated:Boolean(state.user),userId:state.user?.id||null}}));}
  const ARBOR_HISTORY_KEY="__arborVitaeNavigation";
  const ARBOR_HISTORY_DEPTH=Object.freeze({login:0,launcher:1,acms:2,learning:2,learningActivation:3,learningCompanion:3});
  function readArborNavigation(value=history.state){
    const nav=value?.[ARBOR_HISTORY_KEY];
    if(!nav||typeof nav!=="object")return null;
    const screen=String(nav.screen||"");
    if(!(screen in ARBOR_HISTORY_DEPTH))return null;
    return {screen,depth:Number.isFinite(Number(nav.depth))?Number(nav.depth):ARBOR_HISTORY_DEPTH[screen],section:nav.section||"home",learningLevel:Number(nav.learningLevel)||0,lesson:nav.lesson||null};
  }
  function writeArborNavigation(screen,{mode="push"}={}){
    if(!(screen in ARBOR_HISTORY_DEPTH))return false;
    const next={...(history.state||{}),[ARBOR_HISTORY_KEY]:{screen,depth:ARBOR_HISTORY_DEPTH[screen],version:1}};
    try{
      if(mode==="replace")history.replaceState(next,"");
      else history.pushState(next,"");
      return true;
    }catch(error){reportError("arbor.navigation.history",error);return false;}
  }
  function initializeArborNavigationBase(){
    if(readArborNavigation())return;
    writeArborNavigation("login",{mode:"replace"});
  }
  function recordLauncherNavigation(){
    const current=readArborNavigation();
    if(current?.screen==="launcher")return true;
    if(current?.screen==="login"||!current)return writeArborNavigation("launcher",{mode:"push"});
    return writeArborNavigation("launcher",{mode:"replace"});
  }
  function recordServiceNavigation(screen,{mode="push"}={}){
    const current=readArborNavigation();
    if(current?.screen===screen)return true;
    if(mode==="none")return true;
    if(mode==="replace")return writeArborNavigation(screen,{mode:"replace"});
    if(screen==="learningActivation"&&current?.screen==="learning")return writeArborNavigation(screen,{mode:"push"});
    if(screen==="learningCompanion"&&current?.screen==="learning")return writeArborNavigation(screen,{mode:"push"});
    if(screen==="acms"&&current?.screen==="learning"&&mode==="push")return writeArborNavigation(screen,{mode:"push"});
    if(current?.screen==="launcher"||(screen==="learning"&&current?.screen==="login"))return writeArborNavigation(screen,{mode:"push"});
    return writeArborNavigation(screen,{mode:"replace"});
  }
  function backToLauncherHistory(){
    const current=readArborNavigation();
    if(current?.depth>=2){try{history.back();return true;}catch(error){reportError("arbor.navigation.back",error);}}
    return false;
  }
  function backToLoginHistory(){
    const current=readArborNavigation();
    if(current?.depth>0){try{history.go(-current.depth);return true;}catch(error){reportError("arbor.navigation.login",error);}}
    if(current?.screen!=="login")writeArborNavigation("login",{mode:"replace"});
    return false;
  }
  function hideAccessAuthViews(){el("registrationView")?.classList.add("hidden");el("paymentGateView")?.classList.add("hidden");}
  function sanitizeLauncherAppearance(value={}){
    const anime=["off","feminina","masculina"].includes(String(value?.anime||"").toLowerCase())?String(value.anime).toLowerCase():"masculina";
    let background=String(value?.background||"").toLowerCase();
    if(!["masculina","feminina","theme"].includes(background))background=anime==="feminina"?"feminina":anime==="masculina"?"masculina":"theme";
    return {anime,background};
  }
  function captureLauncherAppearanceFromAuth(){
    const login=el("loginView"),current=window.ACMSLoginAppearance?.getCurrent?.()||{};
    state.launcherAppearance=sanitizeLauncherAppearance({anime:login?.dataset?.loginAnime||current?.anime||"masculina",background:login?.dataset?.loginBackground||document.documentElement?.dataset?.loginBackground||""});
    state.launcherAppearanceSource="auth";
    return state.launcherAppearance;
  }
  function currentLauncherAppearance(){
    if(state.launcherAppearance)return sanitizeLauncherAppearance(state.launcherAppearance);
    const current=window.ACMSLoginAppearance?.getCurrent?.()||{};
    state.launcherAppearance=sanitizeLauncherAppearance({anime:current?.anime||"masculina",background:document.documentElement?.dataset?.loginBackground||""});
    state.launcherAppearanceSource=state.launcherAppearanceSource||"derived";
    return state.launcherAppearance;
  }
  function syncLauncherAppearanceFromLoginEvent(event){
    const serviceSurfaceActive=["launcherView","learningActivationView","learningWorkspaceView"].some(id=>!el(id)?.classList.contains("hidden"));
    if(!serviceSurfaceActive)return;
    if(state.launcherAppearanceSource!=="auth"){
      const appearance=event?.detail?.appearance||window.ACMSLoginAppearance?.getCurrent?.()||{};
      const background=appearance?.animeBackgroundActive===false?appearance?.conventionalBackground:appearance?.anime;
      state.launcherAppearance=sanitizeLauncherAppearance({anime:appearance?.anime||"masculina",background});
      state.launcherAppearanceSource="account";
    }
    applyLauncherAppearance();
    if(!el("launcherView")?.classList.contains("hidden"))renderLauncherAnime();
    if(!el("learningWorkspaceView")?.classList.contains("hidden"))renderLearningCharacter();
  }
  function applyLauncherAppearance(){
    const appearance=currentLauncherAppearance();
    [el("launcherView"),el("learningActivationView"),el("learningWorkspaceView")].filter(Boolean).forEach(view=>{delete view.dataset.loginBackground;delete view.dataset.loginAnime;});
    return appearance;
  }
  let launcherAnimeCleanup=null;
  function launcherAnimeAsset(anime){return anime==="feminina"?"./assets/anime/feminina/founder-rc30-canonical/feminina_front-640.webp?v=perf-launch-012":"./assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral-640.webp?v=perf-launch-012";}
  function clearLauncherAnime(){if(typeof launcherAnimeCleanup==="function")launcherAnimeCleanup();launcherAnimeCleanup=null;const stage=el("launcherAnimeStage");if(stage){stage.replaceChildren();stage.hidden=true;stage.classList.add("hidden");}}
  function renderLauncherAnime(){
    if(window.ArborPortal){window.ArborPortal.show();return;}
    clearLauncherAnime();
    const view=el("launcherView"),stage=el("launcherAnimeStage");if(!view||!stage||view.classList.contains("hidden"))return;
    const appearance=applyLauncherAppearance(),anime=String(appearance?.anime||"masculina");if(anime==="off")return;
    const wrapper=document.createElement("div"),image=document.createElement("img");wrapper.className="arbor-launcher-anime-character";wrapper.dataset.anime=anime;wrapper.setAttribute("aria-hidden","true");image.className="arbor-launcher-anime-image";image.alt="";image.decoding="async";image.loading="eager";image.draggable=false;image.src=launcherAnimeAsset(anime);wrapper.appendChild(image);stage.replaceChildren(wrapper);stage.hidden=false;stage.classList.remove("hidden");
    let drag=null,offsetX=0,offsetY=0;const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
    const apply=()=>{wrapper.style.setProperty("--arbor-anime-x",`${offsetX}px`);wrapper.style.setProperty("--arbor-anime-y",`${offsetY}px`);};
    const end=(event)=>{if(!drag)return;try{wrapper.releasePointerCapture?.(drag.id);}catch{}wrapper.classList.remove("is-dragging");drag=null;event?.preventDefault?.();};
    const move=(event)=>{if(!drag||event.pointerId!==drag.id)return;const nextX=drag.baseX+(event.clientX-drag.x),nextY=drag.baseY+(event.clientY-drag.y),viewRect=view.getBoundingClientRect(),nodeRect=wrapper.getBoundingClientRect(),maxX=Math.max(40,viewRect.width-nodeRect.width*.45),maxY=Math.max(30,viewRect.height-nodeRect.height*.55);offsetX=clamp(nextX,-Math.min(120,nodeRect.width*.35),maxX);offsetY=clamp(nextY,-maxY,Math.min(100,nodeRect.height*.3));apply();event.preventDefault();};
    const start=(event)=>{if(event.button!==undefined&&event.button!==0)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY,baseX:offsetX,baseY:offsetY};wrapper.classList.add("is-dragging");try{wrapper.setPointerCapture?.(event.pointerId);}catch{}event.preventDefault();};
    wrapper.addEventListener("pointerdown",start);wrapper.addEventListener("pointermove",move);wrapper.addEventListener("pointerup",end);wrapper.addEventListener("pointercancel",end);
    launcherAnimeCleanup=()=>{wrapper.removeEventListener("pointerdown",start);wrapper.removeEventListener("pointermove",move);wrapper.removeEventListener("pointerup",end);wrapper.removeEventListener("pointercancel",end);};
  }
  const ARBOR_SERVICE_MARKS=Object.freeze({
    learning:{selector:'img[data-arbor-service-mark="learning"]',src:"./assets/logos/arbor-vitae-founder-20260917-640.webp?v=av-brand-lifecycle-007",fallback:"./assets/logos/arbor-vitae-founder-20260917.png"},
    acms:{selector:'img[data-arbor-service-mark="acms"]',src:"./assets/logos/acms-founder-finance-tree-20260917-640.webp?v=av-brand-lifecycle-007",fallback:"./assets/logos/acms-founder-finance-tree-20260917.png"}
  });
  function restoreLauncherServiceMarks(){
    const launcher=el("launcherView");if(!launcher)return;
    for(const spec of Object.values(ARBOR_SERVICE_MARKS)){
      const image=launcher.querySelector(spec.selector);if(!image)continue;
      image.hidden=false;image.removeAttribute("hidden");image.removeAttribute("aria-hidden");
      image.style.removeProperty("display");image.style.removeProperty("visibility");image.style.removeProperty("opacity");
      image.onerror=()=>{const current=String(image.getAttribute("src")||"");if(current!==spec.fallback){image.setAttribute("src",spec.fallback);}else image.onerror=null;};
      const current=String(image.getAttribute("src")||"");
      if(current!==spec.src||image.complete&&image.naturalWidth===0)image.setAttribute("src",spec.src);
    }
  }
  function hideLauncher(){window.ArborPortal?.hide();window.ArborLessons?.leave();clearLauncherAnime();["launcherView","learningActivationView","learningWorkspaceView"].forEach(id=>el(id)?.classList.add("hidden"));}
  function syncLauncherAccess(access=state.access||{}){
    const hasAccessState=Boolean(access&&typeof access==="object"&&Object.keys(access).length);
    const acms=access?.services?.acms||{},learning=access?.services?.learning||{};
    const acmsButton=el("openAcmsWorkspaceButton"),acmsStatus=el("launcherAcmsStatus"),learningButton=el("openLearningWorkspaceButton"),learningStatus=el("launcherLearningStatus");
    const ecosystemAllowed=access?.allowed===true||acms.allowed===true;
    const sinapsAllowed=learning.allowed===true;
    if(acmsButton){
      acmsButton.disabled=hasAccessState&&!ecosystemAllowed;
      acmsButton.classList.toggle("arbor-service-logo-button-locked",hasAccessState&&!ecosystemAllowed);
      acmsButton.dataset.acmsAllowed=String(ecosystemAllowed);
    }
    if(acmsStatus)acmsStatus.textContent=!hasAccessState?"Status akses belum terverifikasi.":ecosystemAllowed?"Akses Arbor Vitae aktif · Finance siap dibuka.":"Aktivasi Arbor Vitae diperlukan.";
    if(learningButton){
      learningButton.disabled=hasAccessState&&!ecosystemAllowed;
      learningButton.classList.toggle("arbor-service-logo-button-locked",hasAccessState&&!ecosystemAllowed);
      learningButton.dataset.learningAllowed=String(ecosystemAllowed);
      learningButton.dataset.sinapsAllowed=String(sinapsAllowed);
    }
    if(learningStatus)learningStatus.textContent=!hasAccessState?"Status akses belum terverifikasi.":ecosystemAllowed?(sinapsAllowed?"Akses aktif · Ruang Sinaps aktif.":"Akses aktif · Ruang Sinaps memakai token khusus."):"Aktivasi Arbor Vitae diperlukan.";
  }
  function showLauncher(access=state.access){clearPaymentAccessRefreshTimer();if(access)state.access=access;hideLauncher();applyLauncherAppearance();el("loginView")?.classList.add("hidden");hideAccessAuthViews();el("appView")?.classList.add("hidden");el("appClosedView")?.classList.add("hidden");el("appClosedView")?.setAttribute("aria-hidden","true");el("configErrorView")?.classList.add("hidden");el("forgotPasswordView")?.classList.add("hidden");syncLauncherAccess();restoreLauncherServiceMarks();el("launcherView")?.classList.remove("hidden");requestAnimationFrame(()=>restoreLauncherServiceMarks());try{window.scrollTo({top:0,left:0,behavior:"auto"});}catch{}document.title="Arbor Vitae — Pilih Layanan";renderLauncherAnime();emitSessionState();guardPostLoginSurface("launcherView","halaman pemilihan layanan");}
  async function enterAuthenticatedLauncher({silent=false}={}){
    const gate=await enforceAccessGate();
    if(!gate.allowed)return {access:gate.access||null,error:gate.error||null,gated:true,recoveryPending:Boolean(gate.recoveryPending)};
    showLauncher(gate.access);recordLauncherNavigation();return {access:gate.access,error:null,gated:false};
  }
  async function openAcmsWorkspace({historyMode="push"}={}){
    const button=el("openAcmsWorkspaceButton");setButtonBusy(button,true,"Memeriksa ACMS…");
    try{
      try{await registerCurrentAccessIntent();}catch(error){reportError("access.register.intent.acms-entry",error);}
      const payload=await fetchAccessStatus(),access=payload?.access||{};state.access=access;syncLauncherAccess(access);
      if(access?.services?.acms?.allowed!==true&&access?.allowed!==true){showPaymentGate(access);return;}
      const serverFinance=await window.ACMS_FINANCE_SYNC?.activate?.(state.api,state.user);
      if(!serverFinance)throw new Error("Finance server belum dapat dihubungkan.");
      showApp();recordServiceNavigation("acms",{mode:historyMode});await loadAllData({keepPeriod:false});
    }
    catch(error){reportError("arbor.launcher.open-acms",error);window.ACMS_PRIVACY?.lock?.();await enterAuthenticatedLauncher({silent:true});toast(safeErrorText("arbor.launcher.open-acms",error,"Arbor Vitae Finance belum dapat dibuka."),"error",7000);}
    finally{setButtonBusy(button,false);}
  }
  const LEARNING_CATALOG_CLIENT_VERSION="arbor-vitae.learning-catalog.v1";
  const LEARNING_CATALOG_FALLBACK=Object.freeze([
    Object.freeze({id:"foundation-medicine-1",name:"Foundation Medicine I",active:true,order:10,subjects:Object.freeze([])}),
    Object.freeze({id:"foundation-medicine-2",name:"Foundation Medicine II",active:true,order:20,subjects:Object.freeze([])}),
    Object.freeze({id:"foundation-medicine-3",name:"Foundation Medicine III",active:true,order:30,subjects:Object.freeze([])}),
    Object.freeze({id:"foundation-medicine-4",name:"Foundation Medicine IV",active:true,order:40,subjects:Object.freeze([])}),
    Object.freeze({id:"foundation-medicine-5",name:"Foundation Medicine V",active:true,order:50,subjects:Object.freeze([])}),
    Object.freeze({id:"cnd-1",name:"CnD 1",active:true,order:60,subjects:Object.freeze([])}),
    Object.freeze({id:"cnd-2",name:"CnD 2",active:true,order:70,subjects:Object.freeze([])}),
    Object.freeze({id:"cnd-3",name:"CnD 3",active:true,order:80,subjects:Object.freeze([])}),
    Object.freeze({id:"cnd-4",name:"CnD 4",active:true,order:90,subjects:Object.freeze([])})
  ]);
  function fallbackLearningCatalog(){return {version:LEARNING_CATALOG_CLIENT_VERSION,updated_at:null,blocks:LEARNING_CATALOG_FALLBACK.map(block=>({...block,subjects:[]}))};}
  function cleanLearningCatalogClient(value){
    const source=value&&typeof value==="object"&&!Array.isArray(value)?value:{},blocks=[];
    for(const [index,input] of (Array.isArray(source.blocks)?source.blocks:[]).slice(0,80).entries()){
      if(!input||typeof input!=="object"||input.active===false)continue;
      const id=String(input.id||"").trim().slice(0,80),name=String(input.name||"").replace(/\s+/g," ").trim().slice(0,100);if(!id||!name)continue;
      const subjects=[];
      for(const [subjectIndex,subject] of (Array.isArray(input.subjects)?input.subjects:[]).slice(0,80).entries()){
        if(!subject||typeof subject!=="object"||subject.active===false)continue;
        const subjectId=String(subject.id||"").trim().slice(0,80),subjectName=String(subject.name||"").replace(/\s+/g," ").trim().slice(0,100);if(!subjectId||!subjectName)continue;
        subjects.push({id:subjectId,name:subjectName,active:true,order:Number.isFinite(Number(subject.order))?Number(subject.order):(subjectIndex+1)*10});
      }
      subjects.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name,"id"));
      blocks.push({id,name,active:true,order:Number.isFinite(Number(input.order))?Number(input.order):(index+1)*10,subjects});
    }
    blocks.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name,"id"));
    const validServerCatalog=source.version===LEARNING_CATALOG_CLIENT_VERSION&&Array.isArray(source.blocks);
    return validServerCatalog?{version:LEARNING_CATALOG_CLIENT_VERSION,updated_at:typeof source.updated_at==="string"?source.updated_at:null,blocks}:fallbackLearningCatalog();
  }
  function learningBlockPreferenceKey(){return "arbor-vitae.learning.block.v1:"+(state.user?.id||"guest");}
  function readLearningBlockPreference(){try{return localStorage.getItem(learningBlockPreferenceKey())||"";}catch{return "";}}
  function writeLearningBlockPreference(value){try{if(value)localStorage.setItem(learningBlockPreferenceKey(),value);else localStorage.removeItem(learningBlockPreferenceKey());}catch{}}
  function currentLearningBlock(){
    const catalog=state.learningCatalog||fallbackLearningCatalog(),blocks=Array.isArray(catalog.blocks)?catalog.blocks:[];
    return blocks.find(block=>block.id===state.learningBlockId)||blocks[0]||null;
  }
  function learningSubjectInitials(name){
    const parts=String(name||"").trim().split(/\s+/).filter(Boolean);if(!parts.length)return "AV";
    return parts.slice(0,2).map(part=>part.charAt(0).toUpperCase()).join("");
  }
  function updateEncephalonAutoCover(){
    window.dispatchEvent(new CustomEvent('arbor-library-cover-picker-session',{detail:{userId:state.user?.id||''}}));
    window.ArborLibraryAutoCover?.update({books:state.libraryBooks,userId:state.user?.id||"",admin:state.libraryCanManage===true,request:accessControlRequest,read:requestLearningLibraryDocument,contentInfo:requestLearningLibraryContentInfo,range:requestLearningLibraryOfflineRange,reload:loadEncephalonBooks});
  }
  function renderEncephalonLibraryShell(){
    window.ArborLibraryCatalog?.render({books:state.libraryBooks,labels:state.libraryLabels||[],error:state.libraryBooksError,userId:state.user?.id||"",canManage:state.libraryCanManage===true,request:accessControlRequest,coverRequest:requestLearningLibraryCover,reload:loadEncephalonBooks,open:openEncephalonBook});
    updateEncephalonAutoCover();
  }
  window.addEventListener("arbor-library-cover-missing",event=>{
    const detail=event?.detail||{},book=(state.libraryBooks||[]).find(item=>item.id===detail.bookId);
    if(!state.user?.id||!book||!(state.libraryCanManage===true||book.can_edit===true))return;
    if(String(book.cover_version||0)!==String(detail.coverVersion||0))return;
    if(book.needs_auto_cover!==true)book.needs_auto_cover=true;
    updateEncephalonAutoCover();
  });
  let libraryLoadSerial=0,libraryBooksOwner='';
  async function loadEncephalonBooks(expectedBookId=""){
    const owner=state.user?.id,epoch=authSessionEpoch,previous=owner&&libraryBooksOwner===owner?state.libraryBooks:null;
    if(navigator.onLine===false&&Array.isArray(previous)){renderEncephalonLibraryShell();return !expectedBookId||previous.some(book=>book.id===expectedBookId);}
    const serial=++libraryLoadSerial;
    state.libraryBooks=null;state.libraryBooksError=false;state.libraryCanManage=false;state.libraryCanAddDrive=false;state.libraryCanUploadPdf=false;state.libraryLabels=[];renderEncephalonLibraryShell();syncEncephalonAdminPanel();
    try{
      const data=await accessControlRequest("/api/learning/library/books");
      if(serial!==libraryLoadSerial)return false;
      if(!Array.isArray(data?.books))throw Error("LIBRARY_CATALOG_INVALID");
      if(state.user?.id!==owner||authSessionEpoch!==epoch)return false;libraryBooksOwner=owner;
      state.libraryBooks=data.books;state.libraryCanManage=data.can_manage===true;state.libraryCanAddDrive=data.can_add_drive_book===true||state.libraryCanManage;state.libraryCanUploadPdf=data.can_upload_pdf===true||state.libraryCanManage;state.libraryLabels=Array.isArray(data.labels)?data.labels:[];renderEncephalonLibraryShell();syncEncephalonAdminPanel();window.ArborLearningConsent?.updateAdmin(state.libraryCanManage);
      return !expectedBookId||data.books.some(book=>book.id===expectedBookId);
    }catch(error){
      if(serial!==libraryLoadSerial)return false;
      reportError("arbor.learning.encephalon.catalog",error);
      if(state.user?.id!==owner||authSessionEpoch!==epoch)return false;
      const temporary=!isExplicitSessionRejection(error)&&(accessRequestIsTransient(error)||error?.code==='ACMS_AUTH_OFFLINE');
      state.libraryBooks=temporary&&Array.isArray(previous)?previous:[];state.libraryBooksError=!temporary;renderEncephalonLibraryShell();
      return temporary&&Array.isArray(previous)&&(!expectedBookId||previous.some(book=>book.id===expectedBookId));
    }
  }
  async function openEncephalonBook(bookId){
    if(!await window.ArborLearningConsent?.ensure("encephalon"))return;
    const book=(state.libraryBooks||[]).find(item=>item.id===bookId);
    const loaded=await window.ArborDocumentReader?.openLibraryBook(bookId,book||{});
    if(loaded===false&&!el("learningDocumentReader")?.classList.contains("hidden"))toast("Buku belum dapat dibuka. Coba lagi.","warning",7000);
  }
  const LEARNING_LIBRARY_MAX_UPLOAD_BYTES=1024*1024*1024;
  const LEARNING_LIBRARY_UPLOAD_PART_TIMEOUT_MS=120000;
  const LEARNING_LIBRARY_UPLOAD_CONCURRENCY=3;
  const LEARNING_LIBRARY_UPLOAD_RETRY_DELAYS_MS=Object.freeze([750,1500,3000]);
  const LEARNING_LIBRARY_UPLOAD_RESUME_KEY="arbor-vitae.learning-library-upload-resume.v1";
  let encephalonUploadBusy=false;
  let encephalonUploadRuntime=null;

  function currentEncephalonSourceMode(){
    return state.libraryCanUploadPdf===true&&el("learningEncephalonSourceModeUpload")?.checked?"upload":"drive";
  }
  function syncEncephalonSourceMode(){
    const upload=currentEncephalonSourceMode()==="upload";
    el("learningEncephalonDriveSourceFields")?.classList.toggle("hidden",upload);
    el("learningEncephalonUploadSourceFields")?.classList.toggle("hidden",!upload);
    const source=el("learningEncephalonBookSource"),file=el("learningEncephalonBookFile");
    if(source){source.required=!upload;source.disabled=upload;}
    if(file){file.required=upload;file.disabled=!upload;}
  }
  function resetEncephalonUploadProgress(){
    const progress=el("learningEncephalonBookUploadProgress");
    if(progress){progress.max=1;progress.value=0;progress.removeAttribute("aria-valuetext");progress.classList.add("hidden");}
  }
  function syncEncephalonAdminPanel(){
    const button=el("learningEncephalonAdminAddBookButton");
    if(button)button.classList.toggle("hidden",state.libraryCanAddDrive!==true);
    const upload=el("learningEncephalonSourceModeUpload");if(upload){upload.disabled=state.libraryCanUploadPdf!==true;upload.closest('label')?.classList.toggle('hidden',state.libraryCanUploadPdf!==true);if(state.libraryCanUploadPdf!==true){upload.checked=false;if(el("learningEncephalonSourceModeDrive"))el("learningEncephalonSourceModeDrive").checked=true;}}
    const labels=el("learningEncephalonBookLabels"),existing=el("learningEncephalonBookExistingLabels");if(labels){labels.disabled=state.libraryCanManage!==true;labels.closest('label')?.classList.toggle('hidden',state.libraryCanManage!==true);}if(existing){existing.classList.toggle('hidden',state.libraryCanManage===true);existing.replaceChildren(...(state.libraryLabels||[]).map(label=>{const item=document.createElement('option');item.value=label.name;item.textContent=label.name;return item;}));}
    syncEncephalonSourceMode();
    if(state.libraryCanAddDrive!==true){
      const dialog=el("learningEncephalonAdminAddBookDialog");
      if(dialog?.open&&!encephalonUploadBusy)dialog.close();
    }
  }
  function openEncephalonAdminAddBook(){
    if(state.libraryCanAddDrive!==true){toast("Akses tambah buku belum tersedia.","warning",5000);return;}
    const dialog=el("learningEncephalonAdminAddBookDialog");
    if(!dialog)return;
    if(state.libraryCanUploadPdf===true){if(el("learningEncephalonSourceModeUpload"))el("learningEncephalonSourceModeUpload").checked=true;}
    syncEncephalonSourceMode();resetEncephalonUploadProgress();
    if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
    requestAnimationFrame(()=>currentEncephalonSourceMode()==="upload"
      ?el("learningEncephalonBookFile")?.focus({preventScroll:true})
      :el("learningEncephalonBookSource")?.focus({preventScroll:true}));
  }
  function encephalonAddBookErrorMessage(error){
    const code=String(error?.code||error?.details?.error?.code||error?.details?.code||"").toUpperCase();
    const known={
      LIBRARY_SOURCE_REQUIRED:"Pilih tepat satu sumber PDF: Google Drive atau upload langsung.",
      LIBRARY_COVER_MISSING:"Pilih kembali file sampul AVIF atau WebP.",
      LIBRARY_COVER_EMPTY:"File sampul kosong. Pilih gambar lain.",
      LIBRARY_COVER_TOO_LARGE:"Ukuran sampul melebihi 2 MiB.",
      LIBRARY_COVER_TYPE_INVALID:"Format sampul harus AVIF atau WebP.",
      LIBRARY_COVER_FORMAT_INVALID:"Isi file sampul tidak sesuai dengan format AVIF atau WebP.",
      LIBRARY_SOURCE_INVALID:"Tautan file tidak dikenali. Gunakan file PDF individual Google Drive, OneDrive, atau SharePoint.",
      LIBRARY_SOURCE_NOT_PUBLIC:"Sumber belum mengizinkan pembacaan PDF. Periksa izin tautan file, lalu coba lagi.",
      LIBRARY_SOURCE_TYPE_INVALID:"File sumber tidak terbaca sebagai PDF yang valid.",
      LIBRARY_SOURCE_TOO_LARGE:"PDF melebihi batas 1 GiB.",
      LIBRARY_SOURCE_UPSTREAM_FAILED:"Google Drive belum dapat memvalidasi PDF. Coba lagi beberapa saat.",
      LIBRARY_STORE_UNAVAILABLE:"Penyimpanan sumber Encephalon belum tersedia.",
      LIBRARY_UPLOAD_INVALID:"Identitas upload PDF tidak valid.",
      LIBRARY_UPLOAD_EMPTY:"File PDF kosong.",
      LIBRARY_UPLOAD_NOT_FOUND:"Sesi upload PDF tidak ditemukan. Mulai upload kembali.",
      LIBRARY_UPLOAD_EXPIRED:"Sesi upload PDF sudah kedaluwarsa. Mulai upload kembali.",
      LIBRARY_UPLOAD_STATE_INVALID:"Status upload PDF tidak valid.",
      LIBRARY_UPLOAD_PART_INVALID:"Bagian upload PDF tidak valid.",
      LIBRARY_UPLOAD_PART_SIZE_INVALID:"Ukuran bagian upload PDF tidak sesuai.",
      LIBRARY_UPLOAD_PART_FAILED:"Sebagian PDF belum dapat disimpan. Sesi tetap tersedia untuk dilanjutkan.",
      LIBRARY_UPLOAD_PART_TIMEOUT:"Koneksi upload melewati batas waktu. Pilih file yang sama untuk melanjutkan.",
      LIBRARY_UPLOAD_PART_UNREACHABLE:"Koneksi upload terputus. Pilih file yang sama untuk melanjutkan.",
      LIBRARY_UPLOAD_MANIFEST_FAILED:"Bagian PDF tersimpan, tetapi status resume belum dapat dicatat. Pilih file yang sama untuk mencoba lagi.",
      LIBRARY_UPLOAD_FINGERPRINT_MISMATCH:"File PDF yang dipilih tidak cocok dengan sesi upload tersimpan.",
      LIBRARY_UPLOAD_CANCELLED:"Upload PDF dibatalkan.",
      LIBRARY_UPLOAD_PARTS_INVALID:"Daftar bagian PDF belum lengkap.",
      LIBRARY_UPLOAD_COMPLETE_FAILED:"R2 belum dapat menyelesaikan upload PDF.",
      LIBRARY_UPLOAD_SIZE_MISMATCH:"Ukuran PDF selesai tidak sama dengan file yang dipilih.",
      LIBRARY_DB_BRIDGE_UNAVAILABLE:"Jalur pencatatan Encephalon ke database belum tersedia.",
      LIBRARY_DB_WRITE_FAILED:"PDF tervalidasi, tetapi pencatatan buku ke database gagal.",
      LIBRARY_BOOK_ARGUMENT_INVALID:"Identitas buku tidak valid.",
      LIBRARY_BOOK_METADATA_INVALID:"Metadata buku tidak valid.",
      LIBRARY_BOOK_ID_CONFLICT:"ID buku bertabrakan. Coba kirim ulang.",
      ADMIN_PERMISSION_DENIED:"Akun Administrator ini belum memiliki izin Learning.",
      ADMIN_AUTHZ_UNAVAILABLE:"Status Administrator belum dapat diverifikasi.",
      FORBIDDEN:"Akses Administrator ditolak."
    };
    return known[code]||"Buku belum dapat ditambahkan.";
  }
  function readEncephalonUploadResumes(){
    try{
      const parsed=JSON.parse(localStorage.getItem(LEARNING_LIBRARY_UPLOAD_RESUME_KEY)||"[]"),owner=String(state.user?.id||"");
      return (Array.isArray(parsed)?parsed:[]).filter(item=>item&&item.owner_id===owner&&Date.parse(item.expires_at)>Date.now());
    }catch{return [];}
  }
  function writeEncephalonUploadResume(value){
    try{
      const clean={owner_id:String(state.user?.id||""),book_id:String(value.book_id||""),total_bytes:Number(value.total_bytes||0),
        file_fingerprint:String(value.file_fingerprint||""),part_size:Number(value.part_size||0),part_count:Number(value.part_count||0),expires_at:String(value.expires_at||"")};
      const records=readEncephalonUploadResumes().filter(item=>item.book_id!==clean.book_id&&item.file_fingerprint!==clean.file_fingerprint);
      records.unshift(clean);localStorage.setItem(LEARNING_LIBRARY_UPLOAD_RESUME_KEY,JSON.stringify(records.slice(0,8)));
    }catch{}
  }
  function removeEncephalonUploadResume(bookId){
    try{
      const records=readEncephalonUploadResumes().filter(item=>item.book_id!==bookId);
      if(records.length)localStorage.setItem(LEARNING_LIBRARY_UPLOAD_RESUME_KEY,JSON.stringify(records));
      else localStorage.removeItem(LEARNING_LIBRARY_UPLOAD_RESUME_KEY);
    }catch{}
  }
  async function fingerprintEncephalonPdf(file){
    const sampleBytes=64*1024,starts=[0,Math.max(0,Math.floor((file.size-sampleBytes)/2)),Math.max(0,file.size-sampleBytes)];
    const samples=await Promise.all(starts.map(start=>file.slice(start,Math.min(file.size,start+sampleBytes)).arrayBuffer()));
    const sizeBytes=new TextEncoder().encode(String(file.size)+":samples-v1:"),length=sizeBytes.byteLength+samples.reduce((sum,item)=>sum+item.byteLength,0);
    const combined=new Uint8Array(length);let offset=0;combined.set(sizeBytes,offset);offset+=sizeBytes.byteLength;
    for(const sample of samples){combined.set(new Uint8Array(sample),offset);offset+=sample.byteLength;}
    const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",combined));
    return "sha256:"+[...digest].map(byte=>byte.toString(16).padStart(2,"0")).join("");
  }
  function updateEncephalonUploadProgress(uploadedBytes,totalBytes,status,{resumed=false}={}){
    const progress=el("learningEncephalonBookUploadProgress"),safeTotal=Math.max(1,Number(totalBytes)||1),safeUploaded=Math.min(safeTotal,Math.max(0,Number(uploadedBytes)||0));
    const percent=Math.floor(safeUploaded/safeTotal*100),uploadedMib=(safeUploaded/(1024*1024)).toFixed(1),totalMib=(safeTotal/(1024*1024)).toFixed(1);
    if(progress){progress.max=safeTotal;progress.value=safeUploaded;progress.setAttribute("aria-valuetext",`${percent}% · ${uploadedMib} MiB dari ${totalMib} MiB`);progress.classList.remove("hidden");}
    if(status)status.textContent=`${resumed?"Melanjutkan":"Mengunggah"} PDF · ${percent}% · ${uploadedMib} MiB dari ${totalMib} MiB`;
  }
  async function learningLibraryUploadRequest(path,{method="GET",body,fingerprint="",signal}={}){
    if(!state.api||!state.session?.access_token)throw Object.assign(new Error("Sesi login diperlukan untuk upload PDF."),{status:401,code:"ACCESS_AUTH_REQUIRED"});
    return state.api.withSessionRetry(async session=>{
      const headers={Accept:"application/json",Authorization:`Bearer ${session.access_token}`};
      let requestBody=body;
      if(fingerprint)headers["X-Arbor-Upload-Fingerprint"]=fingerprint;
      if(body instanceof Blob)headers["Content-Type"]="application/pdf";
      else if(body!==undefined){headers["Content-Type"]="application/json";requestBody=JSON.stringify(body);}
      let response;
      try{response=await fetch(path,{method,cache:"no-store",credentials:"same-origin",signal,headers,body:requestBody});}
      catch(error){
        const aborted=error?.name==="AbortError";
        throw Object.assign(new Error(aborted?"Permintaan upload dihentikan.":"Upload PDF belum dapat terhubung."),{status:0,code:aborted?"LIBRARY_UPLOAD_REQUEST_ABORTED":"LIBRARY_UPLOAD_PART_UNREACHABLE",cause:error});
      }
      let data=null;try{data=await response.json();}catch{}
      if(!response.ok||!data?.ok)throw Object.assign(new Error(String(data?.error?.message||data?.message||"Operasi upload PDF belum berhasil.")),{
        status:response.status,code:String(data?.error?.code||data?.code||"LIBRARY_UPLOAD_PART_FAILED"),details:data
      });
      return data;
    });
  }
  function isTransientEncephalonUploadError(error){
    const status=Number(error?.status||0),code=String(error?.code||"");
    return status===0||status===429||status>=500||["LIBRARY_UPLOAD_PART_TIMEOUT","LIBRARY_UPLOAD_PART_UNREACHABLE","LIBRARY_UPLOAD_PART_FAILED","LIBRARY_UPLOAD_MANIFEST_FAILED"].includes(code);
  }
  async function learningLibraryUploadPartRequest(path,blob,runtime){
    for(let attempt=0;attempt<=LEARNING_LIBRARY_UPLOAD_RETRY_DELAYS_MS.length;attempt+=1){
      if(runtime.cancelled)throw Object.assign(new Error("Upload PDF dibatalkan."),{code:"LIBRARY_UPLOAD_CANCELLED",status:499});
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),LEARNING_LIBRARY_UPLOAD_PART_TIMEOUT_MS);
      runtime.controllers.add(controller);
      try{return await learningLibraryUploadRequest(path,{method:"PUT",body:blob,fingerprint:runtime.fingerprint,signal:controller.signal});}
      catch(error){
        if(runtime.cancelled)throw Object.assign(new Error("Upload PDF dibatalkan."),{code:"LIBRARY_UPLOAD_CANCELLED",status:499});
        if(error?.code==="LIBRARY_UPLOAD_REQUEST_ABORTED")error=Object.assign(new Error("Upload bagian PDF melewati batas waktu."),{code:"LIBRARY_UPLOAD_PART_TIMEOUT",status:0,cause:error});
        if(attempt>=LEARNING_LIBRARY_UPLOAD_RETRY_DELAYS_MS.length||!isTransientEncephalonUploadError(error))throw error;
        await new Promise(resolve=>setTimeout(resolve,LEARNING_LIBRARY_UPLOAD_RETRY_DELAYS_MS[attempt]));
      }finally{clearTimeout(timer);runtime.controllers.delete(controller);}
    }
  }
  async function uploadRuntimeRequest(runtime,path,options={}){
    if(runtime.cancelled)throw Object.assign(new Error("Upload PDF dibatalkan."),{code:"LIBRARY_UPLOAD_CANCELLED",status:499});
    const controller=new AbortController();runtime.controllers.add(controller);
    try{return await learningLibraryUploadRequest(path,{...options,fingerprint:runtime.fingerprint,signal:controller.signal});}
    catch(error){
      if(runtime.cancelled)throw Object.assign(new Error("Upload PDF dibatalkan."),{code:"LIBRARY_UPLOAD_CANCELLED",status:499});
      throw error;
    }finally{runtime.controllers.delete(controller);}
  }
  async function resolveEncephalonUploadSession(file,fingerprint,runtime){
    const saved=readEncephalonUploadResumes().find(item=>item.file_fingerprint===fingerprint&&item.total_bytes===file.size);
    if(saved){
      runtime.bookId=saved.book_id;
      try{
        const data=await uploadRuntimeRequest(runtime,`/api/learning/library/admin-upload/status?book_id=${encodeURIComponent(saved.book_id)}`);
        const upload=data?.upload||{};
        if(upload.total_bytes!==file.size||upload.part_size!==saved.part_size||upload.part_count!==saved.part_count){
          removeEncephalonUploadResume(saved.book_id);
          throw Object.assign(new Error("Kontrak resume upload tidak cocok."),{code:"LIBRARY_UPLOAD_FINGERPRINT_MISMATCH",status:409});
        }
        return {...saved,...upload,resumed:true};
      }catch(error){
        if(![404,409].includes(Number(error?.status||0)))throw error;
        removeEncephalonUploadResume(saved.book_id);runtime.bookId="";
      }
    }
    const data=await uploadRuntimeRequest(runtime,"/api/learning/library/admin-upload/start",{method:"POST",body:{total_bytes:file.size,file_fingerprint:fingerprint}});
    const upload=data?.upload||{};
    if(!upload.book_id||!Number.isSafeInteger(upload.part_size)||upload.part_size<5*1024*1024||!Number.isSafeInteger(upload.part_count)||upload.part_count<1){
      throw Object.assign(new Error("Kontrak upload R2 tidak valid."),{code:"LIBRARY_UPLOAD_INVALID",status:500});
    }
    runtime.bookId=String(upload.book_id);
    const session={owner_id:String(state.user?.id||""),book_id:runtime.bookId,total_bytes:file.size,file_fingerprint:fingerprint,
      part_size:Number(upload.part_size),part_count:Number(upload.part_count),expires_at:String(upload.expires_at||""),status:"uploading",
      uploaded_part_numbers:[],uploaded_bytes:0,resumed:false};
    writeEncephalonUploadResume(session);
    return session;
  }
  async function cancelEncephalonUpload(){
    const runtime=encephalonUploadRuntime,status=el("learningEncephalonBookStatus");
    if(!encephalonUploadBusy||!runtime||runtime.cancelled)return;
    runtime.cancelled=true;
    for(const controller of runtime.controllers)controller.abort();
    if(status)status.textContent="Membatalkan upload PDF…";
    if(runtime.bookId){
      try{await learningLibraryUploadRequest(`/api/learning/library/admin-upload/abort?book_id=${encodeURIComponent(runtime.bookId)}`,{method:"POST",fingerprint:runtime.fingerprint});}catch{}
      removeEncephalonUploadResume(runtime.bookId);
    }
    if(status)status.textContent="Upload PDF dibatalkan. Pilih file jika ingin memulai lagi.";
    toast("Upload PDF dibatalkan.","warning",4500);
  }
  async function uploadEncephalonPdfToR2(file,status){
    if(!file||!Number.isSafeInteger(file.size)||file.size<1)throw Object.assign(new Error("File PDF kosong."),{code:"LIBRARY_UPLOAD_EMPTY",status:400});
    if(file.size>LEARNING_LIBRARY_MAX_UPLOAD_BYTES)throw Object.assign(new Error("PDF melebihi batas 1 GiB."),{code:"LIBRARY_SOURCE_TOO_LARGE",status:413});
    const runtime=encephalonUploadRuntime;
    if(!runtime)throw Object.assign(new Error("Runtime upload tidak tersedia."),{code:"LIBRARY_UPLOAD_INVALID",status:500});
    if(status)status.textContent="Mencocokkan file PDF dengan sesi upload…";
    runtime.fingerprint=await fingerprintEncephalonPdf(file);
    const session=await resolveEncephalonUploadSession(file,runtime.fingerprint,runtime);
    runtime.bookId=String(session.book_id||"");
    const partSize=Number(session.part_size||0),partCount=Number(session.part_count||0);
    updateEncephalonUploadProgress(Number(session.uploaded_bytes||0),file.size,status,{resumed:session.resumed});
    if(session.status==="ready")return runtime.bookId;
    const completed=new Set((Array.isArray(session.uploaded_part_numbers)?session.uploaded_part_numbers:[]).map(Number));
    const missing=Array.from({length:partCount},(_,index)=>index+1).filter(partNumber=>!completed.has(partNumber));
    let cursor=0,uploadedBytes=Number(session.uploaded_bytes||0),workerFailure=null;
    const worker=async()=>{
      while(cursor<missing.length&&!workerFailure){
        const partNumber=missing[cursor++],from=(partNumber-1)*partSize,to=Math.min(file.size,from+partSize),blob=file.slice(from,to,"application/pdf");
        try{
          const data=await learningLibraryUploadPartRequest(`/api/learning/library/admin-upload/part?book_id=${encodeURIComponent(runtime.bookId)}&part_number=${partNumber}`,blob,runtime);
          const part=data?.part;
          if(Number(part?.partNumber)!==partNumber||Number(part?.bytes)!==blob.size)throw Object.assign(new Error("Respons upload bagian tidak valid."),{code:"LIBRARY_UPLOAD_PART_FAILED",status:502});
          uploadedBytes+=blob.size;completed.add(partNumber);
          updateEncephalonUploadProgress(uploadedBytes,file.size,status,{resumed:session.resumed});
        }catch(error){workerFailure=workerFailure||error;}
      }
    };
    await Promise.all(Array.from({length:Math.min(LEARNING_LIBRARY_UPLOAD_CONCURRENCY,missing.length)},()=>worker()));
    if(workerFailure)throw workerFailure;
    if(runtime.cancelled)throw Object.assign(new Error("Upload PDF dibatalkan."),{code:"LIBRARY_UPLOAD_CANCELLED",status:499});
    if(status)status.textContent="Memverifikasi PDF dan menyelesaikan multipart upload…";
    const complete=await uploadRuntimeRequest(runtime,`/api/learning/library/admin-upload/complete?book_id=${encodeURIComponent(runtime.bookId)}`,{method:"POST"});
    if(complete?.upload?.ready!==true)throw Object.assign(new Error("Upload PDF belum siap diterbitkan."),{code:"LIBRARY_UPLOAD_COMPLETE_FAILED",status:502});
    updateEncephalonUploadProgress(file.size,file.size,status,{resumed:session.resumed});
    return runtime.bookId;
  }
  async function submitEncephalonAdminBook(event){
    event.preventDefault();
    if(state.libraryCanAddDrive!==true){
      toast("Akses tambah buku belum tersedia.","warning",5000);
      return;
    }
    if(encephalonUploadBusy)return;
    const form=event.currentTarget,button=el("learningEncephalonBookSubmit"),status=el("learningEncephalonBookStatus"),closeButton=el("learningEncephalonAddBookCancelTop"),uploadCancel=el("learningEncephalonBookUploadCancel");
    const previousBook=el("learningEncephalonOpenCreatedBook");
    if(previousBook){previousBook.classList.add("hidden");delete previousBook.dataset.bookId;}
    const mode=currentEncephalonSourceMode(),source=String(el("learningEncephalonBookSource")?.value||"").trim(),file=el("learningEncephalonBookFile")?.files?.[0]||null;
    if(mode==="drive"&&!source){if(status)status.textContent="Tautan file PDF wajib diisi.";el("learningEncephalonBookSource")?.focus();return;}
    if(mode==="upload"&&!file){if(status)status.textContent="Pilih file PDF untuk diupload.";el("learningEncephalonBookFile")?.focus();return;}
    if(mode==="upload"&&file.size>LEARNING_LIBRARY_MAX_UPLOAD_BYTES){if(status)status.textContent="PDF melebihi batas 1 GiB.";el("learningEncephalonBookFile")?.focus();return;}
    let cover;
    try{cover=window.ArborLibraryCoverPicker?.forForm(form)?.getCover()||el("learningEncephalonBookCover")?.files?.[0];}
    catch{if(status)status.textContent='Tampilkan preview cover PDF sebelum menambahkan buku.';return;}
    if(cover){
      const message=!cover.size?"File sampul kosong. Pilih gambar lain.":cover.size>2*1024*1024?"Ukuran sampul melebihi 2 MiB.":!["image/jpeg","image/png","image/avif","image/webp"].includes(cover.type)?"Pilih sampul JPG, PNG, WebP, atau AVIF.":"";
      if(message){if(status)status.textContent=message;el("learningEncephalonBookCover")?.focus();return;}
    }
    const basePayload={
      title:String(el("learningEncephalonBookTitle")?.value||"").trim(),
      author_text:String(el("learningEncephalonBookAuthor")?.value||"").trim(),
      edition:String(el("learningEncephalonBookEdition")?.value||"").trim(),
      description:String(el("learningEncephalonBookDescription")?.value||"").trim(),
      publisher:String(el("learningEncephalonBookPublisher")?.value||"").trim(),
      labels:state.libraryCanManage===true?String(el("learningEncephalonBookLabels")?.value||"").split(",").map(value=>value.trim()).filter(Boolean):Array.from(el("learningEncephalonBookExistingLabels")?.selectedOptions||[]).map(option=>option.value)
    };
    const old=button?.textContent||"Tambahkan Buku";
    encephalonUploadBusy=true;
    encephalonUploadRuntime=mode==="upload"?{bookId:"",fingerprint:"",cancelled:false,controllers:new Set()}:null;
    if(button){button.disabled=true;button.textContent=mode==="upload"?"Mengunggah…":"Menambahkan…";}
    if(closeButton)closeButton.disabled=true;
    if(uploadCancel){uploadCancel.disabled=mode!=="upload";uploadCancel.classList.toggle("hidden",mode!=="upload");}
    if(status)status.textContent=mode==="upload"?"Menyiapkan multipart upload R2…":"Memvalidasi sumber PDF dan menambahkan buku…";
    try{
      if(mode==="upload")basePayload.upload_book_id=await uploadEncephalonPdfToR2(file,status);
      else basePayload.source=source;
      let payload=basePayload;
      if(cover){const formData=new FormData();formData.append("metadata",JSON.stringify(basePayload));formData.append("cover",await window.ArborLibraryCatalog.processCover(cover));payload=formData;}
      if(status)status.textContent=mode==="upload"?"PDF tersimpan privat. Menerbitkan metadata buku…":"PDF tervalidasi. Menerbitkan metadata buku…";
      const data=await accessControlRequest("/api/learning/library/books",{method:"POST",body:payload});
      if(basePayload.upload_book_id)removeEncephalonUploadResume(basePayload.upload_book_id);
      const book=data?.book||{};
      form.reset();syncEncephalonSourceMode();resetEncephalonUploadProgress();
      const openBook=el("learningEncephalonOpenCreatedBook");
      if(openBook){openBook.dataset.bookId=String(book.id||"");openBook.classList.toggle("hidden",!book.id);}
      const visible=book.id?await loadEncephalonBooks(String(book.id)):false;
      if(visible){
        if(status)status.textContent=`Berhasil. Buku ${book.title||"Tanpa judul"} terbit dan tampil di katalog · ID ${book.id||"-"}.`;
        toast("Buku terbit dan tampil di Encephalon.","success",5000);
      }else{
        if(status)status.textContent=`Buku ${book.title||"Tanpa judul"} tersimpan, tetapi belum dapat dikonfirmasi tampil di katalog. ID ${book.id||"-"}. Coba buka kembali Encephalon.`;
        toast("Buku tersimpan, tetapi katalog belum dapat dikonfirmasi. Coba buka kembali Encephalon.","warning",7000);
      }
    }catch(error){
      if(String(error?.code||"")==="LIBRARY_UPLOAD_CANCELLED")return;
      const report=reportError("arbor.learning.encephalon.addBook",error);
      const message=encephalonAddBookErrorMessage(error);
      const visible=`${message} Referensi: ${report.referenceId}`;
      if(status)status.textContent="Gagal menambahkan buku: "+visible;
      toast(visible,"warning",8000);
    }finally{
      encephalonUploadBusy=false;
      encephalonUploadRuntime=null;
      if(button){button.disabled=false;button.textContent=old;}
      if(closeButton)closeButton.disabled=false;
      if(uploadCancel){uploadCancel.disabled=false;uploadCancel.classList.add("hidden");}
    }
  }

  function syncLearningContextLabels(){
    const block=currentLearningBlock();
    const current=el("learningCurrentBlockLabel");if(current)current.textContent=block?.name||"Blok belum tersedia";
    const more=el("learningMoreCurrentBlock");if(more)more.textContent=block?"Blok aktif: "+block.name:"Blok aktif belum tersedia";
    const encephalon=el("learningEncephalonContext");if(encephalon)encephalon.textContent="Encephalon";
    const area17=el("learningArea17Context");if(area17)area17.textContent="Visual Learning · Semua blok";
    const recommendation=el("learningRecommendationEmpty")?.querySelector("p");if(recommendation)recommendation.textContent="Materi visual umum akan muncul setelah Administrator menerbitkannya.";
  }
  function renderLearningIdentity(){
    const access=state.access||{},name=String(access.display_name||state.user?.user_metadata?.full_name||state.user?.user_metadata?.name||state.user?.email||"Pengguna Arbor Vitae").slice(0,120);
    const profile=el("learningProfileName");if(profile)profile.textContent=name;
    const badge=el("learningAccessBadge");if(badge){badge.textContent=access.administrator===true?"Administrator":access.allowed===true?"Akses aktif":"Akses diperiksa";badge.dataset.kind=access.administrator===true?"administrator":"active";}
    const meta=el("learningProfileMeta");if(meta)meta.textContent=access?.services?.learning?.allowed===true?"Ruang Sinaps aktif":"Belajar · Memahami · Bertumbuh";
    const admin=el("learningOpenAdministratorButton"),adminStatus=el("learningAdministratorStatus");
    if(admin){admin.disabled=access.administrator!==true;admin.dataset.allowed=String(access.administrator===true);}
    if(adminStatus)adminStatus.textContent=access.administrator===true?"Buka System Maintainer dengan verifikasi sandi Administrator.":"Hanya tersedia untuk Administrator.";
    const account=el("learningMoreAccount");if(account)account.textContent=access.administrator===true?"Administrator Arbor Vitae":access.allowed===true?"Akun Arbor Vitae aktif":"Status akses sedang diperiksa";
    syncEncephalonAdminPanel();
  }
  function renderLearningCatalog(){
    if(!state.learningCatalog)state.learningCatalog=fallbackLearningCatalog();
    const blocks=state.learningCatalog.blocks||[],select=el("learningBlockSelect");
    let preferred=state.learningBlockId||readLearningBlockPreference();
    if(!blocks.some(block=>block.id===preferred))preferred=blocks[0]?.id||"";
    state.learningBlockId=preferred;
    if(select){
      const selected=select.value;select.replaceChildren();
      for(const block of blocks){const option=document.createElement("option");option.value=block.id;option.textContent=block.name;select.appendChild(option);}
      select.value=blocks.some(block=>block.id===(selected||preferred))?(selected||preferred):preferred;
      state.learningBlockId=select.value||preferred;
    }
    const block=currentLearningBlock(),query=String(el("learningSearchInput")?.value||"").trim().toLocaleLowerCase("id-ID"),root=el("learningSubjectGrid"),empty=el("learningSubjectEmpty");
    if(root){root.replaceChildren();const subjects=(block?.subjects||[]).filter(subject=>!query||subject.name.toLocaleLowerCase("id-ID").includes(query));
      for(const subject of subjects){const button=document.createElement("button"),icon=document.createElement("span"),label=document.createElement("span"),image=document.createElement("img");button.type="button";button.className="learning-subject-button";button.dataset.learningSubject=subject.id;icon.className="learning-subject-icon";icon.setAttribute("aria-hidden","true");image.src=subject.cover_url||"./assets/logos/arbor-vitae-founder-20260917-640.webp";image.alt="";image.width=52;image.height=52;image.loading="lazy";image.onerror=()=>{image.onerror=null;image.src="./assets/logos/arbor-vitae-founder-20260917-640.webp";};icon.append(image);label.textContent=subject.name;button.append(icon,label);button.addEventListener("click",()=>{state.learningSubject={id:subject.id,name:subject.name};syncLearningContextLabels();setLearningSection("lesson");void window.ArborLessons?.open({blockId:block.id,subjectId:subject.id,name:subject.name});});root.appendChild(button);}
      if(empty){empty.hidden=subjects.length>0;const title=el("learningSubjectEmptyTitle"),copy=el("learningSubjectEmptyText");if(title)title.textContent=query?"Tidak ada hasil di "+(block?.name||"blok ini"):"Materi "+(block?.name||"blok")+" sedang disiapkan";if(copy)copy.textContent=query?"Coba kata kunci lain atau ganti blok pembelajaran.":"Administrator dapat menambahkan mata pelajaran melalui System Maintainer.";}
    }
    syncLearningContextLabels();
  }
  async function loadLearningCatalog({silent=false}={}){
    const actor=state.user?.id,epoch=authSessionEpoch;
    if(navigator.onLine===false&&state.learningCatalog){renderLearningCatalog();return state.learningCatalog;}
    try{
      const payload=await accessControlRequest("/api/learning/catalog"),catalog=cleanLearningCatalogClient(payload?.catalog);
      if(state.user?.id!==actor||authSessionEpoch!==epoch)return null;
      state.learningCatalog=catalog;
      if(!catalog.blocks.some(block=>block.id===state.learningBlockId))state.learningBlockId=readLearningBlockPreference()||catalog.blocks[0]?.id||"";
      renderLearningCatalog();
      return catalog;
    }catch(error){
      if(state.user?.id!==actor||authSessionEpoch!==epoch)return null;
      reportError("arbor.learning.catalog",error);
      if(!state.learningCatalog)state.learningCatalog=fallbackLearningCatalog();
      renderLearningCatalog();
      if(!silent)toast(safeErrorText("arbor.learning.catalog",error,"Katalog Learning belum dapat dimuat. Daftar blok dasar tetap tersedia."),"warning",6000);
      return state.learningCatalog;
    }
  }
  let learningCompanionOriginalParent=null,learningCompanionClosing=false,learningCompanionReturnSection="home";
  function restoreLearningCompanionPanel(){const panel=el("focusCompanionPanel");if(panel&&learningCompanionOriginalParent&&panel.parentElement!==learningCompanionOriginalParent)learningCompanionOriginalParent.appendChild(panel);}
  function closeLearningCompanionDirect({navigateBack=false}={}){
    window.ArborDocumentReader?.setCompanionOverlay?.(false);
    const portal=el("learningCompanionPortal");if(!portal&&!document.body.classList.contains("learning-companion-direct-mode"))return false;
    learningCompanionClosing=true;try{window.ACMSFocusCompanion?.emergencyDismiss?.();}catch(error){reportError("arbor.learning.companion.dismiss",error);}
    restoreLearningCompanionPanel();if(portal){portal.hidden=true;portal.setAttribute("aria-hidden","true");}
    document.body.classList.remove("learning-companion-direct-mode","companion-immersive-mode","focus-background-mode");document.title="Arbor Vitae Learning";learningCompanionClosing=false;
    if(navigateBack&&readArborNavigation()?.screen==="learningCompanion"){try{history.back();}catch(error){reportError("arbor.learning.companion.back",error);}}
    return true;
  }
  async function openLearningCompanion({historyMode="push",persona="home"}={}){
    try{
      if(!state.user||!state.session){showLogin();return false;}
      const activeLearning=!el('learningWorkspaceView')?.classList.contains('hidden')&&state.access?.allowed===true;
      if(!activeLearning){const gate=await enforceAccessGate();if(!gate.allowed)return false;state.access=gate.access||state.access||{};}
      const portal=el("learningCompanionPortal"),panel=el("focusCompanionPanel"),companion=window.ACMSFocusCompanion;if(!portal||!panel||!companion?.summonDirect)throw new Error("Companion langsung belum tersedia.");
      if(!learningCompanionOriginalParent)learningCompanionOriginalParent=panel.parentElement;learningCompanionReturnSection=state.learningSection||"home";
      const wasOpen=document.body.classList.contains('learning-companion-direct-mode');
      document.body.classList.remove('focus-background-mode','companion-immersive-mode');
      portal.appendChild(panel);portal.hidden=false;portal.setAttribute("aria-hidden","false");document.body.classList.add("learning-companion-direct-mode");
      window.ArborDocumentReader?.activateDiscussion?.();window.ArborDocumentReader?.setCompanionOverlay?.(true);
      if(!wasOpen)recordServiceNavigation("learningCompanion",{mode:historyMode});
      const resumed=persona==='home'&&companion.getState?.().deviceState==='awake'&&window.ACMSCompanionPresence?.restore?.();
      const opened=resumed||await companion.summonDirect(persona);if(!opened)throw new Error("Halaman utama Companion belum dapat dibuka.");document.title="Arbor Vitae Learning | Companion";return true;
    }catch(error){closeLearningCompanionDirect({navigateBack:false});reportError("arbor.learning.companion",error);toast(safeErrorText("arbor.learning.companion",error,"Companion belum dapat dibuka."),"warning",6500);return false;}
  }
  async function openLearningAdministrator(){
    if(state.access?.administrator!==true){toast("Menu Administrator hanya tersedia untuk akun Administrator.","warning",5000);return;}
    try{
      await openAcmsWorkspace({historyMode:"push"});
      if(el("appView")?.classList.contains("hidden"))throw new Error("Workspace Arbor Vitae belum dapat dibuka.");
      setTab("settings");
      requestAnimationFrame(()=>window.setTimeout(()=>{const panel=el("aiMaintainerPanel");panel?.scrollIntoView({behavior:"smooth",block:"start"});const password=el("systemMaintainerUnlockPassword");if(password&&!password.hidden)password.focus({preventScroll:true});},120));
    }catch(error){reportError("arbor.learning.administrator",error);toast(safeErrorText("arbor.learning.administrator",error,"System Maintainer belum dapat dibuka."),"warning",6500);}
  }
  function openLearningActivationShortcut(){if(state.access?.services?.learning?.allowed===true)setLearningSection("sinaps");else showLearningActivation();}
  function learningPanelIds(){return ["learningHomePanel","learningLessonPanel","learningEncephalonPanel","learningArea17Panel","learningNeuroScribePanel","learningThalamusPanel","learningSinapsPanel","learningBimbelPanel","learningNeurometricPanel","learningMorePanel"];}
  function syncLearningSinapsState(access=state.access||{}){
    const allowed=access?.services?.learning?.allowed===true,locked=el("learningSinapsLockedState"),unlocked=el("learningSinapsUnlockedState"),status=el("learningSinapsStatus"),welcome=el("learningSinapsWelcome"),entry=el("openLearningActivationButton");
    locked?.classList.toggle("hidden",allowed);unlocked?.classList.toggle("hidden",!allowed);
    if(status)status.textContent=state.user&&state.session?"Akses Ruang Sinaps belum aktif. Gunakan token yang diberikan Administrator.":"Masuk ke akun Arbor Vitae untuk mengakses Ruang Sinaps.";
    if(entry)entry.textContent=state.user&&state.session?"Aktifkan Ruang Sinaps":"Masuk ke Ruang Sinaps";
    if(welcome)welcome.textContent=`Akses Ruang Sinaps aktif${access?.services?.learning?.student_name?` untuk ${String(access.services.learning.student_name).slice(0,120)}`:""}.`;
    const metricStatus=el("learningNeuroMetricAccess");
    if(metricStatus)metricStatus.textContent=allowed?"Ruang Sinaps aktif":"Akses Ruang Sinaps";
    return allowed;
  }
  const LEARNING_CHARACTER_STORAGE_KEY="arbor_vitae_learning_character_v1";
  const LEARNING_CHARACTER_ASSETS=Object.freeze({
    male:"./assets/anime/learning/learning-character-male.webp?v=learning-ui-020",
    female:"./assets/anime/learning/learning-character-female-hijab.webp?v=learning-ui-020"
  });
  function readLearningCharacterPreference(){
    try{
      const value=localStorage.getItem(LEARNING_CHARACTER_STORAGE_KEY);
      return value==="male"||value==="female"?value:"";
    }catch{return "";}
  }
  function defaultLearningCharacter(){
    const appearance=currentLauncherAppearance();
    return appearance?.background==="feminina"||appearance?.anime==="feminina"?"female":"male";
  }
  function closeLearningCharacterMenu(){
    const button=el("learningCharacterButton"),menu=el("learningCharacterMenu");
    if(menu)menu.classList.add("hidden");
    if(button)button.setAttribute("aria-expanded","false");
  }
  function renderLearningCharacter(){
    const avatar=el("learningCharacterAvatar");if(!avatar)return;
    const character=readLearningCharacterPreference()||defaultLearningCharacter();
    const src=LEARNING_CHARACTER_ASSETS[character]||LEARNING_CHARACTER_ASSETS.male;
    if(avatar.getAttribute("src")!==src)avatar.setAttribute("src",src);
    avatar.dataset.learningCharacter=character;
    all("[data-learning-character]",el("learningCharacterMenu")||document).forEach(option=>{
      option.setAttribute("aria-checked",String(option.dataset.learningCharacter===character));
    });
  }
  function setLearningCharacter(character,{persist=true}={}){
    const next=character==="female"?"female":"male";
    if(persist){try{localStorage.setItem(LEARNING_CHARACTER_STORAGE_KEY,next);}catch{}}
    renderLearningCharacter();
    closeLearningCharacterMenu();
    return next;
  }
  function toggleLearningCharacterMenu(){
    const button=el("learningCharacterButton"),menu=el("learningCharacterMenu");if(!button||!menu)return;
    const opening=menu.classList.contains("hidden");
    menu.classList.toggle("hidden",!opening);
    button.setAttribute("aria-expanded",String(opening));
    if(opening){
      renderLearningCharacter();
      const selected=menu.querySelector('[aria-checked="true"]')||menu.querySelector("[data-learning-character]");
      selected?.focus({preventScroll:true});
    }
  }
  function writeLearningSectionHistory(section,mode="replace"){
    const current=readArborNavigation();if(current?.screen!=="learning")return;
    const learningLevel=section==="home"?0:["bimbel","neurometric"].includes(section)?2:1;
    const nav={...(history.state?.[ARBOR_HISTORY_KEY]||{}),section,learningLevel,...(section==="lesson"&&state.learningSubject?{lesson:{blockId:state.learningBlockId,subjectId:state.learningSubject.id,name:state.learningSubject.name}}:{})};
    try{history[mode==="push"?"pushState":"replaceState"]({...history.state,[ARBOR_HISTORY_KEY]:nav},"");}
    catch(error){reportError("arbor.learning.history",error);}
  }
  let learningConsentNavigationSerial=0;
  function setLearningSection(section="home",{historyMode="auto",focus=true,consentChecked=false}={}){
    const consentNavigation=++learningConsentNavigationSerial;
    if(["encephalon","thalamus"].includes(section)&&!consentChecked){
      void window.ArborLearningConsent?.ensure(section).then(accepted=>{if(accepted&&consentNavigation===learningConsentNavigationSerial)setLearningSection(section,{historyMode,focus,consentChecked:true});});
      return state.learningSection;
    }
    if(!["encephalon","thalamus"].includes(section))window.ArborLearningConsent?.cancelPending();
    const allowed=new Set(["home","lesson","encephalon","area17","neuroscribe","thalamus","sinaps","bimbel","neurometric","more"]);let next=allowed.has(section)?section:"home";
    const sinapsAllowed=state.access?.services?.learning?.allowed===true;
    if(["bimbel","neurometric"].includes(next)&&!sinapsAllowed)next="sinaps";
    const current=readArborNavigation();
    const nextLevel=next==="home"?0:["bimbel","neurometric"].includes(next)?2:1;
    if(historyMode==="auto"&&current?.screen==="learning"){
      if(nextLevel===2&&current.learningLevel<2&&current.section!=="sinaps"){
        writeLearningSectionHistory("sinaps",current.learningLevel===0?"push":"replace");
      }
      if(nextLevel<current.learningLevel&&(next==="home"||next==="sinaps")){
        try{history.go(nextLevel-current.learningLevel);return state.learningSection;}catch(error){reportError("arbor.learning.parent",error);}
      }
      writeLearningSectionHistory(next,nextLevel>current.learningLevel?"push":"replace");
    }else if(historyMode==="replace")writeLearningSectionHistory(next);
    if(next!=="lesson")window.ArborLessons?.leave();
    state.learningSection=next;
    if(next==="encephalon"){void loadEncephalonBooks();void window.ArborLibraryPresentation?.load();}
    if(next==="lesson"&&historyMode==="none"){const lesson=current?.lesson;if(lesson){state.learningBlockId=lesson.blockId;state.learningSubject={id:lesson.subjectId,name:lesson.name};syncLearningContextLabels();void window.ArborLessons?.open(lesson);}else void window.ArborLessons?.restore();}
    const workspace=el("learningWorkspaceView");
    if(workspace){workspace.dataset.learningSection=next;const hero=workspace.querySelector(".learning-rg-hero");if(hero)hero.hidden=next!=="home";}
    for(const id of learningPanelIds()){const node=el(id);if(node)node.classList.toggle("hidden",node.dataset.learningPanel!==next);}
    all("button[data-learning-section]",workspace||document).forEach(button=>{
      const active=button.dataset.learningSection===next||(button.dataset.learningSection==="sinaps"&&["bimbel","neurometric"].includes(next));
      button.classList.toggle("is-active",active);
      if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");
    });
    const back=el("learningBackLabel");if(back)back.textContent=next==="home"?"Kembali":nextLevel===2?"Ruang Sinaps":"Beranda";
    syncLearningSinapsState();
    if(focus){
      const heading=workspace?.querySelector('[data-learning-panel="'+next+'"] h2');
      heading?.focus({preventScroll:true});
    }
    try{window.scrollTo({top:0,left:0,behavior:"auto"});}catch{}
    if(next==="thalamus")window.ArborThalamus?.onSectionChange?.(next);
    return next;
  }
  function showLearningWorkspace(access=state.access||{},{historyMode="push",section="home"}={}){
    if(access&&typeof access==="object"&&Object.keys(access).length)state.access=access;
    hideLauncher();applyLauncherAppearance();el("loginView")?.classList.add("hidden");hideAccessAuthViews();el("appView")?.classList.add("hidden");el("appClosedView")?.classList.add("hidden");el("forgotPasswordView")?.classList.add("hidden");
    el("learningWorkspaceView")?.classList.remove("hidden");renderLearningIdentity();if(!state.learningCatalog)state.learningCatalog=fallbackLearningCatalog();renderLearningCatalog();setLearningSection(section,{historyMode:"none",focus:false});renderLearningCharacter();void loadLearningCatalog({silent:true});try{window.scrollTo({top:0,left:0,behavior:"auto"});}catch{}document.title="Arbor Vitae Learning";recordServiceNavigation("learning",{mode:historyMode});writeLearningSectionHistory(state.learningSection);emitSessionState();
  }
  async function openLearningWorkspace({historyMode="push",section="home"}={}){
    if(!state.user||!state.session){
      showLogin();
      const notice=el("loginNotice");
      if(notice){notice.textContent="Masuk ke akun Arbor Vitae untuk membuka Learning.";notice.classList.remove("hidden");}
      writeArborNavigation("login",{mode:"replace"});
      return false;
    }
    try{
      const gate=await enforceAccessGate();
      if(!gate.allowed)return false;
      const access=gate.access||{};
      state.access=access;
      syncLauncherAccess(access);
      showLearningWorkspace(access,{historyMode,section});
      syncLearningSinapsState(access);
      if(!access?.services?.learning?.allowed&&["bimbel","neurometric"].includes(state.learningSection))setLearningSection("sinaps",{historyMode:"replace"});
      return true;
    }catch(error){
      reportError("arbor.learning.access",error);
      return false;
    }
  }
  async function openRuangSinaps(){
    setLearningSection("sinaps");
    if(!state.user||!state.session){syncLearningSinapsState();return;}
    try{const payload=await fetchAccessStatus(),access=payload?.access||state.access||{};state.access=access;syncLauncherAccess(access);syncLearningSinapsState(access);}
    catch(error){reportError("arbor.learning.sinaps-status",error);toast(safeErrorText("arbor.learning.sinaps-status",error,"Status Ruang Sinaps belum dapat diperiksa."),"warning",6000);}
  }
  function showLearningActivation({historyMode="push"}={}){
    if(!state.user||!state.session){showLogin();const notice=el("loginNotice");if(notice){notice.textContent="Masuk ke akun Arbor Vitae untuk melanjutkan ke Ruang Sinaps.";notice.classList.remove("hidden");}writeArborNavigation("login",{mode:"push"});return;}
    if(state.access?.allowed!==true){
      void enforceAccessGate().then((gate)=>{if(gate.allowed){state.access=gate.access;showLearningActivation({historyMode});}});
      return;
    }
    hideLauncher();applyLauncherAppearance();el("learningActivationStatus").textContent="Token Ruang Sinaps hanya dapat dipakai satu kali.";el("learningActivationView")?.classList.remove("hidden");try{window.scrollTo({top:0,left:0,behavior:"auto"});}catch{}document.title="Arbor Vitae Learning — Ruang Sinaps";recordServiceNavigation("learningActivation",{mode:historyMode});el("learningActivationName")?.focus();emitSessionState();
  }
  function returnLearningActivationToWorkspace(){
    state.learningReturnSection="sinaps";
    const current=readArborNavigation();
    if(current?.screen==="learningActivation"){try{history.back();return;}catch(error){reportError("arbor.learning.activation-back",error);}}
    showLearningWorkspace(state.access||{},{historyMode:"replace",section:"sinaps"});state.learningReturnSection=null;
  }
  function normalizeLearningToken(value){const compact=String(value||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,15);if(!compact)return "";const groups=[compact.slice(0,3),compact.slice(3,7),compact.slice(7,11),compact.slice(11,15)].filter(Boolean);return groups.join("-");}
  async function activateLearningAccess(event){
    event.preventDefault();const button=el("learningActivationSubmitButton"),name=String(el("learningActivationName")?.value||"").trim(),token=String(el("learningActivationToken")?.value||"").trim();
    if(!name||!token){el("learningActivationStatus").textContent="Nama dan token Ruang Sinaps wajib diisi.";return;}
    setButtonBusy(button,true,"Mengaktifkan…");el("learningActivationStatus").textContent="Memeriksa token Ruang Sinaps…";
    try{
      const payload=await accessControlRequest("/api/learning/activate",{method:"POST",body:{student_name:name,token}}),access=payload?.access;
      if(!access?.services?.learning?.allowed)throw new Error("Aktivasi belum menghasilkan akses Ruang Sinaps.");
      state.access=access;el("learningActivationForm")?.reset();syncLearningSinapsState(access);returnLearningActivationToWorkspace();toast("Akses Ruang Sinaps telah aktif.","success",5000);
    }catch(error){reportError("arbor.learning.activate",error);el("learningActivationStatus").textContent=safeErrorText("arbor.learning.activate",error,"Token Ruang Sinaps tidak dapat digunakan.");}
    finally{setButtonBusy(button,false);}
  }
  let postLoginSurfaceGuardToken=0;
  function authenticatedSurfaceRenderable(surfaceId){
    const node=el(surfaceId);if(!node||node.hidden||node.classList.contains("hidden"))return false;
    for(let current=node;current;current=current.parentElement){
      if(current.hidden||current.classList?.contains("hidden"))return false;
      if(typeof getComputedStyle==="function"){
        const style=getComputedStyle(current);
        if(style.display==="none"||style.visibility==="hidden")return false;
      }
    }
    return true;
  }
  function guardPostLoginSurface(surfaceId,label){
    const token=++postLoginSurfaceGuardToken;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(token!==postLoginSurfaceGuardToken||!state.user||!state.session)return;
      if(authenticatedSurfaceRenderable(surfaceId))return;
      const report=reportError("auth.post_login_surface",Object.assign(new Error("Authenticated surface failed to render."),{code:"POST_LOGIN_SURFACE_BLOCKED"}));
      clearSession();
      showLogin();
      const notice=el("loginNotice");
      if(notice){
        notice.textContent=`Login berhasil, tetapi ${label} gagal ditampilkan. Sesi lokal diamankan. Muat ulang lalu masuk kembali. Referensi: ${report.referenceId}`;
        notice.classList.remove("hidden");
      }
    }));
  }
  function showLogin(){clearPaymentAccessRefreshTimer();el("appView").classList.add("hidden");hideLauncher();hideAccessAuthViews();el("appClosedView")?.classList.add("hidden");el("appClosedView")?.setAttribute("aria-hidden","true");el("configErrorView").classList.add("hidden");el("forgotPasswordView")?.classList.add("hidden");el("loginView").classList.remove("hidden");emitSessionState();}
  function showRegistration(){el("appView")?.classList.add("hidden");hideLauncher();el("paymentGateView")?.classList.add("hidden");el("appClosedView")?.classList.add("hidden");el("configErrorView")?.classList.add("hidden");el("forgotPasswordView")?.classList.add("hidden");el("loginView")?.classList.add("hidden");el("registrationView")?.classList.remove("hidden");syncRegistrationPostCreateUi();emitSessionState();}
  function showPaymentGate(access={}){
    el("appView")?.classList.add("hidden");hideLauncher();el("registrationView")?.classList.add("hidden");el("appClosedView")?.classList.add("hidden");el("configErrorView")?.classList.add("hidden");el("forgotPasswordView")?.classList.add("hidden");el("loginView")?.classList.add("hidden");
    const view=el("paymentGateView");view?.classList.remove("hidden");
    const status=String(access?.status||"PAYMENT_REQUIRED");
    view?.querySelector(".access-payment-card")?.setAttribute("data-payment-access-status",status);
    if(el("paymentGateStatusBadge"))el("paymentGateStatusBadge").textContent=status==="ACCESS_UNAVAILABLE"?"Status akses belum tersedia":status==="SUSPENDED"?"Akses ditangguhkan":status==="ON_HOLD"?"Aktivasi ditahan":status==="PENDING_REVIEW"?"Menunggu review":status==="SCHEDULED"?"Akses dijadwalkan":status==="EXPIRED"?"Masa aktif berakhir":"Pembayaran diperlukan";
    if(el("paymentGateUserName"))el("paymentGateUserName").textContent=String(access?.display_name||state.user?.user_metadata?.full_name||state.user?.user_metadata?.name||"Pengguna").slice(0,120);
    if(el("paymentGateUserEmail"))el("paymentGateUserEmail").textContent=String(access?.email||state.user?.email||"");
    if(el("paymentGateMessage")){
      const message=access?.message||(status==="ACCESS_UNAVAILABLE"?"Status aktivasi Arbor Vitae belum dapat diverifikasi. Learning dan Finance tetap terkunci sampai layanan akses kembali tersedia.":status==="ON_HOLD"?"Administrator menahan aktivasi akun ini. Auto-aktivasi tidak akan berjalan sampai keputusan diubah.":status==="SUSPENDED"?"Akses Arbor Vitae sedang ditangguhkan oleh Administrator.":status==="SCHEDULED"?"Akses Arbor Vitae telah disetujui dan akan aktif pada tanggal mulai yang ditetapkan Administrator.":status==="EXPIRED"?"Masa aktif Arbor Vitae telah berakhir. Silakan kirim bukti pembayaran baru untuk perpanjangan.":"Selesaikan aktivasi Arbor Vitae dan unggah bukti pembayaran. Administrator dapat meninjau bukti sebelum kebijakan auto-aktivasi berlaku.");
      el("paymentGateMessage").textContent=String(message).slice(0,900);
    }
    void hydratePaymentGate();
    emitSessionState();
    guardPostLoginSurface("paymentGateView","halaman aktivasi akun");
  }
  function showApp(){clearPaymentAccessRefreshTimer();hideLauncher();el("loginView").classList.add("hidden");hideAccessAuthViews();el("appClosedView")?.classList.add("hidden");el("appClosedView")?.setAttribute("aria-hidden","true");el("configErrorView").classList.add("hidden");el("forgotPasswordView")?.classList.add("hidden");el("appView").classList.remove("hidden");el("userEmail").textContent=state.user?.email||"Pengguna"; if(el("sidebarUserEmail")) el("sidebarUserEmail").textContent=state.user?.email||"Pengguna"; applySidebarState(loadSidebarCollapsed()); emitSessionState();guardPostLoginSurface("appView","Arbor Vitae Finance");}
  function showClosedView({trusted=false}={}){
    el("appView")?.classList.add("hidden"); hideLauncher(); el("loginView")?.classList.add("hidden"); hideAccessAuthViews(); el("configErrorView")?.classList.add("hidden");  el("forgotPasswordView")?.classList.add("hidden");
    const closed=el("appClosedView"),message=el("appClosedMessage");
    if(message)message.textContent=trusted?"Simpan login tetap aktif. Buka kembali ACMS untuk menyalakan aplikasi tanpa mengetik ulang kata sandi dan PIN.":"Buka kembali ACMS saat Anda ingin masuk lagi.";
    if(closed){closed.classList.remove("hidden");closed.hidden=false;closed.setAttribute("aria-hidden","false");}
    emitSessionState();
  }
  function attemptCloseApplication(options={}){
    showClosedView(options);
    window.setTimeout(()=>{try{window.close();}catch(_){}},40);
  }
  function isExplicitSessionRejection(error){const status=Number(error?.status||0),code=String(error?.details?.error_code||error?.code||"").toLowerCase(),message=String(error?.message||"").toLowerCase();return status===401||(status===403&&/bad_jwt|expired|session/.test(`${code} ${message}`))||(status===400&&/refresh_token|session_not_found/.test(`${code} ${message}`));}
  function clearLiveSessionOnly(){authSessionEpoch++;memorySession=null;try{sessionStorage.removeItem(SESSION_KEY);}catch{}state.session=null;state.user=null;}
  async function restoreSession({trustedStartup=false}={}){
    const saved=loadSavedSession();if(!saved?.access_token||!saved?.refresh_token)return false;
    state.session=saved;const epoch=authSessionEpoch,owner=saved.user?.id;
    const current=()=>epoch===authSessionEpoch&&(state.session?.user?.id||state.user?.id)===owner;
    try{
      await state.api.ensureFreshSession();if(!current())throw Object.assign(Error("Sesi berubah."),{code:"ACMS_AUTH_SESSION_CHANGED"});
      const user=await state.api.getUser(state.session.access_token);
      if(!current()||user?.id!==owner)throw Object.assign(Error("Identitas sesi berubah."),{code:"ACMS_AUTH_SESSION_CHANGED"});
      state.user=user;state.session={...state.session,user};saveSession(state.session);return true;
    }catch(error){
      if(!current())throw Object.assign(Error("Sesi berubah."),{code:"ACMS_AUTH_SESSION_CHANGED"});
      reportError("session.restore",error);if(isExplicitSessionRejection(error)){clearSession();return false;}
      if(trustedStartup&&shouldPersistSession(saved)){clearLiveSessionOnly();throw Object.assign(new Error("Koneksi ke layanan login sementara tidak tersedia."),{code:"ACMS_TRUSTED_SESSION_TEMPORARY",cause:error});}
      state.user=state.session?.user||saved.user||null;
      throw Object.assign(new Error("Sesi tersimpan belum dapat diverifikasi karena gangguan sementara. Sesi tidak dihapus."),{code:"ACMS_SESSION_TEMPORARY",cause:error});
    }
  }

  async function secureSelfRegistrationRequest(body){
    if(typeof navigator!=="undefined"&&navigator.onLine===false){
      throw Object.assign(new Error("Perangkat sedang offline. Pendaftaran belum dikirim sehingga tidak ada akun baru yang dibuat."),{status:0,code:"REGISTRATION_OFFLINE"});
    }
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),REQUEST_TIMEOUT_MS);
    let response;
    try{response=await fetch("/api/auth/register-self",{method:"POST",cache:"no-store",credentials:"same-origin",referrerPolicy:"no-referrer",signal:controller.signal,headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body||{})});}
    catch(error){
      const timedOut=error?.name==="AbortError",offline=typeof navigator!=="undefined"&&navigator.onLine===false;
      throw Object.assign(new Error(timedOut?"Pendaftaran melewati batas waktu. Status akun akan dipulihkan dengan aman pada percobaan berikutnya.":offline?"Koneksi terputus sebelum hasil pendaftaran dapat diterima. Tunggu hingga online lalu lanjutkan dengan aman.":"Layanan pendaftaran belum dapat dihubungi."),{status:0,code:timedOut?"REGISTRATION_TIMEOUT":offline?"REGISTRATION_OFFLINE":"REGISTRATION_UNREACHABLE",cause:error});
    }
    finally{clearTimeout(timer);}
    let data=null;try{data=await response.json();}catch{}
    if(!response.ok||!data?.ok){const retryAfter=Math.max(0,Number(response.headers.get("Retry-After")||data?.retry_after||0)||0);throw Object.assign(new Error(String(data?.message||data?.error?.message||"Pendaftaran belum berhasil.")),{status:response.status,code:String(data?.code||data?.error?.code||"REGISTRATION_ERROR"),details:{...(data||{}),retry_after:retryAfter}});}
    return data;
  }

  async function validateRegistrationReferralCode(rawCode){
    const code=String(rawCode||"").trim().toUpperCase();if(!code)return {valid:true,empty:true,code:""};
    let response;try{response=await fetch(`/api/referral/validate?code=${encodeURIComponent(code)}`,{method:"GET",cache:"no-store",credentials:"same-origin",referrerPolicy:"no-referrer",headers:{Accept:"application/json"}});}catch(error){throw Object.assign(new Error("Validasi kode referral belum dapat dihubungi."),{status:0,code:"REFERRAL_VALIDATE_UNREACHABLE",cause:error});}
    let data=null;try{data=await response.json();}catch{}
    if(!response.ok||!data?.ok)throw Object.assign(new Error(String(data?.message||"Validasi kode referral belum tersedia.")),{status:response.status,code:String(data?.code||"REFERRAL_VALIDATE_ERROR"),details:data});
    if(!data.valid)throw Object.assign(new Error("Kode referral tidak valid atau tidak ditemukan."),{status:400,code:"REFERRAL_CODE_INVALID",details:data});
    return {valid:true,empty:false,code:String(data.code||code)};
  }

  function accessRequestIsTransient(error){
    const status=Number(error?.status||0),code=String(error?.code||error?.details?.code||error?.details?.error?.code||"").toUpperCase();
    return [408,500,502,503,504].includes(status)||["ACCESS_TIMEOUT","ACCESS_UNREACHABLE","ACCESS_OFFLINE"].includes(code);
  }
  async function accessControlRequest(path,{method="GET",body=null,signal=null,timeoutMs=REQUEST_TIMEOUT_MS,expectedUserId=null}={}){
    if(!state.api||!state.session?.access_token)throw Object.assign(new Error("Sesi login diperlukan untuk memeriksa akses."),{status:401,code:"ACCESS_AUTH_REQUIRED"});
    const upperMethod=String(method||"GET").toUpperCase();
    // GET is naturally idempotent. /api/access/register is server-idempotent per authenticated user (read-existing then create once), so one network retry is safe.
    const retryable=upperMethod==="GET"||(upperMethod==="POST"&&path==="/api/access/register");
    let lastError=null;
    for(let attempt=0;attempt<(retryable?2:1);attempt+=1){
      if(typeof navigator!=="undefined"&&navigator.onLine===false)throw Object.assign(new Error("Perangkat sedang offline. Status akses akan diperiksa saat koneksi kembali."),{status:0,code:"ACCESS_OFFLINE"});
      try{
        return await state.api.withSessionRetry(async(session)=>{
          if(signal?.aborted||expectedUserId&&state.user?.id!==expectedUserId)throw new DOMException('Permintaan dibatalkan karena sesi berubah.','AbortError');
          const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,timeoutMs);
          if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
          let response;
          try{response=await fetch(path,{method:upperMethod,cache:"no-store",credentials:"same-origin",signal:controller.signal,headers:{Accept:"application/json",Authorization:`Bearer ${session.access_token}`,...(body===null||body instanceof FormData?{}:{"Content-Type":"application/json"})},body:body===null?undefined:body instanceof FormData?body:JSON.stringify(body)});}
          catch(error){const timedOut=error?.name==="AbortError",offline=typeof navigator!=="undefined"&&navigator.onLine===false;throw Object.assign(new Error(timedOut?"Pemeriksaan akses melewati batas waktu.":offline?"Perangkat sedang offline.":"Layanan status akses belum dapat dihubungi."),{status:0,code:timedOut?"ACCESS_TIMEOUT":offline?"ACCESS_OFFLINE":"ACCESS_UNREACHABLE",cause:error});}
          finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
          let data=null;try{data=await response.json();}catch{}
          if(!response.ok||!data?.ok)throw Object.assign(new Error(String(data?.error?.message||data?.message||"Status akses belum dapat diverifikasi.")),{status:response.status,code:String(data?.error?.code||data?.code||"ACCESS_ERROR"),details:data});
          return data;
        });
      }catch(error){
        lastError=error;
        if(attempt>0||!retryable||!accessRequestIsTransient(error)||Number(error?.status||0)===429)throw error;
        await new Promise(resolve=>setTimeout(resolve,ACCESS_NETWORK_RETRY_DELAY_MS));
      }
    }
    throw lastError;
  }
  async function fetchAccessStatus(){return accessControlRequest("/api/access/status");}
  async function registerCurrentAccessIntent(){return accessControlRequest("/api/access/register",{method:"POST",body:{version:"access-sub-001a"}});}
  let paymentQrObjectUrl=null,paymentAccessRefreshTimer=null;
  function clearPaymentAccessRefreshTimer(){if(paymentAccessRefreshTimer){clearTimeout(paymentAccessRefreshTimer);paymentAccessRefreshTimer=null;}}
  function schedulePaymentAccessRefresh(submission){
    clearPaymentAccessRefreshTimer();if(!submission||String(submission.status||"")!=="PENDING_REVIEW"||!submission.auto_activate_at)return;
    const deadline=Date.parse(submission.auto_activate_at);if(!Number.isFinite(deadline))return;const delay=Math.max(1200,deadline-Date.now()+1200);
    paymentAccessRefreshTimer=setTimeout(()=>{paymentAccessRefreshTimer=null;void refreshPaymentGateAccess({silent:true});},Math.min(delay,2147483000));
  }
  async function paymentGateRequest(path,{method="GET",body=null}={}){
    if(!state.api||!state.session?.access_token)throw Object.assign(new Error("Sesi login diperlukan untuk pembayaran."),{status:401,code:"PAYMENT_AUTH_REQUIRED"});
    return state.api.withSessionRetry(async(session)=>{
      const headers={Accept:"application/json",Authorization:`Bearer ${session.access_token}`};
      const init={method,cache:"no-store",credentials:"same-origin",headers};
      if(body instanceof FormData)init.body=body;
      else if(body!==null){headers["Content-Type"]="application/json";init.body=JSON.stringify(body);}
      let response;try{response=await fetch(path,init);}catch(error){throw Object.assign(new Error("Layanan pembayaran belum dapat dihubungi."),{status:0,code:"PAYMENT_UNREACHABLE",cause:error});}
      let data=null;try{data=await response.json();}catch{}
      if(!response.ok||!data?.ok)throw Object.assign(new Error(String(data?.error?.message||data?.message||"Permintaan pembayaran belum berhasil.")),{status:response.status,code:String(data?.error?.code||data?.code||"PAYMENT_ERROR"),details:data});
      return data;
    });
  }
  function setPaymentProofFormEnabled(enabled){for(const id of ["paymentProofName","paymentProofPhone","paymentProofFile","paymentProofNote","paymentProofSubmitButton"]){const node=el(id);if(node)node.disabled=!enabled;}}
  function renderPaymentSubmission(submission,{canUpload=true}={}){
    const box=el("paymentSubmissionStatus");if(!box)return;clearPaymentAccessRefreshTimer();setPaymentProofFormEnabled(canUpload);
    if(!submission){box.classList.add("hidden");box.textContent="";return;}
    const when=submission.submitted_at?new Date(submission.submitted_at).toLocaleString("id-ID"):"",status=String(submission.status||"PENDING_REVIEW").toUpperCase();
    let text=`Bukti pembayaran sudah dikirim${when?` pada ${when}`:""}. `;
    if(status==="PENDING_REVIEW"){const auto=submission.auto_activate_at?new Date(submission.auto_activate_at).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}):"";text+=auto?`Bukti menunggu pemeriksaan Administrator. Aktivasi sementara dijadwalkan pada ${auto} WIB sesuai kebijakan yang berlaku, selama tidak ditahan atau ditolak. Pembayaran baru dinyatakan terverifikasi setelah pemeriksaan bukti selesai.`:"Bukti menunggu pemeriksaan Administrator. Akses diaktifkan setelah memenuhi kebijakan verifikasi yang berlaku.";schedulePaymentAccessRefresh(submission);}
    else if(status==="ON_HOLD")text+="Aktivasi sedang ditahan Administrator; auto-aktivasi dihentikan.";
    else if(status==="REJECTED")text+="Bukti ditolak Administrator. Anda dapat mengunggah bukti baru jika status akses mengizinkan.";
    else if(status==="APPROVED")text+="Bukti telah disetujui Administrator.";
    else if(status==="AUTO_ACTIVE_UNVERIFIED")text+="Akses sementara telah diaktifkan sesuai kebijakan Administrator. Bukti pembayaran masih menunggu verifikasi; masa aktif mengikuti keputusan yang tercatat pada akun.";
    else text+=`Status: ${status.replaceAll("_"," ")}.`;
    box.replaceChildren();
    const heading=document.createElement('strong');heading.textContent='Bukti Pembayaran Berhasil Dikirim';
    const detail=document.createElement('p');detail.textContent=text;
    const review=document.createElement('p');review.textContent='Validasi akhir dilakukan oleh Administrator. Administrator berhak meninjau ulang serta menangguhkan akun apabila ditemukan ketidaksesuaian pada bukti pembayaran.';
    const help=document.createElement('p');help.append('Butuh bantuan? Hubungi Administrator: ');
    const instagram=document.createElement('a');instagram.href='https://www.instagram.com/ahmadamirulmurtadho/';instagram.target='_blank';instagram.rel='noopener noreferrer';instagram.textContent='Instagram: @ahmadamirulmurtadho';
    help.append(instagram,document.createElement('br'),'LINE: 170845dr');
    box.append(heading,detail,review,help);box.classList.remove("hidden");
  }
  async function hydratePaymentGate(){
    const errorBox=el("paymentGateError");
    try{
      const data=await paymentGateRequest("/api/payment/config");const config=data?.config||{};
      if(el("paymentGateConfigTitle")){
        const configuredTitle=String(config.title||"").trim();
        el("paymentGateConfigTitle").textContent=!configuredTitle||configuredTitle==="Aktivasi ACMS"?"Aktivasi Arbor Vitae":configuredTitle;
      }
      if(el("paymentGateAmount")){el("paymentGateAmount").textContent=config.amount_text||"";el("paymentGateAmount").classList.toggle("hidden",!config.amount_text);}
      if(el("paymentGateInstructions"))el("paymentGateInstructions").textContent=config.instructions||"Silakan ikuti instruksi pembayaran dari Administrator.";
      if(el("paymentGateAdditionalMessage")){el("paymentGateAdditionalMessage").textContent=config.additional_message||"";el("paymentGateAdditionalMessage").classList.toggle("hidden",!config.additional_message);}
      const qrWrap=el("paymentGateQrWrap"),qr=el("paymentGateQrImage");
      if(paymentQrObjectUrl){URL.revokeObjectURL(paymentQrObjectUrl);paymentQrObjectUrl=null;}
      if(config.qr_available&&qr){
        try{
          const blob=await state.api.withSessionRetry(async(session)=>{const response=await fetch(`/api/payment/qr?t=${Date.now()}`,{method:"GET",cache:"no-store",credentials:"same-origin",headers:{Authorization:`Bearer ${session.access_token}`}});if(!response.ok)throw new Error("QR pembayaran belum dapat dimuat.");return response.blob();});
          paymentQrObjectUrl=URL.createObjectURL(blob);qr.src=paymentQrObjectUrl;qrWrap?.classList.remove("hidden");
        }catch{qr.removeAttribute("src");qrWrap?.classList.add("hidden");}
      }else{if(qr)qr.removeAttribute("src");qrWrap?.classList.add("hidden");}
      if(el("paymentProofName")&&!el("paymentProofName").value)el("paymentProofName").value=String(state.user?.user_metadata?.full_name||state.user?.user_metadata?.name||"").slice(0,120);
      if(el("paymentProofEmail"))el("paymentProofEmail").value=String(state.user?.email||"");
      const policy=data?.policy||{},access=data?.access||{};if(el("paymentGatePolicyNotice")){const base="Learning, Finance, Treasury, transaksi, dan Privacy Vault belum dimuat selama akun masih berada pada gerbang aktivasi. Bukti pembayaran disimpan privat untuk proses review Administrator.";const auto=policy.auto_activation_enabled?` Jika belum ada keputusan Administrator, auto-aktivasi dijadwalkan ${Number(policy.auto_activation_minutes||10)} menit setelah bukti dikirim.`:" Auto-aktivasi saat ini dinonaktifkan Administrator.";const plan=policy.default_access_mode==="LIFETIME"?" Default akses: Lifetime.":` Default masa aktif: ${Number(policy.default_duration_months||1)} bulan.`;el("paymentGatePolicyNotice").textContent=base+auto+plan;}
      if(access.allowed===true){void refreshPaymentGateAccess({silent:true});return;}
      const canUpload=["PAYMENT_REQUIRED","EXPIRED"].includes(String(access.status||"PAYMENT_REQUIRED").toUpperCase());renderPaymentSubmission(data?.submission||null,{canUpload});errorBox?.classList.add("hidden");
    }catch(error){if(errorBox){errorBox.textContent=safeErrorText("payment.config",error,"Informasi pembayaran belum dapat dimuat.");errorBox.classList.remove("hidden");}}
  }
  async function requestAccountRecoveryKey(body){
          return state.api.withSessionRetry(async session=>{const response=await fetch('/api/auth/recovery-key',{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',headers:{Authorization:`Bearer ${session.access_token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();if(!response.ok||data?.ok!==true||typeof data.required!=='boolean')throw Object.assign(Error('Recovery Key belum dapat diperiksa.'),{code:data.code,status:response.status});return data;});
  }
  function manageAccountRecoveryKey(){
    if(!state.user?.id)return;
    void window.ArborRecoveryOnboarding?.ensure({userId:state.user.id,request:requestAccountRecoveryKey,hide:()=>{},complete:async()=>{},force:true});
  }
  async function enforceAccessGate(){
    if(window.ArborExplore?.isActive()){const payload=await fetchAccessStatus();state.access=payload.access;return {allowed:true,access:payload.access};}
    const actor=state.user?.id,epoch=authSessionEpoch,previousAccess=state.access;
    const activeWorkspace=['learningWorkspaceView','appView'].some(id=>{const view=el(id);return view&&!view.hidden&&!view.classList.contains('hidden');});
    const retainLocal=()=>Boolean(actor&&state.user?.id===actor&&epoch===authSessionEpoch&&activeWorkspace&&previousAccess?.allowed===true);
    if(typeof navigator!=='undefined'&&navigator.onLine===false&&retainLocal())return {allowed:true,access:previousAccess,offline:true};
    try{
      if(window.ArborRecoveryOnboarding){
        const ready=await window.ArborRecoveryOnboarding.ensure({userId:state.user?.id,request:requestAccountRecoveryKey,hide:()=>{hideLauncher();for(const id of ['loginView','registrationView','appView','paymentGateView'])el(id)?.classList.add('hidden');},complete:async()=>{const gate=await enforceAccessGate();if(gate.allowed){showLauncher(gate.access);recordLauncherNavigation();}}});
        if(!ready)return {allowed:false,recoveryPending:true};
      }

      const payload=await fetchAccessStatus(),access=payload?.access||{};state.access=access;
      if(access.allowed===true){clearPaymentAccessRefreshTimer();return {allowed:true,access};}
      showPaymentGate(access);return {allowed:false,access};
    }catch(error){
      if(retainLocal()&&!isExplicitSessionRejection(error)&&(accessRequestIsTransient(error)||error?.code==='ACMS_AUTH_OFFLINE'||(!error?.status&&error?.name==='TypeError')))return {allowed:true,access:previousAccess,offline:true};
      reportError("access.status",error);
      showPaymentGate({status:"ACCESS_UNAVAILABLE",email:state.user?.email||"",display_name:state.user?.user_metadata?.full_name||state.user?.user_metadata?.name||"Pengguna",message:"Status aktivasi Arbor Vitae belum dapat diverifikasi. Learning dan Finance belum dapat dibuka. Gunakan Periksa Status Akses saat koneksi kembali stabil."});
      const box=el("paymentGateError");if(box){box.textContent=safeErrorText("access.status",error,"Status akses belum tersedia.");box.classList.remove("hidden");}
      return {allowed:false,access:null,error};
    }
  }

  async function refreshPaymentGateAccess({silent=false}={}){
    const button=el("paymentGateRefreshButton"),box=el("paymentGateError");box?.classList.add("hidden");if(!silent)setButtonBusy(button,true,"Memeriksa…");
    try{const gate=await enforceAccessGate();if(!gate.allowed)return false;showLauncher(gate.access);recordLauncherNavigation();if(gate.access?.status==="AUTO_ACTIVE_UNVERIFIED")toast("Akses Arbor Vitae aktif otomatis sesuai kebijakan Administrator. Bukti pembayaran tetap berstatus belum terverifikasi sampai ditinjau.","success",7500);return true;}
    catch(error){if(box){box.textContent=safeErrorText("access.refresh",error,"Status akses belum dapat diperiksa.");box.classList.remove("hidden");}return false;}finally{if(!silent)setButtonBusy(button,false);}
  }

  async function completeArborRegistrationToLogin(){
    clearPendingAuthVerificationRetry({resetIndex:true});registrationResumeEmail="";
    const gate=await enforceAccessGate();if(gate.allowed){showLauncher(gate.access);recordLauncherNavigation();}
    return {completed:true,destination:gate.recoveryPending?"RECOVERY_KEY":"PAYMENT"};
  }

  const privateAssetRequests=new Map();
  async function cachePrivateAsset(bucket,path){
    if(!path)return "";
    const key=assetKey(bucket,path),existing=state.assetUrls.get(key);
    if(existing?.expiresAt>Date.now()+120000)return existing.url;
    const owner=state.user?.id,requestKey=owner+":"+key;
    if(privateAssetRequests.has(requestKey))return privateAssetRequests.get(requestKey);
    const pending=(async()=>{const url=await state.api.createSignedUrl(bucket,path,3600);if(state.user?.id!==owner){revokeBlobUrl(url);return "";}revokeBlobUrl(existing?.url);state.assetUrls.set(key,{url,expiresAt:Date.now()+55*60*1000});return url;})();
    privateAssetRequests.set(requestKey,pending);
    try{return await pending;}finally{privateAssetRequests.delete(requestKey);}
  }
  async function refreshLogoAssetUrls({includeArchived=false}={}){
    const visibleAccounts=includeArchived?state.accounts:state.accounts.filter(account=>account.active!==false);
    const paths=[state.settings?.acms_logo_path,...visibleAccounts.map(account=>account.custom_logo_path)].filter(Boolean);
    await Promise.all(paths.map(path=>cachePrivateAsset("acms-logos",path).catch(error=>{reportError("storage.privateLogo.load",error);forgetAssetUrl("acms-logos",path);return "";})));
  }

  async function ensureDefaults(){
    const userId=state.user.id;
    const settings=await state.api.selectAll("acms_settings",{select:"*"});
    if(!settings.length)await state.api.insert("acms_settings",[{
      user_id:userId,period_start_day:1,base_date:localTodayISO(),report_note:"",
      report_title:"Laporan Keuangan",signatory_name:"Isikan nama Anda",signatory_role:"Founder",
      selected_builtin_stamp:null,custom_stamp_path:null,show_powered_by:true
    }]);
    // v1.3: akun, kategori, dan transfer rutin sengaja tidak dibuat otomatis.
    // Pengguna baru memulai dari ruang kerja kosong dan mempersonalisasinya sendiri.
  }

  function setRecoveryPasswordNotice(message="",kind=""){
    const node=el("recoveryPasswordNotice");if(!node)return;
    node.textContent=String(message||"");node.classList.toggle("hidden",!message);
    if(message)node.dataset.kind=kind||"";else delete node.dataset.kind;
  }
  function setCredentialChangeNotice(message="",kind=""){
    const node=el("credentialChangeNotice");if(!node)return;
    node.textContent=String(message||"");node.classList.toggle("hidden",!message);
    if(message)node.dataset.kind=kind||"";else delete node.dataset.kind;
  }
  function clearRecoveryPasswordSensitiveFields(){["recoveryPasswordKey","recoveryPasswordNew","recoveryPasswordConfirm"].forEach(id=>{const node=el(id);if(node)node.value="";});}
  function clearCredentialChangeSensitiveFields(){
    ["credentialChangeOldPassword","credentialChangeNewPassword","credentialChangeConfirm"].forEach(id=>{const node=el(id);if(node)node.value="";});
    if(el("credentialChangeNewEmail"))el("credentialChangeNewEmail").value="";
  }
  function setRecoveryKeyLayer(open=false){
    const layer=el("recoveryPasswordLayer"),button=el("openRecoveryKeyLayerButton");
    layer?.classList.toggle("hidden",!open);
    button?.setAttribute("aria-expanded",String(Boolean(open)));
    if(open)requestAnimationFrame(()=>el("recoveryPasswordEmail")?.focus?.());
    else clearRecoveryPasswordSensitiveFields();
  }
  function prepareRecoveryPasswordForm(){
    const email=String(el("loginEmail")?.value||"").trim();
    if(el("credentialChangeOldEmail"))el("credentialChangeOldEmail").value=email;
    if(el("recoveryPasswordEmail"))el("recoveryPasswordEmail").value=email;
    clearCredentialChangeSensitiveFields();
    clearRecoveryPasswordSensitiveFields();
    setCredentialChangeNotice();
    setRecoveryPasswordNotice();
    setRecoveryKeyLayer(false);
  }
  async function secureRecoveryBridgeRequest(path,body){
    const headers={"Content-Type":"application/json","Accept":"application/json"};
    let response;
    try{response=await fetch(path,{method:"POST",headers,body:JSON.stringify(body||{}),cache:"no-store",credentials:"same-origin",referrerPolicy:"no-referrer"});}
    catch(error){throw Object.assign(new Error("Layanan keamanan ACMS belum dapat dihubungi."),{status:0,code:"BRIDGE_UNREACHABLE",cause:error});}
    let data=null;try{data=await response.json();}catch(_){data=null;}
    if(!response.ok||!data?.ok){throw Object.assign(new Error(String(data?.message||"Permintaan keamanan belum berhasil.")),{status:response.status,code:String(data?.code||"BRIDGE_ERROR")});}
    return data;
  }
  async function submitCredentialChange(event){
    event?.preventDefault?.();
    const email=String(el("credentialChangeOldEmail")?.value||"").trim().toLowerCase();
    const currentPassword=String(el("credentialChangeOldPassword")?.value||"");
    const newEmail=String(el("credentialChangeNewEmail")?.value||"").trim().toLowerCase();
    const next=String(el("credentialChangeNewPassword")?.value||"");
    const confirm=String(el("credentialChangeConfirm")?.value||"");
    if(!email||!email.includes("@")){setCredentialChangeNotice("Masukkan email lama yang valid.","warning");return false;}
    if(!currentPassword){setCredentialChangeNotice("Masukkan kata sandi lama untuk verifikasi.","warning");return false;}
    if(newEmail&&!newEmail.includes("@")){setCredentialChangeNotice("Email baru belum valid.","warning");return false;}
    if(next.length<8){setCredentialChangeNotice("Kata sandi baru minimal 8 karakter.","warning");return false;}
    if(next!==confirm){setCredentialChangeNotice("Konfirmasi kata sandi baru belum sama.","warning");return false;}
    const button=el("credentialChangeButton");
    setButtonBusy(button,true,"Memverifikasi…");
    setCredentialChangeNotice("Memverifikasi email dan kata sandi lama…","");
    try{
      const result=await secureRecoveryBridgeRequest("/api/auth/change-credentials",{
        email,
        current_password:currentPassword,
        new_email:newEmail,
        new_password:next,
        confirmation:confirm
      });
      clearCredentialChangeSensitiveFields();
      clearRecoveryPasswordSensitiveFields();
      clearSession();
      const targetEmail=String(result?.email||newEmail||email).trim().toLowerCase();
      if(el("loginEmail"))el("loginEmail").value=targetEmail;
      if(el("loginPassword"))el("loginPassword").value="";
      showLogin();
      writeArborNavigation("login",{mode:"replace"});
      const notice=el("loginNotice");
      if(notice){
        const base=String(result?.message||"Perubahan akun berhasil. Silakan masuk kembali.");
        notice.textContent=result?.sessions_revoked===false?base+" Sebagian sesi lama mungkin tetap berlaku sampai tokennya kedaluwarsa.":base;
        notice.classList.remove("hidden");
      }
      return true;
    }catch(error){
      reportError("auth.change_credentials",error);
      const message=error?.status===429
        ?"Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi."
        :error?.status===422
          ?"Email baru sudah digunakan atau kata sandi baru belum memenuhi kebijakan keamanan."
          :error?.status===400
            ?"Email lama atau kata sandi lama tidak dapat diverifikasi."
            :error?.status===0||error?.status>=500
              ?"Layanan perubahan akun belum tersedia. Kredensial lama tetap berlaku."
              :"Perubahan akun belum dapat diproses.";
      setCredentialChangeNotice(message,"error");
      return false;
    }finally{setButtonBusy(button,false);}
  }

  async function submitRecoveryPassword(event){
    event?.preventDefault?.();
    const email=String(el("recoveryPasswordEmail")?.value||"").trim().toLowerCase();
    const recoveryKey=String(el("recoveryPasswordKey")?.value||"");
    const next=String(el("recoveryPasswordNew")?.value||"");
    const confirm=String(el("recoveryPasswordConfirm")?.value||"");
    if(!email||!email.includes("@")){setRecoveryPasswordNotice("Masukkan email akun yang valid.","warning");return false;}
    if(recoveryKey.replace(/[^0-9a-f]/gi,"").length!==64){setRecoveryPasswordNotice("Recovery Key belum valid. Gunakan Recovery Key akun yang Anda simpan.","warning");return false;}
    if(next.length<8){setRecoveryPasswordNotice("Sandi baru minimal 8 karakter.","warning");return false;}
    if(next!==confirm){setRecoveryPasswordNotice("Konfirmasi sandi baru belum sama.","warning");return false;}
    const button=el("recoverPasswordButton");setButtonBusy(button,true,"Memverifikasi…");setRecoveryPasswordNotice("Memverifikasi Recovery Key…","");
    try{
      const result=await secureRecoveryBridgeRequest("/api/auth/recover-password",{email,recovery_key:recoveryKey,new_password:next,confirmation:confirm});
      clearRecoveryPasswordSensitiveFields();
      if(el("loginEmail"))el("loginEmail").value=email;
      setRecoveryPasswordNotice(result.sessions_revoked===false?"Sandi berhasil dipulihkan. Login kembali dengan sandi baru. Sebagian sesi lama mungkin tetap valid sampai token aksesnya kedaluwarsa.":"Sandi berhasil dipulihkan. Semua sesi yang dapat dicabut telah diakhiri; silakan login kembali dengan sandi baru.",result.sessions_revoked===false?"warning":"success");
      return true;
    }catch(error){
      reportError("auth.recovery_key_password",error);
      const message=error?.status===429?"Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.":error?.status===422?"Sandi baru ditolak kebijakan keamanan. Gunakan sandi lain minimal 8 karakter.":error?.status===0||error?.status>=500?"Layanan pemulihan sandi belum tersedia. Sandi akun belum diubah.":"Pemulihan belum dapat diverifikasi. Periksa email, Recovery Key, dan sandi baru.";
      setRecoveryPasswordNotice(message,"error");return false;
    }finally{setButtonBusy(button,false);}
  }

  let financeDataOwner="",financeLoadSerial=0,financeSnapshotRevision=null,financeLoadedAt=null;
  function isFinanceDataReady(){
    if(!state.user?.id||financeDataOwner!==state.user.id)return false;
    const period=selectedPeriod(),range=transactionRangeForPeriod(period);
    return state.transactionCache.has(`${state.user.id}:${period.start}:${range.start}:${range.end}`);
  }
  async function loadAllData({keepPeriod=true}={}){
    financeDataOwner="";
    financeSnapshotRevision=null;financeLoadedAt=null;
    const loadingUserId=state.user?.id||"";
    const serial=++financeLoadSerial;
    const current=()=>serial===financeLoadSerial&&state.user?.id===loadingUserId&&!el('appView')?.classList.contains('hidden');
    let ownsLoading=true;
    const releaseLoading=()=>{if(ownsLoading){ownsLoading=false;hideLoading();}};
    const surfaceChanged=()=>{if(!current())releaseLoading();};
    showLoading("Mengambil data ACMS…");
    window.addEventListener('arbor:surface-change',surfaceChanged);
    try{
      await refreshNetworkTodayISO();
      if(!current())return;
      if(state.demoMode)ensureDemoApi();
      const queries=[
        {table:"acms_settings",query:{select:"*"}},{table:"acms_accounts",query:{select:"*",order:"sort_order.asc,created_at.asc"}},
        {table:"acms_categories",query:{select:"*",order:"sort_order.asc,created_at.asc"}},{table:"acms_recurring_transfers",query:{select:"*",order:"created_at.asc"}},
        {table:"acms_period_balances",query:{select:"*",order:"period_start.asc,created_at.asc"}},{table:"acms_periods",query:{select:"*",order:"period_start.asc"}}
      ];
      const batch=await (state.api.selectAllMany?state.api.selectAllMany(queries):Promise.all(queries.map(item=>state.api.selectAll(item.table,item.query))));
      let [settings,accounts,categories,recurring,periodBalances,periods]=batch;
      if(!current())return;
      if(!state.demoMode&&!settings.length){await ensureDefaults();settings=await state.api.selectAll("acms_settings",{select:"*"});}
      if(!current())return;
      const networkDate=currentNetworkDateISO();
      const containsNetworkDate=(row)=>{const start=row?.period_start||row?.start||"",end=row?.period_end||row?.end||"";return start&&end&&compareISO(networkDate,start)>=0&&compareISO(networkDate,end)<=0;};
      if(!periods.length||!periods.some(containsNetworkDate)){
        await state.api.rpc("acms_ensure_period_for_date_v1_4",{p_date:networkDate});
        periods=await state.api.selectAll("acms_periods",{select:"*",order:"period_start.asc"});
      }
      if(!current())return;
      state.settings={period_start_day:1,base_date:networkDate,report_note:"",...(settings[0]||{})};
      state.accounts=accounts.map(a=>({...a,icon_key:a.icon_key||"acms"}));state.categories=categories;state.recurring=recurring;
      state.periodBalances=periodBalances;state.periods=periods;state.reportDeleteStatus.clear();state.reportDeleteLoading.clear();
      if(!state.demoMode && state.categories.length && state.settings.starter_categories_seeded===false){
        try{const updated=await state.api.updateBy("acms_settings","user_id",state.user.id,{starter_categories_seeded:true});state.settings={...state.settings,...updated,starter_categories_seeded:true};}catch(error){reportError("settings.starterCategories.marker",error);}
      }
      if(!state.demoMode && !state.categories.length && state.settings.starter_categories_seeded===false){
        const starters=[
          {id:uid(),user_id:state.user.id,name:"Kebutuhan Sehari-hari",group_kind:"expense",sort_order:10,active:true},
          {id:uid(),user_id:state.user.id,name:"Pendidikan & Pengembangan",group_kind:"expense",sort_order:20,active:true},
          {id:uid(),user_id:state.user.id,name:"Keinginan Spontan",group_kind:"expense",sort_order:30,active:true}
        ];
        try{
          state.categories=await state.api.insert("acms_categories", starters);
          const updated=await state.api.updateBy("acms_settings","user_id",state.user.id,{starter_categories_seeded:true});
          state.settings={...state.settings,...updated,starter_categories_seeded:true};
        }catch(error){ reportError("settings.starterCategories.create",error); }
      }
      void refreshLogoAssetUrls().then(()=>{if(state.user?.id===loadingUserId)renderBranding();}).catch(error=>reportError("storage.privateLogo.load",error));
      const available=sortedPeriods(),networkDateForPeriod=currentNetworkDateISO();
      const storedOverrideStart=loadPeriodOverrideStart(),storedOverride=periodByStart(storedOverrideStart);
      if(storedOverrideStart&&!storedOverride)clearPeriodOverride();
      const networkPeriod=available.find(period=>compareISO(networkDateForPeriod,period.start)>=0&&compareISO(networkDateForPeriod,period.end)<=0);
      const active=storedOverride||networkPeriod||available.find(period=>period.is_active)||available.at(-1);
      if(!keepPeriod||!periodByStart(state.currentPeriodStart)) state.currentPeriodStart=active?.start||calendarPeriodForDate(networkDateForPeriod).start;
      applySidebarState(loadSidebarCollapsed());
      await loadTransactionsForCurrentPeriod({force:true});
      if(!current())return;
      financeSnapshotRevision=Number.isSafeInteger(batch.serverRevision)&&batch.serverRevision===state.transactions.serverRevision?batch.serverRevision:null;
      financeLoadedAt=new Date().toISOString();
      renderAll();
      await window.ACMS_V13?.initialize?.();
      if(!current())return;
      financeDataOwner=state.user?.id===loadingUserId?loadingUserId:"";
      if(state.demoMode){
        window.dispatchEvent(new CustomEvent("acms:session-change",{detail:{authenticated:true,userId:demoBridgeUser()?.id||null}}));
        window.dispatchEvent(new CustomEvent("acms:demo-mode-change",{detail:{active:true}}));
        setTimeout(applyDemoReadOnlyUi,0);
      }
    }catch(error){if(!current())return;toast(safeErrorText("data.load",error,"Gagal memuat data."),"error",8000);if(isExplicitSessionRejection(error)){clearSession();showLogin();const notice=el("loginNotice");if(notice){notice.textContent="Sesi login tidak lagi berlaku. Silakan masuk kembali; akun dan data Anda tidak dihapus.";notice.classList.remove("hidden");}}}
    finally{window.removeEventListener('arbor:surface-change',surfaceChanged);releaseLoading();}
  }

  const accountById=(id)=>state.accounts.find(x=>x.id===id); const categoryById=(id)=>state.categories.find(x=>x.id===id);
  const accountName=(id)=>accountById(id)?.name||"—"; const categoryName=(id)=>id?(categoryById(id)?.name||"Kategori lama"):"Tanpa kategori";
  const periodBalanceRow=(accountId,periodStart)=>state.periodBalances.find(x=>x.account_id===accountId&&x.period_start===periodStart);

  function transactionRangeForPeriod(period=selectedPeriod()){
    let earliest=period.start;
    for(const account of state.accounts){
      if(periodBalanceRow(account.id,period.start))continue;
      const prior=state.periodBalances.filter(row=>row.account_id===account.id&&compareISO(row.period_start,period.start)<0).sort((a,b)=>compareISO(b.period_start,a.period_start))[0];
      if(prior){
        const hasActual=prior.actual_closing_balance!==null&&prior.actual_closing_balance!==undefined;
        const priorPeriod=periodByStart(prior.period_start)||calendarPeriodForDate(prior.period_start);
        const needed=hasActual?priorPeriod.nextStart:prior.period_start;
        if(compareISO(needed,earliest)<0)earliest=needed;
      }
    }
    return{start:earliest,end:period.end};
  }

  async function loadTransactionsForCurrentPeriod({force=false}={}){
    const period=selectedPeriod(),range=transactionRangeForPeriod(period),key=`${state.user?.id||"guest"}:${period.start}:${range.start}:${range.end}`;
    if(!force&&state.transactionCache.has(key)){state.transactions=state.transactionCache.get(key);return;}
    const rows=await state.api.selectAll("acms_transactions",{select:"*",and:`(transaction_date.gte.${range.start},transaction_date.lte.${range.end})`,order:"transaction_date.desc,created_at.desc"});
    state.transactions=rows;state.transactionCache.set(key,rows);
  }

  function transactionEffect(tx,accountId){const amount=num(tx.amount);switch(tx.transaction_type){case"income":return tx.to_account_id===accountId?amount:0;case"expense":return tx.from_account_id===accountId?-amount:0;case"transfer":return(tx.to_account_id===accountId?amount:0)+(tx.from_account_id===accountId?-amount:0);case"valuation":return tx.to_account_id===accountId?amount*num(tx.valuation_direction||1):0;case"debt_increase":return tx.to_account_id===accountId?amount:0;case"debt_payment":return tx.from_account_id===accountId?-amount:0;case"loan_given":return tx.from_account_id===accountId?-amount:0;case"receivable_payment":case"dividend_income":return tx.to_account_id===accountId?amount:0;default:return 0;}}
  function effectsBetween(accountId,startInclusive,endExclusive){return state.transactions.reduce((total,tx)=>compareISO(tx.transaction_date,startInclusive)>=0&&compareISO(tx.transaction_date,endExclusive)<0?total+transactionEffect(tx,accountId):total,0);}

  function openingBalanceFor(accountId,periodStart){
    const direct=periodBalanceRow(accountId,periodStart); if(direct)return num(direct.opening_balance);
    const priorRows=state.periodBalances.filter(r=>r.account_id===accountId&&compareISO(r.period_start,periodStart)<0).sort((a,b)=>compareISO(b.period_start,a.period_start));
    if(priorRows.length){
      const anchor=priorRows[0],anchorPeriod=periodByStart(anchor.period_start)||calendarPeriodForDate(anchor.period_start),anchorNext=anchorPeriod.nextStart;
      const anchorClosing=anchor.actual_closing_balance!==null&&anchor.actual_closing_balance!==undefined?num(anchor.actual_closing_balance):num(anchor.opening_balance)+effectsBetween(accountId,anchor.period_start,anchorNext);
      return anchorClosing+effectsBetween(accountId,anchorNext,periodStart);
    }
    const account=accountById(accountId); const basePeriod=periodForDate(state.settings.base_date).start;
    return basePeriod===periodStart?num(account?.opening_balance):0;
  }
  function accountPeriodMetrics(accountId,period=selectedPeriod()){
    const opening=openingBalanceFor(accountId,period.start);let externalIn=0,externalOut=0,transferIn=0,transferOut=0,valuation=0;
    for(const tx of transactionsForPeriod(period)){const amount=num(tx.amount);if(["income","debt_increase","receivable_payment","dividend_income"].includes(tx.transaction_type)&&tx.to_account_id===accountId)externalIn+=amount;if(["expense","debt_payment","loan_given"].includes(tx.transaction_type)&&tx.from_account_id===accountId)externalOut+=amount;if(tx.transaction_type==="transfer"&&tx.to_account_id===accountId)transferIn+=amount;if(tx.transaction_type==="transfer"&&tx.from_account_id===accountId)transferOut+=amount;if(tx.transaction_type==="valuation"&&tx.to_account_id===accountId)valuation+=amount*num(tx.valuation_direction||1);}
    const theoretical=opening+externalIn-externalOut+transferIn-transferOut+valuation,row=periodBalanceRow(accountId,period.start),actual=row?.actual_closing_balance,actualDate=row?.actual_balance_date||null;
    return {opening,externalIn,externalOut,transferIn,transferOut,valuation,theoretical,actual:actual===null||actual===undefined?null:num(actual),actualDate,difference:actual===null||actual===undefined?null:num(actual)-theoretical,row};
  }
  function investmentValueBefore(accountId,dateISO,excludeTransactionId=null){
    if(!accountId||!dateISO)return 0;
    const period=periodForDate(dateISO);
    return openingBalanceFor(accountId,period.start)+state.transactions.reduce((total,tx)=>{
      if(tx.id===excludeTransactionId||compareISO(tx.transaction_date,period.start)<0||compareISO(tx.transaction_date,dateISO)>0)return total;
      return total+transactionEffect(tx,accountId);
    },0);
  }
  function transactionsForPeriod(period=selectedPeriod()){return state.transactions.filter(tx=>window.ACMSAdminFees.visible(tx)&&compareISO(tx.transaction_date,period.start)>=0&&compareISO(tx.transaction_date,period.end)<=0).sort((a,b)=>compareISO(b.transaction_date,a.transaction_date)||compareISO(b.created_at||"",a.created_at||""));}
  function summarizePeriod(){
    const period=selectedPeriod(),transactions=transactionsForPeriod(period),metrics=state.accounts.filter(a=>a.active!==false).map(a=>({account:a,...accountPeriodMetrics(a.id,period)}));
    let inflow=0,outflow=0,valuation=0;for(const tx of transactions){const amount=num(tx.amount);if(["income","debt_increase","receivable_payment","dividend_income"].includes(tx.transaction_type))inflow+=amount;if(["expense","debt_payment","loan_given"].includes(tx.transaction_type))outflow+=amount;if(tx.transaction_type==="valuation")valuation+=amount*num(tx.valuation_direction||1);}
    const opening=metrics.reduce((s,x)=>s+x.opening,0),theoreticalClosing=metrics.reduce((s,x)=>s+x.theoretical,0),actualComplete=metrics.length>0&&metrics.every(x=>x.actual!==null&&Boolean(x.actualDate)),actualClosing=actualComplete?metrics.reduce((s,x)=>s+x.actual,0):null;
    const reportedClosing=metrics.reduce((s,x)=>s+(x.actual!==null?x.actual:x.theoretical),0),investment=metrics.filter(x=>x.account.kind==="investment").reduce((s,x)=>s+(x.actual!==null?x.actual:x.theoretical),0);
    const openingComplete=metrics.every(x=>Boolean(x.row)); const finalized=metrics.length>0&&metrics.every(x=>x.row?.status==="finalized");
    return {period,transactions,metrics,opening,inflow,outflow,grossFlow:inflow+outflow,net:inflow-outflow,valuation,theoreticalClosing,actualClosing,actualComplete,reportedClosing,investment,openingComplete,finalized};
  }

  function recurringCompliance(){const period=selectedPeriod(),txs=transactionsForPeriod(period);return state.recurring.filter(x=>x.active!==false).map(item=>{const dueDate=dateForDueDay(period,item.due_day),realized=txs.filter(tx=>tx.transaction_type==="transfer"&&tx.from_account_id===item.from_account_id&&tx.to_account_id===item.to_account_id&&tx.transaction_date===dueDate).reduce((s,tx)=>s+num(tx.amount),0);return{...item,dueDate,realized,status:realized>=num(item.amount)?"Tercapai":realized>0?"Sebagian":"Belum"};});}
  function transactionTypeLabel(type){return({income:"Transfer masuk",expense:"Transfer keluar",transfer:"Transfer ke rekening lain",valuation:"Perubahan nilai investasi",debt_increase:"Penerimaan utang",debt_payment:"Pembayaran utang",loan_given:"Pemberian pinjaman",receivable_payment:"Penerimaan pembayaran piutang",dividend_income:"Penerimaan dividen"})[type]||type;}
  function transactionAmountHtml(tx){const amount=money(tx.amount);if(["income","debt_increase","receivable_payment","dividend_income"].includes(tx.transaction_type))return`<span class="amount-positive">+ ${amount}</span>`;if(["expense","debt_payment","loan_given"].includes(tx.transaction_type))return`<span class="amount-negative">− ${amount}</span>`;if(tx.transaction_type==="valuation"){const up=num(tx.valuation_direction||1)>0;return`<span class="${up?"amount-positive":"amount-negative"}">${up?"+":"−"} ${amount}</span>`;}return`<span class="amount-transfer">↔ ${amount}</span>`;}
  function badge(status){const kind=status==="Tercapai"||status==="finalized"?"good":status==="Belum"?"bad":status==="Sebagian"||status==="Perlu dicek"?"warn":"neutral";return`<span class="status-badge ${kind}">${escapeHtml(status||"—")}</span>`;}

  function renderCurrentTab(){
    if(state.activeTab==="dashboard")renderDashboard();
    else if(state.activeTab==="transactions"){renderTransactionOptions();renderTransactionTable();}
    else if(state.activeTab==="balances")renderMonthlyBalances();
    else if(state.activeTab==="report")renderReport();
    else if(state.activeTab==="settings")renderSettings();
  }
  function emitAppRender(){window.dispatchEvent(new CustomEvent("acms:app-render",{detail:{tab:state.activeTab,periodStart:selectedPeriod().start}}));}
  function renderAll(){renderBranding();renderPeriodLabel();renderCurrentTab();applyTransactionDateDefault();applySmartFitLogos();applySidebarState(loadSidebarCollapsed());applyDemoReadOnlyUi();emitAppRender();setTimeout(applyDemoReadOnlyUi,0);}
  function renderPeriodLabel(){const p=selectedPeriod();el("periodLabel").textContent=`${formatDate(p.start)} — ${formatDate(p.end)}`;}
  function invalidateReportDeletionStatus(){state.reportDeleteStatus.clear();state.reportDeleteLoading.clear();state.periodDeleteDraft=null;}
  function renderReportDeleteControl(){
    const button=el("deleteReportPeriodButton"),hint=el("deleteReportPeriodHint");if(!button||!hint)return;
    button.disabled=!sortedPeriods().length;
    button.title="Pilih penghapusan seluruh periode, periode aktif, atau rentang periode";
    hint.classList.remove("is-error");hint.classList.add("is-eligible");
    hint.textContent="Penghapusan tersedia untuk seluruh periode, periode aktif, atau rentang pilihan. Data dasar seperti treasury, kategori, logo, tema, dan pengaturan tidak ikut dihapus.";
  }
  function periodDeleteParams(){
    const mode=all('input[name="periodDeleteMode"]').find(input=>input.checked)?.value||"active";
    return {p_mode:mode,p_active_start:mode==="active"?selectedPeriod().start:null,p_from_start:mode==="range"?(el("periodDeleteFrom")?.value||null):null,p_to_start:mode==="range"?(el("periodDeleteTo")?.value||null):null};
  }
  function populatePeriodDeleteOptions(){
    const options=sortedPeriods().map(period=>`<option value="${period.start}">${formatDate(period.start)}–${formatDate(period.end)}${period.is_active?" (aktif)":""}</option>`).join("");
    if(el("periodDeleteFrom"))el("periodDeleteFrom").innerHTML=options;
    if(el("periodDeleteTo"))el("periodDeleteTo").innerHTML=options;
    const active=selectedPeriod();if(el("periodDeleteFrom"))el("periodDeleteFrom").value=active.start;if(el("periodDeleteTo"))el("periodDeleteTo").value=active.start;
  }
  function updatePeriodDeleteModeUi(){
    const {p_mode:mode}=periodDeleteParams();el("periodDeleteRangeFields")?.classList.toggle("hidden",mode!=="range");
    state.periodDeleteDraft=null;el("confirmPeriodDeleteButton").disabled=true;el("periodDeletePreview").innerHTML='<div class="notice">Klik <strong>Pratinjau dampak</strong> untuk melihat data yang akan dihapus.</div>';
  }
  function openPeriodDeleteModal(){populatePeriodDeleteOptions();updatePeriodDeleteModeUi();el("periodDeleteModal")?.classList.remove("hidden");}
  function closePeriodDeleteModal(){el("periodDeleteModal")?.classList.add("hidden");state.periodDeleteDraft=null;}
  async function previewPeriodDeletion(){
    const button=el("previewPeriodDeleteButton"),params=periodDeleteParams();setButtonBusy(button,true,"Memeriksa…");
    try{
      if(params.p_mode==="range"&&(!params.p_from_start||!params.p_to_start||compareISO(params.p_to_start,params.p_from_start)<0))throw new Error("Rentang periode tidak valid.");
      const result=await state.api.rpc("acms_period_delete_preview_v1_4",params);state.periodDeleteDraft={params,result};
      const periods=Array.isArray(result?.periods)?result.periods:[];
      el("periodDeletePreview").innerHTML=`<div class="period-delete-summary"><strong>${num(result?.period_count)} periode akan dihapus</strong><div>${periods.map(period=>`${formatDate(period.start)}–${formatDate(period.end)}${period.active?" (aktif)":""}`).join("<br>")||"Tidak ada periode terpilih."}</div><dl><div><dt>Transaksi</dt><dd>${num(result?.transaction_count)}</dd></div><div><dt>Klasifikasi</dt><dd>${num(result?.classification_count)}</dd></div><div><dt>Saldo/rekonsiliasi</dt><dd>${num(result?.balance_count)}</dd></div><div><dt>Ringkasan utang</dt><dd>${num(result?.debt_count)}</dd></div><div><dt>Log penutupan</dt><dd>${num(result?.closure_count)}</dd></div><div><dt>Total baris</dt><dd>${num(result?.total_rows)}</dd></div></dl><p>Treasury, kategori, karakter, status, logo, branding, tema, background, dan akun tidak ikut dihapus.</p></div>`;
      el("confirmPeriodDeleteButton").disabled=!num(result?.period_count);
    }catch(error){state.periodDeleteDraft=null;el("confirmPeriodDeleteButton").disabled=true;el("periodDeletePreview").innerHTML=`<div class="notice warning">${escapeHtml(safeErrorText("period.delete.preview",error,"Pratinjau penghapusan gagal."))}</div>`;}finally{setButtonBusy(button,false);}
  }
  async function applyPeriodDeletion(){
    const draft=state.periodDeleteDraft;if(!draft){toast("Tampilkan pratinjau penghapusan terlebih dahulu.","warning");return;}
    const result=draft.result,total=num(result?.total_rows),periodCount=num(result?.period_count);
    if(!confirm(`Hapus permanen ${periodCount} periode dan ${total} baris data periode?\n\nTreasury, kategori, logo, tema, background, dan pengaturan tidak ikut dihapus. Tindakan ini tidak dapat dibatalkan.`))return;
    const button=el("confirmPeriodDeleteButton");setButtonBusy(button,true,"Menghapus…");showLoading("Menghapus data periode dari Supabase…");
    try{
      const deleted=await state.api.rpc("acms_delete_periods_v1_4",draft.params);state.transactionCache.clear();invalidateReportDeletionStatus();closePeriodDeleteModal();state.currentPeriodStart=null;await loadAllData({keepPeriod:false});setTab("report");toast(`Penghapusan selesai: ${num(deleted?.period_metadata_deleted)} periode dan ${num(deleted?.total_rows_deleted)} baris data dihapus.`,"success",7500);
    }catch(error){toast(safeErrorText("period.delete",error,"Gagal menghapus data periode."),"error",8500);}finally{hideLoading();setButtonBusy(button,false);}
  }
  async function deleteSelectedReportPeriod(){openPeriodDeleteModal();}
  function renderBranding(){
    const src = acmsLogoUrl();
    const fallback = LOCAL_ICON_PATH("acms");
    [["brandLogoTop","Logo ACMS"],["brandLogoSidebar","Logo ACMS"],["brandLogoReport","Logo ACMS"],["acmsLogoSettingsPreview","Logo ACMS"]].forEach(([id,alt])=>{
      const node=el(id);
      if(!node) return;
      node.src=src;
      node.alt=alt;
      node.dataset.fallback=fallback;
      node.onerror=function(){ if(this.dataset.fallback && this.src!==this.dataset.fallback){ this.src=this.dataset.fallback; } this.onerror=null; };
    });
    const source=el("acmsLogoSourceLabel"); if(source) source.textContent = state.settings?.acms_logo_path ? "Logo unggahan" : "Logo bawaan";
    const removeButton=el("removeAcmsLogoButton"); if(removeButton) removeButton.classList.toggle("hidden", !state.settings?.acms_logo_path);
  }
  function renderDashboard(){
    const summary=summarizePeriod();
    const growth=window.ACMS_V13?.investmentGrowth?.(summary)||{nominal:summary.valuation,percent:null};
    const renderer=window.ACMS_DASHBOARD;
    if(!renderer?.render){
      el("periodStatusBanner").innerHTML='<div class="notice warning">Modul Dashboard belum dimuat. Muat ulang halaman.</div>';
      return;
    }
    const debtContext=window.ACMS_V13?.reportContext?.(summary)||{};
    const result=renderer.render({
      userId:state.user?.id||"",
      summary,
      growth,
      debt:debtContext.debt||null,
      debtPosition:debtContext.debtPosition||null,
      recurringItems:recurringCompliance(),
      helpers:{escapeHtml,money,formatDate,iconImg,categoryName,transactionTypeLabel,transactionAmountHtml,badge}
    });
    window.ACMS_V13?.renderDashboardExtras?.({compact:result?.compact!==false});
  }
  function accountOptions(selected="",includeBlank=true){return(includeBlank?`<option value="">— Pilih —</option>`:"")+state.accounts.map(a=>`<option value="${a.id}" ${a.id===selected?"selected":""}>${escapeHtml(a.name)}${a.active===false?" (arsip)":""}</option>`).join("");}
  function categoryOptions(selected=""){return`<option value="">Tanpa kategori</option>`+state.categories.map(c=>`<option value="${c.id}" ${c.id===selected?"selected":""}>${escapeHtml(c.name)}${c.active===false?" (arsip)":""}</option>`).join("");}
  function iconOptions(selected="acms"){return ICONS.map(([key,label])=>`<option value="${key}" ${key===selected?"selected":""}>${escapeHtml(label)}</option>`).join("");}
  function updateNewAccountIconPreview(){
    const select=el("newAccountIcon"),image=el("newAccountIconPreview"),label=el("newAccountIconPreviewLabel"),key=select?.value||"generic";
    if(image){image.src=LOCAL_ICON_PATH(key);image.alt=iconLabel(key);image.dataset.fallback=LOCAL_ICON_PATH("generic");image.onerror=function(){if(this.dataset.fallback&&this.src!==this.dataset.fallback)this.src=this.dataset.fallback;this.onerror=null;};}
    if(label)label.textContent=iconLabel(key);
  }
  function renderTransactionOptions(){
    const from=el("fromAccount").value,to=el("toAccount").value,category=el("transactionCategory").value;
    el("fromAccount").innerHTML=accountOptions(from);el("toAccount").innerHTML=accountOptions(to);el("transactionCategory").innerHTML=categoryOptions(category);
    const prerequisite=el("transactionPrerequisiteNotice");
    prerequisite.classList.toggle("hidden",state.accounts.length>0);
    prerequisite.innerHTML=state.accounts.length?"":`Tambahkan treasury pertama sebelum mencatat transaksi. <button class="button" data-open-tab-v13="settings" type="button">Buka Pengaturan</button>`;
    updateTransactionFormVisibility();
  }
  function updateTransactionFormVisibility(){
    const type=el("transactionType").value,needsFrom=["expense","transfer","debt_payment","loan_given"].includes(type),needsTo=["income","transfer","debt_increase","receivable_payment","dividend_income"].includes(type);
    el("fromAccountGroup").classList.toggle("hidden",!needsFrom);el("toAccountGroup").classList.toggle("hidden",!needsTo);el("valuationDirectionGroup").classList.add("hidden");
    el("fromAccount").required=needsFrom;el("toAccount").required=needsTo;
    const save=el("saveTransactionButton"),empty=!state.accounts.length,insufficientTransfer=type==="transfer"&&state.accounts.filter(a=>a.active!==false).length<2;
    save.disabled=empty||insufficientTransfer;
    save.title=empty?"Tambahkan treasury melalui Pengaturan terlebih dahulu.":insufficientTransfer?"Transfer ke rekening lain memerlukan minimal dua treasury aktif.":"";
    window.ACMS_V13?.renderTransactionPreview?.();
    renderAdminFeeChoices();updateAdminFeePreview();
  }
  function adminFeePresets(){return state.settings?.admin_fee_presets||window.ACMSAdminFees.defaults;}
  function renderAdminFeeChoices(){
    const host=el("transactionAdminFeeChoices");if(!host)return;
    host.replaceChildren(...adminFeePresets().map(value=>{const button=document.createElement("button");button.type="button";button.className="button";button.dataset.adminFee=String(value);button.textContent=money(value);button.setAttribute("aria-pressed",String(Number(el("transactionAdminFee").value)===value));return button;}));
  }
  function updateAdminFeePreview(){
    const input=el("transactionAdminFee"),output=el("transactionAdminFeePreview");if(!input||!output)return;
    const type=el("transactionType").value;input.disabled=type==="valuation";
    try{
      const fee=window.ACMSAdminFees.amount(input.value),value=num(el("transactionAmount").value),incoming=["income","debt_increase","receivable_payment","dividend_income"].includes(type);
      output.textContent=incoming?`Pemasukan ${money(value)} · Biaya admin ${money(fee)} · Bersih ${money(value-fee)}`:type==="transfer"?`Asal berkurang ${money(value+fee)} · Tujuan bertambah ${money(value)}`:`Total keluar ${money(value+fee)} (termasuk admin ${money(fee)})`;
      input.setCustomValidity("");
    }catch(error){input.setCustomValidity(error.message);output.textContent=error.message;}
    all("[data-admin-fee]").forEach(button=>button.setAttribute("aria-pressed",String(Number(input.value)===Number(button.dataset.adminFee))));
  }
  function transactionWithAdminFee(row){return {...row,admin_fee:num(window.ACMSAdminFees.related(row,state.transactions)?.amount)};}
  async function persistTransactionWithAdminFee(payload,before=null){
    const rows=await window.ACMSAdminFees.buildRows(payload,before,state.transactions);
    let saved;
    if(rows.length>1)saved=await state.api.upsert("acms_transactions",rows,"id");
    else if(before)saved=[await state.api.update("acms_transactions",payload.id,rows[0])];
    else saved=await state.api.insert("acms_transactions",rows);
    if(!Array.isArray(saved)||saved.length!==rows.length||rows.some(row=>!saved.some(item=>item?.id===row.id)))throw new Error("Penyimpanan transaksi belum dapat dipastikan. Muat ulang sebelum mencoba kembali.");
    const ids=new Set(saved.map(row=>row.id));state.transactions=state.transactions.filter(row=>!ids.has(row.id)).concat(saved);
    return saved.find(row=>row.id===payload.id);
  }
  async function removeTransactionWithAdminFee(row){
    if(row.admin_parent_id)throw new Error("Hapus biaya admin melalui transaksi utamanya.");
    const fee=window.ACMSAdminFees.related(row,state.transactions);
    if(row.admin_fee_id&&!fee)throw new Error("Data biaya admin belum lengkap. Muat ulang sebelum menghapus transaksi.");
    const ids=fee?[row.id,fee.id]:[row.id];
    if(fee)await state.api.restRequest("acms_transactions",{method:"DELETE",query:{id:`in.(${ids.join(",")})`},headers:{Prefer:"return=minimal"}});
    else await state.api.delete("acms_transactions",row.id);
    state.transactions=state.transactions.filter(item=>!ids.includes(item.id));
  }
  async function saveAdminFeeSettings(event){
    event.preventDefault();const button=event.submitter;setButtonBusy(button,true,"Menyimpan…");
    try{
      const values=window.ACMSAdminFees.presets([0,1,2].map(index=>el(`adminFeePreset${index}`).value));
      const rows=await state.api.upsert("acms_settings",[{user_id:state.user.id,report_note:state.settings.report_note||"",admin_fee_presets:values}],"user_id");
      if(!rows?.[0])throw new Error("Pengaturan belum tersimpan.");state.settings={...state.settings,...rows[0]};renderAdminFeeChoices();toast("Pilihan biaya admin berhasil disimpan.");
    }catch(error){toast(safeErrorText("settings.adminFee",error,"Gagal menyimpan biaya admin."),"error",7000);}finally{setButtonBusy(button,false);}
  }
  function clearTransactionForm({preserveDate=false}={}){const period=selectedPeriod(),date=preserveDate?el("transactionDate").value:(loadTransactionDateOverride(period?.start)||currentNetworkDateISO());el("transactionForm").reset();el("transactionId").value="";el("transactionDate").value=date;el("transactionFormTitle").textContent="Catat transaksi";el("saveTransactionButton").textContent="Simpan transaksi";el("cancelEditButton").classList.add("hidden");state.editingTransactionId=null;renderTransactionOptions();}
  function renderTransactionTable(){
    const search=el("transactionSearch").value.trim().toLowerCase(),filter=el("transactionTypeFilter").value;
    const txs=transactionsForPeriod().filter(tx=>{if(filter&&tx.transaction_type!==filter)return false;if(!search)return true;return[tx.transaction_date,transactionTypeLabel(tx.transaction_type),accountName(tx.from_account_id),accountName(tx.to_account_id),categoryName(tx.category_id),tx.purpose,window.ACMS_V13?.classificationText?.(tx),tx.evaluation,tx.reconciliation_plan,tx.notes].join(" ").toLowerCase().includes(search);});
    el("transactionCount").textContent=`${txs.length} transaksi`;
    if(!txs.length){el("transactionTable").innerHTML=`<div class="empty-state">Belum ada transaksi yang sesuai.</div>`;return;}
    const visible=txs.slice(0,state.transactionVisibleCount);
    el("transactionTable").innerHTML=`<table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Jumlah</th><th>Asal</th><th>Tujuan</th><th>Kategori</th><th>Kepentingan</th><th>Klasifikasi</th><th>Aksi</th></tr></thead><tbody>${visible.map(tx=>`<tr><td>${formatDate(tx.transaction_date)}</td><td>${escapeHtml(transactionTypeLabel(tx.transaction_type))}</td><td>${transactionAmountHtml(tx)}</td><td>${escapeHtml(accountName(tx.from_account_id))}</td><td>${escapeHtml(accountName(tx.to_account_id))}</td><td>${escapeHtml(categoryName(tx.category_id))}</td><td>${escapeHtml(tx.purpose||"—")}</td><td>${window.ACMS_V13?.classificationHtml?.(tx)||`<span class="muted">—</span>`}</td><td><div class="row-actions"><button class="button" type="button" data-action="edit-transaction" data-id="${tx.id}">Edit</button><button class="button danger" type="button" data-action="delete-transaction" data-id="${tx.id}">Hapus</button></div></td></tr>`).join("")}</tbody></table>${visible.length<txs.length?`<div class="table-load-more"><button class="button" data-action="load-more-transactions" type="button">Tampilkan 50 lagi (${txs.length-visible.length} tersisa)</button></div>`:""}`;
  }
  function editTransaction(id){
    const tx=state.transactions.find(x=>x.id===id);if(!tx)return;
    if(tx.admin_parent_id){editTransaction(tx.admin_parent_id);return;}
    el("transactionAdminFee").value=transactionWithAdminFee(tx).admin_fee;
    if(tx.transaction_type==="valuation"){window.ACMS_V13?.openInvestmentModal?.(tx);return;}
    setTab("transactions");state.editingTransactionId=id;el("transactionId").value=id;el("transactionDate").value=tx.transaction_date;el("transactionType").value=tx.transaction_type;renderTransactionOptions();el("transactionAmount").value=num(tx.amount);el("fromAccount").value=tx.from_account_id||"";el("toAccount").value=tx.to_account_id||"";el("transactionCategory").value=tx.category_id||"";el("transactionCompliance").value="Patuh";el("valuationDirection").value="1";el("transactionPurpose").value=tx.purpose||"";el("transactionEvaluation").value=tx.evaluation||"";el("transactionReconciliation").value=tx.reconciliation_plan||"";el("transactionNotes").value=tx.notes||"";el("transactionFormTitle").textContent="Edit transaksi";el("saveTransactionButton").textContent="Simpan perubahan";el("cancelEditButton").classList.remove("hidden");updateAdminFeePreview();window.scrollTo({top:0,behavior:"smooth"});
  }
  async function deleteTransaction(id){const tx=state.transactions.find(x=>x.id===id);if(!tx)return;if(tx.admin_parent_id){await deleteTransaction(tx.admin_parent_id);return;}if(!confirm(`Hapus transaksi ${money(tx.amount)} pada ${formatDate(tx.transaction_date)} beserta biaya adminnya?`))return;showLoading("Menghapus transaksi…");try{await removeTransactionWithAdminFee(tx);state.transactionCache.clear();invalidateReportDeletionStatus();if(state.editingTransactionId===id)clearTransactionForm();await window.ACMS_V13?.refreshForCurrentPeriod?.();renderAll();toast("Transaksi berhasil dihapus.");}catch(error){toast(safeErrorText("transaction.delete",error,"Gagal menghapus transaksi."),"error",6000);}finally{hideLoading();}}

  function renderMonthlyBalances(){
    const s=summarizePeriod();el("balancePeriodDescription").textContent=`Periode ${formatDate(s.period.start)} sampai ${formatDate(s.period.end)} • Periode berikutnya mulai ${formatDate(s.period.nextStart)}`;el("balancePeriodStatus").innerHTML=badge(s.finalized?"finalized":"draft");
    el("monthlyBalanceTable").innerHTML=s.metrics.length?`<table><thead><tr><th>Treasury/instrumen</th><th>Saldo awal</th><th>Transfer masuk</th><th>Transfer keluar</th><th>Masuk antarrekening</th><th>Keluar antarrekening</th><th>Perubahan investasi</th><th>Saldo terhitung</th><th>Saldo aktual</th><th>Tanggal saldo aktual</th><th>Selisih</th></tr></thead><tbody>${s.metrics.map(({account,opening,externalIn,externalOut,transferIn,transferOut,valuation,theoretical,actual,actualDate,difference,row})=>`<tr data-balance-row="${account.id}"><td><div class="balance-account-cell">${iconImg(account, account.name, "balance-logo")}<div><strong>${escapeHtml(account.name)}</strong><br><span class="muted">${row?sourceLabel(row.source):"Belum disimpan"}</span></div></div></td><td><input aria-label="Saldo awal ${escapeHtml(account.name)}" data-field="opening" type="number" step="1" value="${opening}" ${s.finalized?"disabled":""}/></td><td>${money(externalIn)}</td><td>${money(externalOut)}</td><td>${money(transferIn)}</td><td>${money(transferOut)}</td><td>${money(valuation)}</td><td><strong>${money(theoretical)}</strong></td><td><input aria-label="Saldo aktual ${escapeHtml(account.name)}" data-field="actual" type="number" step="1" value="${actual===null?"":actual}" placeholder="Opsional" ${s.finalized?"disabled":""}/></td><td><input aria-label="Tanggal saldo aktual ${escapeHtml(account.name)}" data-field="actual-date" type="date" value="${actualDate||""}" min="${s.period.start}" max="${s.period.end}" ${s.finalized?"disabled":""}/></td><td class="${difference===null?"":Math.abs(difference)<.01?"difference-zero":"difference-nonzero"}">${difference===null?"—":money(difference)}</td></tr>`).join("")}</tbody></table>`:`<div class="empty-state">Tambahkan treasury di Pengaturan sebelum membuat Laporan Bulanan.</div>`;
    const noAccounts=!s.metrics.length;
    el("saveOpeningBalancesButton").disabled=s.finalized||noAccounts;el("saveActualBalancesButton").disabled=s.finalized||noAccounts;el("finalizePeriodButton").disabled=s.finalized||noAccounts;
    window.ACMS_V13?.renderReopenButton?.(s);
  }
  function balanceFormRows(){return all("[data-balance-row]").map(row=>({account_id:row.dataset.balanceRow,opening_balance:num(row.querySelector('[data-field="opening"]').value),actual_closing_balance:row.querySelector('[data-field="actual"]').value.trim()===""?null:num(row.querySelector('[data-field="actual"]').value),actual_balance_date:row.querySelector('[data-field="actual-date"]')?.value||null}));}
  async function saveOpeningBalances(){const button=el("saveOpeningBalancesButton"),period=selectedPeriod(),rows=balanceFormRows().map(x=>({user_id:state.user.id,account_id:x.account_id,period_start:period.start,opening_balance:x.opening_balance,status:"draft",source:"manual",source_period_start:null,source_period_deleted:false}));setButtonBusy(button,true,"Menyimpan…");try{await state.api.upsert("acms_period_balances",rows,"user_id,account_id,period_start");await loadAllData({keepPeriod:true});toast("Saldo awal periode berhasil disimpan sebagai koreksi manual.");}catch(error){toast(safeErrorText("balance.opening.save",error,"Gagal menyimpan saldo awal."),"error",7000);}finally{setButtonBusy(button,false);}}
  async function saveActualBalances(){const button=el("saveActualBalancesButton"),period=selectedPeriod(),inputs=balanceFormRows();for(const item of inputs){if(item.actual_closing_balance!==null&&!item.actual_balance_date){toast("Tanggal saldo aktual wajib diisi untuk setiap saldo aktual.","warning",6500);return;}if(item.actual_balance_date&&(compareISO(item.actual_balance_date,period.start)<0||compareISO(item.actual_balance_date,period.end)>0)){toast("Tanggal saldo aktual harus berada di dalam periode aktif.","warning",6500);return;}}const rows=inputs.map(x=>{const existing=periodBalanceRow(x.account_id,period.start);const openingChanged=!existing||Math.abs(num(existing.opening_balance)-x.opening_balance)>.01;return{user_id:state.user.id,account_id:x.account_id,period_start:period.start,opening_balance:x.opening_balance,actual_closing_balance:x.actual_closing_balance,actual_balance_date:x.actual_closing_balance===null?null:x.actual_balance_date,status:"draft",source:openingChanged?"manual":(existing?.source||"manual"),source_period_start:openingChanged?null:(existing?.source_period_start||null),source_period_deleted:openingChanged?false:Boolean(existing?.source_period_deleted)};});setButtonBusy(button,true,"Menyimpan…");try{await state.api.upsert("acms_period_balances",rows,"user_id,account_id,period_start");await loadAllData({keepPeriod:true});toast("Saldo aktual, tanggal efektif, dan rekonsiliasi berhasil disimpan.");}catch(error){toast(safeErrorText("balance.actual.save",error,"Gagal menyimpan saldo aktual."),"error",7000);}finally{setButtonBusy(button,false);}}
  async function finalizePeriod(){const button=el("finalizePeriodButton"),s=summarizePeriod();if(!s.metrics.length){toast("Tambahkan treasury sebelum menutup periode.","warning");return;}if(!window.ACMS_V13?.isAvailable?.()){toast(window.ACMS_V13?.migrationMessage?.()||"Jalankan migrasi v1.3 sebelum menutup periode.","warning",7500);return;}const formRows=balanceFormRows();const invalidActual=formRows.find(item=>item.actual_closing_balance!==null&&item.actual_balance_date!==s.period.end);if(invalidActual){toast(`Saldo aktual untuk penutupan harus bertanggal ${formatDate(s.period.end)}.`,"warning",7000);return;}if(!confirm(`Tutup periode ${formatDate(s.period.start)}–${formatDate(s.period.end)} dan bawa saldo akhir ke ${formatDate(s.period.nextStart)}?`))return;const inputs=new Map(formRows.map(x=>[x.account_id,x]));const balances=s.metrics.map(m=>{const opening=inputs.get(m.account.id)?.opening_balance??m.opening;const theoretical=opening+m.externalIn-m.externalOut+m.transferIn-m.transferOut+m.valuation;return{account_id:m.account.id,opening_balance:opening,theoretical_closing_balance:theoretical,actual_closing_balance:inputs.get(m.account.id)?.actual_closing_balance};});setButtonBusy(button,true,"Menutup periode…");showLoading("Menutup periode dan membawa saldo…");try{await window.ACMS_V13.finalizePeriod(s.period,balances);state.currentPeriodStart=s.period.nextStart;await loadAllData({keepPeriod:true});setTab("balances");toast("Periode berhasil ditutup. Saldo akhir telah menjadi saldo awal periode berikutnya.","success",6000);}catch(error){toast(safeErrorText("period.finalize",error,"Gagal menutup periode."),"error",8000);}finally{hideLoading();setButtonBusy(button,false);}}

  function renderReport(){
    const s=summarizePeriod(),context=window.ACMS_V13?.reportContext?.(s)||{growth:{nominal:s.valuation,percent:null},debt:null,evaluation:{coreLabel:"Ideal",nonIdeal:[],unclassified:[],total:0}};el("reportPeriodLabel").textContent=`Periode ${formatDate(s.period.start)} sampai ${formatDate(s.period.end)}`;
    const accountRows=s.metrics.map(({account,opening,externalIn,externalOut,transferIn,transferOut,valuation,theoretical,actual,actualDate,difference})=>`<tr><td><div class="balance-account-cell">${iconImg(account, account.name, "balance-logo")}<strong>${escapeHtml(account.name)}</strong></div></td><td>${money(opening)}</td><td>${money(externalIn)}</td><td>${money(externalOut)}</td><td>${money(transferIn)}</td><td>${money(transferOut)}</td><td>${money(valuation)}</td><td>${money(theoretical)}</td><td>${actual===null?"Belum diisi":`${money(actual)}${actualDate?`<br><small>per ${formatDate(actualDate)}</small>`:""}`}</td><td>${difference===null?"—":money(difference)}</td></tr>`).join("");
    const categoryMap=new Map();for(const tx of s.transactions){const key=tx.category_id||"uncategorized";if(!categoryMap.has(key))categoryMap.set(key,{incoming:0,outgoing:0});const item=categoryMap.get(key);if(["income","debt_increase","receivable_payment","dividend_income"].includes(tx.transaction_type))item.incoming+=num(tx.amount);if(["expense","debt_payment","loan_given"].includes(tx.transaction_type))item.outgoing+=num(tx.amount);}const categoryRows=[...categoryMap.entries()].map(([id,x])=>`<tr><td>${escapeHtml(id==="uncategorized"?"Tanpa kategori":categoryName(id))}</td><td>${money(x.incoming)}</td><td>${money(x.outgoing)}</td><td>${money(x.incoming-x.outgoing)}</td></tr>`).join("")||`<tr><td colspan="4">Belum ada arus kas eksternal.</td></tr>`;
    const complianceRows=recurringCompliance().map(x=>`<tr><td>${escapeHtml(x.name)}</td><td>${formatDate(x.dueDate)}</td><td>${money(x.amount)}</td><td>${money(x.realized)}</td><td>${badge(x.status)}</td></tr>`).join("")||`<tr><td colspan="5">Belum ada transfer rutin.</td></tr>`;
    const evaluation=context.evaluation,problems=[...evaluation.nonIdeal,...evaluation.unclassified],hasNegative=s.metrics.some(x=>x.theoretical<0),hasDiff=s.metrics.some(x=>x.difference!==null&&Math.abs(x.difference)>.01);const status=!s.metrics.length?"Belum dipersonalisasi":!s.openingComplete?"Saldo awal belum lengkap":hasNegative?"Defisit":hasDiff||evaluation.nonIdeal.length?"Perlu dicek":s.actualComplete?"Terekonsiliasi":"Berjalan";const statusKind=status==="Terekonsiliasi"||status==="Berjalan"?"good":status==="Defisit"?"bad":"warn";
    const growthHasPercent=Number.isFinite(context.growth.percent);
    const growthPercent=growthHasPercent?`${context.growth.percent>=0?"+":""}${context.growth.percent.toFixed(2)}%`:"";
    const growthDisplay=`${money(context.growth.nominal)}${growthHasPercent?` (${growthPercent})`:""}`;
    const growthNote=`Perubahan nilai periode ini, tidak termasuk transfer.${growthHasPercent?"":" Persentase agregat tidak tersedia karena basis gabungan tidak cukup aman."}`;
    const debtPosition=context.debtPosition||{
      openingDebt:num(context.debt?.outstanding_amount),
      openingReceivable:num(context.debt?.receivable_amount),
      debtIncrease:0,
      debtPayment:0,
      loanGiven:0,
      receivablePayment:0,
      closingDebt:num(context.debt?.outstanding_amount),
      closingReceivable:num(context.debt?.receivable_amount)
    };
    const debtAmount=num(debtPosition.closingDebt);
    const receivableAmount=num(debtPosition.closingReceivable);
    const liquidFunds=s.metrics.filter(({account})=>account.kind!=="investment").reduce((total,item)=>total+num(item.actual!==null?item.actual:item.theoretical),0);
    const liquidAfterDebt=liquidFunds-debtAmount;
    const netDebtReceivable=receivableAmount-debtAmount;
    const planningNotice=evaluation.nonIdeal.length?`<div class="notice warning">Terdapat ${evaluation.nonIdeal.length} transaksi berstatus selain ${escapeHtml(evaluation.coreLabel)} dengan total ${money(evaluation.total)}.</div>`:`<div class="notice">Tidak ada transaksi berstatus selain ${escapeHtml(evaluation.coreLabel)}.</div>`;
    const unclassifiedNotice=evaluation.unclassified.length?`<div class="notice warning">${evaluation.unclassified.length} transaksi lama atau tanpa pemetaan belum diklasifikasikan; data lama tidak diubah otomatis.</div>`:"";
    const evaluationRows=(problems.length?problems:s.transactions.filter(tx=>tx.transaction_type==="expense").slice(0,10)).map(tx=>`<tr><td>${formatDate(tx.transaction_date)}</td><td>${escapeHtml(tx.purpose||transactionTypeLabel(tx.transaction_type))}</td><td>${money(tx.amount)}</td><td>${window.ACMS_V13?.classificationHtml?.(tx)||"—"}</td><td>${escapeHtml(tx.evaluation||"—")}</td><td>${escapeHtml(tx.reconciliation_plan||"—")}</td></tr>`).join("")||`<tr><td colspan="6">Belum ada Transfer keluar.</td></tr>`;
    el("reportContent").innerHTML=`${state.settings.report_note?`<div class="notice">${escapeHtml(state.settings.report_note)}</div>`:""}<section class="report-section"><h2>1. Ringkasan Eksekutif</h2><div class="summary-grid">${[["Saldo awal",money(s.opening)],["Transfer masuk",money(s.inflow)],["Transfer keluar",money(s.outflow)],["Total transaksi kotor",money(s.grossFlow)],["Arus kas bersih",money(s.net)],["Saldo terhitung",money(s.theoreticalClosing)],["Saldo aktual",s.actualComplete?money(s.actualClosing):"Belum lengkap"],["Aset investasi",money(s.investment)],["Pertumbuhan investasi",growthDisplay],["Saldo awal utang",money(debtPosition.openingDebt)],["Penerimaan utang",money(debtPosition.debtIncrease)],["Pembayaran utang",money(debtPosition.debtPayment)],["Saldo utang",money(debtAmount)],["Saldo awal piutang",money(debtPosition.openingReceivable)],["Pemberian pinjaman",money(debtPosition.loanGiven)],["Penerimaan pembayaran piutang",money(debtPosition.receivablePayment)],["Saldo piutang",money(receivableAmount)],["Posisi likuid setelah kewajiban",money(liquidAfterDebt)],["Posisi neto utang-piutang",money(netDebtReceivable)],["Status umum",`<span class="status-badge ${statusKind}">${status}</span>`]].map(([l,v])=>`<article aria-label="${escapeHtml(l)} ${escapeHtml(String(v).replace(/<[^>]*>/g,""))}" class="summary-card"><div class="summary-label">${l}</div><div class="summary-value">${v}</div></article>`).join("")}</div><p class="report-growth-note">${escapeHtml(growthNote)}</p>${context.debt?.note?`<p class="report-debt-note"><strong>Catatan utang:</strong> ${escapeHtml(context.debt.note)}</p>`:""}${context.debt?.receivable_note?`<p class="report-debt-note"><strong>Catatan piutang:</strong> ${escapeHtml(context.debt.receivable_note)}</p>`:""}</section><section class="report-section"><h2>2. Rekapitulasi Treasury dan Instrumen</h2><div class="report-table report-table-instruments"><table><thead><tr><th>Instrumen</th><th>Saldo awal</th><th>Transfer masuk</th><th>Transfer keluar</th><th>Masuk antarrekening</th><th>Keluar antarrekening</th><th>Perubahan investasi</th><th>Saldo terhitung</th><th>Saldo aktual</th><th>Selisih</th></tr></thead><tbody>${accountRows||`<tr><td colspan="10">Belum ada treasury/instrumen.</td></tr>`}</tbody></table></div></section><section class="report-section"><h2>3. Rekapitulasi Kategori</h2><div class="report-table"><table><thead><tr><th>Kategori</th><th>Transfer masuk</th><th>Transfer keluar</th><th>Arus bersih</th></tr></thead><tbody>${categoryRows}</tbody></table></div></section><section class="report-section"><h2>4. Disiplin Transfer Rutin</h2><div class="report-table"><table><thead><tr><th>Rencana</th><th>Tanggal</th><th>Target</th><th>Realisasi</th><th>Status</th></tr></thead><tbody>${complianceRows}</tbody></table></div></section><section class="report-section"><h2>5. Evaluasi dan Rekonsiliasi</h2>${planningNotice}${unclassifiedNotice}<div class="report-table"><table><thead><tr><th>Tanggal</th><th>Kepentingan</th><th>Jumlah</th><th>Klasifikasi</th><th>Evaluasi</th><th>Rencana rekonsiliasi</th></tr></thead><tbody>${evaluationRows}</tbody></table></div></section>`;
    renderReportDeleteControl(s.period);
  }

  async function uploadAcmsLogo(file){
    validateLogoFile(file);
    const oldPath=state.settings?.acms_logo_path||null;
    const path=`${state.user.id}/settings/acms-logo-${Date.now()}-${safeFilename(file.name)}`;
    await state.api.uploadLogo(path,file);
    await cachePrivateAsset("acms-logos",path);
    const updated=await (state.api.updateBy?state.api.updateBy("acms_settings","user_id",state.user.id,{acms_logo_path:path}):state.api.upsert("acms_settings",[{user_id:state.user.id,acms_logo_path:path}],"user_id").then(rows=>rows[0]));
    if(oldPath && oldPath!==path){forgetAssetUrl("acms-logos",oldPath);try{await state.api.removeLogos([oldPath]);}catch(error){reportError("storage.acmsLogo.cleanup",error);}}
    state.settings = {...state.settings, ...(updated||{}), acms_logo_path:path};
    return state.settings;
  }
  async function removeAcmsLogo(){
    const oldPath=state.settings?.acms_logo_path||null;
    if(!oldPath) return false;
    forgetAssetUrl("acms-logos",oldPath);
    try{await state.api.removeLogos([oldPath]);}catch(error){reportError("storage.acmsLogo.remove",error);}
    const updated=await (state.api.updateBy?state.api.updateBy("acms_settings","user_id",state.user.id,{acms_logo_path:null}):state.api.upsert("acms_settings",[{user_id:state.user.id,acms_logo_path:null}],"user_id").then(rows=>rows[0]));
    state.settings = {...state.settings, ...(updated||{}), acms_logo_path:null};
    return true;
  }
  async function uploadLogoForAccount(account,file){
    validateLogoFile(file);
    const oldPath=account.custom_logo_path||null;
    const path=`${state.user.id}/${account.id}/${Date.now()}-${safeFilename(file.name)}`;
    await state.api.uploadLogo(path,file);
    await cachePrivateAsset("acms-logos",path);
    const updated=await state.api.update("acms_accounts",account.id,{custom_logo_path:path});
    if(oldPath && oldPath!==path){forgetAssetUrl("acms-logos",oldPath);try{await state.api.removeLogos([oldPath]);}catch(error){reportError("storage.accountLogo.cleanup",error);}}
    state.accounts=state.accounts.map(item=>item.id===account.id?updated:item);
    return updated;
  }
  async function accountHasReferences(id){
    if(state.periodBalances.some(row=>row.account_id===id)||state.recurring.some(row=>row.from_account_id===id||row.to_account_id===id))return true;
    const rows=await state.api.selectAll("acms_transactions",{select:"*",order:"created_at.desc"});
    return rows.some(row=>row.from_account_id===id||row.to_account_id===id);
  }
  async function deleteAccountPermanently(account){
    if(await accountHasReferences(account.id)) throw new Error("Treasury ini sudah memiliki transaksi, saldo bulanan, atau transfer rutin. Arsipkan treasury agar riwayat laporan tetap utuh.");
    if(!confirm(`Hapus permanen treasury/instrumen “${account.name}”? Tindakan ini tidak dapat dibatalkan.`)) return false;
    if(account.custom_logo_path){forgetAssetUrl("acms-logos",account.custom_logo_path);try{await state.api.removeLogos([account.custom_logo_path]);}catch(error){reportError("storage.accountLogo.remove",error);}}
    await state.api.delete("acms_accounts",account.id);
    state.accounts=state.accounts.filter(item=>item.id!==account.id);
    return true;
  }
  function revealAccountEditor(accountId,{scroll=false}={}){
    const targetId=String(accountId||"").trim();
    if(!targetId)return false;
    const row=all("#accountSettingsList .treasury-settings-card").find((item)=>String(item.dataset.accountRow||"")===targetId);
    const editor=row?.querySelector(".treasury-settings-editor");
    const button=row?.querySelector('[data-action="toggle-account-editor"]');
    if(!row||!editor||!button)return false;
    all("#accountSettingsList .treasury-settings-card").forEach((other)=>{
      const otherEditor=other.querySelector(".treasury-settings-editor");
      const otherButton=other.querySelector('[data-action="toggle-account-editor"]');
      const selected=other===row;
      other.classList.toggle("editor-open",selected);
      otherEditor?.classList.toggle("hidden",!selected);
      if(otherButton){otherButton.setAttribute("aria-expanded",selected?"true":"false");otherButton.textContent=selected?"Tutup":"Kelola";}
    });
    if(scroll)requestAnimationFrame(()=>row.scrollIntoView?.({behavior:"smooth",block:"center"}));
    return true;
  }
  let dashboardTreasuryActionId="";
  function closeTreasuryQuickActions(){
    dashboardTreasuryActionId="";
    el("treasuryQuickActionsModal")?.classList.add("hidden");
    document.body.classList.remove("modal-open");
  }
  function openTreasuryQuickActions(accountId){
    const targetId=String(accountId||"").trim();
    const account=state.accounts.find((item)=>String(item.id)===targetId);
    if(!account)return;
    dashboardTreasuryActionId=targetId;
    const title=el("treasuryQuickActionsTitle");
    if(title)title.textContent=account.name||"Treasury";
    el("treasuryQuickActionsModal")?.classList.remove("hidden");
    document.body.classList.add("modal-open");
    requestAnimationFrame(()=>el("treasuryQuickEditBalanceButton")?.focus?.());
  }
  function openDashboardTreasurySettings(accountId,{planning=false}={}){
    const targetId=String(accountId||"").trim();
    if(!targetId)return;
    closeTreasuryQuickActions();
    setTab("settings");
    const focusTarget=async()=>{
      await window.ACMS_FINANCE_PLANNING?.refresh?.();
      const row=el("accountSettingsList")?.querySelector?.(`[data-account-row="${CSS.escape(targetId)}"]`);
      if(!row)return;
      revealAccountEditor(targetId,{scroll:!planning});
      if(planning){
        const panel=row.querySelector(`[data-finplan-panel="${CSS.escape(targetId)}"]`);
        panel?.scrollIntoView?.({behavior:"smooth",block:"center",inline:"nearest"});
        panel?.querySelector?.("[data-finplan-mode]")?.focus?.();
      }
    };
    requestAnimationFrame(()=>{void focusTarget();});
  }
  function openDashboardTreasuryBalanceEditor(accountId){
    const targetId=String(accountId||"").trim();
    if(!targetId)return;
    closeTreasuryQuickActions();
    setTab("balances");
    requestAnimationFrame(()=>{
      const row=el("monthlyBalanceTable")?.querySelector?.(`[data-balance-row="${CSS.escape(targetId)}"]`);
      if(!row)return;
      row.scrollIntoView?.({behavior:"smooth",block:"center",inline:"nearest"});
      const actual=row.querySelector('[data-field="actual"]')||row.querySelector('[data-field="opening"]');
      actual?.focus?.();
      actual?.select?.();
    });
  }
  async function archiveDashboardTreasury(accountId){
    const targetId=String(accountId||"").trim();
    const account=state.accounts.find((item)=>String(item.id)===targetId);
    if(!account)return false;
    if(account.active===false){toast("Treasury ini sudah diarsipkan.","info",3500);closeTreasuryQuickActions();return true;}
    if(!confirm(`Arsipkan treasury/instrumen “${account.name}”? Riwayat transaksi dan laporan tetap dipertahankan.`))return false;
    const updated=await state.api.update("acms_accounts",targetId,{active:false});
    state.accounts=state.accounts.map((item)=>String(item.id)===targetId?updated:item);
    closeTreasuryQuickActions();
    renderAll();
    toast("Treasury/instrumen berhasil diarsipkan.");
    return true;
  }
  async function deleteDashboardTreasury(accountId){
    const targetId=String(accountId||"").trim();
    const account=state.accounts.find((item)=>String(item.id)===targetId);
    if(!account)return false;
    const removed=await deleteAccountPermanently(account);
    if(!removed)return false;
    closeTreasuryQuickActions();
    renderAll();
    toast("Treasury/instrumen berhasil dihapus.");
    return true;
  }

  function renderSettings(){
    adminFeePresets().forEach((value,index)=>{const input=el(`adminFeePreset${index}`);if(input)input.value=value;});
    const activePeriod=selectedPeriod();el("baseDate").value=state.settings.base_date; if(el("customPeriodStart")) el("customPeriodStart").value=activePeriod.start||""; if(el("customPeriodEnd")) el("customPeriodEnd").value=activePeriod.end||""; el("reportNote").value=state.settings.report_note||"";el("newRecurringFrom").innerHTML=accountOptions("",false);el("newRecurringTo").innerHTML=accountOptions("",false);el("newAccountIcon").innerHTML=iconOptions("generic");el("newAccountIcon").value="generic";updateNewAccountIconPreview();renderBranding();
    el("accountSettingsList").innerHTML=state.accounts.length?state.accounts.map(a=>`<article class="treasury-settings-card" data-account-row="${a.id}">
      <div class="treasury-settings-summary">
        <div class="treasury-summary-identity">${iconImg(a, a.name, "settings-icon").replace("class=\"settings-icon", "data-role=\"account-logo-preview\" class=\"settings-icon")}<div><strong>${escapeHtml(a.name)}</strong><span>${a.kind==="investment"?"Investasi":"Dana likuid"} • ${a.active===false?"Diarsipkan":"Aktif"}</span></div></div>
        <div class="treasury-summary-logo-source" data-role="account-logo-source">${a.custom_logo_path?"Logo unggahan aktif":`Logo bawaan: ${escapeHtml(iconLabel(a.icon_key))}`}</div>
        <button aria-expanded="false" class="button" data-action="toggle-account-editor" data-id="${a.id}" type="button">Kelola</button>
      </div>
      <div class="treasury-settings-editor hidden">
        <div class="field-stack compact"><span class="field-stack-label">Nama treasury</span><input data-field="name" value="${escapeHtml(a.name)}" maxlength="120" aria-label="Nama treasury"/></div>
        <div class="field-stack compact"><span class="field-stack-label">Jenis</span><select aria-label="Jenis treasury ${escapeHtml(a.name)}" data-field="kind"><option value="cash" ${a.kind==="cash"?"selected":""}>Dana likuid</option><option value="investment" ${a.kind==="investment"?"selected":""}>Investasi</option></select></div>
        <div class="field-stack compact"><span class="field-stack-label">Logo bawaan</span><select aria-label="Logo bawaan treasury ${escapeHtml(a.name)}" data-field="icon_key" data-original-icon="${escapeHtml(a.icon_key||"generic")}">${iconOptions(a.icon_key)}</select></div>
        <label class="file-input-label"><span>Pilih logo sendiri</span><input aria-label="Unggah logo treasury ${escapeHtml(a.name)}" data-field="logo_file" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"/></label>
        <div class="settings-actions account-actions">
          <button class="button primary" data-action="save-account" data-id="${a.id}" type="button">Simpan</button>
          <button class="button" data-action="upload-account-logo" data-id="${a.id}" type="button">Unggah logo</button>
          ${a.custom_logo_path?`<button class="button" data-action="remove-account-logo" data-id="${a.id}" type="button">Hapus logo</button>`:""}
          <button class="button" data-action="toggle-account" data-id="${a.id}" type="button">${a.active===false?"Aktifkan":"Arsipkan"}</button>
          <button class="button danger" data-action="delete-account" data-id="${a.id}" type="button">Hapus treasury</button>
        </div>
      </div>
    </article>`).join(""):`<div class="settings-empty">Belum ada treasury. Tambahkan treasury pertama di formulir di atas.</div>`;
    el("categorySettingsList").innerHTML=state.categories.length?state.categories.map(c=>`<div class="settings-row category-row" data-category-row="${c.id}"><input aria-label="Nama kategori ${escapeHtml(c.name)}" data-field="name" value="${escapeHtml(c.name)}" maxlength="120"/><select aria-label="Jenis transaksi kategori ${escapeHtml(c.name)}" data-field="group_kind">${[["income","Transfer masuk"],["expense","Transfer keluar"],["transfer","Antarrekening/investasi"],["debt","Utang"],["other","Lain-lain"]].map(([v,l])=>`<option value="${v}" ${c.group_kind===v?"selected":""}>${l}</option>`).join("")}</select>${window.ACMS_V13?.categoryControlsHtml?.(c.id)||`<span></span><span></span>`}<div class="settings-actions"><button class="button primary" data-action="save-category" data-id="${c.id}" type="button">Simpan</button><button class="button" data-action="toggle-category" data-id="${c.id}" type="button">${c.active===false?"Aktifkan":"Arsipkan"}</button><button class="button danger" data-action="delete-category" data-id="${c.id}" type="button">Hapus</button></div></div>`).join(""):`<div class="settings-empty">Belum ada kategori. Tambahkan kategori sesuai kebutuhan Anda.</div>`;
    el("recurringSettingsList").innerHTML=state.recurring.length?state.recurring.map(r=>`<div class="settings-row recurring-row recurring-row-enhanced" data-recurring-row="${r.id}"><div class="field-stack compact"><span class="field-stack-label">Nama kewajiban</span><input aria-label="Nama transfer rutin ${escapeHtml(r.name)}" data-field="name" value="${escapeHtml(r.name)}" maxlength="160"/></div><div class="field-stack compact"><span class="field-stack-label">Treasury asal</span><select aria-label="Treasury asal transfer rutin ${escapeHtml(r.name)}" data-field="from_account_id">${accountOptions(r.from_account_id,false)}</select></div><div class="field-stack compact"><span class="field-stack-label">Treasury tujuan</span><select aria-label="Treasury tujuan transfer rutin ${escapeHtml(r.name)}" data-field="to_account_id">${accountOptions(r.to_account_id,false)}</select></div><div class="field-stack compact"><span class="field-stack-label">Nominal</span><input aria-label="Nominal transfer rutin ${escapeHtml(r.name)}" data-field="amount" type="number" min="1" step="1" value="${num(r.amount)}"/></div><div class="field-stack compact"><span class="field-stack-label">Tanggal rutin</span><input aria-label="Tanggal transfer rutin ${escapeHtml(r.name)}" data-field="due_day" type="number" min="1" max="31" title="Pilih tanggal 1–31. Jika tidak tersedia, digunakan hari terakhir bulan." value="${num(r.due_day)}"/></div><div class="settings-actions recurring-actions"><button class="button primary" data-action="save-recurring" data-id="${r.id}" type="button">Simpan</button><button class="button danger" data-action="delete-recurring" data-id="${r.id}" type="button">Hapus</button></div></div>`).join(""):`<div class="settings-empty">Belum ada transfer rutin.</div>`;
    window.ACMS_V13?.renderSettings?.();
    if(state.openAccountEditorId)revealAccountEditor(state.openAccountEditorId);
    applyDemoReadOnlyUi();setTimeout(applyDemoReadOnlyUi,0);
  }

  function setTab(name){
    if(name!=="settings")state.openAccountEditorId=null;
    state.activeTab=name;state.transactionVisibleCount=50;
    all(".tab-button").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
    all(".tab-panel").forEach(p=>p.classList.toggle("active",p.id===`tab-${name}`));
    renderCurrentTab();emitAppRender();window.dispatchEvent(new CustomEvent("acms:tab-change",{detail:{tab:name}}));
    if(name==="settings"){
      refreshLogoAssetUrls({includeArchived:true}).then(()=>{
        if(state.activeTab==="settings"){renderSettings();emitAppRender();}
      }).catch(error=>reportError("storage.archivedLogo.load",error));
    }
  }
  function downloadFile(filename,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function csvEscape(v){const s=String(v??"");return/[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}
  function transactionsToCsv(txs){const header=["tanggal","jenis","jumlah","asal","tujuan","kategori","kepentingan","karakter_pengeluaran","status_perencanaan","evaluasi","rekonsiliasi","catatan"];return"\ufeff"+[header.join(","),...txs.map(tx=>{const classification=window.ACMS_V13?.classificationCsvFields?.(tx)||{character:"",planning:""};return[tx.transaction_date,transactionTypeLabel(tx.transaction_type),tx.amount,accountName(tx.from_account_id),accountName(tx.to_account_id),categoryName(tx.category_id),tx.purpose,classification.character,classification.planning,tx.evaluation,tx.reconciliation_plan,tx.notes].map(csvEscape).join(",");})].join("\n");}
  function transactionsToSpreadsheetRows(txs){return txs.map(tx=>{const classification=window.ACMS_V13?.classificationCsvFields?.(tx)||{character:"",planning:""};return{date:tx.transaction_date||"",type:transactionTypeLabel(tx.transaction_type),amount:num(tx.amount),from:accountName(tx.from_account_id),to:accountName(tx.to_account_id),category:categoryName(tx.category_id),purpose:tx.purpose||"",character:classification.character||"",planning:classification.planning||"",evaluation:tx.evaluation||"",reconciliation:tx.reconciliation_plan||"",notes:tx.notes||""};});}
  function exportTransactionsXlsx(kind){const exporter=window.ACMSSpreadsheetExport;if(!exporter?.downloadTransactionsWorkbook){toast("Modul ekspor Excel tidak tersedia.","error",7000);return;}const p=selectedPeriod(),isReport=kind==="report";try{exporter.downloadTransactionsWorkbook({filename:isReport?`ACMS_Laporan_Transaksi_${p.start}_${p.end}.xlsx`:`ACMS_Buku_Arus_Kas_${p.start}_${p.end}.xlsx`,title:isReport?"ACMS — Laporan Bulanan Transaksi":"ACMS — Buku Arus Kas",subtitle:`Periode ${formatDate(p.start)} – ${formatDate(p.end)}`,sheetName:isReport?"Transaksi Bulanan":"Buku Arus Kas",rows:transactionsToSpreadsheetRows(transactionsForPeriod())});toast("File Excel berhasil disiapkan.");}catch(error){toast(safeErrorText("spreadsheet.export",error,"Gagal membuat file Excel."),"error",7000);}}


  // MIG-M2-001: canonical Generic read/write bridge contract adapted to the existing Hybrid data owner.
  // Persistence still flows only through state.api (AcmsHybridDataClient -> Neon Data API / existing runtime).
  function transactionWriteError(code,message){const error=new Error(message);error.code=code;return error;}
  async function prepareFinanceMutation(canonical='period.finalize'){
    const owner=state.user?.id,epoch=authSessionEpoch;
    if(!owner||state.demoMode||!isFinanceDataReady())throw transactionWriteError('FINANCE_NOT_READY','Buka Finance dan muat data sebelum menyiapkan tindakan ini.');
    await loadAllData({keepPeriod:true});
    if(state.user?.id!==owner||authSessionEpoch!==epoch)throw transactionWriteError('SESSION_CHANGED','Akun berubah saat menyiapkan tindakan.');
    if(!isFinanceDataReady()||!Number.isSafeInteger(financeSnapshotRevision))throw transactionWriteError('REVISION_CONFLICT','Data berubah saat dimuat. Muat ulang Finance sebelum melanjutkan.');
    const result={period_start:selectedPeriod().start,expected_revision:financeSnapshotRevision,loaded_at:financeLoadedAt};
    if(canonical==='period.finalize'){
      result.balances=summarizePeriod().metrics.map(m=>({account_id:m.account.id,opening_balance:Math.round(m.opening*100)/100,theoretical_closing_balance:Math.round(m.theoretical*100)/100,actual_closing_balance:m.actual}));
      result.preview_balances=result.balances.map(row=>({...row,name:state.accounts.find(a=>a.id===row.account_id)?.name||row.account_id}));
    }
    return result;
  }
  function requireFinanceMutationSnapshot(input){
    if(!state.user?.id||state.demoMode||!isFinanceDataReady())throw transactionWriteError('FINANCE_NOT_READY','Data Finance akun belum siap.');
    if(!Number.isSafeInteger(input.expected_revision)||input.expected_revision!==financeSnapshotRevision||input.period_start!==selectedPeriod().start)throw transactionWriteError('REVISION_CONFLICT','Periode atau data berubah sejak konfirmasi disiapkan. Minta pratinjau baru.');
    return {owner:state.user.id,epoch:authSessionEpoch,period:selectedPeriod()};
  }
  async function mutatePeriodCanonical(input={},reopen=false){
    return runCompanionMutation(reopen?'period.reopen':'period.finalize',input,async()=>{
      const {owner,epoch,period}=requireFinanceMutationSnapshot(input),s=summarizePeriod();
      const p={p_period_start:period.start,expected_revision:input.expected_revision};
      if(!reopen){
        if(!s.metrics.length||s.finalized)throw transactionWriteError('INVALID_FINALIZATION','Periode tidak dapat ditutup.');
        if(s.metrics.some(m=>m.actual!==null&&m.actualDate!==period.end))throw transactionWriteError('INVALID_ACTUAL_DATE','Saldo aktual harus bertanggal akhir periode.');
        p.p_next_period_start=period.nextStart;
        p.p_balances=s.metrics.map(m=>({account_id:m.account.id,opening_balance:Math.round(m.opening*100)/100,theoretical_closing_balance:Math.round(m.theoretical*100)/100,actual_closing_balance:m.actual}));
        if(JSON.stringify(input.balances)!==JSON.stringify(p.p_balances))throw transactionWriteError('REVISION_CONFLICT','Saldo berbeda dari pratinjau. Minta konfirmasi baru.');
      }
      const response=await state.api.restRequest('rpc/'+(reopen?'acms_reopen_period_v1_4':'acms_finalize_period_v1_4'),{method:'POST',body:p,requestId:input.mutation_id});
      if(state.user?.id!==owner||authSessionEpoch!==epoch)throw transactionWriteError('SESSION_CHANGED','Akun berubah setelah tindakan dikirim.');
      await loadAllData({keepPeriod:true});
      const row=state.periods.find(item=>item.period_start===period.start);
      if(state.user?.id!==owner||authSessionEpoch!==epoch||!isFinanceDataReady()||!row||((row.status==='finalized')===reopen))throw transactionWriteError('READBACK_REQUIRED','Hasil periode perlu dimuat ulang sebelum dikonfirmasi.');
      return {...response.data,period_start:period.start,revision:financeSnapshotRevision,readback:true};
    });
  }
  async function createInvestmentValuationCanonical(input={}){
    return runCompanionMutation('investment.valuation',input,async()=>{
      const {owner,epoch,period}=requireFinanceMutationSnapshot(input),account=state.accounts.find(row=>row.id===input.account_id&&row.kind==='investment'&&row.active!==false),date=String(input.transaction_date||'');
      if(!account||date<period.start||date>period.end||period.status==='finalized')throw transactionWriteError('INVALID_VALUATION','Pilih treasury investasi dan tanggal pada periode terbuka.');
      const base=investmentValueBefore(account.id,date),current=Number.isFinite(input.current_value)?input.current_value:base*(1+Number(input.percent)/100*Number(input.direction));
      if(!Number.isFinite(current)||current<0||(!Number.isFinite(input.current_value)&&(!(input.percent>0)||![1,-1].includes(input.direction)||base<=0)))throw transactionWriteError('INVALID_VALUATION','Nilai atau persentase investasi tidak valid.');
      const delta=Math.round(current-base);if(Math.abs(delta)<1)throw transactionWriteError('INVALID_VALUATION','Tidak ada perubahan nilai untuk disimpan.');
      const bytes=input.mutation_id?new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(owner+':valuation:'+input.mutation_id))).slice(0,16):null;
      const hex=bytes?[...bytes].map(n=>n.toString(16).padStart(2,'0')).join(''):null;
      const id=hex?`${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`:uid(),payload={id,user_id:owner,transaction_date:date,transaction_type:'valuation',amount:Math.abs(delta),from_account_id:null,to_account_id:account.id,category_id:null,valuation_direction:delta>=0?1:-1,compliance_status:'Patuh',purpose:'Pembaruan nilai investasi',evaluation:null,reconciliation_plan:null,notes:null};
      const existing=(await state.api.selectAll('acms_transactions',{id:'eq.'+id}))[0];
      if(existing){if(existing.amount!==payload.amount||existing.transaction_type!=='valuation'||existing.to_account_id!==account.id||existing.transaction_date!==date||existing.valuation_direction!==payload.valuation_direction)throw transactionWriteError('IDEMPOTENCY_CONFLICT','ID valuasi telah dipakai untuk isi berbeda.');return{transaction:existing,readback:true,duplicate:true};}
      await state.api.restRequest('acms_transactions',{method:'POST',body:[payload],expectedRevision:input.expected_revision,requestId:input.mutation_id});
      if(state.user?.id!==owner||authSessionEpoch!==epoch)throw transactionWriteError('SESSION_CHANGED','Akun berubah setelah valuasi dikirim.');
      const rows=await state.api.selectAll('acms_transactions',{id:'eq.'+id});
      if(!rows[0]||rows[0].amount!==payload.amount||rows[0].valuation_direction!==payload.valuation_direction)throw transactionWriteError('READBACK_REQUIRED','Valuasi belum terkonfirmasi melalui pembacaan ulang.');
      await loadAllData({keepPeriod:true});return {transaction:rows[0],readback:true};
    });
  }
  function canonicalWriteUserId(){return demoBridgeUser()?.id||state.user?.id||"";}
  function validateCanonicalTransactionInput(input={}){
    if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mencatat transaksi.");
    const type=String(input.transaction_type||"").trim();
    const allowed=new Set(["income","expense","transfer","debt_increase","debt_payment","loan_given","receivable_payment","dividend_income"]);
    if(!allowed.has(type))throw transactionWriteError("INVALID_ARGUMENT","Jenis transaksi tidak didukung untuk pencatatan Fifi.");
    const amount=num(input.amount),date=String(input.transaction_date||"").trim();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||amount<=0)throw transactionWriteError("INVALID_ARGUMENT","Tanggal dan jumlah transaksi wajib valid.");
    if(!state.accounts.length)throw transactionWriteError("NOT_FOUND","Belum ada Treasury untuk mencatat transaksi.");
    const fromNeeded=["expense","transfer","debt_payment","loan_given"].includes(type),toNeeded=["income","transfer","debt_increase","receivable_payment","dividend_income"].includes(type);
    const from=fromNeeded?String(input.from_account_id||"").trim():"",to=toNeeded?String(input.to_account_id||"").trim():"";
    if(fromNeeded&&!from)throw transactionWriteError("INVALID_ARGUMENT","Treasury asal wajib ditentukan.");
    if(toNeeded&&!to)throw transactionWriteError("INVALID_ARGUMENT","Treasury tujuan wajib ditentukan.");
    if(from&&!state.accounts.some(a=>a.id===from))throw transactionWriteError("NOT_FOUND","Treasury asal tidak ditemukan.");
    if(to&&!state.accounts.some(a=>a.id===to))throw transactionWriteError("NOT_FOUND","Treasury tujuan tidak ditemukan.");
    if(type==="transfer"&&from===to)throw transactionWriteError("INVALID_ARGUMENT","Treasury asal dan tujuan transfer tidak boleh sama.");
    const category=String(input.category_id||"").trim();
    if(category&&!state.categories.some(c=>c.id===category))throw transactionWriteError("NOT_FOUND","Kategori tidak ditemukan.");
    return {user_id:canonicalWriteUserId(),transaction_date:date,transaction_type:type,amount,admin_fee:window.ACMSAdminFees.amount(input.admin_fee??0),from_account_id:from||null,to_account_id:to||null,category_id:category||null,valuation_direction:1,compliance_status:"Patuh",purpose:String(input.purpose||"").trim().slice(0,240)||null,evaluation:String(input.evaluation||"").trim().slice(0,800)||null,reconciliation_plan:String(input.reconciliation_plan||"").trim().slice(0,800)||null,notes:String(input.notes||"").trim().slice(0,1200)||null};
  }
  function trimCompanionMutationReceipts(){while(companionMutationReceipts.size>50){const first=companionMutationReceipts.keys().next().value;companionMutationReceipts.delete(first);}}
  async function createCanonicalTransaction(input={}){
    const mutationId=companionReceiptKey('transaction.create',input);
    if(mutationId&&companionMutationReceipts.has(mutationId)){
      const prior=await companionMutationReceipts.get(mutationId);return {...prior,duplicate:true};
    }
    const task=(async()=>{
      const payload=validateCanonicalTransactionInput(input);payload.id=uid();
      const saved=await persistTransactionWithAdminFee(payload);
      if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Transaksi tidak menghasilkan baris tersimpan.");
      state.transactionCache.clear();invalidateReportDeletionStatus();
      let classificationWarning=null;
      try{await window.ACMS_V13?.saveTransactionClassification?.(saved);}catch(error){classificationWarning=reportError("classification.transaction.create",error,"Transaksi tersimpan, tetapi klasifikasi gagal.");}
      renderAll();
      return {transaction:{id:saved.id,transaction_date:saved.transaction_date,transaction_type:saved.transaction_type,amount:num(saved.amount),from_account_id:saved.from_account_id||null,to_account_id:saved.to_account_id||null,category_id:saved.category_id||null,purpose:saved.purpose||null},classification_warning:Boolean(classificationWarning),classification_report:classificationWarning?{referenceId:classificationWarning.referenceId,message:classificationWarning.message}:null,demo:state.demoMode,duplicate:false};
    })();
    if(mutationId){companionMutationReceipts.set(mutationId,task);trimCompanionMutationReceipts();}
    try{const result=await task;if(mutationId)companionMutationReceipts.set(mutationId,Promise.resolve(result));return result;}catch(error){if(mutationId)companionMutationReceipts.delete(mutationId);throw error;}
  }

  function validateCanonicalTreasuryInput(input={}){
    if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk membuat Treasury.");
    const name=String(input.name||"").trim().replace(/\s+/g," ").slice(0,120),kind=String(input.kind||"").trim();
    if(!name)throw transactionWriteError("INVALID_ARGUMENT","Nama Treasury wajib diisi.");
    if(!["cash","investment"].includes(kind))throw transactionWriteError("INVALID_ARGUMENT","Jenis Treasury harus Dana likuid atau Investasi.");
    const existing=state.accounts.find(a=>String(a.name||"").trim().toLocaleLowerCase("id-ID")===name.toLocaleLowerCase("id-ID"));
    return {name,kind,existing:existing||null};
  }
  async function createCanonicalTreasury(input={}){
    const mutationId=companionReceiptKey('treasury.create',input);
    if(mutationId&&companionMutationReceipts.has(mutationId)){const prior=await companionMutationReceipts.get(mutationId);return {...prior,duplicate:true};}
    const task=(async()=>{
      const validated=validateCanonicalTreasuryInput(input);
      if(validated.existing)return {treasury:{...validated.existing},existing:true,demo:state.demoMode,duplicate:false};
      const payload={id:uid(),user_id:canonicalWriteUserId(),name:validated.name,kind:validated.kind,opening_balance:0,icon_key:"generic",custom_logo_path:null,sort_order:(state.accounts.length+1)*10,active:true};
      const inserted=await state.api.insert("acms_accounts",[payload]),saved=inserted?.[0];
      if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Treasury tidak menghasilkan baris tersimpan.");
      state.accounts.push(saved);renderAll();
      return {treasury:{id:saved.id,name:saved.name,kind:saved.kind,active:saved.active!==false},existing:false,demo:state.demoMode,duplicate:false};
    })();
    if(mutationId){companionMutationReceipts.set(mutationId,task);trimCompanionMutationReceipts();}
    try{const result=await task;if(mutationId)companionMutationReceipts.set(mutationId,Promise.resolve(result));return result;}catch(error){if(mutationId)companionMutationReceipts.delete(mutationId);throw error;}
  }
  function validateCanonicalBalanceInput(input={},mode="opening"){
    if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah saldo.");
    const accountId=String(input.account_id||input.accountId||"").trim(),account=state.accounts.find(a=>a.id===accountId);
    if(!account)throw transactionWriteError("NOT_FOUND","Treasury tidak ditemukan.");
    const value=Number(input.amount);
    if(!Number.isFinite(value))throw transactionWriteError("INVALID_ARGUMENT","Nominal saldo wajib valid.");
    const period=selectedPeriod();if(!period)throw transactionWriteError("RUNTIME_DATA_UNAVAILABLE","Periode aktif belum tersedia.");
    if(String(input.period_start||period.start)!==period.start)throw transactionWriteError("INVALID_ARGUMENT","R3C2 hanya mengubah saldo pada periode yang sedang aktif.");
    const summary=summarizePeriod();if(summary.finalized)throw transactionWriteError("INVALID_ARGUMENT","Periode aktif sudah ditutup dan saldo tidak dapat diubah.");
    let actualDate=null;
    if(mode==="actual"){
      actualDate=String(input.actual_balance_date||input.date||"").trim();
      if(!/^\d{4}-\d{2}-\d{2}$/.test(actualDate))throw transactionWriteError("INVALID_ARGUMENT","Tanggal saldo aktual wajib valid.");
      if(compareISO(actualDate,period.start)<0||compareISO(actualDate,period.end)>0)throw transactionWriteError("INVALID_ARGUMENT","Tanggal saldo aktual harus berada di dalam periode aktif.");
    }
    return {account,accountId,value,period,actualDate};
  }
  async function setCanonicalOpeningBalance(input={}){
    const mutationId=companionReceiptKey('balance.opening',input);
    if(mutationId&&companionMutationReceipts.has(mutationId)){const prior=await companionMutationReceipts.get(mutationId);return {...prior,duplicate:true};}
    const task=(async()=>{
      const v=validateCanonicalBalanceInput(input,"opening"),existing=periodBalanceRow(v.accountId,v.period.start);
      const row={user_id:canonicalWriteUserId(),account_id:v.accountId,period_start:v.period.start,opening_balance:v.value,status:"draft",source:"manual",source_period_start:null,source_period_deleted:false};
      await state.api.upsert("acms_period_balances",[row],"user_id,account_id,period_start");await loadAllData({keepPeriod:true});
      const saved=periodBalanceRow(v.accountId,v.period.start)||row;
      return {balance:{account_id:v.accountId,account_name:v.account.name,period_start:v.period.start,opening_balance:num(saved.opening_balance)},previous_opening_balance:existing?num(existing.opening_balance):null,demo:state.demoMode,duplicate:false};
    })();
    if(mutationId){companionMutationReceipts.set(mutationId,task);trimCompanionMutationReceipts();}
    try{const result=await task;if(mutationId)companionMutationReceipts.set(mutationId,Promise.resolve(result));return result;}catch(error){if(mutationId)companionMutationReceipts.delete(mutationId);throw error;}
  }
  async function setCanonicalActualBalance(input={}){
    const mutationId=companionReceiptKey('balance.actual',input);
    if(mutationId&&companionMutationReceipts.has(mutationId)){const prior=await companionMutationReceipts.get(mutationId);return {...prior,duplicate:true};}
    const task=(async()=>{
      const v=validateCanonicalBalanceInput(input,"actual"),existing=periodBalanceRow(v.accountId,v.period.start),opening=existing?num(existing.opening_balance):openingBalanceFor(v.accountId,v.period.start);
      const row={user_id:canonicalWriteUserId(),account_id:v.accountId,period_start:v.period.start,opening_balance:opening,actual_closing_balance:v.value,actual_balance_date:v.actualDate,status:"draft",source:existing?.source||"manual",source_period_start:existing?.source_period_start||null,source_period_deleted:Boolean(existing?.source_period_deleted)};
      await state.api.upsert("acms_period_balances",[row],"user_id,account_id,period_start");await loadAllData({keepPeriod:true});
      const saved=periodBalanceRow(v.accountId,v.period.start)||row;
      return {balance:{account_id:v.accountId,account_name:v.account.name,period_start:v.period.start,opening_balance:num(saved.opening_balance),actual_closing_balance:num(saved.actual_closing_balance),actual_balance_date:saved.actual_balance_date||v.actualDate},demo:state.demoMode,duplicate:false};
    })();
    if(mutationId){companionMutationReceipts.set(mutationId,task);trimCompanionMutationReceipts();}
    try{const result=await task;if(mutationId)companionMutationReceipts.set(mutationId,Promise.resolve(result));return result;}catch(error){if(mutationId)companionMutationReceipts.delete(mutationId);throw error;}
  }

  function validateCanonicalCategoryInput(input={}){
    if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk membuat kategori.");
    const name=String(input.name||"").trim().replace(/\s+/g," ").slice(0,120),group=String(input.group_kind||input.group||"").trim();
    if(!name)throw transactionWriteError("INVALID_ARGUMENT","Nama kategori wajib diisi.");
    if(!["income","expense","transfer","debt","other"].includes(group))throw transactionWriteError("INVALID_ARGUMENT","Jenis kategori tidak valid.");
    const existing=state.categories.find(c=>String(c.name||"").trim().toLocaleLowerCase("id-ID")===name.toLocaleLowerCase("id-ID"));
    return{name,group,existing:existing||null};
  }
  async function createCanonicalCategory(input={}){
    const mutationId=companionReceiptKey('category.create',input);
    if(mutationId&&companionMutationReceipts.has(mutationId)){const prior=await companionMutationReceipts.get(mutationId);return{...prior,duplicate:true};}
    const task=(async()=>{
      const v=validateCanonicalCategoryInput(input);
      if(v.existing)return{category:{id:v.existing.id,name:v.existing.name,group_kind:v.existing.group_kind,active:v.existing.active!==false},existing:true,demo:state.demoMode,duplicate:false};
      const payload={id:uid(),user_id:canonicalWriteUserId(),name:v.name,group_kind:v.group,sort_order:(state.categories.length+1)*10,active:true};
      const inserted=await state.api.insert("acms_categories",[payload]),saved=inserted?.[0];
      if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Kategori tidak menghasilkan baris tersimpan.");
      state.categories.push(saved);renderAll();
      return{category:{id:saved.id,name:saved.name,group_kind:saved.group_kind,active:saved.active!==false},existing:false,demo:state.demoMode,duplicate:false};
    })();
    if(mutationId){companionMutationReceipts.set(mutationId,task);trimCompanionMutationReceipts();}
    try{const result=await task;if(mutationId)companionMutationReceipts.set(mutationId,Promise.resolve(result));return result;}catch(error){if(mutationId)companionMutationReceipts.delete(mutationId);throw error;}
  }
  function validateCanonicalRecurringInput(input={}){
    if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk membuat transfer rutin.");
    const name=String(input.name||"").trim().replace(/\s+/g," ").slice(0,160),from=String(input.from_account_id||"").trim(),to=String(input.to_account_id||"").trim();
    const amount=Number(input.amount),dueDay=Math.trunc(Number(input.due_day));
    if(!name)throw transactionWriteError("INVALID_ARGUMENT","Nama transfer rutin wajib diisi.");
    if(!from||!to||from===to)throw transactionWriteError("INVALID_ARGUMENT","Treasury asal dan tujuan wajib berbeda.");
    if(!state.accounts.some(a=>a.id===from)||!state.accounts.some(a=>a.id===to))throw transactionWriteError("NOT_FOUND","Treasury transfer rutin tidak ditemukan.");
    if(!Number.isFinite(amount)||amount<=0)throw transactionWriteError("INVALID_ARGUMENT","Nominal transfer rutin wajib lebih dari nol.");
    if(!Number.isInteger(dueDay)||dueDay<1||dueDay>31)throw transactionWriteError("INVALID_ARGUMENT","Tanggal rutin harus 1 sampai 31.");
    return{name,from,to,amount,dueDay};
  }
  async function createCanonicalRecurring(input={}){
    const mutationId=companionReceiptKey('recurring.create',input);
    if(mutationId&&companionMutationReceipts.has(mutationId)){const prior=await companionMutationReceipts.get(mutationId);return{...prior,duplicate:true};}
    const task=(async()=>{
      const v=validateCanonicalRecurringInput(input),payload={id:uid(),user_id:canonicalWriteUserId(),name:v.name,from_account_id:v.from,to_account_id:v.to,amount:v.amount,due_day:v.dueDay,active:true};
      const inserted=await state.api.insert("acms_recurring_transfers",[payload]),saved=inserted?.[0];
      if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Transfer rutin tidak menghasilkan baris tersimpan.");
      state.recurring.push(saved);renderAll();
      return{recurring:{id:saved.id,name:saved.name,from_account_id:saved.from_account_id,to_account_id:saved.to_account_id,amount:num(saved.amount),due_day:num(saved.due_day),active:saved.active!==false},demo:state.demoMode,duplicate:false};
    })();
    if(mutationId){companionMutationReceipts.set(mutationId,task);trimCompanionMutationReceipts();}
    try{const result=await task;if(mutationId)companionMutationReceipts.set(mutationId,Promise.resolve(result));return result;}catch(error){if(mutationId)companionMutationReceipts.delete(mutationId);throw error;}
  }
  function cloneCanonicalRow(row){return row&&typeof row==="object"?JSON.parse(JSON.stringify(row)):row;}
  function requireCanonicalRow(list,id,label){const row=(list||[]).find(x=>String(x.id)===String(id));if(!row)throw transactionWriteError("NOT_FOUND",`${label} tidak ditemukan.`);return row;}
  function companionReceiptKey(scope,input={}){const id=String(input.mutation_id||input.mutationId||"").trim().slice(0,160);return id?`${canonicalWriteUserId()}:${authSessionEpoch}:${scope}:${id}`:"";}
  async function runCompanionMutation(scope,input,taskFactory){
    const owner=canonicalWriteUserId(),epoch=authSessionEpoch,key=companionReceiptKey(scope,input);
    const current=()=>{if(!owner||owner!==canonicalWriteUserId()||epoch!==authSessionEpoch)throw transactionWriteError('SESSION_CHANGED','Akun berubah sebelum tindakan selesai.');};
    const signature=JSON.stringify(input,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(name=>[name,value[name]])):value);
    if(key&&companionMutationReceipts.has(key)){
      const prior=companionMutationReceipts.get(key);if(prior.payloadSignature!==signature)throw transactionWriteError('IDEMPOTENCY_CONFLICT','ID permintaan telah dipakai untuk isi berbeda.');
      const result=await prior;current();return{...result,duplicate:true};
    }
    const task=Promise.resolve().then(()=>{current();return taskFactory();}).then(result=>{current();return result;});task.payloadSignature=signature;
    if(key){companionMutationReceipts.set(key,task);trimCompanionMutationReceipts();}
    try{const result=await task;return result;}catch(error){if(key&&companionMutationReceipts.get(key)===task&&!error.uncertain)companionMutationReceipts.delete(key);throw error;}
  }

  async function updateCanonicalTransaction(input={}){
    return runCompanionMutation("transaction.update",input,async()=>{
      if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah transaksi.");
      const id=String(input.transaction_id||input.id||"").trim(),before=transactionWithAdminFee(requireCanonicalRow(state.transactions,id,"Transaksi"));
      if(before.transaction_type==="valuation")throw transactionWriteError("INVALID_ARGUMENT","Perubahan nilai investasi harus dikelola melalui owner valuasi khusus.");
      const merged={...before,...(input.patch||{}),...input,transaction_type:input.transaction_type||input.patch?.transaction_type||before.transaction_type,transaction_date:input.transaction_date||input.patch?.transaction_date||before.transaction_date,amount:input.amount??input.patch?.amount??before.amount,from_account_id:input.from_account_id??input.patch?.from_account_id??before.from_account_id,to_account_id:input.to_account_id??input.patch?.to_account_id??before.to_account_id,category_id:input.category_id??input.patch?.category_id??before.category_id,purpose:input.purpose??input.patch?.purpose??before.purpose,evaluation:input.evaluation??input.patch?.evaluation??before.evaluation,reconciliation_plan:input.reconciliation_plan??input.patch?.reconciliation_plan??before.reconciliation_plan,notes:input.notes??input.patch?.notes??before.notes};
      const payload=validateCanonicalTransactionInput(merged);payload.id=id;const saved=await persistTransactionWithAdminFee(payload,before);
      if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Transaksi gagal diperbarui melalui canonical owner.");
      state.transactionCache.clear();invalidateReportDeletionStatus();
      try{await window.ACMS_V13?.saveTransactionClassification?.(saved);}catch(error){reportError("classification.transaction.update",error);}
      renderAll();return{transaction:cloneCanonicalRow(saved),before:cloneCanonicalRow(before),after:cloneCanonicalRow(saved),demo:state.demoMode,duplicate:false};
    });
  }
  async function deleteCanonicalTransaction(input={}){
    return runCompanionMutation("transaction.delete",input,async()=>{
      if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk menghapus transaksi.");
      const id=String(input.transaction_id||input.id||"").trim(),before=transactionWithAdminFee(requireCanonicalRow(state.transactions,id,"Transaksi"));
      if(before.transaction_type==="valuation")throw transactionWriteError("INVALID_ARGUMENT","Penghapusan perubahan nilai investasi belum diaktifkan lewat chat.");
      await removeTransactionWithAdminFee(before);state.transactionCache.clear();invalidateReportDeletionStatus();
      if(state.editingTransactionId===id)clearTransactionForm();await window.ACMS_V13?.refreshForCurrentPeriod?.();renderAll();
      return{deleted:true,transaction_id:id,before:cloneCanonicalRow(before),demo:state.demoMode,duplicate:false};
    });
  }
  async function restoreCanonicalTransaction(input={}){
    const snap=cloneCanonicalRow(input.snapshot||input.before||{});if(!snap?.id)throw transactionWriteError("INVALID_ARGUMENT","Snapshot transaksi untuk Undo tidak valid.");
    if(state.transactions.some(x=>x.id===snap.id))return{restored:false,existing:true,transaction:cloneCanonicalRow(state.transactions.find(x=>x.id===snap.id)),demo:state.demoMode};
    if(snap.transaction_type==="valuation")throw transactionWriteError("INVALID_ARGUMENT","Undo valuasi belum didukung oleh restore transaksi umum.");
    const payload=validateCanonicalTransactionInput(snap);payload.id=snap.id;payload.user_id=canonicalWriteUserId();
    const saved=await persistTransactionWithAdminFee(payload);if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Undo transaksi gagal memulihkan baris.");
    state.transactionCache.clear();invalidateReportDeletionStatus();try{await window.ACMS_V13?.saveTransactionClassification?.(saved);}catch(error){reportError("classification.transaction.restore",error);}renderAll();return{restored:true,transaction:cloneCanonicalRow(saved),demo:state.demoMode};
  }
  async function updateCanonicalTreasury(input={}){
    return runCompanionMutation("treasury.update",input,async()=>{
      if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah Treasury.");const id=String(input.account_id||input.id||"").trim(),before=requireCanonicalRow(state.accounts,id,"Treasury");
      const patch={};if(input.name!==undefined){const name=String(input.name||"").trim().replace(/\s+/g," ").slice(0,120);if(!name)throw transactionWriteError("INVALID_ARGUMENT","Nama Treasury wajib diisi.");const dup=state.accounts.find(a=>a.id!==id&&String(a.name||"").trim().toLocaleLowerCase("id-ID")===name.toLocaleLowerCase("id-ID"));if(dup)throw transactionWriteError("INVALID_ARGUMENT","Nama Treasury sudah digunakan.");patch.name=name;}if(input.kind!==undefined){const kind=String(input.kind||"").trim();if(!["cash","investment"].includes(kind))throw transactionWriteError("INVALID_ARGUMENT","Jenis Treasury tidak valid.");patch.kind=kind;}if(!Object.keys(patch).length)throw transactionWriteError("INVALID_ARGUMENT","Tidak ada perubahan Treasury yang diberikan.");
      const saved=await state.api.update("acms_accounts",id,patch);if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Treasury gagal diperbarui.");state.accounts=state.accounts.map(x=>x.id===id?saved:x);renderAll();return{treasury:cloneCanonicalRow(saved),before:cloneCanonicalRow(before),after:cloneCanonicalRow(saved),demo:state.demoMode,duplicate:false};
    });
  }
  async function setCanonicalTreasuryActive(input={}){
    return runCompanionMutation("treasury.active",input,async()=>{if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah status Treasury.");const id=String(input.account_id||input.id||"").trim(),before=requireCanonicalRow(state.accounts,id,"Treasury"),active=Boolean(input.active);const saved=await state.api.update("acms_accounts",id,{active});if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Status Treasury gagal diperbarui.");state.accounts=state.accounts.map(x=>x.id===id?saved:x);renderAll();return{treasury:cloneCanonicalRow(saved),before:cloneCanonicalRow(before),after:cloneCanonicalRow(saved),demo:state.demoMode,duplicate:false};});
  }
  async function updateCanonicalCategory(input={}){
    return runCompanionMutation("category.update",input,async()=>{if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah kategori.");const id=String(input.category_id||input.id||"").trim(),before=requireCanonicalRow(state.categories,id,"Kategori"),patch={};if(input.name!==undefined){const name=String(input.name||"").trim().replace(/\s+/g," ").slice(0,120);if(!name)throw transactionWriteError("INVALID_ARGUMENT","Nama kategori wajib diisi.");patch.name=name;}if(input.group_kind!==undefined){const group=String(input.group_kind||"");if(!["income","expense","transfer","debt","other"].includes(group))throw transactionWriteError("INVALID_ARGUMENT","Jenis kategori tidak valid.");patch.group_kind=group;}if(!Object.keys(patch).length)throw transactionWriteError("INVALID_ARGUMENT","Tidak ada perubahan kategori yang diberikan.");const saved=await state.api.update("acms_categories",id,patch);if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Kategori gagal diperbarui.");state.categories=state.categories.map(x=>x.id===id?saved:x);renderAll();return{category:cloneCanonicalRow(saved),before:cloneCanonicalRow(before),after:cloneCanonicalRow(saved),demo:state.demoMode,duplicate:false};});
  }
  async function setCanonicalCategoryActive(input={}){
    return runCompanionMutation("category.active",input,async()=>{if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah status kategori.");const id=String(input.category_id||input.id||"").trim(),before=requireCanonicalRow(state.categories,id,"Kategori"),active=Boolean(input.active);const saved=await state.api.update("acms_categories",id,{active});if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Status kategori gagal diperbarui.");state.categories=state.categories.map(x=>x.id===id?saved:x);renderAll();return{category:cloneCanonicalRow(saved),before:cloneCanonicalRow(before),after:cloneCanonicalRow(saved),demo:state.demoMode,duplicate:false};});
  }
  async function deleteCanonicalCategory(input={}){
    return runCompanionMutation("category.delete",input,async()=>{if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk menghapus kategori.");const id=String(input.category_id||input.id||"").trim(),before=requireCanonicalRow(state.categories,id,"Kategori");const refs=await state.api.selectAll("acms_transactions",{select:"id,category_id",category_id:`eq.${id}`,limit:1});if(refs.length)throw transactionWriteError("HAS_REFERENCES","Kategori sudah dipakai transaksi. Arsipkan agar riwayat tetap utuh.");const mappings=await state.api.selectAll("acms_category_classifications",{select:"*",category_id:`eq.${id}`});await state.api.restRequest("acms_category_classifications",{method:"DELETE",query:{category_id:`eq.${id}`},headers:{Prefer:"return=minimal"}});await state.api.delete("acms_categories",id);state.categories=state.categories.filter(x=>x.id!==id);renderAll();return{deleted:true,category_id:id,before:cloneCanonicalRow(before),mappings:cloneCanonicalRow(mappings),demo:state.demoMode,duplicate:false};});
  }
  async function restoreCanonicalCategory(input={}){
    const before=cloneCanonicalRow(input.snapshot||input.before||{});if(!before?.id)throw transactionWriteError("INVALID_ARGUMENT","Snapshot kategori untuk Undo tidak valid.");if(!state.categories.some(x=>x.id===before.id)){const row={...before,user_id:canonicalWriteUserId()};const inserted=await state.api.insert("acms_categories",[row]);if(!inserted?.[0]?.id)throw transactionWriteError("WRITE_FAILED","Undo kategori gagal memulihkan kategori.");state.categories.push(inserted[0]);}const mappings=Array.isArray(input.mappings)?input.mappings:[];if(mappings.length)await state.api.upsert("acms_category_classifications",mappings.map(x=>({...x,user_id:canonicalWriteUserId()})),"category_id");renderAll();return{restored:true,category:cloneCanonicalRow(state.categories.find(x=>x.id===before.id)),demo:state.demoMode};
  }
  async function updateCanonicalRecurring(input={}){
    return runCompanionMutation("recurring.update",input,async()=>{if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk mengubah transfer rutin.");const id=String(input.recurring_id||input.id||"").trim(),before=requireCanonicalRow(state.recurring,id,"Transfer rutin");const merged={name:input.name??before.name,from_account_id:input.from_account_id??before.from_account_id,to_account_id:input.to_account_id??before.to_account_id,amount:input.amount??before.amount,due_day:input.due_day??before.due_day};const v=validateCanonicalRecurringInput(merged),patch={name:v.name,from_account_id:v.from,to_account_id:v.to,amount:v.amount,due_day:v.dueDay};if(input.active!==undefined)patch.active=Boolean(input.active);const saved=await state.api.update("acms_recurring_transfers",id,patch);if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Transfer rutin gagal diperbarui.");state.recurring=state.recurring.map(x=>x.id===id?saved:x);renderAll();return{recurring:cloneCanonicalRow(saved),before:cloneCanonicalRow(before),after:cloneCanonicalRow(saved),demo:state.demoMode,duplicate:false};});
  }
  async function deleteCanonicalRecurring(input={}){
    return runCompanionMutation("recurring.delete",input,async()=>{if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk menghapus transfer rutin.");const id=String(input.recurring_id||input.id||"").trim(),before=requireCanonicalRow(state.recurring,id,"Transfer rutin");await state.api.delete("acms_recurring_transfers",id);state.recurring=state.recurring.filter(x=>x.id!==id);renderAll();return{deleted:true,recurring_id:id,before:cloneCanonicalRow(before),demo:state.demoMode,duplicate:false};});
  }
  async function restoreCanonicalRecurring(input={}){
    const before=cloneCanonicalRow(input.snapshot||input.before||{});if(!before?.id)throw transactionWriteError("INVALID_ARGUMENT","Snapshot transfer rutin untuk Undo tidak valid.");if(state.recurring.some(x=>x.id===before.id))return{restored:false,existing:true,recurring:cloneCanonicalRow(state.recurring.find(x=>x.id===before.id)),demo:state.demoMode};const row={...before,user_id:canonicalWriteUserId()};const inserted=await state.api.insert("acms_recurring_transfers",[row]),saved=inserted?.[0];if(!saved?.id)throw transactionWriteError("WRITE_FAILED","Undo transfer rutin gagal memulihkan baris.");state.recurring.push(saved);renderAll();return{restored:true,recurring:cloneCanonicalRow(saved),demo:state.demoMode};
  }

  function getPeriodFinalizeDraftCanonical(input={}){
    if(!state.user?.id)throw transactionWriteError("AUTH_REQUIRED","Login diperlukan untuk finalisasi periode.");if(state.demoMode)throw transactionWriteError("DEMO_RESTRICTION","Finalisasi periode tidak dijalankan di Mode Demo.");const summary=summarizePeriod();if(!summary?.period)throw transactionWriteError("RUNTIME_DATA_UNAVAILABLE","Periode aktif belum tersedia.");if(summary.finalized)throw transactionWriteError("INVALID_ARGUMENT","Periode aktif sudah ditutup.");if(!summary.metrics.length)throw transactionWriteError("INVALID_ARGUMENT","Tambahkan Treasury sebelum menutup periode.");
    const invalid=summary.metrics.find(m=>m.row?.actual_closing_balance!==null&&m.row?.actual_closing_balance!==undefined&&m.row?.actual_balance_date!==summary.period.end);if(invalid)throw transactionWriteError("INVALID_ARGUMENT",`Saldo aktual ${invalid.account.name} harus bertanggal akhir periode.`);
    const balances=summary.metrics.map(m=>({account_id:m.account.id,opening_balance:num(m.opening),theoretical_closing_balance:num(m.theoretical),actual_closing_balance:m.actual===null||m.actual===undefined?null:num(m.actual)}));return{period:{start:summary.period.start,end:summary.period.end,nextStart:summary.period.nextStart},balances};
  }
  function getPeriodSnapshotCanonical(){return sortedPeriods().map(p=>({...p}));}

  function exportTransactionsXlsxCanonical(input={}){
    const kind=String(input.kind||"transactions")==="report"?"report":"transactions";
    exportTransactionsXlsx(kind);
    const p=selectedPeriod();return{prepared:true,kind,period_start:p?.start||null,period_end:p?.end||null,demo:state.demoMode};
  }

  async function saveTransaction(event){
    event.preventDefault();
    const button=el("saveTransactionButton"),type=el("transactionType").value,from=el("fromAccount").value||null,to=el("toAccount").value||null;
    if(type==="valuation"){window.ACMS_V13?.openInvestmentModal?.();return;}
    if(!state.accounts.length){toast("Tambahkan treasury melalui Pengaturan terlebih dahulu.","warning");return;}
    if(type==="transfer"&&from===to){toast("Treasury asal dan tujuan transfer tidak boleh sama.","warning");return;}
    const payload={user_id:state.user.id,transaction_date:el("transactionDate").value,transaction_type:type,amount:num(el("transactionAmount").value),from_account_id:["expense","transfer","debt_payment","loan_given"].includes(type)?from:null,to_account_id:["income","transfer","debt_increase","receivable_payment","dividend_income"].includes(type)?to:null,category_id:el("transactionCategory").value||null,valuation_direction:1,compliance_status:"Patuh",purpose:el("transactionPurpose").value.trim()||null,evaluation:el("transactionEvaluation").value.trim()||null,reconciliation_plan:el("transactionReconciliation").value.trim()||null,notes:el("transactionNotes").value.trim()||null};
    if(!payload.transaction_date||payload.amount<=0){toast("Tanggal dan jumlah transaksi wajib diisi.","warning");return;}
    setButtonBusy(button,true,"Menyimpan…");
    try{
      let saved,classificationWarning=null;const wasEditing=Boolean(state.editingTransactionId);
      payload.admin_fee=window.ACMSAdminFees.amount(el("transactionAdminFee").value);
      payload.id=state.editingTransactionId||el("transactionId").value||uid();el("transactionId").value=payload.id;
      const before=state.transactions.find(row=>row.id===payload.id)||null;
      saved=await persistTransactionWithAdminFee(payload,before);
      state.transactionCache.clear();invalidateReportDeletionStatus();
      try{await window.ACMS_V13?.saveTransactionClassification?.(saved);}catch(classificationError){classificationWarning=reportError("classification.transaction.save",classificationError,"Transaksi tersimpan, tetapi klasifikasi gagal.");}
      clearTransactionForm({preserveDate:true});renderAll();
      if(classificationWarning)toast(formatErrorReport(classificationWarning),"warning",7000);
      else toast(wasEditing?"Transaksi berhasil diperbarui.":"Transaksi berhasil disimpan.");
    }catch(error){toast(safeErrorText("transaction.save",error,"Gagal menyimpan transaksi."),"error",7000);}finally{setButtonBusy(button,false);}
  }
  function calculatedBalanceAt(accountId,cutoffDate,period=selectedPeriod()){
    const opening=openingBalanceFor(accountId,period.start);
    return opening+effectsBetween(accountId,period.start,addDaysISO(cutoffDate,1));
  }
  function buildOpeningBalanceCandidates(newStart,oldPeriod=selectedPeriod()){
    const cutoff=addDaysISO(newStart,-1);
    return state.accounts.filter(account=>account.active!==false).map(account=>{
      const row=periodBalanceRow(account.id,oldPeriod.start);
      const calculated=calculatedBalanceAt(account.id,cutoff,oldPeriod);
      const actualDate=row?.actual_balance_date||null;
      const hasActual=row?.actual_closing_balance!==null&&row?.actual_closing_balance!==undefined&&actualDate===cutoff;
      const actual=hasActual?num(row.actual_closing_balance):null;
      return {account_id:account.id,account_name:account.name,actual,actualDate,calculated,value:hasActual?actual:calculated,source:hasActual?"actual":"calculated"};
    });
  }
  function segmentHtml(label,segment,active=false){
    if(!segment)return `<div class="period-change-segment"><strong>${escapeHtml(label)}</strong><span>Tidak terbentuk</span></div>`;
    return `<div class="period-change-segment ${active?"active":""}"><strong>${escapeHtml(label)}</strong><span>${formatDate(segment.start)}–${formatDate(segment.end)}</span><span>${num(segment.transaction_count)} transaksi</span></div>`;
  }
  function renderPeriodChangeModal(draft){
    el("periodChangeSummary").innerHTML=[segmentHtml("Periode sebelumnya",draft.preview.before_period),segmentHtml("Periode aktif baru",draft.preview.active_period,true),segmentHtml("Periode lanjutan",draft.preview.after_period)].join("");
    const requiresOpening=draft.newStart!==draft.oldPeriod.start;
    el("periodChangeOpeningDate").textContent=requiresOpening?`Saldo awal periode baru menggunakan posisi saldo pada akhir ${formatDate(draft.preview.opening_balance_date)}.`:"Awal periode tidak berubah; saldo awal yang sudah tersimpan tetap digunakan.";
    el("periodChangeBalanceTable")?.classList.toggle("hidden",!requiresOpening);
    el("periodChangeBalanceHelp")?.classList.toggle("hidden",!requiresOpening);
    el("periodChangeBalanceRows").innerHTML=requiresOpening?draft.candidates.map(item=>`<tr data-period-opening-row="${item.account_id}" data-actual="${item.actual===null?"":item.actual}" data-calculated="${item.calculated}"><td><strong>${escapeHtml(item.account_name)}</strong><span class="balance-source-note">Posisi otomatis per ${formatDate(draft.preview.opening_balance_date)}${item.actualDate&&item.actual===null?` • saldo aktual tersedia pada ${formatDate(item.actualDate)}, sehingga tidak digunakan`:""}</span></td><td><input aria-label="Saldo awal baru ${escapeHtml(item.account_name)}" data-field="period-opening-value" type="number" step="1" value="${item.value}"/></td><td><select aria-label="Sumber saldo awal ${escapeHtml(item.account_name)}" data-field="period-opening-source"><option value="actual" ${item.source==="actual"?"selected":""} ${item.actual===null?"disabled":""}>Saldo aktual tepat pada tanggal batas${item.actual===null?" (tidak tersedia)":""}</option><option value="calculated" ${item.source==="calculated"?"selected":""}>Saldo terhitung sementara</option><option value="manual">Manual</option></select><span class="balance-source-note">${escapeHtml(sourceLabel(item.source))}</span></td></tr>`).join(""):"";
    el("periodChangeModal").classList.remove("hidden");
  }
  function closePeriodChangeModal(){el("periodChangeModal")?.classList.add("hidden");state.periodChangeDraft=null;}
  async function beginPeriodChangePreview(newStart,newEnd){
    const oldPeriod=selectedPeriod();
    const preview=await state.api.rpc("acms_preview_period_split_v1_4",{p_old_period_start:oldPeriod.start,p_new_start:newStart,p_new_end:newEnd});
    const draft={oldPeriod,newStart,newEnd,preview,candidates:newStart===oldPeriod.start?[]:buildOpeningBalanceCandidates(newStart,oldPeriod)};
    state.periodChangeDraft=draft;renderPeriodChangeModal(draft);
  }
  async function applyPeriodChange(){
    const draft=state.periodChangeDraft;if(!draft)return;
    const button=el("applyPeriodChangeButton");setButtonBusy(button,true,"Menerapkan…");showLoading("Membagi periode dan menyimpan saldo awal…");
    try{
      const balances=all("[data-period-opening-row]").map(row=>({account_id:row.dataset.periodOpeningRow,opening_balance:num(row.querySelector('[data-field="period-opening-value"]').value),source:row.querySelector('[data-field="period-opening-source"]').value||"calculated"}));
      if(draft.newStart!==draft.oldPeriod.start&&balances.length!==state.accounts.filter(account=>account.active!==false).length)throw new Error("Saldo awal seluruh treasury belum lengkap.");
      await state.api.rpc("acms_split_active_period_v1_4",{p_old_period_start:draft.oldPeriod.start,p_new_start:draft.newStart,p_new_end:draft.newEnd,p_opening_balances:balances});
      state.currentPeriodStart=draft.newStart;savePeriodOverrideStart(draft.newStart);state.transactionCache.clear();closePeriodChangeModal();await loadAllData({keepPeriod:true});setTab("settings");toast("Periode berhasil dibagi. Saldo awal periode baru telah disimpan sesuai sumber yang dipilih.","success",7000);
    }catch(error){toast(safeErrorText("period.change",error,"Perubahan periode gagal."),"error",8500);}finally{hideLoading();setButtonBusy(button,false);}
  }
  async function saveGeneralSettings(event){event.preventDefault();const button=event.submitter;setButtonBusy(button,true,"Menyimpan…");try{
      const patch={period_start_day:1,base_date:el("baseDate").value,report_note:el("reportNote").value.trim()};
      const updated=await state.api.updateBy?await state.api.updateBy("acms_settings","user_id",state.user.id,patch):null;
      if(!updated){const rows=await state.api.upsert("acms_settings",[{...patch,user_id:state.user.id}],"user_id");state.settings={...state.settings,...rows[0]};}else state.settings={...state.settings,...updated};
      const newStart=el("customPeriodStart")?.value||"",newEnd=el("customPeriodEnd")?.value||"",oldPeriod=selectedPeriod();
      if(!newStart||!newEnd)throw new Error("Awal periode dan akhir periode wajib diisi.");
      if(compareISO(newEnd,newStart)<0)throw new Error("Akhir periode tidak boleh sebelum awal periode.");
      if(newStart===oldPeriod.start&&newEnd===oldPeriod.end){renderAll();toast("Pengaturan berhasil disimpan.");return;}
      await beginPeriodChangePreview(newStart,newEnd);
      toast("Pratinjau perubahan periode siap. Periksa saldo awal sebelum menerapkan.","success",5500);
    }catch(error){toast(safeErrorText("settings.save",error,"Gagal menyimpan pengaturan."),"error",7000);}finally{setButtonBusy(button,false);}}
  async function addAccount(event){
    event.preventDefault();const button=event.submitter;setButtonBusy(button,true,"Menambah…");
    try{
      const accountId=uid(),file=el("newAccountLogoFile")?.files?.[0]||null,selectedIcon=el("newAccountIcon")?.value||"generic";if(file)validateLogoFile(file);
      const inserted=await state.api.insert("acms_accounts",[{id:accountId,user_id:state.user.id,name:el("newAccountName").value.trim(),kind:el("newAccountKind").value,opening_balance:0,icon_key:selectedIcon,custom_logo_path:null,sort_order:(state.accounts.length+1)*10,active:true}]);
      let account=inserted[0];state.accounts.push(account);
      if(file){
        try{account=await uploadLogoForAccount(account,file);}catch(logoError){event.target.reset();updateFileLabel(el("newAccountLogoFile"),"Pilih logo sendiri (opsional)");renderAll();toast(safeErrorText("storage.accountLogo.upload",logoError,"Treasury berhasil ditambahkan, tetapi logo gagal diunggah."),"warning",8000);return;}
      }
      event.target.reset();updateFileLabel(el("newAccountLogoFile"),"Pilih logo sendiri (opsional)");renderAll();toast(file?"Treasury dan logo berhasil ditambahkan.":"Treasury/instrumen berhasil ditambahkan.");
    }catch(error){toast(safeErrorText("account.add",error,"Gagal menambah instrumen."),"error",7000);}finally{setButtonBusy(button,false);}
  }
  async function addCategory(event){
    event.preventDefault();const button=event.submitter;setButtonBusy(button,true,"Menambah…");
    try{
      const inserted=await state.api.insert("acms_categories",[{id:uid(),user_id:state.user.id,name:el("newCategoryName").value.trim(),group_kind:el("newCategoryGroup").value,sort_order:(state.categories.length+1)*10,active:true}]);
      const saved=inserted[0];state.categories.push(saved);
      let mappingWarning=null;
      try{await window.ACMS_V13?.saveNewCategoryMapping?.(saved.id);}catch(mappingError){mappingWarning=reportError("classification.categoryMapping.save",mappingError,"Kategori tersimpan, tetapi klasifikasi gagal.");}
      event.target.reset();renderAll();
      if(mappingWarning)toast(formatErrorReport(mappingWarning),"warning",7000);
      else toast("Kategori berhasil ditambahkan.");
    }catch(error){toast(safeErrorText("category.add",error,"Gagal menambah kategori."),"error",7000);}finally{setButtonBusy(button,false);}
  }
  async function addRecurring(event){event.preventDefault();const button=event.submitter,from=el("newRecurringFrom").value,to=el("newRecurringTo").value;if(from===to){toast("Treasury asal dan tujuan tidak boleh sama.","warning");return;}setButtonBusy(button,true,"Menambah…");try{const inserted=await state.api.insert("acms_recurring_transfers",[{id:uid(),user_id:state.user.id,name:el("newRecurringName").value.trim(),from_account_id:from,to_account_id:to,amount:num(el("newRecurringAmount").value),due_day:clamp(num(el("newRecurringDueDay").value),1,31),active:true}]);state.recurring.push(inserted[0]);event.target.reset();el("newRecurringDueDay").value="15";renderAll();toast("Transfer rutin berhasil ditambahkan.");}catch(error){toast(safeErrorText("recurring.add",error,"Gagal menambah transfer rutin."),"error",7000);}finally{setButtonBusy(button,false);}}
  async function handleSettingsAction(button){
    const action=button.dataset.action,id=button.dataset.id;
    if(action==="toggle-account-editor"){
      const row=button.closest("[data-account-row]");
      const editor=row?.querySelector(".treasury-settings-editor");
      if(!row||!editor)return;
      const open=editor.classList.contains("hidden");
      if(open){
        state.openAccountEditorId=String(id||row.dataset.accountRow||"");
        revealAccountEditor(state.openAccountEditorId);
      }else{
        state.openAccountEditorId=null;
        editor.classList.add("hidden");
        row.classList.remove("editor-open");
        button.setAttribute("aria-expanded","false");
        button.textContent="Kelola";
      }
      return;
    }
    setButtonBusy(button,true,"Memproses…");
    try{
      if(action==="upload-acms-logo"){
        const file=el("acmsLogoFile")?.files?.[0]; if(!file) throw new Error("Pilih file logo ACMS terlebih dahulu.");
        await uploadAcmsLogo(file); if(el("acmsLogoFile")){el("acmsLogoFile").value="";updateFileLabel(el("acmsLogoFile"),"Pilih logo ACMS");} toast("Logo ACMS berhasil diperbarui.");
      }else if(action==="remove-acms-logo"){
        if(!state.settings?.acms_logo_path) throw new Error("Saat ini ACMS sudah memakai logo bawaan.");
        await removeAcmsLogo(); toast("Logo ACMS dikembalikan ke logo bawaan.");
      }else if(action==="save-account"){
        const row=button.closest("[data-account-row]"),account=accountById(id),iconSelect=row.querySelector('[data-field="icon_key"]'),useBuiltin=Boolean(account?.custom_logo_path&&iconSelect?.dataset.catalogSelected==="true"),patch={name:row.querySelector('[data-field="name"]').value.trim(),kind:row.querySelector('[data-field="kind"]').value,icon_key:iconSelect.value,...(useBuiltin?{custom_logo_path:null}:{})};
        const oldLogoPath=useBuiltin?account.custom_logo_path:null,updated=await state.api.update("acms_accounts",id,patch);state.accounts=state.accounts.map(x=>x.id===id?updated:x);
        if(oldLogoPath){forgetAssetUrl("acms-logos",oldLogoPath);state.api.removeLogos([oldLogoPath]).catch(error=>reportError("storage.uploadedLogo.cleanup",error));}
        toast(useBuiltin?"Logo bawaan dan data treasury berhasil diperbarui.":"Instrumen berhasil diperbarui.");
      }else if(action==="upload-account-logo"){
        const row=button.closest("[data-account-row]");
        const input=row?.querySelector('[data-field="logo_file"]');
        const file=input?.files?.[0]||null;
        if(!input) throw new Error("Kolom pemilihan logo tidak ditemukan. Muat ulang halaman lalu coba kembali.");
        if(!file){
          input.click();
          toast("Pilih gambar logo. Setelah dipilih, gambar akan langsung diunggah.","info",5000);
          return;
        }
        await uploadLogoForAccount(accountById(id),file);
        input.value="";
        updateFileLabel(input,"Pilih logo");
        toast("Logo berhasil diunggah ke Supabase.");
      }else if(action==="remove-account-logo"){
        const account=accountById(id);if(!account?.custom_logo_path)throw new Error("Treasury ini tidak memiliki logo unggahan.");
        forgetAssetUrl("acms-logos",account.custom_logo_path);await state.api.removeLogos([account.custom_logo_path]);const updated=await state.api.update("acms_accounts",id,{custom_logo_path:null});state.accounts=state.accounts.map(x=>x.id===id?updated:x);toast("Logo unggahan dihapus. Logo bawaan digunakan kembali.");
      }else if(action==="delete-account"){
        const removed=await deleteAccountPermanently(accountById(id));if(removed)toast("Treasury/instrumen berhasil dihapus.");
      }else if(action==="toggle-account"){
        const item=accountById(id),updated=await state.api.update("acms_accounts",id,{active:item.active===false});state.accounts=state.accounts.map(x=>x.id===id?updated:x);toast(updated.active?"Instrumen diaktifkan.":"Instrumen diarsipkan.");
      }else if(action==="save-category"){
        const row=button.closest("[data-category-row]"),patch={name:row.querySelector('[data-field="name"]').value.trim(),group_kind:row.querySelector('[data-field="group_kind"]').value},updated=await state.api.update("acms_categories",id,patch);state.categories=state.categories.map(x=>x.id===id?updated:x);await window.ACMS_V13?.saveCategoryMappingFromRow?.(id,row);toast("Kategori berhasil diperbarui.");
      }else if(action==="toggle-category"){
        const item=categoryById(id),updated=await state.api.update("acms_categories",id,{active:item.active===false});state.categories=state.categories.map(x=>x.id===id?updated:x);toast(updated.active?"Kategori diaktifkan.":"Kategori diarsipkan.");
      }else if(action==="delete-category"){
        const removed=await window.ACMS_V13?.deleteCategory?.(id);if(removed)toast("Kategori berhasil dihapus.");
      }else if(action==="save-recurring"){
        const row=button.closest("[data-recurring-row]"),from=row.querySelector('[data-field="from_account_id"]').value,to=row.querySelector('[data-field="to_account_id"]').value;if(from===to)throw new Error("Treasury asal dan tujuan tidak boleh sama.");
        const updated=await state.api.update("acms_recurring_transfers",id,{name:row.querySelector('[data-field="name"]').value.trim(),from_account_id:from,to_account_id:to,amount:num(row.querySelector('[data-field="amount"]').value),due_day:clamp(num(row.querySelector('[data-field="due_day"]').value),1,31)});state.recurring=state.recurring.map(x=>x.id===id?updated:x);toast("Transfer rutin berhasil diperbarui.");
      }else if(action==="delete-recurring"){
        if(!confirm("Hapus transfer rutin ini?"))return;await state.api.delete("acms_recurring_transfers",id);state.recurring=state.recurring.filter(x=>x.id!==id);toast("Transfer rutin berhasil dihapus.");
      }
      renderAll();
    }catch(error){toast(safeErrorText("settings.operation",error,"Operasi gagal."),"error",7000);}finally{setButtonBusy(button,false);}
  }


  function applySmartFitLogos(root=document){
    const selectors=["img.account-logo","img.settings-icon","img.balance-logo","img.legend-logo",".catalog-logo-preview img",".logo-asset-preview img"];
    all(selectors.join(","),root).forEach((img)=>{
      img.style.objectFit="contain";
      img.style.objectPosition="center";
      if(img.dataset.smartFitBound) return;
      img.dataset.smartFitBound="1";
      const process=()=>{
        const run=()=>smartFitImageElement(img).catch(()=>{});
        if("requestIdleCallback" in window)window.requestIdleCallback(run,{timeout:900});else setTimeout(run,0);
      };
      if(img.complete && img.naturalWidth) process();
      else img.addEventListener("load", process, {once:true});
    });
  }
  async function smartFitImageElement(img){
    if(img.dataset.smartFitApplied==="1" || img.dataset.smartFitSource===(img.currentSrc||img.src)) return;
    const src=img.currentSrc||img.src;if(!src||src.startsWith("data:"))return;
    const test=new Image();test.crossOrigin="anonymous";
    await new Promise((resolve,reject)=>{test.onload=resolve;test.onerror=reject;test.src=src;});
    const w=test.naturalWidth,h=test.naturalHeight;if(!w||!h)return;
    const detectScale=Math.min(1,900/Math.max(w,h)),dw=Math.max(1,Math.round(w*detectScale)),dh=Math.max(1,Math.round(h*detectScale));
    const canvas=document.createElement("canvas");canvas.width=dw;canvas.height=dh;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(test,0,0,dw,dh);
    const data=ctx.getImageData(0,0,dw,dh).data;
    const border=[];const step=Math.max(1,Math.floor(Math.min(dw,dh)/80));
    for(let x=0;x<dw;x+=step){border.push(x*4,((dh-1)*dw+x)*4);}
    for(let y=0;y<dh;y+=step){border.push((y*dw)*4,(y*dw+dw-1)*4);}
    let transparent=0,br=0,bg=0,bb=0,opaque=0;
    for(const i of border){const a=data[i+3];if(a<24){transparent++;continue;}br+=data[i];bg+=data[i+1];bb+=data[i+2];opaque++;}
    const transparentBackground=transparent>border.length*.45;
    if(opaque){br/=opaque;bg/=opaque;bb/=opaque;}
    let minX=dw,minY=dh,maxX=-1,maxY=-1;
    for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
      const i=(y*dw+x)*4,a=data[i+3];if(a<18)continue;
      const distance=Math.hypot(data[i]-br,data[i+1]-bg,data[i+2]-bb);
      const foreground=transparentBackground?a>=18:(a>=18&&distance>26);
      if(!foreground)continue;
      if(x<minX)minX=x;if(y<minY)minY=y;if(x>maxX)maxX=x;if(y>maxY)maxY=y;
    }
    if(maxX<0||maxY<0)return;
    const contentW=maxX-minX+1,contentH=maxY-minY+1;
    if(contentW/dw>.92&&contentH/dh>.92){img.dataset.smartFitSource=src;return;}
    const pad=Math.max(3,Math.round(Math.max(contentW,contentH)*.08));
    minX=Math.max(0,minX-pad);minY=Math.max(0,minY-pad);maxX=Math.min(dw-1,maxX+pad);maxY=Math.min(dh-1,maxY+pad);
    const sx=Math.max(0,Math.floor(minX/detectScale)),sy=Math.max(0,Math.floor(minY/detectScale));
    const sw=Math.min(w-sx,Math.ceil((maxX-minX+1)/detectScale)),sh=Math.min(h-sy,Math.ceil((maxY-minY+1)/detectScale));
    const outputScale=Math.min(1,768/Math.max(sw,sh)),tw=Math.max(1,Math.round(sw*outputScale)),th=Math.max(1,Math.round(sh*outputScale));
    const out=document.createElement("canvas");out.width=tw;out.height=th;
    out.getContext("2d").drawImage(test,sx,sy,sw,sh,0,0,tw,th);
    img.dataset.smartFitSource=src;img.dataset.smartFitApplied="1";img.src=out.toDataURL("image/png");
  }

  async function ensureAndChangePeriod(dateISO,{userOverride=true}={}){
    showLoading("Menyiapkan periode…");
    try{const result=await state.api.rpc("acms_ensure_period_for_date_v1_4",{p_date:dateISO});state.currentPeriodStart=result?.period_start||result?.start||calendarPeriodForDate(dateISO).start;if(userOverride)savePeriodOverrideStart(state.currentPeriodStart);await loadAllData({keepPeriod:true});window.dispatchEvent(new CustomEvent("acms:period-change",{detail:{periodStart:selectedPeriod().start}}));}catch(error){toast(safeErrorText("period.ensure",error,"Periode gagal disiapkan."),"error",7500);}finally{hideLoading();}
  }
  async function changePeriodByDirection(direction){
    const periods=sortedPeriods(),current=selectedPeriod(),index=periods.findIndex(period=>period.start===current.start),target=periods[index+direction];
    if(target){await changePeriod(target.start);return;}
    if(state.demoMode){toast("Mode Demo menyediakan dua periode contoh: bulan berjalan dan bulan sebelumnya.","info",5000);return;}
    await ensureAndChangePeriod(direction<0?addDaysISO(current.start,-1):addDaysISO(current.end,1));
  }
  async function changePeriod(nextStart){
    state.currentPeriodStart=nextStart;savePeriodOverrideStart(nextStart);
    state.transactionVisibleCount=50;
    renderPeriodLabel();
    showLoading("Memuat periode…");
    try{
      await loadTransactionsForCurrentPeriod();
      renderAll();
      window.dispatchEvent(new CustomEvent("acms:period-change",{detail:{periodStart:selectedPeriod().start}}));
    }catch(error){toast(safeErrorText("period.load",error,"Periode gagal dimuat."),"error",7000);}finally{hideLoading();}
  }

  let loginAttemptPromise=null;
  let registrationAttemptPromise=null;
  let registrationResumeEmail="";
  let pendingAuthVerification=null;
  let pendingAuthVerificationPromise=null;
  let pendingAuthVerificationRetryTimer=null;
  let pendingAuthVerificationRetryIndex=0;

  function authRuntimeOnline(){return typeof navigator==="undefined"||navigator.onLine!==false;}
  function pendingAuthNoticeNode(source=pendingAuthVerification?.source||"login"){return el(source==="registration"?"registrationNotice":"loginNotice");}
  function writePendingAuthNotice(message,source=pendingAuthVerification?.source||"login"){const node=pendingAuthNoticeNode(source);if(!node)return;node.textContent=String(message||"");node.classList.remove("hidden");}
  function clearPendingAuthVerificationRetry({resetIndex=true}={}){if(pendingAuthVerificationRetryTimer){clearTimeout(pendingAuthVerificationRetryTimer);pendingAuthVerificationRetryTimer=null;}if(resetIndex)pendingAuthVerificationRetryIndex=0;}
  function schedulePendingAuthVerificationRetry({immediate=false,reset=false}={}){
    if(reset)clearPendingAuthVerificationRetry({resetIndex:true});
    if(!pendingAuthVerification||!state.session?.access_token||!state.api)return false;
    if(!authRuntimeOnline()){writePendingAuthNotice("Sesi sudah tersimpan. Arbor Vitae menunggu koneksi kembali untuk menyelesaikan verifikasi tanpa mengirim ulang kata sandi.");return false;}
    if(pendingAuthVerificationPromise||pendingAuthVerificationRetryTimer)return true;
    if(pendingAuthVerificationRetryIndex>=AUTH_VERIFY_RETRY_DELAYS_MS.length){writePendingAuthNotice("Sesi tetap tersimpan, tetapi verifikasi belum stabil. Coba lagi saat koneksi membaik; akun atau kata sandi tidak akan dikirim ulang.");return false;}
    const delay=immediate?0:AUTH_VERIFY_RETRY_DELAYS_MS[pendingAuthVerificationRetryIndex];
    pendingAuthVerificationRetryIndex+=1;
    pendingAuthVerificationRetryTimer=setTimeout(()=>{
      pendingAuthVerificationRetryTimer=null;
      retryPendingAuthVerification().catch(error=>{if(classifyLoginAttemptError(error)!=="transient")reportError("auth.session.pending-verification",error);});
    },delay);
    return true;
  }

  function syncRegistrationPostCreateUi(){
    const pendingSession=Boolean(pendingAuthVerification&&state.session?.access_token),resumeSession=Boolean(!pendingSession&&registrationResumeEmail);
    const form=el("registrationForm"),button=el("registrationButton");
    form?.setAttribute("data-registration-state",pendingSession?"VERIFYING_CREATED_ACCOUNT":resumeSession?"RESUMING_CREATED_ACCOUNT":"READY");
    const emailInput=el("registrationEmail"),referralInput=el("registrationReferralCode"),passwordInput=el("registrationPassword"),confirmInput=el("registrationPasswordConfirm");
    if(emailInput)emailInput.disabled=pendingSession||resumeSession;
    if(referralInput)referralInput.disabled=pendingSession||resumeSession;
    if(passwordInput)passwordInput.disabled=pendingSession;
    if(confirmInput)confirmInput.disabled=pendingSession;
    if(button){
      const label=pendingSession?"Verifikasi Sesi":resumeSession?"Lanjutkan Pendaftaran":"Buat Akun Arbor Vitae";
      button.dataset.originalText=label;
      if(!button.disabled)button.textContent=label;
    }
  }

  function classifyLoginAttemptError(error){
    const status=Number(error?.status||0);
    const code=String(error?.details?.error_code||error?.details?.code||error?.code||"").trim().toLowerCase();
    const name=String(error?.name||"");
    const message=String(error?.message||"").toLowerCase();
    if(code==="invalid_credentials"||/invalid login credentials|invalid credentials/.test(message))return "invalid_credentials";
    if(code==="email_not_confirmed"||/email.*not.*confirmed/.test(message))return "email_not_confirmed";
    if(code==="acms_auth_identity_mismatch")return "identity_mismatch";
    if(status===429)return "rate_limited";
    if(isExplicitSessionRejection(error))return "session_rejected";
    if([408,500,502,503,504].includes(status))return "transient";
    if(code==="acms_auth_network_timeout"||name==="AbortError")return "transient";
    if(name==="TypeError"&&/(?:failed to fetch|networkerror|network request failed|load failed|fetch failed|connection)/.test(message))return "transient";
    return "other";
  }

  async function withOneTransientLoginRetry(operation){
    let lastError=null;
    for(let attempt=0;attempt<2;attempt+=1){
      try{return await operation(attempt);}
      catch(error){
        lastError=error;
        if(attempt>0||classifyLoginAttemptError(error)!=="transient")throw error;
        await new Promise(resolve=>setTimeout(resolve,350));
      }
    }
    throw lastError;
  }

  function assertCompleteLoginSession(session){
    if(!session?.access_token||!session?.refresh_token||!session?.user?.id){
      throw Object.assign(new Error("Sesi login dari layanan autentikasi tidak lengkap."),{code:"ACMS_AUTH_LOGIN_INCOMPLETE"});
    }
    return session;
  }

  function stagePendingAuthVerification({expectedUserId,onVerified,source="login"}={}){
    const expected=String(expectedUserId||state.session?.user?.id||"").trim();
    if(!state.session?.access_token||!expected)return false;
    clearPendingAuthVerificationRetry({resetIndex:true});
    pendingAuthVerification={expectedUserId:expected,onVerified:typeof onVerified==="function"?onVerified:null,source};
    schedulePendingAuthVerificationRetry();
    return true;
  }

  async function retryPendingAuthVerification(){
    if(!pendingAuthVerification||!state.session?.access_token||!state.api)return false;
    if(pendingAuthVerificationPromise)return pendingAuthVerificationPromise;
    pendingAuthVerificationPromise=(async()=>{
      const pending=pendingAuthVerification;
      try{
        const verified=await withOneTransientLoginRetry(()=>state.api.getUser(state.session.access_token));
        if(!verified?.id||verified.id!==pending.expectedUserId)throw Object.assign(new Error("Identitas sesi login tidak dapat diverifikasi."),{code:"ACMS_AUTH_IDENTITY_MISMATCH"});
        state.user=verified;state.session={...state.session,user:verified};saveSession(state.session);pendingAuthVerification=null;clearPendingAuthVerificationRetry({resetIndex:true});
        if(pending.onVerified)await pending.onVerified();
        return true;
      }catch(error){
        const kind=classifyLoginAttemptError(error);
        if(["invalid_credentials","email_not_confirmed","identity_mismatch","session_rejected"].includes(kind)){pendingAuthVerification=null;clearPendingAuthVerificationRetry({resetIndex:true});clearSession();}
        throw error;
      }
    })().finally(()=>{pendingAuthVerificationPromise=null;if(pendingAuthVerification)schedulePendingAuthVerificationRetry();});
    return pendingAuthVerificationPromise;
  }

  async function authenticateExistingAccount(email,password){
    const epoch=authSessionEpoch;
    const session=assertCompleteLoginSession(await withOneTransientLoginRetry(()=>state.api.signIn(email,password)));
    if(epoch!==authSessionEpoch)throw Object.assign(Error("Sesi berubah saat masuk."),{code:"ACMS_AUTH_SESSION_CHANGED"});
    state.session=session;
    state.user=null;
    // Password grant has succeeded, but app identity remains locked until /auth/v1/user verifies it. Persist the provisional session before the secondary
    // identity check so a temporary /auth/v1/user outage is not mislabelled as bad credentials.
    saveSession(state.session);const loginEpoch=authSessionEpoch;
    try{
      const verified=await withOneTransientLoginRetry(()=>state.api.getUser(state.session?.access_token||session.access_token));
      if(loginEpoch!==authSessionEpoch)throw Object.assign(Error("Sesi berubah saat diverifikasi."),{code:"ACMS_AUTH_SESSION_CHANGED"});
      const activeSession=state.session?.access_token?state.session:session;
      if(!verified?.id||verified.id!==session.user.id||activeSession?.user?.id&&activeSession.user.id!==session.user.id){
        throw Object.assign(new Error("Identitas sesi login tidak dapat diverifikasi."),{code:"ACMS_AUTH_IDENTITY_MISMATCH"});
      }
      state.user=verified;
      state.session={...activeSession,user:verified};
      saveSession(state.session);
      return state.session;
    }catch(error){
      try{error.acmsPasswordGrantAccepted=true;}catch{}
      throw error;
    }
  }

  function loginFailureText(kind,error){
    if(kind==="invalid_credentials")return "Email atau kata sandi tidak cocok. Periksa kembali tanpa membuat ulang akun.";
    if(kind==="email_not_confirmed")return "Email akun belum dikonfirmasi. Selesaikan konfirmasi email sebelum masuk.";
    if(kind==="rate_limited")return "Terlalu banyak percobaan login. Tunggu sebentar lalu coba kembali.";
    if(kind==="transient")return "Koneksi ke layanan login sedang tidak stabil. Coba lagi.";
    if(kind==="identity_mismatch"||kind==="session_rejected")return "Sesi login tidak dapat diverifikasi. Silakan masuk kembali.";
    return safeErrorText("auth.login",error,"Autentikasi gagal.");
  }

  function bindEvents(){
    el("credentialChangeForm")?.addEventListener("submit",submitCredentialChange);
    el("recoveryPasswordForm")?.addEventListener("submit",submitRecoveryPassword);
    el("openRecoveryKeyLayerButton")?.addEventListener("click",()=>{
      const layer=el("recoveryPasswordLayer");
      const open=Boolean(layer?.classList.contains("hidden"));
      setRecoveryKeyLayer(open);
    });
    window.addEventListener("acms:forgot-password-visibility",event=>{
      if(event.detail?.open){
        prepareRecoveryPasswordForm();
        requestAnimationFrame(()=>el("credentialChangeOldEmail")?.focus());
      }else{
        clearCredentialChangeSensitiveFields();
        clearRecoveryPasswordSensitiveFields();
        setRecoveryKeyLayer(false);
      }
    });
    el("openRegistrationButton")?.addEventListener("click",()=>{const email=String(el("loginEmail")?.value||"").trim();if(el("registrationEmail")&&email)el("registrationEmail").value=email;el("registrationError")?.classList.add("hidden");el("registrationNotice")?.classList.add("hidden");showRegistration();requestAnimationFrame(()=>el("registrationEmail")?.focus());});
    el("registrationBackToLoginButton")?.addEventListener("click",()=>{const email=String(el("registrationEmail")?.value||"").trim();if(el("loginEmail")&&email)el("loginEmail").value=email;["registrationPassword","registrationPasswordConfirm"].forEach(id=>{if(el(id))el(id).value="";});showLogin();});
    all("[data-recovery-key-manage]").forEach(button=>button.addEventListener("click",manageAccountRecoveryKey));
    el("registrationForm")?.addEventListener("submit",async event=>{
      event.preventDefault();
      if(registrationAttemptPromise)return;
      const button=el("registrationButton"),box=el("registrationError"),notice=el("registrationNotice");box?.classList.add("hidden");notice?.classList.add("hidden");
      if(!authRuntimeOnline()){if(notice){notice.textContent=pendingAuthVerification&&state.session?.access_token?"Akun Arbor Vitae sudah dibuat dan sesi tersimpan. Arbor Vitae menunggu koneksi kembali untuk memverifikasi sesi tanpa membuat akun ulang.":"Perangkat sedang offline. Pendaftaran belum dikirim; data formulir tetap dapat dilanjutkan saat koneksi kembali.";notice.classList.remove("hidden");}return;}
      if(pendingAuthVerification&&state.session?.access_token){
        clearPendingAuthVerificationRetry({resetIndex:true});
        setButtonBusy(button,true,"Memverifikasi…");
        try{await retryPendingAuthVerification();}
        catch(error){if(!pendingAuthVerification)registrationResumeEmail="";if(notice){notice.textContent=classifyLoginAttemptError(error)==="transient"?"Akun tetap sudah dibuat dan sesi sementara aman. Verifikasi akan dicoba lagi saat perangkat kembali online atau saat Anda menekan tombol ini.":loginFailureText(classifyLoginAttemptError(error),error);notice.classList.remove("hidden");}}
        finally{setButtonBusy(button,false);syncRegistrationPostCreateUi();}
        return;
      }
      const email=String(el("registrationEmail")?.value||"").trim().toLowerCase(),password=String(el("registrationPassword")?.value||""),confirm=String(el("registrationPasswordConfirm")?.value||""),referralInput=String(el("registrationReferralCode")?.value||"").trim().toUpperCase();
      if(password.length<8){if(box){box.textContent="Kata sandi minimal 8 karakter.";box.classList.remove("hidden");}return;}
      if(password!==confirm){if(box){box.textContent="Konfirmasi kata sandi tidak sama.";box.classList.remove("hidden");}return;}
      setButtonBusy(button,true,"Mendaftarkan…");
      registrationAttemptPromise=(async()=>{try{
        const result=await secureSelfRegistrationRequest({email,password,confirmation:confirm,referral_code:referralInput,resume_session:registrationResumeEmail===email});
        const sessionSource=result?.session&&typeof result.session==="object"?result.session:null;
        if(result?.session_ready!==false&&sessionSource&&result?.auto_confirmed!==true)throw Object.assign(new Error("Akun belum memperoleh status auto-confirm yang valid."),{code:"REGISTRATION_SESSION_NOT_READY"});
        const finishRegistration=async()=>{
          registrationResumeEmail="";
          ["registrationPassword","registrationPasswordConfirm"].forEach(id=>{if(el(id))el(id).value="";});
          if(el("registrationReferralCode"))el("registrationReferralCode").value="";
          syncRegistrationPostCreateUi();
          await completeArborRegistrationToLogin({email,notice});
        };
        if(sessionSource?.access_token&&sessionSource?.refresh_token&&sessionSource?.user?.id){
          const session=assertCompleteLoginSession(state.api.normalizeSession(sessionSource));state.session=session;saveSession(state.session);
          if(result?.session_ready===false||sessionSource?.verified===false){
            state.user=null;
            stagePendingAuthVerification({expectedUserId:session.user.id,onVerified:finishRegistration,source:"registration"});
            syncRegistrationPostCreateUi();
            if(notice){notice.textContent="Akun Arbor Vitae berhasil dibuat. Arbor Vitae sedang menyelesaikan verifikasi sesi; akun tidak akan dibuat ulang. Tekan Verifikasi Sesi jika koneksi sudah stabil.";notice.classList.remove("hidden");}
            return;
          }
          state.user=session.user;saveSession(state.session);
        }else if(result?.account_created===true){
          registrationResumeEmail=email;
          syncRegistrationPostCreateUi();
          if(notice){notice.textContent="Akun Arbor Vitae sudah berhasil dibuat. Lanjutkan pendaftaran untuk memulihkan sesi yang sama; Arbor Vitae tidak akan membuat akun kedua.";notice.classList.remove("hidden");}
          return;
        }else if(result?.recovery_pending){
          registrationResumeEmail="";
          if(notice){notice.textContent=String(result?.message||"Status pembuatan akun Arbor Vitae belum dapat dikonfirmasi. Coba lagi saat koneksi stabil; Arbor Vitae akan memulihkan akun yang sudah ada dengan aman.");notice.classList.remove("hidden");}
          return;
        }else throw Object.assign(new Error("Akun belum memperoleh sesi auto-confirm yang valid."),{code:"REGISTRATION_SESSION_NOT_READY"});
        if(result?.referral?.status==="PENDING_RETRY")toast("Akun berhasil dibuat. Referral akan dikunci ulang secara idempoten saat layanan kembali stabil.","warning",7500);
        if(result?.referral?.status==="INVALID")toast("Akun berhasil dibuat, tetapi kode referral tidak dapat diterapkan.","warning",7000);
        await finishRegistration();
      }catch(error){
        const code=String(error?.code||"").toUpperCase(),accountCreated=error?.details?.account_created===true,retryAfter=Number(error?.details?.retry_after||0);
        if(accountCreated)registrationResumeEmail=email;
        if(!pendingAuthVerification&&classifyLoginAttemptError(error)!=="transient"&&!accountCreated&&code!=="REGISTRATION_TIMEOUT"&&code!=="REGISTRATION_UNREACHABLE")registrationResumeEmail="";
        syncRegistrationPostCreateUi();
        if(box){box.textContent=accountCreated?"Akun Arbor Vitae sudah berhasil dibuat. Lanjutkan untuk menyelesaikan sesi yang sama; Arbor Vitae tidak akan membuat akun kedua.":code==="REFERRAL_CODE_INVALID"||code==="REFERRAL_CODE_NOT_FOUND"?"Kode referral tidak valid atau tidak ditemukan. Periksa kode atau kosongkan kolom referral.":code==="PASSWORD_POLICY_REJECTED"?"Kata sandi belum memenuhi kebijakan keamanan. Gunakan kombinasi huruf besar, huruf kecil, angka, dan simbol.":code==="RATE_LIMITED"?`Terlalu banyak percobaan. Coba kembali${retryAfter?` dalam ${retryAfter} detik`:" beberapa saat lagi"}.`:code==="REGISTRATION_CONFLICT"?"Akun tidak dapat dipulihkan dengan kredensial ini. Gunakan halaman Masuk atau pemulihan sandi.":code==="REGISTRATION_TIMEOUT"||code==="REGISTRATION_UNREACHABLE"||code==="REGISTRATION_OFFLINE"?"Koneksi pendaftaran belum stabil. Coba kembali saat online; bila akun sudah terbentuk, Arbor Vitae akan memulihkannya tanpa duplikasi.":safeErrorText("auth.signup",error,"Pendaftaran belum berhasil.");box.classList.remove("hidden");}
      }})().finally(()=>{registrationAttemptPromise=null;setButtonBusy(button,false);syncRegistrationPostCreateUi();});
      await registrationAttemptPromise;
    });
    el("loginForm").addEventListener("submit",async event=>{
      event.preventDefault();
      if(loginAttemptPromise)return;
      window.ACMSBootExperience?.requestPreferredFullscreen?.();
      const button=el("loginButton"),box=el("loginError"),notice=el("loginNotice");
      captureLauncherAppearanceFromAuth();
      box.classList.add("hidden");notice?.classList.add("hidden");
      if(!authRuntimeOnline()){if(notice){notice.textContent=pendingAuthVerification&&state.session?.access_token?"Login Arbor Vitae sudah diterima dan sesi tersimpan. Arbor Vitae menunggu koneksi kembali untuk verifikasi tanpa mengirim ulang kata sandi.":"Perangkat sedang offline. Login belum dikirim; sambungkan kembali lalu tekan Masuk.";notice.classList.remove("hidden");}return;}
      setButtonBusy(button,true,"Memeriksa…");
      if(pendingAuthVerification&&state.session?.access_token){
        clearPendingAuthVerificationRetry({resetIndex:true});
        loginAttemptPromise=retryPendingAuthVerification().catch(error=>{
          const kind=classifyLoginAttemptError(error);
          if(notice){notice.textContent=kind==="transient"?"Login sudah diterima. Verifikasi sesi tetap tersimpan dan akan dicoba lagi saat online/fokus, tanpa mengirim ulang kata sandi.":loginFailureText(kind,error);notice.classList.remove("hidden");}
        });
        try{await loginAttemptPromise;}finally{loginAttemptPromise=null;setButtonBusy(button,false);}
        return;
      }
      loginAttemptPromise=(async()=>{
        let authenticated=false;
        try{
          const email=el("loginEmail").value.trim(),password=el("loginPassword").value;
          await authenticateExistingAccount(email,password);
          authenticated=true;
          state.demoMode=loadDemoModeFlag();
          el("loginPassword").value="";
          await enterAuthenticatedLauncher({silent:false});
        }catch(error){
          const kind=classifyLoginAttemptError(error),passwordGrantAccepted=Boolean(error?.acmsPasswordGrantAccepted);
          if(passwordGrantAccepted&&kind==="transient"){
            if(state.session?.access_token){saveSession(state.session);state.user=null;}
            const finishAcceptedLogin=async()=>{
              state.demoMode=loadDemoModeFlag();el("loginPassword").value="";
              await enterAuthenticatedLauncher({silent:false});
            };
            stagePendingAuthVerification({expectedUserId:state.session?.user?.id,onVerified:finishAcceptedLogin,source:"login"});
            if(notice){notice.textContent="Login diterima, tetapi verifikasi sesi sedang terganggu. ACMS akan mencoba lagi saat perangkat online/fokus, atau tekan Masuk lagi—kata sandi tidak dikirim ulang.";notice.classList.remove("hidden");}
            else{box.textContent="Login diterima; verifikasi sesi akan dicoba ulang tanpa mengirim kata sandi.";box.classList.remove("hidden");}
            return;
          }
          if(!authenticated&&["invalid_credentials","email_not_confirmed","identity_mismatch","session_rejected"].includes(kind))clearSession();
          box.textContent=loginFailureText(kind,error);
          box.classList.remove("hidden");
        }
      })();
      try{await loginAttemptPromise;}finally{loginAttemptPromise=null;setButtonBusy(button,false);}
    });
    async function performTrueLogout(options={}){
      window.ArborSurface?.suspendCompanion?.();
      const fromHistory=options?.fromHistory===true;
      const token=state.session?.access_token||null;
      let remoteSignOutFailed=false;
      try{if(token)await window.ACMSReminder?.disableBackgroundPush?.({reason:"logout",unsubscribeBrowser:false});}
      catch(error){reportError("background-reminder.logout",error);}
      try{if(token&&maintainerUnlockToken)await lockSystemMaintainer({notifyServer:true});}
      catch(error){reportError("system-maintainer.lock",error);}
      try{if(token)await state.api.signOut(token);}
      catch(error){remoteSignOutFailed=true;reportError("auth.logout.remote",error);}
      finally{clearSession();showLogin();if(!fromHistory)backToLoginHistory();}
      if(remoteSignOutFailed){
        console.warn("ACMS logout server tidak dapat dikonfirmasi; akses lokal telah dihapus.");
        toast("Sesi lokal sudah dihapus, tetapi logout server tidak dapat dikonfirmasi. Silakan coba masuk kembali saat koneksi stabil.","warning",7500);
      }
    }
    el("paymentProofForm")?.addEventListener("submit",async event=>{
      event.preventDefault();const button=el("paymentProofSubmitButton"),box=el("paymentGateError");box?.classList.add("hidden");
      const file=el("paymentProofFile")?.files?.[0];if(!file){if(box){box.textContent="Pilih bukti pembayaran terlebih dahulu.";box.classList.remove("hidden");}return;}
      if(file.size>3*1024*1024){if(box){box.textContent="Ukuran bukti pembayaran maksimal 3 MB.";box.classList.remove("hidden");}return;}
      const form=new FormData();form.set("display_name",String(el("paymentProofName")?.value||"").trim());form.set("phone",String(el("paymentProofPhone")?.value||"").trim());form.set("note",String(el("paymentProofNote")?.value||"").trim());form.set("proof",file,file.name||"proof");
      setButtonBusy(button,true,"Mengirim…");
      try{const data=await paymentGateRequest("/api/payment/proof",{method:"POST",body:form});renderPaymentSubmission(data?.submission||null,{canUpload:false});if(el("paymentProofFile"))el("paymentProofFile").value="";toast("Bukti pembayaran berhasil dikirim.","success",5000);}
      catch(error){if(box){box.textContent=safeErrorText("payment.proof",error,"Bukti pembayaran belum dapat dikirim.");box.classList.remove("hidden");}}
      finally{setButtonBusy(button,false);}
    });
    el("paymentGateLogoutButton")?.addEventListener("click",()=>{void performTrueLogout();});
    el("paymentGateRefreshButton")?.addEventListener("click",()=>void refreshPaymentGateAccess());
    function performTrustedExit(){
      const userId=state.user?.id||null;
      const trusted=Boolean(userId&&window.ACMS_PRIVACY?.isTrustedDeviceEnabledForUser?.(userId));
      if(!trusted){toast("Tutup ACMS dengan Simpan login memerlukan perangkat tepercaya. Aktifkan Simpan login terlebih dahulu.","warning",6500);return;}
      if(!setTrustedSessionPersistence(true)){toast("Sesi tepercaya tidak dapat dipertahankan. Silakan periksa penyimpanan browser.","warning",7000);return;}
      clearRuntimeForTrustedExit();
      attemptCloseApplication({trusted:true});
    }
    async function performFullReload(){
      showLoading("Memuat ulang ACMS secara menyeluruh…");
      document.body.classList.add("acms-reload-pending");
      try{
        await fetch("/api/app-hard-refresh",{
          method:"POST",
          cache:"no-store",
          credentials:"same-origin",
          headers:{"Accept":"application/json","X-ACMS-Refresh":"hard"}
        });
      }catch(error){
        reportError("app.hardReload.cache",error);
      }
      try{
        if("caches" in window){
          const keys=await caches.keys();
          await Promise.all(keys.filter(key=>/^acms[-_:]/i.test(String(key))).map(key=>caches.delete(key)));
        }
      }catch(error){
        reportError("app.hardReload.cacheStorage",error);
      }
      try{
        if("serviceWorker" in navigator){
          const registrations=await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map(registration=>registration.update().catch(()=>null)));
        }
      }catch(error){
        reportError("app.hardReload.serviceWorker",error);
      }
      requestAnimationFrame(()=>window.setTimeout(()=>window.location.reload(),120));
    }
    async function syncCurrentData(){
      const buttons=[el("sidebarSyncDataButton"),el("settingsSyncDataButton")].filter(Boolean);
      buttons.forEach(button=>setButtonBusy(button,true,"Sinkronisasi…"));
      try{await loadAllData({keepPeriod:true});toast("Data ACMS berhasil disinkronkan.","success",3500);}
      catch(error){toast(safeErrorText("data.sync",error,"Data ACMS gagal disinkronkan."),"error",7000);}
      finally{buttons.forEach(button=>setButtonBusy(button,false));}
    }
    async function clearAcmsWorkspaceForServiceExit(){
      const token=state.session?.access_token||null;
      try{if(token&&maintainerUnlockToken)await lockSystemMaintainer({notifyServer:true});}
      catch(error){reportError("system-maintainer.service-exit",error);}
      if(state.demoMode)saveDemoModeFlag(false);
      if(state.realApi)state.api=state.realApi;
      state.demoMode=false;state.demoDataset=null;state.demoReturnPeriodStart=null;state.realApi=null;
      window.ACMS_PRIVACY?.lock?.();
      maintainerUnlockToken="";
      state.settings=null;
      state.accounts=[];state.categories=[];state.recurring=[];state.transactions=[];state.periodBalances=[];state.periods=[];state.periodChangeDraft=null;state.periodDeleteDraft=null;
      state.editingTransactionId=null;state.transactionVisibleCount=50;clearAssetUrls();state.transactionCache.clear();companionMutationReceipts.clear();
      ["summaryCards","accountCards","balancePieChart","expenseBarChart","dailyLineChart","recurringCompliance","recentTransactions","transactionTable","monthlyBalanceTable","reportContent","accountSettingsList","categorySettingsList","recurringSettingsList","personalizationWelcomeBanner","periodStatusBanner","planningStatusNotice","debtSummaryCard"].forEach(id=>el(id)?.replaceChildren());
      el("transactionForm")?.reset();el("generalSettingsForm")?.reset();
      if(el("transactionId"))el("transactionId").value="";
    }
    async function performServiceExit(options={}){
      const fromHistory=options?.fromHistory===true;
      if(!state.user||!state.session){showLogin();return;}
      await clearAcmsWorkspaceForServiceExit();
      const result=await enterAuthenticatedLauncher({silent:true});
      if(!fromHistory&&result?.gated!==true)backToLauncherHistory();
    }
    const appControlHandlers=Object.freeze({
      logout:performTrueLogout,
      serviceExit:performServiceExit,
      trustedExit:performTrustedExit,
      reload:performFullReload,
      sync:syncCurrentData
    });
    window.ACMS_APP_CONTROL=appControlHandlers;
    const bindAppControl=(id,handler)=>el(id)?.addEventListener("click",handler);
    el("openAcmsWorkspaceButton")?.addEventListener("click",()=>{void openAcmsWorkspace();});
    el("openLearningWorkspaceButton")?.addEventListener("click",()=>{void openLearningWorkspace();});
    all("[data-learning-section]",el("learningWorkspaceView")||document).forEach(button=>button.addEventListener("click",()=>{const section=button.dataset.learningSection;if(section==="sinaps")void openRuangSinaps();else setLearningSection(section);}));
    el("learningBlockSelect")?.addEventListener("change",event=>{state.learningBlockId=String(event.target.value||"");state.learningSubject=null;writeLearningBlockPreference(state.learningBlockId);renderLearningCatalog();});
    el("learningSearchInput")?.addEventListener("input",renderLearningCatalog);
    el("learningEncephalonSearchInput")?.addEventListener("input",renderEncephalonLibraryShell);
    el("learningEncephalonAdminAddBookButton")?.addEventListener("click",openEncephalonAdminAddBook);
    all('input[name="learningEncephalonSourceMode"]').forEach(input=>input.addEventListener("change",syncEncephalonSourceMode));
    syncEncephalonSourceMode();
    el("learningEncephalonAdminAddBookDialog")?.addEventListener("cancel",event=>{
      if(!encephalonUploadBusy)return;
      event.preventDefault();void cancelEncephalonUpload();
    });
    el("learningEncephalonBookUploadCancel")?.addEventListener("click",()=>{void cancelEncephalonUpload();});
    el("learningEncephalonOpenCreatedBook")?.addEventListener("click",event=>{
      const bookId=event.currentTarget.dataset.bookId;
      el("learningEncephalonAdminAddBookDialog")?.close();
      void openEncephalonBook(bookId);
    });
    el("learningEncephalonAddBookForm")?.addEventListener("submit",event=>{void submitEncephalonAdminBook(event);});
    el("learningCompanionFeatureButton")?.addEventListener("click",()=>{void openLearningCompanion();});
    el("learningBottomCompanion")?.addEventListener("click",()=>{void openLearningCompanion();});
    el("learningCharacterButton")?.addEventListener("click",event=>{event.stopPropagation();toggleLearningCharacterMenu();});
    all("[data-learning-character]",el("learningCharacterMenu")||document).forEach(option=>option.addEventListener("click",()=>{setLearningCharacter(option.dataset.learningCharacter);}));
    document.addEventListener("click",event=>{const picker=el("learningCharacterButton")?.closest(".learning-character-picker");if(picker&&!picker.contains(event.target))closeLearningCharacterMenu();});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!el("learningCharacterMenu")?.classList.contains("hidden")){closeLearningCharacterMenu();el("learningCharacterButton")?.focus({preventScroll:true});}});
    el("learningBottomActivation")?.addEventListener("click",openLearningActivationShortcut);
    el("learningOpenAdministratorButton")?.addEventListener("click",()=>{void openLearningAdministrator();});
    el("learningFocusBlockSettingsButton")?.addEventListener("click",()=>{setLearningSection("home");requestAnimationFrame(()=>el("learningBlockSelect")?.focus({preventScroll:false}));});
    el("openLearningActivationButton")?.addEventListener("click",()=>{if(state.access?.services?.learning?.allowed===true)setLearningSection("sinaps");else showLearningActivation();});
    el("learningActivationBackButton")?.addEventListener("click",returnLearningActivationToWorkspace);
    el("learningWorkspaceBackButton")?.addEventListener("click",()=>{try{history.back();}catch(error){reportError("arbor.learning.back",error);if(state.user&&state.session)void enterAuthenticatedLauncher({silent:true});else showLogin();}});
    el("learningActivationToken")?.addEventListener("input",event=>{event.target.value=normalizeLearningToken(event.target.value);});
    el("learningActivationForm")?.addEventListener("submit",event=>{void activateLearningAccess(event);});
    el("launcherLogoutButton")?.addEventListener("click",appControlHandlers.logout);
    window.addEventListener("popstate",event=>{
      const target=readArborNavigation(event.state);
      if(!target)return;
      if(target.screen==="login"){
        if(state.user||state.session)void performTrueLogout({fromHistory:true});
        else showLogin();
        return;
      }
      if(target.screen==="learning"){const readerDiscussion=window.ArborDocumentReader?.getDiscussionContext?.();if(document.body.classList.contains("learning-companion-direct-mode"))closeLearningCompanionDirect({navigateBack:false});if(readerDiscussion&&window.ArborSurface?.getCurrent?.()==='learning')return;const section=state.learningReturnSection||target.section||learningCompanionReturnSection||"home";state.learningReturnSection=null;void openLearningWorkspace({historyMode:"none",section});return;}
      if(target.screen==="learningCompanion"){void openLearningCompanion({historyMode:"none"});return;}
      if(!state.user||!state.session){showLogin();writeArborNavigation("login",{mode:"replace"});return;}
      if(target.screen==="launcher"){
        if(!el("appView")?.classList.contains("hidden"))void performServiceExit({fromHistory:true});
        else void enterAuthenticatedLauncher({silent:true});
        return;
      }
      if(target.screen==="acms"){void openAcmsWorkspace({historyMode:"none"});return;}
      if(target.screen==="learningActivation"){showLearningActivation({historyMode:"none"});return;}
    });
    window.addEventListener("acms:login-appearance-change",syncLauncherAppearanceFromLoginEvent);
    window.addEventListener("acms:focus-background-exit-request",()=>{if(document.body.classList.contains("learning-companion-direct-mode")&&!learningCompanionClosing)closeLearningCompanionDirect({navigateBack:true});});
    document.addEventListener("keydown",(event)=>{if(event.key==="Escape"&&!document.querySelector(".reader-discussion-dialog[open]")&&document.body.classList.contains("learning-companion-direct-mode")&&!learningCompanionClosing){event.preventDefault();closeLearningCompanionDirect({navigateBack:true});}});
    ["logoutButton","sidebarLogoutButton","settingsLogoutButton"].forEach(id=>bindAppControl(id,appControlHandlers.serviceExit));
    ["sidebarTrustedExitButton","settingsTrustedExitButton"].forEach(id=>bindAppControl(id,appControlHandlers.trustedExit));
    ["sidebarRefreshButton","settingsRefreshButton"].forEach(id=>bindAppControl(id,appControlHandlers.reload));
    ["sidebarSyncDataButton","settingsSyncDataButton"].forEach(id=>bindAppControl(id,appControlHandlers.sync));
    el("prevPeriodButton").addEventListener("click",()=>changePeriodByDirection(-1));el("nextPeriodButton").addEventListener("click",()=>changePeriodByDirection(1));el("currentPeriodButton").addEventListener("click",async()=>{clearPeriodOverride();await refreshNetworkTodayISO();await ensureAndChangePeriod(currentNetworkDateISO(),{userOverride:false});});
    el("enterDemoModeButton")?.addEventListener("click",()=>enterDemoMode());el("exitDemoModeButton")?.addEventListener("click",()=>exitDemoMode());
    el("sidebarCollapseButton")?.addEventListener("click",()=>setSidebarCollapsed(true));
    el("sidebarExpandButton")?.addEventListener("click",()=>setSidebarCollapsed(false));
    all(".tab-button").forEach(b=>b.addEventListener("click",()=>setTab(b.dataset.tab)));all("[data-open-tab]").forEach(b=>b.addEventListener("click",()=>setTab(b.dataset.openTab)));
    el("accountCards")?.addEventListener("click",event=>{const button=event.target.closest("[data-dashboard-edit-account]");if(!button)return;event.preventDefault();event.stopPropagation();openTreasuryQuickActions(button.dataset.dashboardEditAccount);});
    el("closeTreasuryQuickActionsButton")?.addEventListener("click",closeTreasuryQuickActions);
    el("cancelTreasuryQuickActionsButton")?.addEventListener("click",closeTreasuryQuickActions);
    el("treasuryQuickActionsModal")?.addEventListener("click",event=>{if(event.target===event.currentTarget)closeTreasuryQuickActions();});
    el("treasuryQuickManageButton")?.addEventListener("click",()=>openDashboardTreasurySettings(dashboardTreasuryActionId));
    el("treasuryQuickPlanningButton")?.addEventListener("click",()=>{
      const targetId=String(dashboardTreasuryActionId||"").trim();
      if(!targetId)return;
      closeTreasuryQuickActions();
      const direct=window.ACMS_FINANCE_PLANNING?.openPlanningEditor;
      if(typeof direct==="function"){void direct(targetId);return;}
      openDashboardTreasurySettings(targetId,{planning:true});
    });
    el("treasuryQuickEditBalanceButton")?.addEventListener("click",()=>openDashboardTreasuryBalanceEditor(dashboardTreasuryActionId));
    el("treasuryQuickArchiveButton")?.addEventListener("click",async()=>{try{await archiveDashboardTreasury(dashboardTreasuryActionId);}catch(error){toast(safeErrorText("treasury.archive",error,"Treasury gagal diarsipkan."),"error",7000);}});
    el("treasuryQuickDeleteButton")?.addEventListener("click",async()=>{try{await deleteDashboardTreasury(dashboardTreasuryActionId);}catch(error){toast(safeErrorText("treasury.delete",error,"Treasury tidak dapat dihapus."),"error",7000);}});
    el("transactionType").addEventListener("change",updateTransactionFormVisibility);el("transactionDate")?.addEventListener("change",event=>{const period=selectedPeriod();saveTransactionDateOverride(event.target.value,period?.start);});el("transactionForm").addEventListener("submit",saveTransaction);el("clearTransactionButton").addEventListener("click",()=>clearTransactionForm());el("cancelEditButton").addEventListener("click",()=>clearTransactionForm({preserveDate:true}));el("transactionSearch").addEventListener("input",()=>{state.transactionVisibleCount=50;renderTransactionTable();});el("transactionTypeFilter").addEventListener("change",()=>{state.transactionVisibleCount=50;renderTransactionTable();});el("transactionTable").addEventListener("click",event=>{const b=event.target.closest("[data-action]");if(!b)return;if(b.dataset.action==="edit-transaction")editTransaction(b.dataset.id);if(b.dataset.action==="delete-transaction")deleteTransaction(b.dataset.id);if(b.dataset.action==="load-more-transactions"){state.transactionVisibleCount+=50;renderTransactionTable();}});
    el("saveOpeningBalancesButton").addEventListener("click",saveOpeningBalances);el("saveActualBalancesButton").addEventListener("click",saveActualBalances);el("finalizePeriodButton").addEventListener("click",finalizePeriod);
    el("exportPeriodXlsxButton")?.addEventListener("click",()=>exportTransactionsXlsx("period"));el("exportPeriodCsvButton").addEventListener("click",()=>{const p=selectedPeriod();downloadFile(`ACMS_Transaksi_${p.start}_${p.end}.csv`,transactionsToCsv(transactionsForPeriod()),"text/csv;charset=utf-8");});el("exportReportXlsxButton")?.addEventListener("click",()=>exportTransactionsXlsx("report"));el("exportReportCsvButton").addEventListener("click",()=>{const p=selectedPeriod();downloadFile(`ACMS_Laporan_Transaksi_${p.start}_${p.end}.csv`,transactionsToCsv(transactionsForPeriod()),"text/csv;charset=utf-8");});
    el("deleteReportPeriodButton")?.addEventListener("click",deleteSelectedReportPeriod);
    el("closePeriodDeleteModalButton")?.addEventListener("click",closePeriodDeleteModal);el("cancelPeriodDeleteButton")?.addEventListener("click",closePeriodDeleteModal);el("previewPeriodDeleteButton")?.addEventListener("click",previewPeriodDeletion);el("confirmPeriodDeleteButton")?.addEventListener("click",applyPeriodDeletion);
    all('input[name="periodDeleteMode"]').forEach(input=>input.addEventListener("change",updatePeriodDeleteModeUi));el("periodDeleteFrom")?.addEventListener("change",updatePeriodDeleteModeUi);el("periodDeleteTo")?.addEventListener("change",updatePeriodDeleteModeUi);el("periodDeleteModal")?.addEventListener("click",event=>{if(event.target===event.currentTarget)closePeriodDeleteModal();});
    el("monthlyBalanceTable")?.addEventListener("input",event=>{if(!event.target.matches('[data-field="actual"]'))return;const row=event.target.closest("[data-balance-row]"),date=row?.querySelector('[data-field="actual-date"]');if(date&&!date.value&&event.target.value.trim()!=="")date.value=selectedPeriod().end;if(date&&event.target.value.trim()==="")date.value="";});
    el("generalSettingsForm").addEventListener("submit",saveGeneralSettings);el("addAccountForm").addEventListener("submit",addAccount);el("addCategoryForm").addEventListener("submit",addCategory);el("addRecurringForm").addEventListener("submit",addRecurring);
    el("adminFeeSettingsForm").addEventListener("submit",saveAdminFeeSettings);
    el("transactionAdminFeeChoices").addEventListener("click",event=>{const button=event.target.closest("[data-admin-fee]");if(button){el("transactionAdminFee").value=button.dataset.adminFee;updateAdminFeePreview();}});
    el("transactionAdminFee").addEventListener("input",updateAdminFeePreview);
    el("transactionAmount").addEventListener("input",updateAdminFeePreview);
    el("closePeriodChangeModalButton")?.addEventListener("click",closePeriodChangeModal);el("cancelPeriodChangeButton")?.addEventListener("click",closePeriodChangeModal);el("applyPeriodChangeButton")?.addEventListener("click",applyPeriodChange);
    el("periodChangeModal")?.addEventListener("click",event=>{if(event.target===event.currentTarget)closePeriodChangeModal();});
    el("periodChangeBalanceRows")?.addEventListener("change",event=>{const row=event.target.closest("[data-period-opening-row]");if(!row)return;const source=row.querySelector('[data-field="period-opening-source"]'),input=row.querySelector('[data-field="period-opening-value"]');if(event.target===source){if(source.value==="actual"&&row.dataset.actual!=="")input.value=row.dataset.actual;else if(source.value==="calculated")input.value=row.dataset.calculated;row.querySelector(".balance-source-note:last-child").textContent=sourceLabel(source.value);}});
    el("periodChangeBalanceRows")?.addEventListener("input",event=>{if(!event.target.matches('[data-field="period-opening-value"]'))return;const row=event.target.closest("[data-period-opening-row]"),source=row?.querySelector('[data-field="period-opening-source"]');if(source){source.value="manual";row.querySelector(".balance-source-note:last-child").textContent=sourceLabel("manual");}});
    el("newAccountIcon")?.addEventListener("change",updateNewAccountIconPreview);
    el("newAccountLogoFile")?.addEventListener("change",event=>{try{validateLogoFile(event.target.files?.[0]);updateFileLabel(event.target,"Pilih logo sendiri (opsional)");}catch(error){event.target.value="";updateFileLabel(event.target,"Pilih logo sendiri (opsional)");toast(safeErrorText("ui.validation",error),"warning",6000);}});
    el("acmsLogoFile")?.addEventListener("change",event=>{try{validateLogoFile(event.target.files?.[0]);updateFileLabel(event.target,"Pilih logo ACMS");}catch(error){event.target.value="";updateFileLabel(event.target,"Pilih logo ACMS");toast(safeErrorText("ui.validation",error),"warning",6000);}});
    el("tab-settings").addEventListener("change",async event=>{
      const iconSelect=event.target.closest('select[data-field="icon_key"]');
      if(iconSelect){
        iconSelect.dataset.catalogSelected="true";
        const row=iconSelect.closest("[data-account-row]"),image=row?.querySelector('[data-role="account-logo-preview"]'),source=row?.querySelector('[data-role="account-logo-source"]'),key=iconSelect.value||"generic";
        if(image){image.src=LOCAL_ICON_PATH(key);image.dataset.fallback=LOCAL_ICON_PATH("generic");}
        if(source)source.textContent=`Logo bawaan dipilih: ${iconLabel(key)} — klik Simpan`;
        return;
      }
      const input=event.target.closest('input[data-field="logo_file"]');
      if(!input)return;
      const row=input.closest("[data-account-row]");
      const button=row?.querySelector('[data-action="upload-account-logo"]');
      try{
        const file=input.files?.[0]||null;
        validateLogoFile(file);
        updateFileLabel(input,"Pilih logo");
        if(!file)return;
        if(!button)throw new Error("Tombol unggah logo tidak ditemukan.");
        await handleSettingsAction(button);
      }catch(error){
        input.value="";
        updateFileLabel(input,"Pilih logo");
        toast(safeErrorText("ui.validation",error),"warning",6000);
      }
    });
    el("tab-settings").addEventListener("click",event=>{const b=event.target.closest("[data-action]");if(b)handleSettingsAction(b);});
    window.addEventListener("acms:tab-change",()=>setTimeout(applyDemoReadOnlyUi,0));
    window.addEventListener("acms:demo-mode-change",()=>setTimeout(applyDemoReadOnlyUi,0));
  }

  function buildCompanionFinanceSnapshot(){
    const summary=summarizePeriod();
    const period=summary.period;
    const loadedRange=transactionRangeForPeriod(period);
    const cloneRows=(rows)=>Array.isArray(rows)?rows.map(row=>({...row})):[];
    return Object.freeze({
      captured_at:new Date().toISOString(),
      loaded_at:financeLoadedAt,
      server_revision:financeSnapshotRevision,
      freshness:financeDataOwner===state.user?.id&&financeLoadedAt?'loaded_snapshot':'not_ready',
      source:"acms-runtime",
      network_refetch:false,
      accounts:Object.freeze(cloneRows(state.accounts)),
      categories:Object.freeze(cloneRows(state.categories)),
      transactions:Object.freeze(cloneRows(state.transactions)),
      period:Object.freeze({...period}),
      periods:Object.freeze(sortedPeriods().map(item=>({...item}))),
      loaded_transaction_range:Object.freeze({...loadedRange}),
      summary:Object.freeze({
        period:Object.freeze({...period}),
        transactions:Object.freeze(cloneRows(summary.transactions)),
        inflow:summary.inflow,
        outflow:summary.outflow,
        net:summary.net,
        valuation:summary.valuation,
        opening:summary.opening,
        theoreticalClosing:summary.theoreticalClosing,
        actualClosing:summary.actualClosing,
        actualComplete:summary.actualComplete,
        reportedClosing:summary.reportedClosing,
        investment:summary.investment,
        metrics:Object.freeze(summary.metrics.map(metric=>Object.freeze({
          account:Object.freeze({id:metric.account.id,name:metric.account.name,kind:metric.account.kind,active:metric.account.active!==false}),
          opening:metric.opening,externalIn:metric.externalIn,externalOut:metric.externalOut,transferIn:metric.transferIn,transferOut:metric.transferOut,
          valuation:metric.valuation,theoretical:metric.theoretical,actual:metric.actual,actualDate:metric.actualDate,difference:metric.difference
        })))
      })
    });
  }

  async function requestAIMaintainer(path,{method="GET",body=null,signal,unlockToken=maintainerUnlockToken,expectedUserId=""}={}){
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    const account=state.user.id;
    const session=await state.api.ensureFreshSession();
    if(signal?.aborted)throw new DOMException('Permintaan dibatalkan','AbortError');
    if(state.user?.id!==account||session?.user?.id&&session.user.id!==account)throw Object.assign(new Error('Akun berubah saat permintaan disiapkan.'),{status:401});
    if(expectedUserId&&(state.user?.id!==expectedUserId||session?.user?.id&&session.user.id!==expectedUserId))throw new Error("Akun aktif berubah. Ulangi permintaan dari akun yang sesuai.");
    const token=session?.access_token||"";
    if(!token)throw new Error("Token sesi System Maintainer tidak tersedia.");
    const headers={"Authorization":`Bearer ${token}`,"Accept":"application/json"};
    if(unlockToken)headers["X-ACMS-Maintainer-Unlock"]=String(unlockToken);
    const init={method:String(method||"GET").toUpperCase(),credentials:"same-origin",headers,signal};
    if(body instanceof FormData)init.body=body;
    else if(body!==null&&body!==undefined){headers["Content-Type"]="application/json";init.body=JSON.stringify(body);}
    return fetch(String(path||"/api/maintainer-status"),init);
  }

  async function requestAdminChat(path="/api/admin-chat",{method="GET",body=null,signal}={}){
    return requestAIMaintainer(path,{method,body,signal});
  }

  async function requestAmiChatVault(path="/api/ami-chat-vault",{method="GET",body=null,signal}={}){
    return requestAIMaintainer(path,{method,body,signal,unlockToken:""});
  }

  async function requestCompanionMedia(formData,{signal}={}){
    if(!(formData instanceof FormData))throw new Error("Payload media Companion tidak valid.");
    return requestAIMaintainer("/api/companion-media",{method:"POST",body:formData,signal,unlockToken:""});
  }


  async function stepUpSystemMaintainer(password){
    if(!state.user?.id||!state.user?.email||!state.api)throw new Error("Sesi Administrator tidak tersedia.");
    const currentUserId=String(state.user.id),secret=String(password||"");
    if(!secret)throw new Error("Sandi administrator wajib diisi.");
    const fresh=await state.api.signIn(state.user.email,secret);
    if(!fresh?.access_token||String(fresh?.user?.id||"")!==currentUserId)throw new Error("Step-up authentication tidak cocok dengan akun Administrator aktif.");
    state.session=fresh;state.user=fresh.user;saveSession(fresh);
    return Object.freeze({ok:true,user_id:currentUserId,verified_at:new Date().toISOString()});
  }

  async function unlockSystemMaintainer(password){
    maintainerUnlockToken="";
    await stepUpSystemMaintainer(password);
    const response=await requestAIMaintainer("/api/maintainer-unlock",{method:"POST",unlockToken:""});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok||!/^[0-9a-f]{64}$/.test(String(data.unlock_token||"")))throw Object.assign(new Error(data?.error?.message||"System Maintainer belum dapat dibuka."),{status:response.status});
    maintainerUnlockToken=String(data.unlock_token);
    window.dispatchEvent(new CustomEvent("acms:system-maintainer-unlock-change",{detail:{unlocked:true}}));
    return Object.freeze({ok:true,unlocked:true,verified_at:data.verified_at||new Date().toISOString()});
  }

  async function lockSystemMaintainer({notifyServer=false}={}){
    const token=maintainerUnlockToken;maintainerUnlockToken="";
    window.dispatchEvent(new CustomEvent("acms:system-maintainer-unlock-change",{detail:{unlocked:false}}));
    if(notifyServer&&token){const response=await requestAIMaintainer("/api/maintainer-unlock",{method:"DELETE",unlockToken:token});if(!response.ok)throw new Error("Unlock System Maintainer belum dapat dicabut di server.");}
    return Object.freeze({ok:true,locked:true});
  }

  async function requestCompanionChat(body,{contractVersion,signal}={}){
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    const actor=state.user.id,epoch=authSessionEpoch;
    const readerContext=window.ArborDocumentReader?.getDiscussionContext?.();
    if(!window.ArborSurface?.getCompanionContext?.().allowed)throw new Error('Buka Companion dari layanan aktif.');
    const session=await state.api.ensureFreshSession();
    if(state.user?.id!==actor||authSessionEpoch!==epoch||!window.ArborSurface.getCompanionContext().allowed)throw new Error('Sesi Companion berubah.');
    const token=session?.access_token||"";
    if(!token)throw new Error("Token sesi Companion tidak tersedia.");
    const controller=new AbortController(),relay=()=>controller.abort();
    const changed=()=>{if(state.user?.id!==actor||authSessionEpoch!==epoch||!window.ArborSurface.getCompanionContext().allowed)controller.abort();};
    if(signal?.aborted)controller.abort();else signal?.addEventListener('abort',relay,{once:true});
    window.addEventListener('arbor:companion-context-change',changed);
    try{return await fetch("/api/companion-chat",{
      method:"POST",
      credentials:"same-origin",
      headers:{
        "Content-Type":"application/json",
        "Authorization":`Bearer ${token}`,
        "X-ACMS-Companion-Contract":String(contractVersion||"")
      },
      body:JSON.stringify({...body,...(readerContext?{document_context:readerContext}:{})}),
      signal:controller.signal
    });}finally{signal?.removeEventListener('abort',relay);window.removeEventListener('arbor:companion-context-change',changed);}
  }

  async function requestAccountFeaturePolicy({signal}={}){
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    const session=await state.api.ensureFreshSession();
    const token=session?.access_token||"";
    if(!token)throw new Error("Token sesi kebijakan fitur tidak tersedia.");
    const response=await fetch("/api/account-feature-policy",{method:"GET",credentials:"same-origin",signal,headers:{"Accept":"application/json","Authorization":`Bearer ${token}`}});
    let data=null;try{data=await response.json();}catch{}
    if(!response.ok){const error=new Error(data?.error?.message||`Kebijakan fitur HTTP ${response.status}`);error.status=response.status;error.details=data;throw error;}
    return data||{ok:true};
  }

  async function requestLoginAppearancePreference({method="GET",body=null,signal}={}){
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    const session=await state.api.ensureFreshSession();
    const token=session?.access_token||"";
    if(!token)throw new Error("Token sesi preferensi tampilan tidak tersedia.");
    const verb=String(method||"GET").toUpperCase();
    const headers={"Accept":"application/json","Authorization":`Bearer ${token}`};
    const init={method:verb,credentials:"same-origin",cache:"no-store",signal,headers};
    if(body!==null&&body!==undefined){headers["Content-Type"]="application/json";init.body=JSON.stringify(body);}
    const response=await fetch("/api/account-login-appearance",init);
    let data=null;try{data=await response.json();}catch{}
    if(!response.ok){const error=new Error(data?.error?.message||`Preferensi tampilan HTTP ${response.status}`);error.status=response.status;error.details=data;throw error;}
    return data||{ok:true};
  }

  async function requestBackgroundReminder(path,{body=null,signal}={}){
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    return state.api.withSessionRetry(async(session)=>{
      const token=session?.access_token||"";if(!token)throw new Error("Token sesi background reminder tidak tersedia.");
      const response=await fetch(String(path||"/api/background-reminder/status"),{
        method:body===null||body===undefined?"GET":"POST",credentials:"same-origin",signal,
        headers:{"Accept":"application/json","Authorization":`Bearer ${token}`,...(body===null||body===undefined?{}:{"Content-Type":"application/json"})},
        body:body===null||body===undefined?undefined:JSON.stringify(body)
      });
      let data=null;try{data=await response.json();}catch{}
      if(!response.ok){const error=new Error(data?.error?.message||`Background reminder HTTP ${response.status}`);error.status=response.status;error.details=data;throw error;}
      return data||{ok:true};
    });
  }

  function requestLesson(path,options={}){
    if(!/^\/api\/learning\/lessons\/[a-z0-9-]{1,80}\/[a-z0-9-]{1,80}\/(catalog|consent|materials)(?:\/[0-9a-f-]{36}\/(metadata|cover|view-ticket|upload))?$/.test(path))throw Error('LESSON_REQUEST_INVALID');
    const publishing=String(options.method||'GET').toUpperCase()==='POST'&&path.endsWith('/materials');
    return accessControlRequest(path,{...options,timeoutMs:publishing?360000:90000,expectedUserId:state.user?.id});
  }
  async function requestLessonUpload(path,{body,digest,signal}={}){
    if(!/^\/api\/learning\/lessons\/[a-z0-9-]{1,80}\/[a-z0-9-]{1,80}\/materials\/[0-9a-f-]{36}\/upload\?part=\d+$/.test(path)||!(body instanceof Blob)||body.size>8*1024*1024||!/^[a-f0-9]{64}$/.test(digest))throw Error("LESSON_UPLOAD_INVALID");
    if(!state.user?.id||!state.api)throw Error("Sesi login tidak tersedia.");
    const owner=state.user.id;
    return state.api.withSessionRetry(async session=>{
      if(signal?.aborted||state.user?.id!==owner)throw new DOMException('Unggahan dibatalkan karena sesi berubah.','AbortError');
      const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)abort();const timer=setTimeout(abort,90000);
      try{
        const response=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/octet-stream','X-Arbor-Content-SHA256':digest},body});
        const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error?.message||'Bagian unggahan belum tersimpan.'),{status:response.status,code:data.error?.code});return data;
      }catch(error){
        if(signal?.aborted)throw new DOMException('Unggahan dibatalkan.','AbortError');
        if(error?.name==='AbortError'||error instanceof TypeError)throw Object.assign(Error('Bagian unggahan belum terkonfirmasi. Sistem akan mencoba kembali.'),{status:0,code:'LESSON_UPLOAD_NETWORK',cause:error});
        throw error;
      }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    });
  }

  async function requestLessonResource(path,{method="GET",range=null,as="bytes",signal=null}={}){
    if(!/^\/api\/learning\/lessons\/[a-z0-9-]{1,80}\/[a-z0-9-]{1,80}\/materials\/[0-9a-f-]{36}\/(content|cover)$/.test(path))throw Error("LESSON_RESOURCE_INVALID");
    if(!state.user?.id||!state.api)throw Error("Sesi login tidak tersedia.");
    return state.api.withSessionRetry(async session=>{
      const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});
      if(signal?.aborted)controller.abort();const timer=setTimeout(abort,90000);
      try{
        const response=await fetch(path,{method,cache:"no-store",credentials:"same-origin",signal:controller.signal,headers:{Authorization:`Bearer ${session.access_token}`,...(range?{Range:range}:{})}});
        if(!response.ok){let data=null;try{data=await response.json();}catch{}throw Object.assign(Error(data?.error?.message||"Materi belum dapat diambil."),{status:response.status,code:data?.error?.code});}
        const total=Number(response.headers.get("Content-Range")?.split("/").at(-1)||response.headers.get("Content-Length"));
        if(method==="HEAD")return {totalBytes:total};
        const limit=as==="text"?3*1024*1024:as==="blob"?2*1024*1024:100*1024*1024;
        if(Number(response.headers.get("Content-Length"))>limit)throw Error("LESSON_RESOURCE_TOO_LARGE");
        const reader=response.body.getReader(),parts=[];let size=0;
        try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>limit)throw Error("LESSON_RESOURCE_TOO_LARGE");parts.push(chunk.value);}}finally{await reader.cancel().catch(()=>{});}
        const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
        if(as==="text")return new TextDecoder().decode(bytes);
        if(as==="blob")return new Blob([bytes],{type:response.headers.get("Content-Type")||"application/octet-stream"});
        if(range){const match=String(range).match(/^bytes=(\d+)-(\d+)$/),start=match?Number(match[1]):NaN,end=match?Number(match[2]):NaN;if(response.status!==206||response.headers.get("Content-Range")!==`bytes ${start}-${end}/${total}`||size!==end-start+1)throw Error("LESSON_RANGE_INVALID");return {bytes,totalBytes:total};}
        if(String.fromCharCode(...bytes.subarray(0,5))!=="%PDF-")throw Error("LESSON_PDF_INVALID");
        return bytes.buffer;
      }finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);}
    });
  }

  async function requestLearningDocumentDrive(fileId,{signal}={}){
    const id=String(fileId||"").trim();
    if(!/^[A-Za-z0-9_-]{10,200}$/.test(id))throw new Error("ID Google Drive tidak valid.");
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    return state.api.withSessionRetry(async(session)=>{
      const token=session?.access_token||"";
      if(!token)throw new Error("Token sesi dokumen tidak tersedia.");
      const response=await fetch(`/api/learning/document/drive?file_id=${encodeURIComponent(id)}`,{
        method:"GET",
        credentials:"same-origin",
        cache:"no-store",
        signal,
        headers:{"Accept":"application/pdf","Authorization":`Bearer ${token}`}
      });
      if(!response.ok){
        let data=null;try{data=await response.json();}catch{}
        const error=new Error(data?.error?.message||`Google Drive PDF HTTP ${response.status}`);
        error.status=response.status;
        error.details=data;
        throw error;
      }
      const declared=Number(response.headers.get("Content-Length")||0);
      if(declared>100*1024*1024)throw new Error("PDF Google Drive melebihi 100 MB.");
      const bytes=await response.arrayBuffer();
      if(!bytes.byteLength||bytes.byteLength>100*1024*1024)throw new Error("Ukuran PDF Google Drive tidak didukung.");
      const magic=new Uint8Array(bytes,0,Math.min(5,bytes.byteLength));
      if(String.fromCharCode(...magic)!=="%PDF-")throw new Error("Google Drive tidak mengembalikan file PDF yang dapat dibaca.");
      return bytes;
    });
  }

  const LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES=100*1024*1024;
  const LEARNING_LIBRARY_INFO_TIMEOUT_MS=15000;
  const LEARNING_LIBRARY_FULL_FETCH_TIMEOUT_MS=90000;
  const LEARNING_LIBRARY_OFFLINE_CHUNK_BYTES=16*1024*1024;
  const LEARNING_LIBRARY_OFFLINE_RANGE_TIMEOUT_MS=120000;

  async function requestLearningLibraryDocument(bookId,load){
    const id=String(bookId||"").toLowerCase();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))throw new Error("ID buku tidak valid.");
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    return state.api.withSessionRetry(async(session)=>{
      if(!session?.access_token)throw new Error("Sesi login tidak tersedia.");
      return load({url:`/api/learning/library/books/${id}/content`,httpHeaders:{Authorization:`Bearer ${session.access_token}`},withCredentials:true});
    });
  }

  async function requestLearningLibraryCover(bookId,version=null){
    return requestLearningLibraryDocument(bookId,async({url,httpHeaders})=>{
      if(version!==null&&(!Number.isSafeInteger(version)||version<1))throw Error('COVER_REVERT_VERSION_INVALID');
      const response=await fetch(url.replace(/\/content$/,"/cover")+(version===null?'':'?version='+version),{headers:httpHeaders,credentials:"same-origin",cache:"no-store"});
      if(!response.ok)throw Object.assign(Error("LIBRARY_COVER_UNAVAILABLE"),{status:response.status});
      return response.blob();
    });
  }
  let encephalonCoverPreviewPreparation=Promise.resolve();
  async function requestLearningLibraryCoverPreview({bookId=null,source='',file=null,signal=null}={}){
    const actor=state.user?.id;
    const verifySession=()=>{if(!actor||state.user?.id!==actor||signal?.aborted)throw Error('COVER_PAUSED');};
    verifySession();
    if(file){
      if(!state.libraryCanUploadPdf||!file.size||file.size>LEARNING_LIBRARY_MAX_UPLOAD_BYTES)throw Error('LIBRARY_FORBIDDEN');
      return {id:'local-pdf',info:async()=>({totalBytes:file.size}),range:async(_id,{start,end,signal:rangeSignal})=>{if(rangeSignal?.aborted)throw Error('COVER_PAUSED');return {bytes:new Uint8Array(await file.slice(start,end+1).arrayBuffer()),totalBytes:file.size};},release:async()=>{}};
    }
    if(bookId&&!source)return {id:bookId,info:requestLearningLibraryContentInfo,range:requestLearningLibraryOfflineRange,release:async()=>{}};
    const preparing=encephalonCoverPreviewPreparation.catch(()=>{}).then(()=>{verifySession();return accessControlRequest('/api/learning/library/cover-preview',{method:'POST',body:{source}});});
    encephalonCoverPreviewPreparation=preparing.catch(()=>{});
    const prepared=await preparing;
    const id=prepared.preview_id,path='/api/learning/library/cover-preview/'+id;
    if(signal?.aborted||state.user?.id!==actor){if(state.user?.id===actor)void accessControlRequest(path,{method:'DELETE'}).catch(()=>{});throw Error('COVER_PAUSED');}
    return {id,info:async()=>({totalBytes:prepared.totalBytes}),thumbnail:async({signal:thumbnailSignal}={})=>state.api.withSessionRetry(async(session)=>{
      verifySession();
      const response=await fetch(path+'?thumbnail=1',{headers:{Authorization:`Bearer ${session.access_token}`,Accept:'image/webp,image/png,image/jpeg'},credentials:'same-origin',cache:'no-store',signal:thumbnailSignal});
      if(response.status===404)return null;
      const type=String(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase(),size=Number(response.headers.get('Content-Length')||0)||0;
      if(!response.ok||!['image/webp','image/png','image/jpeg'].includes(type)||size>2*1024*1024){try{await response.body?.cancel?.();}catch{}return null;}
      const blob=await response.blob();return blob.size>0&&blob.size<=2*1024*1024?blob:null;
    }),range:async(_id,{start,end,signal:rangeSignal})=>state.api.withSessionRetry(async(session)=>{
      verifySession();
      const response=await fetch(path,{headers:{Authorization:`Bearer ${session.access_token}`,Range:`bytes=${start}-${end}`},credentials:'same-origin',cache:'no-store',signal:rangeSignal});
      const match=String(response.headers.get('Content-Range')||'').match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
      if(response.status!==206||Number(match?.[1])!==start||Number(match?.[2])!==end||Number(match?.[3])!==prepared.totalBytes){try{await response.body?.cancel?.();}catch{}throw Error('COVER_RANGE_INVALID');}
      const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.byteLength!==end-start+1)throw Error('COVER_RANGE_INVALID');return {bytes,totalBytes:prepared.totalBytes};
    }),release:()=>state.user?.id===actor?accessControlRequest(path,{method:'DELETE'}).catch(()=>{}):Promise.resolve()};
  }

  async function requestLearningLibraryWarm(bookId,{action="step",offset=0}={}){
    const id=String(bookId||"").toLowerCase(),mode=String(action||"step").toLowerCase();
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))throw new Error("ID buku tidak valid.");
    if(!["step","touch","stop"].includes(mode))throw new Error("Aksi warming tidak valid.");
    if(!state.user?.id||!state.session||!state.api)throw new Error("Sesi login tidak tersedia.");
    return state.api.withSessionRetry(async(session)=>{
      if(!session?.access_token)throw new Error("Sesi login tidak tersedia.");
      const response=await fetch(`/api/learning/library/books/${id}/warm`,{
        method:"POST",credentials:"same-origin",cache:"no-store",keepalive:mode==="stop",
        headers:{Authorization:`Bearer ${session.access_token}`,"Content-Type":"application/json",Accept:"application/json"},
        body:JSON.stringify({action:mode,offset:Math.max(0,Number(offset)||0)})
      });
      const data=await response.json().catch(()=>null);
      if(!response.ok)throw Object.assign(new Error(String(data?.error?.message||"LIBRARY_WARM_UNAVAILABLE")),{status:response.status,code:String(data?.error?.code||"LIBRARY_WARM_UNAVAILABLE").slice(0,80)});
      return data;
    });
  }
  function learningLibraryResponseTotalBytes(response){
    const range=String(response?.headers?.get?.("Content-Range")||"");
    const match=range.match(/\/([0-9]+)$/);
    if(match)return Number(match[1])||0;
    return Number(response?.headers?.get?.("Content-Length")||0)||0;
  }

  async function requestLearningLibraryContentInfo(bookId,{signal=null}={}){
    return requestLearningLibraryDocument(bookId,async({url,httpHeaders})=>{
      const controller=new AbortController(),relayAbort=()=>controller.abort(),timer=setTimeout(()=>controller.abort(),LEARNING_LIBRARY_INFO_TIMEOUT_MS);
      if(signal?.aborted)controller.abort();else signal?.addEventListener?.("abort",relayAbort,{once:true});
      let response;
      try{
        response=await fetch(url,{
          method:"HEAD",
          headers:{...httpHeaders,Accept:"application/pdf"},
          credentials:"same-origin",
          cache:"no-store",
          signal:controller.signal
        });
        if(!response.ok){
          throw Object.assign(new Error("LIBRARY_CONTENT_UNAVAILABLE"),{status:response.status,code:"LIBRARY_CONTENT_UNAVAILABLE"});
        }
        const totalBytes=learningLibraryResponseTotalBytes(response);
        return Object.freeze({
          totalBytes,
          sourceProvider:["google_drive","r2_object"].includes(response.headers.get("X-Arbor-PDF-Provider"))?response.headers.get("X-Arbor-PDF-Provider"):"unknown",
          httpStatus:response.status,
          fullBufferAllowed:totalBytes>0&&totalBytes<=LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES
        });
      }catch(error){
        if(error?.code)throw error;
        if(error?.name==="AbortError"&&signal?.aborted)throw error;
        throw Object.assign(new Error(error?.name==="AbortError"?"LIBRARY_CONTENT_TIMEOUT":"LIBRARY_CONTENT_UNAVAILABLE"),{code:error?.name==="AbortError"?"LIBRARY_CONTENT_TIMEOUT":"LIBRARY_CONTENT_UNAVAILABLE"});
      }finally{
        clearTimeout(timer);
        signal?.removeEventListener?.("abort",relayAbort);
      }
    });
  }

  async function requestLearningLibraryOfflineRange(bookId,{start=0,end=0,signal=null,timeoutMs=LEARNING_LIBRARY_OFFLINE_RANGE_TIMEOUT_MS}={}){
    const first=Number(start),last=Number(end);
    if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<0||last<first||last-first+1>LEARNING_LIBRARY_OFFLINE_CHUNK_BYTES){
      throw Object.assign(new Error("OFFLINE_RANGE_INVALID"),{code:"OFFLINE_RANGE_INVALID"});
    }
    return requestLearningLibraryDocument(bookId,async({url,httpHeaders})=>{
      const controller=new AbortController();
      const relayAbort=()=>controller.abort();
      if(signal?.aborted)controller.abort();else signal?.addEventListener?.("abort",relayAbort,{once:true});
      const requestedTimeout=Number(timeoutMs),effectiveTimeout=Number.isFinite(requestedTimeout)&&requestedTimeout>0?Math.min(requestedTimeout,10*60*1000):LEARNING_LIBRARY_OFFLINE_RANGE_TIMEOUT_MS;
      const timer=setTimeout(()=>controller.abort(),effectiveTimeout);
      try{
        const response=await fetch(url,{
          headers:{...httpHeaders,Accept:"application/pdf",Range:`bytes=${first}-${last}`},
          credentials:"same-origin",cache:"no-store",signal:controller.signal
        });
        if(response.status!==206){
          try{await response.body?.cancel?.();}catch{}
          throw Object.assign(new Error("OFFLINE_RANGE_UNAVAILABLE"),{status:response.status,code:"OFFLINE_RANGE_UNAVAILABLE"});
        }
        const range=String(response.headers.get("Content-Range")||"");
        const match=range.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
        const actualStart=Number(match?.[1]),actualEnd=Number(match?.[2]),totalBytes=Number(match?.[3]);
        if(actualStart!==first||actualEnd!==last||!Number.isSafeInteger(totalBytes)||totalBytes<=last){
          try{await response.body?.cancel?.();}catch{}
          throw Object.assign(new Error("OFFLINE_RANGE_INVALID"),{code:"OFFLINE_RANGE_INVALID"});
        }
        const declared=Number(response.headers.get("Content-Length")||0),expected=last-first+1;
        if(declared&&declared!==expected){
          try{await response.body?.cancel?.();}catch{}
          throw Object.assign(new Error("OFFLINE_RANGE_INVALID"),{code:"OFFLINE_RANGE_INVALID"});
        }
        const buffer=await response.arrayBuffer();
        if(buffer.byteLength!==expected)throw Object.assign(new Error("OFFLINE_RANGE_INVALID"),{code:"OFFLINE_RANGE_INVALID"});
        return Object.freeze({bytes:new Uint8Array(buffer),totalBytes});
      }catch(error){
        if(error?.code)throw error;
        if(error?.name==="AbortError"){
          if(signal?.aborted)throw error;
          throw Object.assign(new Error("OFFLINE_RANGE_TIMEOUT"),{code:"OFFLINE_RANGE_TIMEOUT"});
        }
        throw Object.assign(new Error("OFFLINE_RANGE_UNAVAILABLE"),{code:"OFFLINE_RANGE_UNAVAILABLE"});
      }finally{
        clearTimeout(timer);
        signal?.removeEventListener?.("abort",relayAbort);
      }
    });
  }

  async function readLearningLibraryPdfBytesBounded(response,maxBytes){
    const declared=Number(response.headers.get("Content-Length")||0);
    if(declared>maxBytes)throw Object.assign(new Error("LIBRARY_FULL_BUFFER_FORBIDDEN"),{code:"LIBRARY_FULL_BUFFER_FORBIDDEN"});
    const reader=response.body?.getReader?.();
    if(!reader)throw Object.assign(new Error("LIBRARY_FULL_BUFFER_UNAVAILABLE"),{code:"LIBRARY_FULL_BUFFER_UNAVAILABLE"});
    const chunks=[];
    let total=0;
    try{
      while(true){
        const part=await reader.read();
        if(part.done)break;
        const chunk=part.value instanceof Uint8Array?part.value:new Uint8Array(part.value||0);
        total+=chunk.byteLength;
        if(total>maxBytes){
          try{await reader.cancel();}catch{}
          throw Object.assign(new Error("LIBRARY_FULL_BUFFER_FORBIDDEN"),{code:"LIBRARY_FULL_BUFFER_FORBIDDEN"});
        }
        chunks.push(chunk);
      }
    }catch(error){
      if(error?.code)throw error;
      throw error;
    }
    if(!total)throw Object.assign(new Error("LIBRARY_SOURCE_TYPE_INVALID"),{code:"LIBRARY_SOURCE_TYPE_INVALID"});
    const merged=new Uint8Array(total);
    let offset=0;
    for(const chunk of chunks){merged.set(chunk,offset);offset+=chunk.byteLength;}
    return merged.buffer;
  }

  async function requestLearningLibraryPdfBytes(bookId,{contentInfo=null,signal=null}={}){
    if(signal?.aborted)throw Object.assign(new Error("LIBRARY_LOAD_CANCELLED"),{code:"LIBRARY_LOAD_CANCELLED"});
    const info=contentInfo&&typeof contentInfo==="object"?contentInfo:await requestLearningLibraryContentInfo(bookId,{signal});
    if(!info?.fullBufferAllowed)throw Object.assign(new Error("LIBRARY_FULL_BUFFER_FORBIDDEN"),{code:"LIBRARY_FULL_BUFFER_FORBIDDEN"});
    return requestLearningLibraryDocument(bookId,async({url,httpHeaders})=>{
      const controller=new AbortController(),relayAbort=()=>controller.abort(),timer=setTimeout(()=>controller.abort(),LEARNING_LIBRARY_FULL_FETCH_TIMEOUT_MS);
      if(signal?.aborted)controller.abort();else signal?.addEventListener?.("abort",relayAbort,{once:true});
      try{
        const response=await fetch(url,{headers:{...httpHeaders,Accept:"application/pdf"},credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!response.ok){
          const data=await response.json().catch(()=>null);
          throw Object.assign(new Error("LIBRARY_CONTENT_UNAVAILABLE"),{status:response.status,code:String(data?.error?.code||data?.code||"LIBRARY_CONTENT_UNAVAILABLE").slice(0,80)});
        }
        const bytes=await readLearningLibraryPdfBytesBounded(response,LEARNING_LIBRARY_MAX_FULL_BUFFER_BYTES);
        const first=new Uint8Array(bytes,0,Math.min(1024,bytes.byteLength));
        let pdf=false;for(let index=0;index<=first.length-5;index++){if(String.fromCharCode(...first.subarray(index,index+5))==="%PDF-"){pdf=true;break;}}
        if(!pdf)throw Object.assign(new Error("LIBRARY_SOURCE_TYPE_INVALID"),{code:"LIBRARY_SOURCE_TYPE_INVALID"});
        return bytes;
      }catch(error){
        if(signal?.aborted)throw Object.assign(new Error("LIBRARY_LOAD_CANCELLED"),{code:"LIBRARY_LOAD_CANCELLED",name:"AbortError"});
        if(error?.code)throw error;
        throw Object.assign(new Error(error?.name==="AbortError"?"LIBRARY_CONTENT_TIMEOUT":"LIBRARY_CONTENT_UNAVAILABLE"),{code:error?.name==="AbortError"?"LIBRARY_CONTENT_TIMEOUT":"LIBRARY_CONTENT_UNAVAILABLE"});
      }finally{clearTimeout(timer);signal?.removeEventListener?.("abort",relayAbort);}
    });
  }

  window.ACMS_APP_BRIDGE=Object.freeze({
    getCurrentUser:()=>demoBridgeUser(),
    openReaderCompanion:async(persona='home')=>{
      const actor=state.user?.id,epoch=authSessionEpoch;
      if(!actor||!['home','fifi','fafa','ami'].includes(persona))throw Error('Companion tidak tersedia.');
      window.ArborDocumentReader?.setCompanionOverlay?.(true);
      if(!await openLearningCompanion({persona})){window.ArborDocumentReader?.setCompanionOverlay?.(false);throw Error('Companion belum dapat dibuka.');}
      if(actor!==state.user?.id||epoch!==authSessionEpoch||!window.ArborSurface?.getCompanionContext?.().allowed)throw Error('Sesi Companion berubah.');
      if(persona==='ami')window.ACMSCompanionAmiChat?.open?.();
      const input=persona==='home'?null:el(persona==='ami'?'amiChatInput':persona==='fafa'?'companionFafaInput':'companionFifiInput');
      if(input)input.focus();
    },
    getSessionGeneration:()=>authSessionEpoch,
    unlockLegacyNotes:async recoveryKey=>{const user=state.user;if(!user?.id||!state.api)throw new Error('Login diperlukan.');return window.ACMS_PRIVACY.unlockWithRecoveryKey(state.api,user,recoveryKey);},
    isDemoMode:()=>state.demoMode,
    getDemoSandboxStats:()=>state.api?.__sandboxStats?{...state.api.__sandboxStats}:null,
    restRequest:(path,options={})=>{if(!state.api)throw new Error("Koneksi data ACMS belum siap.");return state.api.restRequest(path,options);},
    selectAllMany:queries=>{if(!state.api)throw new Error("Koneksi data ACMS belum siap.");return state.api.selectAllMany?state.api.selectAllMany(queries):Promise.all(queries.map(item=>state.api.selectAll(item.table,item.query)));},
    selectFocusNotes:query=>{if(!state.api||!state.user?.id)throw transactionWriteError('AUTH_REQUIRED','Masuk untuk membaca catatan.');return state.api.selectAll('acms_focus_notes',query);},
    notify:(message,type="success",duration=3500)=>toast(message,type,duration),
    getSnapshot:()=>({accounts:state.accounts,categories:state.categories,recurring:state.recurring,transactions:state.transactions,period:selectedPeriod(),periods:sortedPeriods(),server_revision:financeSnapshotRevision,loaded_at:financeLoadedAt}),
    prepareFinanceMutation,
    getNotesStorageStatus:()=>noteServerStatus?.owner===state.user?.id&&noteServerStatus?.epoch===authSessionEpoch?{state:noteServerStatus.state,verified_at:noteServerStatus.verified_at}:{state:'not_checked'},
    finalizePeriodCanonical:input=>mutatePeriodCanonical(input,false),
    reopenPeriodCanonical:input=>mutatePeriodCanonical(input,true),
    createInvestmentValuationCanonical,
    isFinanceDataReady,
    openFinanceWorkspace:async()=>{if(!state.user?.id||state.demoMode)throw new Error("Masuk dengan akun Arbor Vitae untuk membuka Finance.");await openAcmsWorkspace();},
    refreshFinanceServer:async()=>{if(!state.user?.id||state.demoMode||!window.ACMS_FINANCE_SYNC?.isEnabled?.())throw new Error("Finance server belum aktif.");await loadAllData({keepPeriod:true});},
    getCategorySnapshot:()=>state.categories.map(c=>({...c})),
    getRecurringSnapshot:()=>state.recurring.map(r=>({...r})),
    getPeriodSnapshotCanonical,
    getPeriodFinalizeDraftCanonical,
    getCompanionFinanceSnapshot:()=>buildCompanionFinanceSnapshot(),
    requestPeriodDate:(dateISO)=>ensureAndChangePeriod(String(dateISO||"").slice(0,10),{userOverride:true}),
    getActiveTab:()=>state.activeTab,
    requestCompanionChat,
    requestBackgroundReminder,
    requestLearningDocumentDrive,
    requestLearningLibraryDocument,
    requestLearningLibraryWarm,
    requestLearningLibraryContentInfo,
    requestLearningLibraryCoverPreview,
    requestLearningLibraryOfflineRange,
    requestLearningLibraryPdfBytes,
    requestThalamus:accessControlRequest,
    requestLearningConsent:accessControlRequest,
    requestLesson,
    requestLessonResource,
    requestLessonUpload,
    requestNeuroScribe:(path,options={})=>{
      if(state.demoMode)throw new Error("Sinkronisasi tidak tersedia di Mode Demo.");
      if(!/^\/api\/(?:neuroscribe\/(?:status|vault)|maintainer-neuroscribe)$/.test(path))throw new Error("Jalur NeuroScribe tidak valid.");
      return requestAIMaintainer(path,{...options,expectedUserId:state.user?.id||""});
    },
    requestAccountFeaturePolicy,
    requestLoginAppearancePreference,
    requestAIMaintainer,
    requestCompanionProvider:(options={})=>requestAIMaintainer('/api/companion-provider',{...options,unlockToken:'',expectedUserId:state.user?.id||''}),
    requestStudentTools:(path,options={})=>{
      if(!['/api/student-tools/status','/api/student-tools/process','/api/student-tools/catalog','/api/student-tools/favorites','/api/student-tools/admin/credentials'].includes(path))throw new Error('Jalur Student Tools tidak valid.');
      return requestAIMaintainer(path,{...options,...(path.endsWith('/admin/credentials')?{}:{unlockToken:''}),expectedUserId:state.user?.id||''});
    },
    requestAmiChatVault,
    requestCompanionMedia,
    requestAdminChat,
    stepUpSystemMaintainer,
    unlockSystemMaintainer,
    lockSystemMaintainer,
    isSystemMaintainerUnlocked:()=>Boolean(maintainerUnlockToken),
    removeAssets:(bucket,paths)=>{if(!state.api)throw new Error("Koneksi aset ACMS belum siap.");return state.api.removeAssets(bucket,paths);},
    formatMoney:money,
    getNetworkDateISO:()=>currentNetworkDateISO(),
    createTransactionCanonical:(input={})=>createCanonicalTransaction(input),
    createTreasuryCanonical:(input={})=>createCanonicalTreasury(input),
    createCategoryCanonical:(input={})=>createCanonicalCategory(input),
    createRecurringCanonical:(input={})=>createCanonicalRecurring(input),
    updateTransactionCanonical:(input={})=>updateCanonicalTransaction(input),
    deleteTransactionCanonical:(input={})=>deleteCanonicalTransaction(input),
    restoreTransactionCanonical:(input={})=>restoreCanonicalTransaction(input),
    updateTreasuryCanonical:(input={})=>updateCanonicalTreasury(input),
    setTreasuryActiveCanonical:(input={})=>setCanonicalTreasuryActive(input),
    updateCategoryCanonical:(input={})=>updateCanonicalCategory(input),
    setCategoryActiveCanonical:(input={})=>setCanonicalCategoryActive(input),
    deleteCategoryCanonical:(input={})=>deleteCanonicalCategory(input),
    restoreCategoryCanonical:(input={})=>restoreCanonicalCategory(input),
    updateRecurringCanonical:(input={})=>updateCanonicalRecurring(input),
    deleteRecurringCanonical:(input={})=>deleteCanonicalRecurring(input),
    restoreRecurringCanonical:(input={})=>restoreCanonicalRecurring(input),
    setOpeningBalanceCanonical:(input={})=>setCanonicalOpeningBalance(input),
    setActualBalanceCanonical:(input={})=>setCanonicalActualBalance(input),
    exportTransactionsXlsxCanonical:(input={})=>exportTransactionsXlsxCanonical(input),
    investmentValueBefore,
    reloadData:(options={})=>loadAllData(options),
    renderCurrentTab:()=>{renderCurrentTab();applySmartFitLogos();emitAppRender();},
    invalidateReportDeletionStatus,
    setTrustedSessionPersistence,
    setTab
  });

  async function init(){bindEvents();initializeArborNavigationBase();
    const authConfigError=validateAuthConfig();if(authConfigError){el("configErrorText").textContent=authConfigError;el("configErrorView").classList.remove("hidden");return;}
    const dataConfigError=validateDataConfig();if(dataConfigError){el("configErrorText").textContent=dataConfigError;el("configErrorView").classList.remove("hidden");return;}
    state.api=new AcmsHybridDataClient(CONFIG.supabaseUrl,CONFIG.supabasePublishableKey,CONFIG.neonDataApiUrl);
    // helper omitted in class for backward compatibility
    state.api.updateBy=async(table,column,value,patch)=>{const {data}=await state.api.restRequest(table,{method:"PATCH",query:{[column]:`eq.${value}`},body:patch,headers:{Prefer:"return=representation"}});return Array.isArray(data)?data[0]:null;};
    if(window.ArborExplore){
      const demo=window.ArborExplore.session;state.api=new window.ArborExploreClient(demo);state.session=state.api.session;state.user=demo.user;authSessionEpoch++;
      await window.ACMS_FINANCE_SYNC.activate(state.api,state.user);
      const payload=await fetchAccessStatus();state.access=payload.access;
      document.documentElement.dataset.acmsAuthRuntime='ready';window.dispatchEvent(new CustomEvent('acms:auth-ready',{detail:{handlers_bound:true,auth_config_ready:true,demo:true}}));
      showLauncher(state.access);recordLauncherNavigation();return;
    }
    document.documentElement.dataset.acmsAuthRuntime="ready";
    window.dispatchEvent(new CustomEvent("acms:auth-ready",{detail:{version:"LAUNCH-FINALIZATION-008-STAGE3",handlers_bound:true,auth_config_ready:true}}));
    if(window.ACMSTrustedDevice?.shouldOfferStartup?.()){
      await runTrustedPowerStartup();
    }else{
      showLoading("Memeriksa sesi login…");try{if(await restoreSession()){state.demoMode=loadDemoModeFlag();await enterAuthenticatedLauncher({silent:true});}else showLogin();}catch(error){
        if(isExplicitSessionRejection(error)){clearSession();showLogin();toast(safeErrorText("session.restore",error,"Sesi belum dapat dipulihkan."),"error",8000);}
        else if(state.session?.access_token&&state.session?.user?.id){
          const expectedUserId=state.session.user.id;state.user=null;showLogin();
          const finishRestoredVerification=async()=>{state.demoMode=loadDemoModeFlag();await enterAuthenticatedLauncher({silent:true});};
          stagePendingAuthVerification({expectedUserId,onVerified:finishRestoredVerification,source:"login"});
          const notice=el("loginNotice");if(notice){notice.textContent="Sesi tersimpan ditemukan, tetapi verifikasi jaringan belum selesai. ACMS akan melanjutkan saat online/fokus tanpa meminta atau mengirim ulang kata sandi.";notice.classList.remove("hidden");}
        }else{showLogin();toast(safeErrorText("session.restore",error,"Sesi belum dapat dipulihkan."),"error",8000);}
      }finally{hideLoading();}
    }
    const maintainAuthSession=()=>{if(!authRuntimeOnline()||!state.user||!state.session?.refresh_token||!state.api?.ensureFreshSession)return;const actor=state.user.id,epoch=authSessionEpoch;state.api.ensureFreshSession().catch(error=>{if(state.user?.id!==actor||authSessionEpoch!==epoch)return;if(isExplicitSessionRejection(error)){clearSession();showLogin();}else reportError("auth.session.maintenance",error);});};
    const resumePendingAuthVerification=({reset=false}={})=>{if(!pendingAuthVerification||!authRuntimeOnline())return false;return schedulePendingAuthVerificationRetry({immediate:true,reset});};
    const announceAuthOffline=()=>{clearPendingAuthVerificationRetry({resetIndex:false});if(pendingAuthVerification)writePendingAuthNotice("Sesi tetap tersimpan. Arbor Vitae menunggu koneksi kembali untuk menyelesaikan verifikasi tanpa mengirim ulang kata sandi.");else{const registrationVisible=!el("registrationView")?.classList.contains("hidden"),loginVisible=!el("loginView")?.classList.contains("hidden"),node=registrationVisible?el("registrationNotice"):loginVisible?el("loginNotice"):null;if(node){node.textContent="Perangkat sedang offline. Tidak ada permintaan Auth baru yang akan dikirim sampai koneksi kembali.";node.classList.remove("hidden");}}};
    const announceAuthOnline=()=>{if(state.api)state.api.refreshBackoff=null;maintainAuthSession();if(pendingAuthVerification){writePendingAuthNotice("Koneksi kembali. Arbor Vitae sedang melanjutkan verifikasi sesi tanpa mengirim ulang kata sandi.");resumePendingAuthVerification({reset:true});return;}if(registrationResumeEmail&&!el("registrationView")?.classList.contains("hidden")){const notice=el("registrationNotice");if(notice){notice.textContent="Koneksi kembali tersedia. Tekan Lanjutkan Pendaftaran untuk memulihkan sesi akun yang sudah dibuat.";notice.classList.remove("hidden");}}};
    setInterval(maintainAuthSession,4*60*1000);
    window.addEventListener("offline",announceAuthOffline);
    window.addEventListener("online",announceAuthOnline);
    window.addEventListener("focus",()=>{maintainAuthSession();resumePendingAuthVerification();});
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){maintainAuthSession();resumePendingAuthVerification();}});
    setInterval(()=>{if(!state.user)return;refreshLogoAssetUrls({includeArchived:state.activeTab==="settings"}).then(renderBranding).catch(error=>reportError("storage.privateLogo.refresh",error));},45*60*1000);
  }
  window.addEventListener("afterprint",()=>document.body.classList.remove("printing-report"));
  window.addEventListener("error",event=>{toast(safeErrorText("global.error",event?.error,"Terjadi kesalahan aplikasi."),"error",8000);while(state.loadingCount)hideLoading();});window.addEventListener("unhandledrejection",event=>{toast(safeErrorText("global.unhandledrejection",event?.reason,"Terjadi kesalahan tidak terduga."),"error",8000);while(state.loadingCount)hideLoading();});
  init();
})();

