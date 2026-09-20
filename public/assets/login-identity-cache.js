(() => {
  'use strict';

  if (window.ACMSLoginIdentityCache) return;

  const VERSION = '1.6.0-alpha5-login-nickname-r6';
  const STORAGE_PREFIX = 'acms:login-identity:v2:';
  const MAX_NICKNAME_LENGTH = 40;
  const MAX_RECORD_LENGTH = 384;
  const state = {
    authenticated: false,
    activeHash: '',
    currentIdentity: null,
    emailTimer: 0,
    requestSequence: 0
  };

  const el = (id) => document.getElementById(id);
  const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

  function sanitizeNickname(value) {
    return String(value || '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NICKNAME_LENGTH);
  }

  async function hashEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return '';
    if (window.ACMSLoginAppearance?.hashEmail) return window.ACMSLoginAppearance.hashEmail(normalized);
    if (!globalThis.crypto?.subtle || !globalThis.TextEncoder) return '';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function storageKey(hash) {
    return hash ? `${STORAGE_PREFIX}${hash}` : '';
  }

  function readRecord(hash) {
    if (!hash) return null;
    try {
      const raw = localStorage.getItem(storageKey(hash));
      if (!raw || raw.length > MAX_RECORD_LENGTH) return null;
      const parsed = JSON.parse(raw);
      return {
        nickname: sanitizeNickname(parsed?.nickname),
        updatedAt: Number(parsed?.updatedAt) || 0
      };
    } catch {
      return null;
    }
  }

  function writeRecord(hash, nickname) {
    if (!hash) return false;
    const safeNickname = sanitizeNickname(nickname);
    try {
      if (!safeNickname) {
        localStorage.removeItem(storageKey(hash));
        return true;
      }
      localStorage.setItem(storageKey(hash), JSON.stringify({
        nickname: safeNickname,
        updatedAt: Date.now()
      }));
      return true;
    } catch {
      return false;
    }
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

  function greetingLineForHash(hash) {
    const lines = [
      'Senang melihat Anda kembali.',
      'Treasury Anda siap dilanjutkan.',
      'Mari lanjutkan pengelolaan finansial Anda.',
      'Ruang finansial Anda siap dilanjutkan.'
    ];
    const index = hash ? parseInt(hash.slice(0, 2), 16) % lines.length : 0;
    return lines[index];
  }

  function hideGreeting(reason = 'hidden') {
    const box = el('loginIdentityGreeting');
    if (!box) return;
    box.classList.add('hidden');
    box.dataset.identityReason = reason;
    box.removeAttribute('data-identity-account');
  }

  function showGreeting(identity, hash, reason = 'recognized') {
    const nickname = sanitizeNickname(identity?.nickname);
    const box = el('loginIdentityGreeting');
    if (!box) return false;

    const title = el('loginIdentityGreetingTitle');
    const message = el('loginIdentityGreetingMessage');
    if (nickname) {
      if (title) title.textContent = `Hai, ${nickname}!`;
      if (message) message.textContent = greetingLineForHash(hash);
      box.dataset.nicknameConfigured = 'true';
    } else {
      if (title) title.textContent = 'Hai, boleh kenalan?';
      if (message) message.textContent = '';
      box.dataset.nicknameConfigured = 'false';
    }

    box.dataset.identityReason = reason;
    if (hash) box.dataset.identityAccount = hash.slice(0, 12);
    box.classList.remove('hidden');
    return true;
  }

  async function loadForEmail(rawEmail, reason = 'email-recognized') {
    const sequence = ++state.requestSequence;
    const email = normalizeEmail(rawEmail);
    const input = el('loginEmail');
    if (!email || (input && !input.validity.valid)) {
      state.activeHash = '';
      state.currentIdentity = null;
      hideGreeting('email-empty-or-invalid');
      return null;
    }

    const hash = await hashEmail(email);
    if (sequence !== state.requestSequence) return null;
    if (!hash) {
      state.activeHash = '';
      state.currentIdentity = null;
      hideGreeting('hash-unavailable');
      return null;
    }

    const identity = readRecord(hash) || { nickname: '', updatedAt: 0 };
    state.activeHash = hash;
    state.currentIdentity = identity;

    if (window.ACMSLoginLogoCache?.loadForEmail) {
      window.ACMSLoginLogoCache.loadForEmail(email, 'identity-recognized').catch(() => {});
    }

    showGreeting(identity, hash, identity.nickname ? reason : 'nickname-not-configured');
    window.dispatchEvent(new CustomEvent('acms:login-identity-recognition', {
      detail: {
        version: VERSION,
        recognized: Boolean(identity.nickname),
        accountHash: hash.slice(0, 12),
        nickname: identity.nickname,
        reason
      }
    }));
    return { ...identity };
  }

  async function hydrateNicknameField() {
    const input = el('personalNickname');
    if (!input || !state.authenticated) return '';
    const email = currentUserEmail();
    const hash = await hashEmail(email);
    if (!hash) return '';
    const identity = readRecord(hash);
    input.value = sanitizeNickname(identity?.nickname);
    return input.value;
  }

  async function saveNicknameForCurrentUser(rawNickname, reason = 'settings-save') {
    if (!state.authenticated) return false;
    const email = currentUserEmail();
    if (!email) return false;
    const hash = await hashEmail(email);
    if (!hash) return false;
    const nickname = sanitizeNickname(rawNickname);
    const saved = writeRecord(hash, nickname);
    if (saved) {
      state.activeHash = hash;
      state.currentIdentity = { nickname, updatedAt: Date.now() };
      const input = el('personalNickname');
      if (input && input.value !== nickname) input.value = nickname;
      window.dispatchEvent(new CustomEvent('acms:login-identity-cache-saved', {
        detail: { version: VERSION, reason, accountHash: hash.slice(0, 12), nicknameConfigured: Boolean(nickname) }
      }));
    }
    return saved;
  }

  function scheduleEmailResolution(delay = 260) {
    clearTimeout(state.emailTimer);
    state.emailTimer = window.setTimeout(() => {
      if (state.authenticated) return;
      loadForEmail(el('loginEmail')?.value, 'email-input').catch(() => hideGreeting('read-failed'));
    }, delay);
  }

  function bind() {
    const emailInput = el('loginEmail');
    ['input', 'change', 'blur'].forEach((type) => emailInput?.addEventListener(type, () => scheduleEmailResolution()));

    window.addEventListener('acms:identity-appearance-saved', (event) => {
      saveNicknameForCurrentUser(event.detail?.nickname, 'identity-appearance-saved').catch(() => {});
    });

    window.addEventListener('acms:app-render', () => {
      if (state.authenticated) hydrateNicknameField().catch(() => {});
    });

    window.addEventListener('acms:session-change', (event) => {
      state.authenticated = Boolean(event.detail?.authenticated);
      if (state.authenticated) {
        hideGreeting('authenticated');
        window.setTimeout(() => hydrateNicknameField().catch(() => {}), 250);
      } else {
        state.activeHash = '';
        state.currentIdentity = null;
        scheduleEmailResolution(120);
      }
    });

    window.addEventListener('acms:login-logo-cache-ready', () => scheduleEmailResolution(60));

    const initialUser = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    state.authenticated = Boolean(initialUser?.id || currentUserEmail());
    if (state.authenticated) window.setTimeout(() => hydrateNicknameField().catch(() => {}), 350);
    else scheduleEmailResolution(20);
  }

  window.ACMSLoginIdentityCache = Object.freeze({
    version: VERSION,
    loadForEmail,
    hydrateNicknameField,
    saveNicknameForCurrentUser: (nickname) => saveNicknameForCurrentUser(nickname, 'api-save'),
    getCurrentIdentity: () => state.currentIdentity ? { ...state.currentIdentity } : null,
    hideGreeting: () => hideGreeting('api-hide')
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
