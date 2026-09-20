(() => {
  'use strict';

  const VERSION = '1.0.0';
  const DEFAULT_LOGO = './assets/logos/acms-founder-finance-tree-20260917-640.webp';
  const DB_NAME = 'acms-login-logo-cache-v1';
  const DB_VERSION = 1;
  const STORE_NAME = 'logos';
  const MAX_BYTES = 2 * 1024 * 1024;
  const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);

  const state = {
    dbPromise: null,
    objectUrl: '',
    requestSequence: 0,
    emailTimer: 0,
    captureTimer: 0,
    pendingUploadFile: null,
    pendingUploadAt: 0,
    previewObserver: null,
    authenticated: false,
    activeHash: ''
  };

  const el = (id) => document.getElementById(id);
  const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

  function absoluteUrl(value) {
    try { return new URL(String(value || ''), document.baseURI).href; } catch { return ''; }
  }

  function defaultLogoUrl() {
    return absoluteUrl(DEFAULT_LOGO);
  }

  function isDefaultLogo(value) {
    const candidate = absoluteUrl(value);
    return !candidate || candidate === defaultLogoUrl();
  }

  function revokeObjectUrl() {
    if (!state.objectUrl) return;
    URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = '';
  }

  function setDefaultLoginLogo(reason = 'default') {
    const image = el('loginBrandLogo');
    if (!image) return;
    revokeObjectUrl();
    image.src = DEFAULT_LOGO;
    image.alt = 'Logo ACMS';
    image.dataset.loginLogoSource = 'default';
    image.dataset.loginLogoReason = reason;
    image.removeAttribute('data-login-logo-account');
  }

  function setPersonalLoginLogo(blob, hash, reason = 'cache') {
    const image = el('loginBrandLogo');
    if (!image || !(blob instanceof Blob)) return false;
    revokeObjectUrl();
    state.objectUrl = URL.createObjectURL(blob);
    image.src = state.objectUrl;
    image.alt = 'Logo pribadi akun';
    image.dataset.loginLogoSource = 'personal-cache';
    image.dataset.loginLogoReason = reason;
    image.dataset.loginLogoAccount = hash.slice(0, 12);
    return true;
  }

  function openDatabase() {
    if (!('indexedDB' in globalThis)) return Promise.reject(new Error('IndexedDB tidak tersedia.'));
    if (state.dbPromise) return state.dbPromise;
    state.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'hash' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Cache logo lokal tidak dapat dibuka.'));
      request.onblocked = () => reject(new Error('Cache logo lokal sedang digunakan oleh tab lain.'));
    });
    return state.dbPromise;
  }

  async function transaction(mode, action) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      let result;
      try { result = action(store); } catch (error) { reject(error); return; }
      tx.oncomplete = () => resolve(result?.result);
      tx.onerror = () => reject(tx.error || result?.error || new Error('Operasi cache logo lokal gagal.'));
      tx.onabort = () => reject(tx.error || new Error('Operasi cache logo lokal dibatalkan.'));
    });
  }

  const getRecord = (hash) => transaction('readonly', (store) => store.get(hash));
  const putRecord = (record) => transaction('readwrite', (store) => store.put(record));
  const deleteRecord = (hash) => transaction('readwrite', (store) => store.delete(hash));

  async function hashEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return '';
    if (window.ACMSLoginAppearance?.hashEmail) {
      return window.ACMSLoginAppearance.hashEmail(normalized);
    }
    if (!globalThis.crypto?.subtle || !globalThis.TextEncoder) return '';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function validBlob(blob) {
    return blob instanceof Blob
      && blob.size > 0
      && blob.size <= MAX_BYTES
      && ALLOWED_TYPES.has(String(blob.type || '').toLowerCase());
  }

  async function saveBlobForEmail(email, blob, source = 'authenticated-logo') {
    const normalized = normalizeEmail(email);
    if (!normalized || !validBlob(blob)) return false;
    const hash = await hashEmail(normalized);
    if (!hash) return false;
    await putRecord({
      hash,
      blob,
      mime: blob.type,
      size: blob.size,
      updatedAt: Date.now(),
      source
    });
    return true;
  }

  async function clearForEmail(email) {
    const hash = await hashEmail(email);
    if (!hash) return false;
    await deleteRecord(hash);
    if (state.activeHash === hash) {
      state.activeHash = '';
      setDefaultLoginLogo('personal-logo-reset');
    }
    return true;
  }

  async function loadForEmail(rawEmail, reason = 'email-recognized') {
    const sequence = ++state.requestSequence;
    const email = normalizeEmail(rawEmail);
    const input = el('loginEmail');
    if (!email || (input && !input.validity.valid)) {
      state.activeHash = '';
      setDefaultLoginLogo('email-empty-or-invalid');
      return false;
    }

    const hash = await hashEmail(email);
    if (sequence !== state.requestSequence) return false;
    if (!hash) {
      state.activeHash = '';
      setDefaultLoginLogo('email-hash-unavailable');
      return false;
    }

    let record = null;
    try { record = await getRecord(hash); } catch { record = null; }
    if (sequence !== state.requestSequence) return false;

    if (!record || !validBlob(record.blob)) {
      state.activeHash = hash;
      setDefaultLoginLogo('no-personal-logo-cache');
      return false;
    }

    state.activeHash = hash;
    return setPersonalLoginLogo(record.blob, hash, reason);
  }

  function currentUserEmail() {
    const bridgeEmail = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.email;
    if (bridgeEmail) return normalizeEmail(bridgeEmail);
    try {
      const session = JSON.parse(sessionStorage.getItem('acms_supabase_session_v2') || 'null');
      return normalizeEmail(session?.user?.email);
    } catch {
      return '';
    }
  }

  function currentPreviewSource() {
    const preview = el('personalLogoPreview') || el('brandLogoTop');
    return preview?.currentSrc || preview?.getAttribute('src') || '';
  }

  async function fetchImageBlob(url) {
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error(`Logo tidak dapat disalin ke cache lokal (${response.status}).`);
    const blob = await response.blob();
    if (!validBlob(blob)) throw new Error('Format atau ukuran logo tidak memenuhi batas cache lokal.');
    return blob;
  }

  async function captureAuthenticatedLogo(reason = 'branding-render') {
    if (!state.authenticated) return false;
    const email = currentUserEmail();
    if (!email) return false;

    const source = currentPreviewSource();
    if (isDefaultLogo(source)) {
      state.pendingUploadFile = null;
      state.pendingUploadAt = 0;
      try { await clearForEmail(email); } catch {}
      return true;
    }

    let blob = null;
    let sourceLabel = reason;
    const pendingFresh = state.pendingUploadFile && (Date.now() - state.pendingUploadAt < 120000);
    if (pendingFresh && validBlob(state.pendingUploadFile)) {
      blob = state.pendingUploadFile;
      sourceLabel = 'personal-logo-upload';
    } else {
      try { blob = await fetchImageBlob(source); } catch { return false; }
      sourceLabel = 'personal-logo-signed-url';
    }

    const saved = await saveBlobForEmail(email, blob, sourceLabel).catch(() => false);
    if (saved) {
      state.pendingUploadFile = null;
      state.pendingUploadAt = 0;
    }
    return saved;
  }

  function scheduleEmailResolution(delay = 360) {
    clearTimeout(state.emailTimer);
    state.emailTimer = window.setTimeout(() => {
      if (state.authenticated) return;
      loadForEmail(el('loginEmail')?.value, 'email-recognized').catch(() => setDefaultLoginLogo('cache-read-failed'));
    }, delay);
  }

  function scheduleCapture(reason = 'branding-change', delay = 420) {
    clearTimeout(state.captureTimer);
    state.captureTimer = window.setTimeout(() => {
      captureAuthenticatedLogo(reason).catch(() => {});
    }, delay);
  }

  function bindPreviewObserver() {
    const preview = el('personalLogoPreview') || el('brandLogoTop');
    if (!preview || state.previewObserver) return;
    state.previewObserver = new MutationObserver(() => scheduleCapture('branding-preview-mutation'));
    state.previewObserver.observe(preview, { attributes: true, attributeFilter: ['src'] });
  }

  function bind() {
    const emailInput = el('loginEmail');
    ['input', 'change', 'blur'].forEach((type) => emailInput?.addEventListener(type, () => scheduleEmailResolution()));

    document.addEventListener('change', (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.id !== 'personalLogoFile') return;
      const file = input.files?.[0];
      if (!file || !validBlob(file)) {
        state.pendingUploadFile = null;
        state.pendingUploadAt = 0;
        return;
      }
      state.pendingUploadFile = file;
      state.pendingUploadAt = Date.now();
    }, true);

    window.addEventListener('acms:login-appearance-change', () => scheduleEmailResolution(80));
    window.addEventListener('acms:app-render', () => {
      if (state.authenticated) scheduleCapture('app-render', 650);
    });
    window.addEventListener('acms:session-change', (event) => {
      state.authenticated = Boolean(event.detail?.authenticated);
      if (state.authenticated) {
        scheduleCapture('session-authenticated', 800);
      } else {
        state.pendingUploadFile = null;
        state.pendingUploadAt = 0;
        state.activeHash = '';
        setDefaultLoginLogo('session-unauthenticated');
        scheduleEmailResolution(250);
      }
    });

    bindPreviewObserver();
    const initialUser = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    state.authenticated = Boolean(initialUser?.id);
    if (state.authenticated) scheduleCapture('restored-session', 900);
    else scheduleEmailResolution(20);
  }

  window.ACMSLoginLogoCache = Object.freeze({
    version: VERSION,
    ready: true,
    maxBytes: MAX_BYTES,
    loadForEmail,
    saveBlobForEmail,
    clearForEmail,
    captureCurrentUserLogo: () => captureAuthenticatedLogo('api-capture'),
    resetLoginLogo: () => setDefaultLoginLogo('api-reset')
  });

  bind();
  window.dispatchEvent(new CustomEvent('acms:login-logo-cache-ready', {
    detail: { version: VERSION, indexedDbAvailable: 'indexedDB' in globalThis }
  }));
})();
