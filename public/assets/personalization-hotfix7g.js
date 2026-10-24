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
    const diagnostic = Object.freeze({
      referenceId,
      operation: String(operation || "general").slice(0, 64),
      category: classifyError(error, operation),
      status: errorStatus(error),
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
  const VERSION = "1.6.0-alpha5-r7-fix6";
  const GENERIC_BRANDING = Object.freeze({
    app_name: "ACMS Personalized Treasury",
    app_short_name: "ACMS",
    app_subtitle: "Treasury dan Pelaporan Keuangan",
    logo_path: null,
    background_path: null,
    use_custom_background: false
  });

  const DEFAULTS = Object.freeze({
    app_name: "Isikan nama sistem Anda",
    app_short_name: "FT",
    app_subtitle: "Treasury dan Pelaporan Keuangan",
    logo_path: null,
    background_path: null,
    use_custom_background: false,
    report_title: "Laporan Keuangan",
    signatory_name: "Isikan nama Anda",
    signatory_role: "Founder",
    custom_stamp_path: null,
    selected_builtin_stamp: null,
    show_powered_by: true,
    theme_key: "senja"
  });

  const IDENTITY_SESSION_CACHE_VERSION = "v1";
  function identitySessionCacheKey(userId = sessionUserId()) {
    const safeUserId = String(userId || "").trim();
    return safeUserId ? `${SESSION_KEY}:identity-cache:${IDENTITY_SESSION_CACHE_VERSION}:${safeUserId}` : "";
  }
  function sanitizeIdentityCache(value) {
    if (!value || typeof value !== "object") return null;
    return {
      app_name: String(value.app_name ?? "").slice(0, 80),
      app_short_name: String(value.app_short_name ?? "").slice(0, 12),
      app_subtitle: String(value.app_subtitle ?? "").slice(0, 120),
      theme_key: ["senja","feminina"].includes(String(value.theme_key || "")) ? String(value.theme_key) : "senja"
    };
  }
  function readIdentitySessionCache(userId = sessionUserId()) {
    const key = identitySessionCacheKey(userId);
    if (!key) return null;
    try {
      const parsed = JSON.parse(sessionStorage.getItem(key) || "null");
      return sanitizeIdentityCache(parsed);
    } catch {
      return null;
    }
  }
  function writeIdentitySessionCache(value = state.userBranding, userId = sessionUserId()) {
    const key = identitySessionCacheKey(userId);
    const safe = sanitizeIdentityCache(value);
    if (!key || !safe) return false;
    try {
      sessionStorage.setItem(key, JSON.stringify(safe));
      return true;
    } catch {
      return false;
    }
  }

  const STAMPS = Object.freeze([
    { id: "agree", label: "AGREE", category: "Formal", file: "agree.png" },
    { id: "approved", label: "APPROVED", category: "Formal", file: "approved.png" },
    { id: "verified", label: "VERIFIED", category: "Formal", file: "verified.png" },
    { id: "reviewed", label: "REVIEWED", category: "Formal", file: "reviewed.png" },
    { id: "paid", label: "PAID", category: "Formal", file: "paid.png" },
    { id: "butterfly", label: "Butterfly Stamp", category: "Cute", file: "butterfly.png" },
    { id: "cat", label: "Cat Stamp", category: "Cute", file: "cat.png" },
    { id: "bee", label: "Bee Stamp", category: "Cute", file: "bee.png" },
    { id: "flower", label: "Flower Stamp", category: "Cute", file: "flower.png" },
    { id: "panda", label: "Panda Stamp", category: "Cute", file: "panda.png" }
  ]);

  const state = {
    userBranding: { ...DEFAULTS },
    privateSettings: { ...DEFAULTS },
    currentUserId: null,
    initializedForUser: null,
    session: null,
    signatureStrokes: [],
    activeStroke: null,
    canvasReady: false,
    printInProgress: false,
    printAwaitingReturn: false,
    printWasHidden: false,
    printLostFocus: false,
    printMediaActive: false,
    printCleanupTimer: 0,
    applying: false,
    assetUrls: new Map()
  };

  const el = (id) => document.getElementById(id);
  const qs = (selector, root = document) => root.querySelector(selector);
  const qsa = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;" }[char]));
  const safeFilename = (name) => String(name || "asset").replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "") || "asset";
  const validConfig = () => /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(CONFIG.supabaseUrl || "")) && String(CONFIG.supabasePublishableKey || "").length > 20 && !isConfigPlaceholder(CONFIG.supabasePublishableKey) && /^https:\/\//i.test(String(CONFIG.neonDataApiUrl || "")) && !isConfigPlaceholder(CONFIG.neonDataApiUrl);
  const localTodayISO = () => { const date = new Date(); return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-"); };
  const formatPrintDate = (iso) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "—"; const [year, month, day] = iso.split("-").map(Number); return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(year, month - 1, day)); };
  function setReportPrintDate(iso = "") { const node = el("reportPrintDate"); if (node) node.textContent = `Tanggal cetak: ${formatPrintDate(iso)}`; }
  function setReportPrintPlace(value = "") { const node = el("reportPrintPlace"); if (!node) return; const place = String(value || "").trim(); node.textContent = place ? `Tempat: ${place}` : "Tempat: —"; node.classList.toggle("hidden", !place); }
  function themeStorageKey() { return `${SESSION_KEY}:theme:${sessionUserId() || "guest"}`; }
  function savedThemeKey() {
    const remote=state.userBranding?.theme_key;
    if (["senja","feminina"].includes(remote)) return remote;
    try { return localStorage.getItem(themeStorageKey()) || "senja"; } catch { return "senja"; }
  }
  function persistThemeKey(key) {
    try { localStorage.setItem(themeStorageKey(), ["senja","feminina"].includes(key) ? key : "senja"); } catch {}
  }
  function topbarHeaderStorageKey() { return `${SESSION_KEY}:topbar-header:${sessionUserId() || "guest"}`; }
  function savedTopbarHeaderVisible() {
    try { return localStorage.getItem(topbarHeaderStorageKey()) !== "hidden"; } catch { return true; }
  }
  function persistTopbarHeaderVisible(visible) {
    try { localStorage.setItem(topbarHeaderStorageKey(), visible ? "visible" : "hidden"); } catch {}
  }
  function applyTopbarHeaderVisibility(visible = savedTopbarHeaderVisible()) {
    const show = visible !== false;
    document.body?.setAttribute("data-topbar-header-visible", show ? "true" : "false");
    document.documentElement?.setAttribute("data-topbar-header-visible", show ? "true" : "false");
    const input = el("showTopbarHeader");
    if (input && input.checked !== show) input.checked = show;
    return show;
  }
  function workspaceHeaderStorageKey() { return `${SESSION_KEY}:workspace-header:${sessionUserId() || "guest"}`; }
  function savedWorkspaceHeaderVisible() {
    try {
      const saved = localStorage.getItem(workspaceHeaderStorageKey());
      if (saved === "visible") return true;
      if (saved === "hidden") return false;
      return false;
    } catch { return false; }
  }
  function persistWorkspaceHeaderVisible(visible) {
    try { localStorage.setItem(workspaceHeaderStorageKey(), visible ? "visible" : "hidden"); } catch {}
  }
  function applyWorkspaceHeaderVisibility(visible = savedWorkspaceHeaderVisible()) {
    const show = visible !== false;
    document.body?.setAttribute("data-workspace-header-visible", show ? "true" : "false");
    document.documentElement?.setAttribute("data-workspace-header-visible", show ? "true" : "false");
    const input = el("showWorkspaceHeader");
    if (input && input.checked !== show) input.checked = show;
    return show;
  }
  function backgroundModeStorageKey() { return `${SESSION_KEY}:background-mode:${sessionUserId() || "guest"}`; }
  function animePackageActive() { return Boolean(document.body?.dataset?.animePackageActive || document.documentElement?.dataset?.animePackageActive); }
  function animeVisualState() { return window.ACMSLoginAppearance?.getVisualState?.() || window.ACMSLoginAppearance?.getCurrent?.() || {}; }
  function animeThemeActive() { const s = animeVisualState(); return s.anime !== "off" && Boolean(s.animeThemeActive); }
  function animeBackgroundActive() { const s = animeVisualState(); return s.anime !== "off" && Boolean(s.animeBackgroundActive); }
  function activateConventionalVisual(overrides = {}, reason = "personalization-conventional") {
    const patch = {};
    if (["senja","feminina"].includes(overrides.theme)) patch.theme = overrides.theme;
    if (["theme","custom"].includes(overrides.background)) patch.background = overrides.background;
    window.ACMSLoginAppearance?.overrideWithConventional?.(patch, reason);
    return {
      theme: patch.theme || (el("personalThemeKey")?.value || savedThemeKey()),
      background: patch.background || activeBackgroundMode()
    };
  }
  function savedBackgroundMode() {
    try {
      const saved = localStorage.getItem(backgroundModeStorageKey());
      if (["theme", "custom"].includes(saved)) return saved;
    } catch {}
    return state.userBranding?.use_custom_background && state.userBranding?.background_path ? "custom" : "theme";
  }
  function persistBackgroundMode(mode) {
    const safe = ["theme", "custom"].includes(mode) ? mode : "theme";
    try { localStorage.setItem(backgroundModeStorageKey(), safe); } catch {}
    return safe;
  }
  function activeBackgroundMode() {
    const saved = savedBackgroundMode();
    if (saved === "custom" && !(state.userBranding?.use_custom_background && state.userBranding?.background_path)) return "theme";
    return saved;
  }
  function applyThemeKey(key) {
    const requested = ["senja","feminina"].includes(key) ? key : "senja";
    const visual = animeVisualState();
    const animeOwnsTheme = visual.anime !== "off" && Boolean(visual.animeThemeActive);
    const effective = animeOwnsTheme
      ? (visual.anime === "feminina" ? "feminina" : "senja")
      : requested;
    [document.documentElement, document.body].filter(Boolean).forEach((node) => {
      node.setAttribute("data-acms-theme", effective);
      if (animeOwnsTheme) {
        node.dataset.acmsThemeSource = "anime-package";
        node.dataset.neonThemeDisabled = "true";
      } else {
        if (node.dataset.acmsThemeSource === "anime-package") delete node.dataset.acmsThemeSource;
        node.removeAttribute("data-neon-theme-disabled");
      }
    });
    // Keep the selector on the user's conventional preference; Anime rendering is independent.
    const input = el("personalThemeKey");
    if (input && input.value !== requested) input.value = requested;
    return effective;
  }

  function toast(message, type = "success", duration = 4200) {
    const node = el("toast");
    if (!node) return;
    node.textContent = message;
    node.className = `toast ${type}`;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.add("hidden"), duration);
  }

  function setBusy(button, busy, text = "Memproses…") {
    if (!button) return;
    if (busy) {
      button.dataset.previousText = button.textContent;
      button.textContent = text;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.previousText || button.textContent;
      button.disabled = false;
    }
  }

  function readSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function sessionUserId(session = readSession()) {
    return session?.user?.id || null;
  }

  const assetKey = (bucket, path) => `${bucket}:${path || ""}`;

  function cachedAssetUrl(bucket, path) {
    if (!path) return "";
    return state.assetUrls.get(assetKey(bucket, path)) || "";
  }

  function revokeBlobUrl(url) {
    if (typeof url === "string" && url.startsWith("blob:")) {
      try { URL.revokeObjectURL(url); } catch {}
    }
  }

  function forgetAssetUrl(bucket, path) {
    if (!path) return;
    const key = assetKey(bucket, path);
    revokeBlobUrl(state.assetUrls.get(key));
    state.assetUrls.delete(key);
  }

  function clearAssetUrls() {
    for (const url of state.assetUrls.values()) revokeBlobUrl(url);
    state.assetUrls.clear();
  }

  function localStampUrl(id) {
    const stamp = STAMPS.find((item) => item.id === id) || STAMPS[0];
    return `./assets/stamps/${stamp.file}`;
  }

  function logoUrl() {
    return state.userBranding.logo_path ? (cachedAssetUrl("acms-branding", state.userBranding.logo_path) || "./assets/logos/acms-founder-finance-tree-20260917-640.webp") : "./assets/logos/acms-founder-finance-tree-20260917-640.webp";
  }

  const THEME_BACKGROUND_URL = "";

  function backgroundUrl() {
    if (activeBackgroundMode() === "custom" && state.userBranding.use_custom_background && state.userBranding.background_path) {
      return cachedAssetUrl("acms-branding", state.userBranding.background_path) || THEME_BACKGROUND_URL;
    }
    return THEME_BACKGROUND_URL;
  }

  function applyThemeOnlyBackground() {
    document.documentElement.classList.add("acms-theme-background-only");
    document.body?.classList.add("acms-theme-background-only");
    document.documentElement.style.setProperty("--acms-custom-background", "none");
    document.body?.style.setProperty("--acms-custom-background", "none");
    document.documentElement.dataset.acmsBackgroundSource = "theme";
  }

  function applyBackgroundImage(candidateUrl) {
    document.documentElement.classList.remove("acms-theme-background-only");
    document.body?.classList.remove("acms-theme-background-only");
    if(!candidateUrl){applyThemeOnlyBackground();return;}
    const requested = candidateUrl;
    const commit = (url, source) => {
      const escaped = encodeURI(String(url));
      const cssValue = `url("${escaped}")`;
      document.documentElement.style.setProperty("--acms-custom-background", cssValue);
      document.body?.style.setProperty("--acms-custom-background", cssValue);
      document.documentElement.dataset.acmsBackgroundSource = source;
    };
    commit(requested, "custom");
    const probe = new Image();
    probe.onload = () => commit(requested, "custom");
    probe.onerror = () => {
      console.warn("Latar khusus gagal dimuat. Menggunakan warna tema.");
      applyThemeOnlyBackground();
    };
    probe.src = requested;
  }

  function customStampUrl() {
    return state.privateSettings.custom_stamp_path ? cachedAssetUrl("acms-branding", state.privateSettings.custom_stamp_path) : "";
  }

  async function fetchJson(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const text = await response.text();
      let data = null;
      if (text) {
        try { data = JSON.parse(text); } catch { data = text; }
      }
      if (!response.ok) {
        const message = data?.message || data?.error_description || data?.error || `HTTP ${response.status}`;
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("Permintaan ke layanan ACMS melewati batas waktu.");
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function authHeaders(extra = {}) {
    const session = readSession();
    if (!session?.access_token) throw new Error("Sesi login tidak tersedia. Silakan masuk kembali.");
    return { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json", ...extra };
  }

  async function restAuth(path, { method = "GET", query = {}, body = null, headers = {} } = {}) {
    const bridge = window.ACMS_APP_BRIDGE;
    if (bridge?.restRequest) {
      const result = await bridge.restRequest(path, { method, query, body, headers });
      return result?.data;
    }
    const url = new URL(`${String(CONFIG.neonDataApiUrl).replace(/\/$/, "")}/${path}`);
    Object.entries(query).forEach(([key, value]) => value !== undefined && value !== null && url.searchParams.set(key, String(value)));
    return fetchJson(url.toString(), {
      method,
      headers: authHeaders(headers),
      body: body === null ? undefined : JSON.stringify(body)
    });
  }

  async function currentAssetAuthHeader() {
    const session = readSession();
    if (!session?.access_token) throw new Error("Sesi login tidak tersedia. Silakan masuk kembali.");
    return { Authorization: `Bearer ${session.access_token}` };
  }

  async function createSignedAssetUrl(bucket, path, expiresIn = 3600) {
    if (!path) return "";
    const url = new URL("/api/assets/object", location.origin);
    url.searchParams.set("bucket", bucket); url.searchParams.set("path", path);
    const response = await fetch(url.toString(), { headers: await currentAssetAuthHeader(), credentials: "same-origin", cache: "no-store" });
    if (!response.ok) { let data=null; try { data=await response.json(); } catch {} throw new Error(data?.error?.message || `Aset ${path} tidak tersedia.`); }
    return URL.createObjectURL(await response.blob());
  }

  async function cacheAssetUrl(bucket, path) {
    if (!path) return ""; const key=assetKey(bucket,path), previous=state.assetUrls.get(key), url = await createSignedAssetUrl(bucket, path); revokeBlobUrl(previous); state.assetUrls.set(key, url); return url;
  }

  async function refreshUserAssetUrls() {
    const paths=[state.userBranding.logo_path,state.userBranding.background_path,state.privateSettings.custom_stamp_path].filter(Boolean);
    await Promise.all(paths.map((path)=>cacheAssetUrl("acms-branding",path).catch((error)=>{reportError("storage.privateAsset.read",error);forgetAssetUrl("acms-branding",path);})));
  }

  async function uploadBrandingAsset(path, file) {
    const headers={...(await currentAssetAuthHeader()),"Content-Type":file.type||"application/octet-stream","X-ACMS-Asset-Bucket":"acms-branding","X-ACMS-Asset-Path":path};
    const response=await fetch("/api/assets/upload",{method:"POST",headers,body:file,credentials:"same-origin"});
    if(!response.ok){let data=null;try{data=await response.json();}catch{}throw new Error(data?.error?.message||"Upload aset branding gagal.");}
    return response.json();
  }

  async function deleteBrandingAssets(paths) {
    const prefixes=(paths||[]).filter(Boolean); if(!prefixes.length)return;
    const headers={...(await currentAssetAuthHeader()),"Content-Type":"application/json"};
    const response=await fetch("/api/assets/delete",{method:"POST",headers,body:JSON.stringify({bucket:"acms-branding",paths:prefixes}),credentials:"same-origin"});
    if(!response.ok){let data=null;try{data=await response.json();}catch{}throw new Error(data?.error?.message||"Penghapusan aset branding gagal.");}
  }

  async function loadUserBranding() {
    const userId = sessionUserId();
    if (!userId || !validConfig()) return false;
    try {
      const rows = await restAuth("acms_user_branding", { query: { select: "*", user_id: `eq.${userId}`, limit: 1 } });
      state.userBranding = { ...DEFAULTS, ...(Array.isArray(rows) && rows[0] ? rows[0] : {}) };
      persistThemeKey(state.userBranding.theme_key || "senja");
      writeIdentitySessionCache(state.userBranding, userId);
      return true;
    } catch (error) {
      reportError("branding.load", error);
      const cached = readIdentitySessionCache(userId);
      if (cached) state.userBranding = { ...state.userBranding, ...cached };
      return false;
    }
  }

  async function loadPrivateSettings() {
    const userId = sessionUserId();
    if (!userId || !validConfig()) return;
    try {
      const rows = await restAuth("acms_settings", { query: { select: "report_title,signatory_name,signatory_role,custom_stamp_path,selected_builtin_stamp,show_powered_by", user_id: `eq.${userId}`, limit: 1 } });
      state.privateSettings = { ...DEFAULTS, ...(Array.isArray(rows) && rows[0] ? rows[0] : {}) };
    } catch (error) {
      reportError("settings.private.load", error);
    }
  }

  async function ensureUserBrandingRow() {
    const userId = sessionUserId();
    if (!userId || !validConfig()) return;
    const payload = [{
      user_id: userId,
      app_name: DEFAULTS.app_name,
      app_short_name: DEFAULTS.app_short_name,
      app_subtitle: DEFAULTS.app_subtitle,
      logo_path: null,
      background_path: null,
      use_custom_background: false,
      theme_key: "senja"
    }];
    try {
      const rows = await restAuth("acms_user_branding", {
        method: "POST",
        query: { on_conflict: "user_id" },
        body: payload,
        headers: { Prefer: "resolution=ignore-duplicates,return=representation" }
      });
      if (Array.isArray(rows) && rows[0]) state.userBranding = { ...DEFAULTS, ...rows[0] };
    } catch (error) {
      reportError("branding.ensure", error);
    }
  }

  function applyText(id, value) {
    const node = el(id);
    if (node?.dataset?.inlineEditing === "true") return;
    if (node && node.textContent !== value) node.textContent = value;
  }

  function applyImage(id, src, alt) {
    const node = el(id);
    if (!node) return;
    if (node.getAttribute("src") !== src) node.setAttribute("src", src);
    node.alt = alt;
    node.onerror = () => {
      if (node.getAttribute("src") !== "./assets/logos/acms-founder-finance-tree-20260917-640.webp" && id.toLowerCase().includes("logo")) node.src = "./assets/logos/acms-founder-finance-tree-20260917-640.webp";
      if (id === "personalBackgroundPreview" || id === "assetPreviewImage") node.src = "./assets/logos/arbor-vitae-founder-20260917-640.webp";
      node.onerror = null;
    };
  }

  function applyBranding() {
    if (state.applying) return;
    state.applying = true;
    try {
      const signedIn = Boolean(sessionUserId());
      const userData = { ...DEFAULTS, ...state.userBranding };
      const privateData = { ...DEFAULTS, ...state.privateSettings };
      const activeData = signedIn ? userData : GENERIC_BRANDING;
      const appName = activeData.app_name || GENERIC_BRANDING.app_name;
      const shortName = activeData.app_short_name || GENERIC_BRANDING.app_short_name;
      const subtitle = activeData.app_subtitle || GENERIC_BRANDING.app_subtitle;
      const appLogo = signedIn ? logoUrl() : "./assets/logos/acms-founder-finance-tree-20260917-640.webp";
      const backgroundMode = signedIn ? activeBackgroundMode() : "theme";
      const background = signedIn ? backgroundUrl() : THEME_BACKGROUND_URL;

      document.title = signedIn ? `${appName} — Treasury Dashboard` : "Arbor Vitae — ACMS & Personal Learning";
      // HOTFIX7-B: built-in Anime visual layers and conventional appearance are independent.
      const visualState = animeVisualState();
      const conventionalTheme = ["senja","feminina"].includes(visualState.conventionalTheme)
        ? visualState.conventionalTheme
        : (activeData.theme_key || savedThemeKey());
      // RC14: resolver always applies a concrete foundation. While Anime owns
      // Theme, applyThemeKey maps the conventional preference to the approved
      // Senja/Feminina Anime foundation instead of exposing Neon or an unthemed base.
      applyThemeKey(conventionalTheme);
      if (!animeBackgroundActive()) {
        if (backgroundMode === "theme") applyThemeOnlyBackground();
        else applyBackgroundImage(background);
      }

      applyText("loginAppName", "Arbor Vitae");
      applyText("loginAppSubtitle", "Ekosistem ACMS, Learning, dan Student Tools");
      applyText("configAppName", GENERIC_BRANDING.app_name);
      applyImage("configBrandLogo", "./assets/logos/acms-founder-finance-tree-20260917-640.webp", "Logo ACMS");

      ["headerAppName", "workspaceAppName", "sidebarAppName"].forEach((id) => applyText(id, appName));
      ["headerAppSubtitle", "workspaceAppSubtitle", "sidebarAppSubtitle"].forEach((id) => applyText(id, subtitle));
      applyText("workspaceAppShortName", shortName);
      applyText("dynamicReportTitle", privateData.report_title || DEFAULTS.report_title);
      applyText("reportSignatoryName", privateData.signatory_name || DEFAULTS.signatory_name);
      applyText("reportSignatoryRole", privateData.signatory_role || "");
      applyText("settingsSignatoryNamePreview", privateData.signatory_name || DEFAULTS.signatory_name);
      applyText("settingsSignatoryRolePreview", privateData.signatory_role || "Tanpa jabatan");

      ["brandLogoTop", "brandLogoSidebar", "brandLogoReport", "personalLogoPreview"].forEach((id) => applyImage(id, appLogo, `Logo ${appName}`));
      const backgroundPreview = el("personalBackgroundPreview");
      if (backgroundPreview) {
        backgroundPreview.classList.toggle("theme-only-preview", backgroundMode === "theme");
        applyImage("personalBackgroundPreview", backgroundMode === "theme" ? "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'/%3E" : background, backgroundMode === "theme" ? "Pratinjau warna tema tanpa gambar latar" : "Pratinjau latar belakang");
      }

      const role = el("reportSignatoryRole");
      if (role) role.classList.toggle("hidden", !String(privateData.signatory_role || "").trim());
      const email = state.session?.user?.email || "";
      applyText("userEmail", email);
      applyText("sidebarUserEmail", email || "—");
      el("loginPoweredBy")?.classList.remove("hidden");
      el("reportPoweredBy")?.classList.toggle("hidden", signedIn && privateData.show_powered_by === false);
      applyTopbarHeaderVisibility(signedIn ? savedTopbarHeaderVisible() : true);
      applyWorkspaceHeaderVisibility(savedWorkspaceHeaderVisible());

      renderWelcomeBanner();
    } finally {
      state.applying = false;
    }
  }

  function isDefaultIdentity() {
    return (state.userBranding.app_name || DEFAULTS.app_name) === DEFAULTS.app_name
      || (state.privateSettings.signatory_name || DEFAULTS.signatory_name) === DEFAULTS.signatory_name;
  }

  function renderWelcomeBanner() {
    const target = el("personalizationWelcomeBanner");
    if (!target) return;
    let dismissed = false;
    try { dismissed = sessionStorage.getItem("acms_personalization_banner_dismissed") === "1"; } catch {}
    if (!sessionUserId() || !isDefaultIdentity() || dismissed) {
      if (target.innerHTML) target.innerHTML = "";
      return;
    }
    const markup = `<div class="period-banner personalization-welcome"><div><strong>Personalisasi Identitas dan Tampilan tersedia di Pengaturan</strong><p>Kolom identitas teks bersifat opsional dan boleh dikosongkan. Tema, latar, cap, penandatangan, dan persiapan cetak tetap dapat diatur terpisah.</p></div><div class="welcome-actions"><button class="button primary" id="openPersonalizationButton" type="button">Buka identitas dan tampilan</button><button class="button" id="dismissPersonalizationButton" type="button">Tutup</button></div></div>`;
    if (target.innerHTML !== markup) target.innerHTML = markup;
  }

  function renderStampGallery() {
    const gallery = el("stampGallery");
    if (!gallery) return;
    const selected = state.privateSettings.selected_builtin_stamp || "";
    const noneCard = `<button class="stamp-card ${!selected && !state.privateSettings.custom_stamp_path ? "selected" : ""}" data-stamp-id="" type="button"><span class="stamp-none-icon">∅</span><strong>Tanpa cap</strong><small>Tidak ada cap bawaan</small></button>`;
    const cards = STAMPS.map((stamp) => `<button class="stamp-card ${selected === stamp.id ? "selected" : ""}" data-stamp-id="${stamp.id}" type="button"><img src="${localStampUrl(stamp.id)}" alt="${escapeHtml(stamp.label)}" loading="lazy" decoding="async"/><strong>${escapeHtml(stamp.label)}</strong><small>${stamp.category}</small></button>`).join("");
    gallery.innerHTML = noneCard + cards;
  }

  function renderPersonalizationForm() {
    if (!el("personalAppName") || !el("personalSignatoryName")) return;
    const pub = { ...DEFAULTS, ...state.userBranding };
    const priv = { ...DEFAULTS, ...state.privateSettings };
    el("personalAppName").value = pub.app_name ?? DEFAULTS.app_name;
    el("personalAppShortName").value = pub.app_short_name ?? DEFAULTS.app_short_name;
    el("personalAppSubtitle").value = pub.app_subtitle ?? DEFAULTS.app_subtitle;
    if (el("personalThemeKey")) el("personalThemeKey").value = pub.theme_key || savedThemeKey();
    el("personalReportTitle").value = priv.report_title ?? DEFAULTS.report_title;
    el("personalSignatoryName").value = priv.signatory_name || DEFAULTS.signatory_name;
    el("personalSignatoryRole").value = priv.signatory_role || "";
    el("showPoweredBy").checked = priv.show_powered_by !== false;
    if (el("showTopbarHeader")) el("showTopbarHeader").checked = savedTopbarHeaderVisible();
    if (el("showWorkspaceHeader")) el("showWorkspaceHeader").checked = savedWorkspaceHeaderVisible();
    if (el("settingsPrintDateInput") && !el("settingsPrintDateInput").value) el("settingsPrintDateInput").value = localTodayISO();
    renderStampGallery();
    updateStampPreviews();
    el("deleteCustomStampButton")?.classList.toggle("hidden", !priv.custom_stamp_path);
    el("deleteCustomBackgroundButton")?.classList.toggle("hidden", !pub.background_path);
    const backgroundMode = activeBackgroundMode();
    const backgroundStatus = el("backgroundModeStatus");
    if (backgroundStatus) backgroundStatus.textContent = `Mode aktif: ${backgroundMode === "theme" ? "Tanpa latar belakang — warna tema" : backgroundMode === "custom" ? "Gambar latar pribadi" : "Warna tema"}`;
    el("useThemeBackgroundButton")?.classList.toggle("active", backgroundMode === "theme");
    el("useCustomBackgroundButton")?.classList.toggle("hidden", !pub.background_path);
    el("useCustomBackgroundButton")?.classList.toggle("active", backgroundMode === "custom");
    updatePrintSettingsSummary();
  }

  function selectedStampUrl() {
    if (state.privateSettings.custom_stamp_path && state.privateSettings.selected_builtin_stamp === "custom") return customStampUrl();
    if (state.privateSettings.selected_builtin_stamp) return localStampUrl(state.privateSettings.selected_builtin_stamp);
    return "";
  }

  function selectedStampLabel() {
    const selected = state.privateSettings.selected_builtin_stamp;
    if (selected === "custom" && customStampUrl()) return "Cap unggahan sendiri";
    if (!selected) return "Tanpa cap";
    return STAMPS.find((item) => item.id === selected)?.label || "Cap bawaan";
  }

  function updatePrintSettingsSummary() {
    const privateData = { ...DEFAULTS, ...state.privateSettings };
    applyText("settingsSignatoryNamePreview", privateData.signatory_name || DEFAULTS.signatory_name);
    applyText("settingsSignatoryRolePreview", privateData.signatory_role || "Tanpa jabatan");
    const activeStampLabel = selectedStampLabel();
    applyText("settingsStampLabel", activeStampLabel);
    applyText("signatoryStampSummaryLabel", activeStampLabel);
    const source = selectedStampUrl();
    const preview = el("settingsStampPreview");
    if (preview) {
      preview.src = source || "./assets/stamps/agree.png";
      preview.alt = source ? `Pratinjau ${activeStampLabel}` : "Tidak ada cap aktif";
      preview.classList.toggle("hidden", !source);
    }
    const compactPreview = el("signatoryStampSummaryPreview");
    if (compactPreview) {
      compactPreview.src = source || "./assets/stamps/agree.png";
      compactPreview.alt = source ? `Pratinjau ${activeStampLabel}` : "Tidak ada cap aktif";
      compactPreview.classList.toggle("stamp-preview-empty", !source);
    }
  }

  function updateStampPreviews() {
    const selected = state.privateSettings.selected_builtin_stamp;
    const preview = el("customStampPreview");
    let src = "./assets/stamps/agree.png";
    let alt = "Belum ada cap yang dipilih";
    if (selected === "custom" && customStampUrl()) {
      src = customStampUrl();
      alt = "Cap unggahan";
    } else if (selected) {
      src = localStampUrl(selected);
      alt = STAMPS.find((item) => item.id === selected)?.label || "Cap bawaan";
    }
    if (preview) {
      preview.src = src;
      preview.alt = alt;
      preview.classList.toggle("stamp-preview-empty", !selected);
    }
    qsa(".stamp-card").forEach((card) => card.classList.toggle("selected", card.dataset.stampId === (selected || "")));
    populatePrintStampOptions();
    updatePrintSettingsSummary();
  }

  function privateSettingsPayload(overrides = {}) {
    const merged = { ...DEFAULTS, ...state.privateSettings, ...overrides };
    return {
      user_id: sessionUserId(),
      report_title: merged.report_title ?? DEFAULTS.report_title,
      signatory_name: merged.signatory_name || DEFAULTS.signatory_name,
      signatory_role: merged.signatory_role || "",
      selected_builtin_stamp: merged.selected_builtin_stamp || null,
      custom_stamp_path: merged.custom_stamp_path || null,
      show_powered_by: merged.show_powered_by !== false
    };
  }


  async function saveInlineBrandingPatch(patch = {}) {
    const userId = sessionUserId();
    if (!userId) throw new Error("Masuk terlebih dahulu untuk mengubah identitas.");
    const nextPatch = {};
    if (Object.prototype.hasOwnProperty.call(patch, "app_name")) {
      nextPatch.app_name = String(patch.app_name ?? "").trim().slice(0, 80);
    }
    if (Object.prototype.hasOwnProperty.call(patch, "app_subtitle")) {
      nextPatch.app_subtitle = String(patch.app_subtitle ?? "").trim().slice(0, 120);
    }
    if (!Object.keys(nextPatch).length) return { ...state.userBranding };

    const merged = { ...DEFAULTS, ...state.userBranding, ...nextPatch };
    const payload = [{
      user_id: userId,
      app_name: merged.app_name,
      app_short_name: merged.app_short_name,
      app_subtitle: merged.app_subtitle,
      logo_path: merged.logo_path || null,
      background_path: merged.background_path || null,
      use_custom_background: Boolean(merged.use_custom_background),
      theme_key: ["senja","feminina"].includes(merged.theme_key) ? merged.theme_key : "senja"
    }];

    const rows = await restAuth("acms_user_branding", {
      method: "POST",
      query: { on_conflict: "user_id" },
      body: payload,
      headers: { Prefer: "resolution=merge-duplicates,return=representation" }
    });
    state.userBranding = { ...DEFAULTS, ...(rows?.[0] || payload[0]) };
    writeIdentitySessionCache(state.userBranding, userId);
    applyBranding();
    renderPersonalizationForm();
    window.dispatchEvent(new CustomEvent("acms:inline-branding-saved", {
      detail: {
        app_name: state.userBranding.app_name,
        app_subtitle: state.userBranding.app_subtitle
      }
    }));
    return { ...state.userBranding };
  }

  async function saveIdentityAppearance(event) {
    event.preventDefault();
    const button = el("saveIdentityAppearanceButton");
    const userId = sessionUserId();
    if (!userId) {
      toast("Silakan login sebelum menyimpan identitas dan tampilan.", "warning");
      return;
    }
    const brandingPatch = {
      user_id: userId,
      app_name: el("personalAppName").value.trim(),
      app_short_name: el("personalAppShortName").value.trim(),
      app_subtitle: el("personalAppSubtitle").value.trim(),
      logo_path: state.userBranding.logo_path || null,
      background_path: state.userBranding.background_path || null,
      use_custom_background: Boolean(state.userBranding.use_custom_background),
      theme_key: el("personalThemeKey")?.value || "senja"
    };
    const privatePatch = privateSettingsPayload({
      report_title: el("personalReportTitle").value.trim(),
      show_powered_by: el("showPoweredBy").checked
    });
    setBusy(button, true, "Menyimpan…");
    try {
      const [brandingRows, privateRows] = await Promise.all([
        restAuth("acms_user_branding", { method: "POST", query: { on_conflict: "user_id" }, body: [brandingPatch], headers: { Prefer: "resolution=merge-duplicates,return=representation" } }),
        restAuth("acms_settings", { method: "POST", query: { on_conflict: "user_id" }, body: [privatePatch], headers: { Prefer: "resolution=merge-duplicates,return=representation" } })
      ]);
      state.userBranding = { ...DEFAULTS, ...(brandingRows?.[0] || brandingPatch) };
      state.privateSettings = { ...DEFAULTS, ...(privateRows?.[0] || privatePatch) };
      writeIdentitySessionCache(state.userBranding, userId);
      persistThemeKey(state.userBranding.theme_key || el("personalThemeKey")?.value || "senja");
      const showTopbarHeader = el("showTopbarHeader")?.checked !== false;
      const showWorkspaceHeader = el("showWorkspaceHeader")?.checked !== false;
      persistTopbarHeaderVisible(showTopbarHeader);
      persistWorkspaceHeaderVisible(showWorkspaceHeader);
      applyTopbarHeaderVisibility(showTopbarHeader);
      applyWorkspaceHeaderVisibility(showWorkspaceHeader);
      // Corrective1: saving identity text must NOT override Anime Theme/Background.
      // Theme changes are handled by personalThemeKey change; Background changes by the explicit background buttons.
      // This preserves independent visual state when the user only edits identity fields.
      await refreshUserAssetUrls();
      applyBranding();
      renderPersonalizationForm();
      const loginAppearanceSynced = await window.ACMSLoginAppearance?.saveForCurrentUser?.();
      window.dispatchEvent(new CustomEvent("acms:identity-appearance-saved", {
        detail: { nickname: el("personalNickname")?.value.trim() || "", login_appearance_synced: loginAppearanceSynced !== false }
      }));
      if (loginAppearanceSynced === false) toast("Identitas tersimpan, tetapi sinkronisasi tema lintas perangkat belum berhasil. Coba simpan lagi saat koneksi stabil.", "warning", 7000);
      else toast("Identitas dan tampilan berhasil disimpan.");
    } catch (error) {
      toast(safeErrorText("personalization.identity.save", error, "Gagal menyimpan identitas dan tampilan."), "error", 7500);
    } finally {
      setBusy(button, false);
    }
  }

  async function saveSignatoryStamp(event) {
    event.preventDefault();
    const button = el("saveSignatoryStampButton");
    if (!sessionUserId()) {
      toast("Silakan login sebelum menyimpan cap dan penandatangan.", "warning");
      return;
    }
    const privatePatch = privateSettingsPayload({
      report_title: el("personalReportTitle")?.value.trim() || state.privateSettings.report_title || DEFAULTS.report_title,
      signatory_name: el("personalSignatoryName").value.trim() || DEFAULTS.signatory_name,
      signatory_role: el("personalSignatoryRole").value.trim() || "",
      selected_builtin_stamp: state.privateSettings.selected_builtin_stamp || null,
      custom_stamp_path: state.privateSettings.custom_stamp_path || null,
      show_powered_by: el("showPoweredBy")?.checked !== false
    });
    setBusy(button, true, "Menyimpan…");
    try {
      const rows = await restAuth("acms_settings", { method: "POST", query: { on_conflict: "user_id" }, body: [privatePatch], headers: { Prefer: "resolution=merge-duplicates,return=representation" } });
      state.privateSettings = { ...DEFAULTS, ...(rows?.[0] || privatePatch) };
      await refreshUserAssetUrls();
      applyBranding();
      renderPersonalizationForm();
      toast("Cap dan penandatangan berhasil disimpan.");
    } catch (error) {
      toast(safeErrorText("personalization.signatory.save", error, "Gagal menyimpan cap dan penandatangan."), "error", 7500);
    } finally {
      setBusy(button, false);
    }
  }

  function validateImage(file, { types, maxBytes, label }) {
    if (!file) throw new Error(`Pilih file ${label} terlebih dahulu.`);
    if (!types.includes(file.type)) throw new Error(`Format ${label} tidak didukung.`);
    if (file.size > maxBytes) throw new Error(`Ukuran ${label} melebihi batas yang diizinkan.`);
  }

  async function updateUserBranding(patch) {
    const userId = sessionUserId();
    const merged = { ...state.userBranding, ...patch };
    const payload = [{
      user_id: userId,
      app_name: merged.app_name ?? DEFAULTS.app_name,
      app_short_name: merged.app_short_name ?? DEFAULTS.app_short_name,
      app_subtitle: merged.app_subtitle ?? DEFAULTS.app_subtitle,
      logo_path: merged.logo_path || null,
      background_path: merged.background_path || null,
      use_custom_background: Boolean(merged.use_custom_background),
      theme_key: ["senja", "feminina"].includes(merged.theme_key) ? merged.theme_key : DEFAULTS.theme_key
    }];
    const rows = await restAuth("acms_user_branding", { method: "POST", query: { on_conflict: "user_id" }, body: payload, headers: { Prefer: "resolution=merge-duplicates,return=representation" } });
    state.userBranding = { ...DEFAULTS, ...(rows?.[0] || payload[0]) };
    await refreshUserAssetUrls();
    applyBranding();
    renderPersonalizationForm();
  }

  async function updatePrivateSettings(patch) {
    const userId = sessionUserId();
    const merged = { ...state.privateSettings, ...patch };
    const payload = [{
      user_id: userId,
      report_title: merged.report_title ?? DEFAULTS.report_title,
      signatory_name: merged.signatory_name || DEFAULTS.signatory_name,
      signatory_role: merged.signatory_role || "",
      custom_stamp_path: merged.custom_stamp_path || null,
      selected_builtin_stamp: merged.selected_builtin_stamp || null,
      show_powered_by: merged.show_powered_by !== false
    }];
    const rows = await restAuth("acms_settings", { method: "POST", query: { on_conflict: "user_id" }, body: payload, headers: { Prefer: "resolution=merge-duplicates,return=representation" } });
    state.privateSettings = { ...DEFAULTS, ...(rows?.[0] || payload[0]) };
    await refreshUserAssetUrls();
    applyBranding();
    renderPersonalizationForm();
  }

  async function handleLogoUpload(file) {
    validateImage(file, { types: ["image/png", "image/jpeg", "image/webp", "image/svg+xml"], maxBytes: 2 * 1024 * 1024, label: "logo" });
    const oldPath = state.userBranding.logo_path;
    const path = `${sessionUserId()}/branding/logo-${Date.now()}-${safeFilename(file.name)}`;
    await uploadBrandingAsset(path, file);
    await updateUserBranding({ logo_path: path });
    if (oldPath && oldPath !== path) {
      forgetAssetUrl("acms-branding", oldPath);
      deleteBrandingAssets([oldPath]).catch((error) => reportError("storage.logo.cleanup", error));
    }
    toast("Logo aplikasi berhasil diunggah dan diterapkan.");
  }

  async function handleBackgroundUpload(file) {
    validateImage(file, { types: ["image/png", "image/jpeg", "image/webp"], maxBytes: 5 * 1024 * 1024, label: "latar belakang" });
    const oldPath = state.userBranding.background_path;
    const path = `${sessionUserId()}/branding/background-${Date.now()}-${safeFilename(file.name)}`;
    await uploadBrandingAsset(path, file);
    persistBackgroundMode("custom");
    await updateUserBranding({ background_path: path, use_custom_background: true });
    if (oldPath && oldPath !== path) {
      forgetAssetUrl("acms-branding", oldPath);
      deleteBrandingAssets([oldPath]).catch((error) => reportError("storage.background.cleanup", error));
    }
    toast("Latar pribadi berhasil diunggah dan diterapkan setelah login.");
  }

  async function handleCustomStampUpload(file) {
    validateImage(file, { types: ["image/png", "image/jpeg", "image/webp"], maxBytes: 2 * 1024 * 1024, label: "cap" });
    const oldPath = state.privateSettings.custom_stamp_path;
    const path = `${sessionUserId()}/stamps/custom-${Date.now()}-${safeFilename(file.name)}`;
    await uploadBrandingAsset(path, file);
    await updatePrivateSettings({ custom_stamp_path: path, selected_builtin_stamp: "custom" });
    if (oldPath && oldPath !== path) {
      forgetAssetUrl("acms-branding", oldPath);
      deleteBrandingAssets([oldPath]).catch((error) => reportError("storage.stamp.cleanup", error));
    }
    toast("Cap unggahan berhasil disimpan dan dipilih.");
  }

  function openAssetPreview() {
    const modal = el("assetPreviewModal");
    const image = el("assetPreviewImage");
    if (!modal || !image) return;
    if (activeBackgroundMode() === "theme") {
      toast("Mode tanpa latar belakang hanya menggunakan warna tema aktif.", "success");
      return;
    }
    image.src = backgroundUrl();
    modal.classList.remove("hidden");
  }

  function closeAssetPreview() {
    el("assetPreviewModal")?.classList.add("hidden");
  }

  function populatePrintStampOptions() {
    const select = el("printStampSelect");
    if (!select) return;
    const current = select.value;
    const options = [
      ...STAMPS.map((stamp) => `<option value="${stamp.id}">${stamp.category}: ${escapeHtml(stamp.label)}</option>`),
      ...(customStampUrl() ? ['<option value="custom">Cap unggahan sendiri</option>'] : [])
    ];
    select.innerHTML = options.join("");
    const preferred = state.privateSettings.selected_builtin_stamp || "agree";
    select.value = options.some((option) => option.includes(`value=\"${preferred}\"`)) ? preferred : "agree";
    if (current && [...select.options].some((option) => option.value === current)) select.value = current;
    updatePrintStampPreview();
  }

  function printStampUrl() {
    const value = el("printStampSelect")?.value || "agree";
    return value === "custom" ? customStampUrl() : localStampUrl(value);
  }

  function updatePrintStampPreview() {
    const image = el("printStampPreview");
    if (!image) return;
    image.src = printStampUrl() || "./assets/stamps/agree.png";
  }

  function selectedPrintMode() {
    return qs('input[name="printDecorationMode"]:checked')?.value || "none";
  }

  function updatePrintModeUi() {
    const mode = selectedPrintMode();
    el("printStampControls")?.classList.toggle("hidden", !["stamp", "both"].includes(mode));
    el("signatureCanvasControls")?.classList.toggle("hidden", !["signature", "both"].includes(mode));
    if (["signature", "both"].includes(mode)) requestAnimationFrame(resizeSignatureCanvas);
  }

  function openPrintModal(event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
    }
    const modal = el("printPreparationModal");
    if (!modal) return;
    clearPrintDecorations({ force: true });
    qsa('input[name="printDecorationMode"]').forEach((radio) => { radio.checked = radio.value === "none"; });
    populatePrintStampOptions();
    clearSignature();
    const printDateInput = el("printDateInput");
    if (printDateInput) printDateInput.value = localTodayISO();
    const printPlaceInput = el("printPlaceInput");
    if (printPlaceInput) printPlaceInput.value = "";
    setReportPrintDate("");
    setReportPrintPlace("");
    updatePrintModeUi();
    modal.classList.remove("hidden");
    requestAnimationFrame(resizeSignatureCanvas);
  }

  function selectedSettingsPrintMode() {
    return qs('input[name="settingsPrintDecorationMode"]:checked')?.value || "none";
  }

  function openPrintPreparationFromSettings(event) {
    const presetDate = el("settingsPrintDateInput")?.value || localTodayISO();
    const presetPlace = el("settingsPrintPlaceInput")?.value || "";
    const presetMode = selectedSettingsPrintMode();
    openPrintModal(event);
    const printDateInput = el("printDateInput");
    if (printDateInput) printDateInput.value = presetDate;
    const printPlaceInput = el("printPlaceInput");
    if (printPlaceInput) printPlaceInput.value = presetPlace;
    qsa('input[name="printDecorationMode"]').forEach((radio) => { radio.checked = radio.value === presetMode; });
    updatePrintModeUi();
    if (["signature", "both"].includes(presetMode)) requestAnimationFrame(resizeSignatureCanvas);
  }

  function openReportFromSettings() {
    qs('.tab-button[data-tab="report"]')?.click();
    setTimeout(() => el("printReportButton")?.focus(), 100);
  }

  function closePrintModal(options = {}) {
    el("printPreparationModal")?.classList.add("hidden");
    if (!options?.preserveSignature) clearPrintDecorations({ force: true });
  }

  function getCanvas() { return el("signatureCanvas"); }

  function resizeSignatureCanvas() {
    const canvas = getCanvas();
    if (!canvas || canvas.closest(".hidden")) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#07193d";
    ctx.lineWidth = 2.4;
    redrawSignature();
    state.canvasReady = true;
  }

  function canvasPoint(event) {
    const canvas = getCanvas();
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function startStroke(event) {
    const canvas = getCanvas();
    if (!canvas) return;
    event.preventDefault();
    canvas.setPointerCapture?.(event.pointerId);
    state.activeStroke = [canvasPoint(event)];
    state.signatureStrokes.push(state.activeStroke);
    redrawSignature();
  }

  function moveStroke(event) {
    if (!state.activeStroke) return;
    event.preventDefault();
    state.activeStroke.push(canvasPoint(event));
    redrawSignature();
  }

  function endStroke(event) {
    if (!state.activeStroke) return;
    event.preventDefault();
    state.activeStroke = null;
  }

  function redrawSignature() {
    const canvas = getCanvas();
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#07193d";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of state.signatureStrokes) {
      if (!stroke.length) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      if (stroke.length === 1) ctx.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
      for (let i = 1; i < stroke.length; i += 1) ctx.lineTo(stroke[i].x, stroke[i].y);
      ctx.stroke();
    }
  }

  function undoSignature() {
    state.signatureStrokes.pop();
    state.activeStroke = null;
    redrawSignature();
  }

  function clearSignature() {
    state.signatureStrokes = [];
    state.activeStroke = null;
    redrawSignature();
  }

  function hasSignature() {
    return state.signatureStrokes.some((stroke) => stroke.length > 0);
  }

  function signatureDataUrl({ whiteBackground = false } = {}) {
    const canvas = getCanvas();
    if (!canvas) return "";
    const sourceContext = canvas.getContext("2d", { willReadFrequently: true });
    if (!sourceContext) return "";
    const { width, height } = canvas;
    const pixels = sourceContext.getImageData(0, 0, width, height).data;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const alpha = pixels[((y * width) + x) * 4 + 3];
        if (alpha <= 8) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return "";
    const inkWidth = maxX - minX + 1;
    const inkHeight = maxY - minY + 1;
    const padding = Math.max(14, Math.ceil(Math.max(inkWidth, inkHeight) * 0.12));
    const sourceX = Math.max(0, minX - padding);
    const sourceY = Math.max(0, minY - padding);
    const sourceWidth = Math.min(width - sourceX, inkWidth + padding * 2);
    const sourceHeight = Math.min(height - sourceY, inkHeight + padding * 2);
    const printableCanvas = document.createElement("canvas");
    printableCanvas.width = sourceWidth;
    printableCanvas.height = sourceHeight;
    const printableContext = printableCanvas.getContext("2d");
    if (!printableContext) return "";
    printableContext.clearRect(0, 0, sourceWidth, sourceHeight);
    if (whiteBackground) {
      printableContext.fillStyle = "#ffffff";
      printableContext.fillRect(0, 0, sourceWidth, sourceHeight);
    }
    printableContext.drawImage(canvas, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight);
    return printableCanvas.toDataURL("image/png");
  }

  function cancelPrintCleanupTimer() {
    if (!state.printCleanupTimer) return;
    clearTimeout(state.printCleanupTimer);
    state.printCleanupTimer = 0;
  }

  function clearPrintDecorations({ force = false } = {}) {
    if (!force && state.printInProgress) return;
    cancelPrintCleanupTimer();
    const area = el("printApprovalArea");
    if (area) area.replaceChildren();
    document.body.classList.remove("printing-report");
    setReportPrintDate("");
    setReportPrintPlace("");
    state.printInProgress = false;
    state.printAwaitingReturn = false;
    state.printWasHidden = false;
    state.printLostFocus = false;
    state.printMediaActive = false;
    clearSignature();
  }

  function schedulePrintCleanup(delay = 1600) {
    if (!state.printAwaitingReturn) return;
    cancelPrintCleanupTimer();
    state.printCleanupTimer = setTimeout(() => {
      state.printCleanupTimer = 0;
      clearPrintDecorations({ force: true });
    }, delay);
  }

  function beginPrintRetention() {
    cancelPrintCleanupTimer();
    state.printAwaitingReturn = true;
    state.printWasHidden = document.visibilityState === "hidden";
    state.printLostFocus = false;
    state.printMediaActive = window.matchMedia?.("print")?.matches === true;
    state.printCleanupTimer = setTimeout(() => {
      state.printCleanupTimer = 0;
      clearPrintDecorations({ force: true });
    }, 120000);
  }

  function isAndroidPrintFlow() {
    return /Android/i.test(navigator.userAgent || "");
  }

  function handlePrintReturnSignal() {
    if (!state.printAwaitingReturn || state.printMediaActive || document.visibilityState === "hidden") return;
    if (state.printWasHidden || state.printLostFocus || !isAndroidPrintFlow()) schedulePrintCleanup();
  }

  async function waitForImageReady(image, timeout = 8000) {
    if (!image) throw new Error("Elemen gambar cetak tidak tersedia.");
    if (!image.complete) {
      await new Promise((resolve, reject) => {
        let timer = 0;
        const cleanup = () => {
          clearTimeout(timer);
          image.removeEventListener("load", onLoad);
          image.removeEventListener("error", onError);
        };
        const onLoad = () => { cleanup(); resolve(); };
        const onError = () => { cleanup(); reject(new Error(`Gambar gagal dimuat: ${image.alt || "aset cetak"}`)); };
        image.addEventListener("load", onLoad, { once: true });
        image.addEventListener("error", onError, { once: true });
        timer = setTimeout(() => {
          cleanup();
          reject(new Error(`Waktu pemuatan gambar habis: ${image.alt || "aset cetak"}`));
        }, timeout);
      });
    }
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error(`Gambar tidak valid atau belum siap: ${image.alt || "aset cetak"}`);
    }
    if (typeof image.decode === "function") {
      try {
        await image.decode();
      } catch (error) {
        if (!image.naturalWidth || !image.naturalHeight) throw error;
      }
    }
  }

  async function waitForImages(root, { strict = false, timeout = 8000 } = {}) {
    if (!root) return;
    const results = await Promise.allSettled(qsa("img", root).map((image) => waitForImageReady(image, timeout)));
    const failure = results.find((result) => result.status === "rejected");
    if (failure && strict) throw failure.reason;
    if (failure) reportError("report.images.prepare", failure.reason);
  }

  function appendPrintImage(area, source, className, alt, container = null) {
    const image = new Image();
    image.className = className;
    image.alt = alt;
    image.loading = "eager";
    image.decoding = "sync";
    image.src = source;
    (container || area).append(image);
    return image;
  }

  function validatePrintApprovalArea(area, expectedImages) {
    if (!area || !area.isConnected) throw new Error("Area cap dan tanda tangan tidak berada di dokumen.");
    if (area.closest(".no-print")) throw new Error("Area cap dan tanda tangan berada di bagian yang tidak dicetak.");
    const images = qsa("img", area);
    if (images.length !== expectedImages || images.some((image) => !image.naturalWidth || !image.naturalHeight)) {
      throw new Error("Cap atau tanda tangan belum siap untuk dicetak.");
    }
    if (expectedImages === 0) return;
    const style = getComputedStyle(area);
    const rect = area.getBoundingClientRect();
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      throw new Error("Area cap dan tanda tangan sedang tersembunyi.");
    }
    if (!rect.width || !rect.height) {
      throw new Error("Area cap dan tanda tangan tidak memiliki ukuran yang dapat dicetak.");
    }
  }

  function showReportTab() {
    const button = qs('.tab-button[data-tab="report"]');
    button?.click();
  }

  async function executePreparedPrint(forcePlain = false) {
    if (state.printInProgress) {
      toast("Persiapan cetak masih berlangsung.", "warning");
      return;
    }
    const printDate = el("printDateInput")?.value || "";
    if (!printDate) {
      toast("Isi tanggal cetak terlebih dahulu.", "warning");
      el("printDateInput")?.focus();
      return;
    }
    setReportPrintDate(printDate);
    setReportPrintPlace(el("printPlaceInput")?.value || "");
    const mode = forcePlain ? "none" : selectedPrintMode();
    const needsStamp = ["stamp", "both"].includes(mode);
    const needsSignature = ["signature", "both"].includes(mode);
    if (needsSignature && !hasSignature()) {
      toast("Buat tanda tangan terlebih dahulu atau pilih cetak tanpa tanda tangan.", "warning");
      return;
    }
    if (needsStamp && el("printStampSelect")?.value === "custom" && state.privateSettings.custom_stamp_path) {
      try {
        await cacheAssetUrl("acms-branding", state.privateSettings.custom_stamp_path);
      } catch (error) {
        toast(safeErrorText("storage.stamp.reload", error, "Cap unggahan gagal dimuat ulang."), "error", 8000);
        return;
      }
    }
    const stamp = needsStamp ? printStampUrl() : "";
    if (needsStamp && !stamp) {
      toast("Cap belum tersedia. Pilih cap bawaan atau unggah cap sendiri.", "warning");
      return;
    }

    const area = el("printApprovalArea");
    if (area) {
      area.replaceChildren();
      if (needsStamp && needsSignature) {
        const wrap = document.createElement("div");
        wrap.className = "print-approval-combo";
        area.append(wrap);
        appendPrintImage(area, stamp, "printed-stamp", "Cap laporan", wrap);
        appendPrintImage(area, signatureDataUrl({ whiteBackground: false }), "printed-signature", "Tanda tangan sementara", wrap);
      } else {
        if (needsStamp) appendPrintImage(area, stamp, "printed-stamp", "Cap laporan");
        if (needsSignature) {
          const signatureWrap = document.createElement("div");
          signatureWrap.className = "print-signature-solo-card";
          area.append(signatureWrap);
          appendPrintImage(area, signatureDataUrl({ whiteBackground: true }), "printed-signature signature-solo", "Tanda tangan sementara", signatureWrap);
        }
      }
    }
    state.printInProgress = true;
    el("confirmPreparedPrintButton")?.setAttribute("disabled", "");
    el("printPlainButton")?.setAttribute("disabled", "");
    closePrintModal({ preserveSignature: true });
    showReportTab();
    applyBranding();
    document.body.classList.add("printing-report");
    let printOpened = false;
    try {
      await waitForImages(area, { strict: true });
      await waitForImages(el("tab-report"), { strict: false });
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      validatePrintApprovalArea(area, Number(needsStamp) + Number(needsSignature));
      beginPrintRetention();
      window.print();
      printOpened = true;
    } catch (error) {
      const report = reportError("report.print.prepare", error, "Cetak dibatalkan.");
      toast(formatErrorReport(report), "error", 8000);
    } finally {
      state.printInProgress = false;
      el("confirmPreparedPrintButton")?.removeAttribute("disabled");
      el("printPlainButton")?.removeAttribute("disabled");
      if (!printOpened) clearPrintDecorations({ force: true });
    }
  }

  async function resetLogo() {
    const oldPath = state.userBranding.logo_path;
    await updateUserBranding({ logo_path: null });
    if (oldPath) { forgetAssetUrl("acms-branding", oldPath); deleteBrandingAssets([oldPath]).catch((error) => reportError("storage.logo.cleanup", error)); }
    toast("Logo aplikasi dikembalikan ke logo bawaan ACMS.");
  }

  async function useThemeBackground() {
    persistBackgroundMode("theme");
    activateConventionalVisual({ background: "theme" }, "background-theme-selected");
    applyBranding();
    renderPersonalizationForm();
    toast("Mode tanpa latar belakang diterapkan. Warna latar sekarang mengikuti tema aktif.");
  }

  async function useCustomBackground() {
    if (!state.userBranding.background_path) throw new Error("Belum ada gambar latar pribadi yang tersimpan.");
    persistBackgroundMode("custom");
    await updateUserBranding({ use_custom_background: true });
    activateConventionalVisual({ background: "custom" }, "background-custom-selected");
    applyBranding();
    toast("Gambar latar pribadi berhasil diterapkan kembali.");
  }

  async function deleteCustomBackground() {
    const oldPath = state.userBranding.background_path;
    persistBackgroundMode("theme");
    await updateUserBranding({ background_path: null, use_custom_background: false });
    activateConventionalVisual({ background: "theme" }, "background-custom-deleted");
    applyBranding();
    if (oldPath) { forgetAssetUrl("acms-branding", oldPath); await deleteBrandingAssets([oldPath]); }
    toast("Latar khusus dihapus. Warna tema berhasil diterapkan kembali.");
  }

  async function deleteCustomStamp() {
    const oldPath = state.privateSettings.custom_stamp_path;
    await updatePrivateSettings({ custom_stamp_path: null, selected_builtin_stamp: null });
    if (oldPath) { forgetAssetUrl("acms-branding", oldPath); await deleteBrandingAssets([oldPath]); }
    toast("Cap unggahan dihapus.");
  }

  function resetToGeneric() {
    state.userBranding = { ...DEFAULTS };
    state.privateSettings = { ...DEFAULTS };
    state.currentUserId = null;
    state.initializedForUser = null;
    state.session = null;
    clearAssetUrls();
    applyThemeKey(savedThemeKey());
    applyTopbarHeaderVisibility(true);
    applyWorkspaceHeaderVisibility(savedWorkspaceHeaderVisible());
    renderPersonalizationForm();
    applyBranding();
  }

  async function initializeForCurrentSession() {
    const session = readSession();
    const userId = sessionUserId(session);
    state.session = session;

    if (!userId || !validConfig()) {
      if (state.currentUserId || state.initializedForUser) resetToGeneric();
      renderWelcomeBanner();
      return;
    }
    if (state.initializedForUser === userId) return;

    state.currentUserId = userId;
    const cachedIdentity = readIdentitySessionCache(userId);
    state.userBranding = { ...DEFAULTS, ...(cachedIdentity || {}) };
    state.privateSettings = { ...DEFAULTS };
    clearAssetUrls();

    try {
      await ensureUserBrandingRow();
      const [brandingLoaded] = await Promise.all([loadUserBranding(), loadPrivateSettings()]);
      await refreshUserAssetUrls();
      state.initializedForUser = brandingLoaded || cachedIdentity ? userId : null;
      renderPersonalizationForm();
      applyBranding();
      if (!brandingLoaded) {
        window.setTimeout(() => {
          if (sessionUserId() !== userId) return;
          loadUserBranding()
            .then((loaded) => {
              if (!loaded) return;
              state.initializedForUser = userId;
              renderPersonalizationForm();
              applyBranding();
            })
            .catch((error) => reportError("branding.reloadRetry", error));
        }, 1800);
      }
    } catch (error) {
      state.initializedForUser = cachedIdentity ? userId : null;
      renderPersonalizationForm();
      applyBranding();
      throw error;
    }
  }

  function bindEvents() {
    el("identityAppearanceForm")?.addEventListener("submit", saveIdentityAppearance);
    el("signatoryStampForm")?.addEventListener("submit", saveSignatoryStamp);

    el("personalLogoFile")?.addEventListener("change", async (event) => {
      const input = event.target;
      const file = input.files?.[0];
      if (!file) return;
      try { await handleLogoUpload(file); } catch (error) { toast(safeErrorText("storage.asset.operation", error), "error", 7000); }
      finally { input.value = ""; }
    });

    el("personalBackgroundFile")?.addEventListener("change", async (event) => {
      const input = event.target;
      const file = input.files?.[0];
      if (!file) return;
      try { await handleBackgroundUpload(file); } catch (error) { toast(safeErrorText("storage.asset.operation", error), "error", 7000); }
      finally { input.value = ""; }
    });

    el("customStampFile")?.addEventListener("change", async (event) => {
      const input = event.target;
      const file = input.files?.[0];
      if (!file) return;
      try { await handleCustomStampUpload(file); } catch (error) { toast(safeErrorText("storage.asset.operation", error), "error", 7000); }
      finally { input.value = ""; }
    });

    el("resetPersonalLogoButton")?.addEventListener("click", () => resetLogo().catch((error) => toast(safeErrorText("personalization.operation", error), "error")));
    el("previewBackgroundButton")?.addEventListener("click", openAssetPreview);
    el("useThemeBackgroundButton")?.addEventListener("click", () => useThemeBackground().catch((error) => toast(safeErrorText("personalization.operation", error), "error")));
    el("useCustomBackgroundButton")?.addEventListener("click", () => useCustomBackground().catch((error) => toast(safeErrorText("personalization.operation", error), "error")));
    el("deleteCustomBackgroundButton")?.addEventListener("click", () => deleteCustomBackground().catch((error) => toast(safeErrorText("personalization.operation", error), "error")));
    el("deleteCustomStampButton")?.addEventListener("click", () => deleteCustomStamp().catch((error) => toast(safeErrorText("personalization.operation", error), "error")));
    el("personalThemeKey")?.addEventListener("change", (event) => {
      persistThemeKey(event.target.value);
      activateConventionalVisual({ theme: event.target.value }, "theme-selected");
      applyThemeKey(event.target.value);
      applyBranding();
    });
    el("showTopbarHeader")?.addEventListener("change", (event) => {
      const visible = Boolean(event.target.checked);
      persistTopbarHeaderVisible(visible);
      applyTopbarHeaderVisibility(visible);
    });
    el("showWorkspaceHeader")?.addEventListener("change", (event) => {
      const visible = Boolean(event.target.checked);
      persistWorkspaceHeaderVisible(visible);
      applyWorkspaceHeaderVisibility(visible);
    });
    el("openPrintPreparationFromSettingsButton")?.addEventListener("click", openPrintPreparationFromSettings);
    el("openReportFromSettingsButton")?.addEventListener("click", openReportFromSettings);
    // RC35NR-A1.4: session/data control routing is owned canonically by app.js.
    // Do not forward sidebar/settings controls by synthetic click here; duplicate routing
    // can cause missed or repeated logout/reload behavior when this personalization layer changes.

    el("stampGallery")?.addEventListener("click", (event) => {
      const card = event.target.closest("[data-stamp-id]");
      if (!card) return;
      state.privateSettings.selected_builtin_stamp = card.dataset.stampId || null;
      renderStampGallery();
      updateStampPreviews();
    });

    document.addEventListener("click", (event) => {
      if (event.target.closest("#openPersonalizationButton")) {
        qs('.tab-button[data-tab="settings"]')?.click();
        setTimeout(() => el("personalizationPanel")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      }
      if (event.target.closest("#dismissPersonalizationButton")) {
        try { sessionStorage.setItem("acms_personalization_banner_dismissed", "1"); } catch {}
        renderWelcomeBanner();
      }
    });

    document.addEventListener("click", (event) => {
      if (event.target.closest("#printReportButton")) openPrintModal(event);
    }, true);

    qsa('input[name="printDecorationMode"]').forEach((radio) => radio.addEventListener("change", updatePrintModeUi));
    el("printStampSelect")?.addEventListener("change", updatePrintStampPreview);
    el("closePrintModalButton")?.addEventListener("click", closePrintModal);
    el("cancelPrintModalButton")?.addEventListener("click", closePrintModal);
    el("printPlainButton")?.addEventListener("click", () => executePreparedPrint(true));
    el("confirmPreparedPrintButton")?.addEventListener("click", () => executePreparedPrint(false));
    el("closeAssetPreviewButton")?.addEventListener("click", closeAssetPreview);

    ["printPreparationModal", "assetPreviewModal"].forEach((id) => el(id)?.addEventListener("click", (event) => {
      if (event.target === event.currentTarget) id === "printPreparationModal" ? closePrintModal() : closeAssetPreview();
    }));

    const canvas = getCanvas();
    canvas?.addEventListener("pointerdown", startStroke);
    canvas?.addEventListener("pointermove", moveStroke);
    canvas?.addEventListener("pointerup", endStroke);
    canvas?.addEventListener("pointercancel", endStroke);
    canvas?.addEventListener("pointerleave", (event) => { if (state.activeStroke && event.buttons === 0) endStroke(event); });
    el("undoSignatureButton")?.addEventListener("click", undoSignature);
    el("clearSignatureButton")?.addEventListener("click", clearSignature);

    window.addEventListener("resize", () => { if (!el("printPreparationModal")?.classList.contains("hidden")) resizeSignatureCanvas(); });
    window.addEventListener("afterprint", () => {
      if (!state.printAwaitingReturn) return;
      if (isAndroidPrintFlow()) {
        handlePrintReturnSignal();
        return;
      }
      schedulePrintCleanup(900);
    });
    const printMedia = window.matchMedia?.("print");
    const handlePrintMediaChange = (event) => {
      state.printMediaActive = event.matches;
      if (!event.matches) handlePrintReturnSignal();
    };
    printMedia?.addEventListener?.("change", handlePrintMediaChange);
    if (printMedia && !printMedia.addEventListener) printMedia.addListener?.(handlePrintMediaChange);
    document.addEventListener("visibilitychange", () => {
      if (!state.printAwaitingReturn) return;
      if (document.visibilityState === "hidden") {
        state.printWasHidden = true;
        return;
      }
      handlePrintReturnSignal();
    });
    window.addEventListener("blur", () => {
      if (state.printAwaitingReturn) state.printLostFocus = true;
    });
    window.addEventListener("focus", handlePrintReturnSignal);
    window.addEventListener("pageshow", handlePrintReturnSignal);
    window.addEventListener("beforeunload", () => clearPrintDecorations({ force: true }));

    el("logoutButton")?.addEventListener("click", () => {
      // Service exit now returns to the Arbor Vitae launcher while the account session remains active.
      // Generic branding reset is handled by acms:session-change only on a real account logout.
      clearPrintDecorations({ force: true });
    }, true);
  }


  window.ACMSPersonalization = Object.freeze({
    saveInlineBrandingPatch,
    getBranding: () => ({ ...state.userBranding }),
    getUserId: () => sessionUserId()
  });

  async function init() {
    bindEvents();
    renderStampGallery();
    renderPersonalizationForm();
    applyThemeKey(savedThemeKey());
    applyBranding();
    await initializeForCurrentSession();
    window.addEventListener("acms:session-change", (event) => {
      if (!event.detail?.authenticated) {
        resetToGeneric();
        return;
      }
      initializeForCurrentSession().catch((error) => {
        const report = reportError("personalization.loginLoad", error, "Personalisasi gagal dimuat.");
        toast(formatErrorReport(report), "error", 8000);
      });
    });
    window.addEventListener("acms:app-render", () => {
      applyBranding();
      renderWelcomeBanner();
    });
    window.addEventListener("acms:anime-package-released", () => {
      // Restore the user's saved conventional Theme/Background only after leaving Anime Experience.
      applyBranding();
      renderPersonalizationForm();
    });
    setInterval(() => {
      if (!sessionUserId()) return;
      refreshUserAssetUrls().then(applyBranding).catch((error) => reportError("storage.asset.refresh", error));
    }, 45 * 60 * 1000);
    console.info(`ACMS Personalized Treasury ${VERSION} siap.`);
  }

  init().catch((error) => {
    const report = reportError("personalization.init", error, "Fitur personalisasi gagal dimulai.");
    toast(formatErrorReport(report), "error", 9000);
  });
})();
