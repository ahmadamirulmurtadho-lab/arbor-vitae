(() => {
  'use strict';

  if (window.ACMSLoginAppearance) return;

  const VERSION = '1.6.0-alpha5-auth-pref-001-account-synced-masculina-default';
  const STORAGE_PREFIX = 'acms:login-appearance:v1:';
  const VALID_THEMES = new Set(['neon', 'senja', 'feminina']);
  const VALID_BACKGROUNDS = new Set(['theme', 'museum', 'custom']);
  const VALID_ANIME = new Set(['off', 'feminina', 'masculina']);
  const EXPERIENCE_PRESETS = Object.freeze({
    off: Object.freeze({ theme: 'neon', background: 'museum', label: 'Standard Experience' }),
    feminina: Object.freeze({ theme: 'feminina', background: 'anime-feminina', package: 'feminina', label: 'Anime Experience Feminina' }),
    masculina: Object.freeze({ theme: 'senja', background: 'anime-masculina', package: 'masculina', label: 'Anime Experience Masculina' })
  });
  const DEFAULT_APPEARANCE = Object.freeze({
    theme: 'senja',
    anime: 'masculina',
    conventionalTheme: 'neon',
    conventionalBackground: 'museum',
    animeThemeActive: true,
    animeBackgroundActive: true
  });
  // AUTH-PREF-001: every unresolved/new auth surface starts from the approved
  // Anime Masculina default. Existing account preferences are resolved only
  // after authentication, then become authoritative across devices.
  const BOOT_APPEARANCE = Object.freeze({ ...DEFAULT_APPEARANCE });
  const state = {
    current: { ...BOOT_APPEARANCE },
    currentHash: '',
    pendingEmail: '',
    pendingAppearance: null,
    authenticated: false,
    forgotOpen: false,
    emailTimer: 0,
    themeObserver: null,
    manualAnimeOverride: false,
    remoteResolved: false,
    remoteExists: false,
    remoteSyncError: ''
  };

  const el = (id) => document.getElementById(id);
  const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
  const clone = (value) => ({
    theme: value.theme,
    anime: value.anime,
    conventionalTheme: value.conventionalTheme,
    conventionalBackground: value.conventionalBackground,
    animeThemeActive: Boolean(value.animeThemeActive),
    animeBackgroundActive: Boolean(value.animeBackgroundActive)
  });

  function sanitizeAppearance(value, fallback = DEFAULT_APPEARANCE) {
    const candidate = value && typeof value === 'object' ? value : {};
    const safeFallback = fallback && typeof fallback === 'object' ? fallback : DEFAULT_APPEARANCE;
    const fallbackAnime = VALID_ANIME.has(safeFallback.anime) ? safeFallback.anime : DEFAULT_APPEARANCE.anime;
    const anime = VALID_ANIME.has(candidate.anime) ? candidate.anime : fallbackAnime;
    const preset = EXPERIENCE_PRESETS[anime] || EXPERIENCE_PRESETS.masculina;

    // Legacy stored records only had {theme, anime}. For Anime-active legacy records,
    // theme was the package preset, so conventional Theme safely falls back to Neon.
    const legacyTheme = VALID_THEMES.has(candidate.theme) ? candidate.theme : '';
    const fallbackConventionalTheme = VALID_THEMES.has(safeFallback.conventionalTheme)
      ? safeFallback.conventionalTheme
      : (safeFallback.anime === 'off' && VALID_THEMES.has(safeFallback.theme) ? safeFallback.theme : 'neon');
    const conventionalTheme = VALID_THEMES.has(candidate.conventionalTheme)
      ? candidate.conventionalTheme
      : (anime === 'off' && legacyTheme ? legacyTheme : fallbackConventionalTheme);
    const conventionalBackground = VALID_BACKGROUNDS.has(candidate.conventionalBackground)
      ? candidate.conventionalBackground
      : (VALID_BACKGROUNDS.has(safeFallback.conventionalBackground) ? safeFallback.conventionalBackground : 'museum');

    const hasBackgroundFlag = typeof candidate.animeBackgroundActive === 'boolean';
    // RC14 hard isolation: an active Anime package always owns the rendered Theme.
    // Legacy records may contain animeThemeActive=false after a conventional Theme
    // selection. Preserve that conventional preference for Anime OFF, but never let
    // it reactivate Neon (or another conventional Theme) while Anime is active.
    const animeThemeActive = anime !== 'off';
    const animeBackgroundActive = anime !== 'off' && (hasBackgroundFlag ? candidate.animeBackgroundActive : (typeof safeFallback.animeBackgroundActive === 'boolean' ? safeFallback.animeBackgroundActive : true));

    return {
      theme: animeThemeActive ? preset.theme : conventionalTheme,
      anime,
      conventionalTheme,
      conventionalBackground,
      animeThemeActive,
      animeBackgroundActive
    };
  }

  function experiencePreset(appearance = state.current) {
    return EXPERIENCE_PRESETS[appearance?.anime] || EXPERIENCE_PRESETS.masculina;
  }

  async function hashEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized || !globalThis.crypto?.subtle || !globalThis.TextEncoder) return '';
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  async function storageKeyForEmail(email) {
    const hash = await hashEmail(email);
    return hash ? `${STORAGE_PREFIX}${hash}` : '';
  }

  function readStorageByKey(key) {
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (!raw || raw.length > 512) return null;
      const parsed = JSON.parse(raw);
      return sanitizeAppearance(parsed);
    } catch {
      return null;
    }
  }

  function writeStorageByKey(key, appearance) {
    if (!key) return false;
    try {
      localStorage.setItem(key, JSON.stringify(sanitizeAppearance(appearance)));
      return true;
    } catch {
      return false;
    }
  }

  async function loadForEmail(email) {
    const key = await storageKeyForEmail(email);
    return key ? readStorageByKey(key) : null;
  }

  async function saveForEmail(email, appearance = state.current) {
    const key = await storageKeyForEmail(email);
    return key ? writeStorageByKey(key, appearance) : false;
  }

  async function loadRemoteForAuthenticatedUser() {
    const request = window.ACMS_APP_BRIDGE?.requestLoginAppearancePreference;
    if (!state.authenticated || typeof request !== 'function') {
      state.remoteResolved = false;
      state.remoteExists = false;
      state.remoteSyncError = 'remote_bridge_unavailable';
      return { resolved: false, exists: false, appearance: null };
    }
    try {
      const data = await request({ method: 'GET' });
      const exists = Boolean(data?.exists && data?.preference);
      state.remoteResolved = true;
      state.remoteExists = exists;
      state.remoteSyncError = '';
      return {
        resolved: true,
        exists,
        appearance: exists ? sanitizeAppearance(data.preference, DEFAULT_APPEARANCE) : null
      };
    } catch (error) {
      state.remoteResolved = false;
      state.remoteExists = false;
      state.remoteSyncError = String(error?.message || error || 'remote_load_failed').slice(0, 240);
      return { resolved: false, exists: false, appearance: null, error };
    }
  }

  async function saveRemoteForAuthenticatedUser(appearance = state.current) {
    const request = window.ACMS_APP_BRIDGE?.requestLoginAppearancePreference;
    if (!state.authenticated || typeof request !== 'function') return false;
    try {
      const data = await request({ method: 'POST', body: { appearance: sanitizeAppearance(appearance, DEFAULT_APPEARANCE) } });
      const saved = Boolean(data?.ok && data?.preference);
      if (saved) {
        state.remoteResolved = true;
        state.remoteExists = true;
        state.remoteSyncError = '';
      }
      return saved;
    } catch (error) {
      state.remoteSyncError = String(error?.message || error || 'remote_save_failed').slice(0, 240);
      return false;
    }
  }

  function effectiveAnime(appearance = state.current) {
    if (appearance.anime === 'off' || state.forgotOpen) return 'off';
    return appearance.anime;
  }

  function hydrateSelectorThumbnails() {
    if (state.current.anime === 'off') return;
    document.querySelectorAll('img[data-anime-thumb-src]').forEach((image) => {
      const desired = image.dataset.animeThumbSrc;
      if (desired && image.getAttribute('src') !== desired) image.setAttribute('src', desired);
    });
  }

  function updateStatus(message = '') {
    const node = el('loginAppearanceStatus');
    if (!node) return;
    if (message) {
      node.textContent = message;
      return;
    }
    if (!globalThis.crypto?.subtle) {
      node.textContent = 'Penyimpanan per akun tidak tersedia di browser ini; tampilan hanya berlaku sementara.';
      return;
    }
    if (state.current.anime === 'off') {
      node.textContent = 'Anime Experience nonaktif. Runtime dan asset Anime tidak dimuat.';
    } else if (state.current.anime === 'feminina') {
      node.textContent = 'Anime Experience Feminina aktif sebagai paket visual mandiri.';
    } else {
      node.textContent = 'Anime Experience Masculina aktif sebagai paket visual mandiri.';
    }
  }

  function applyToDom(reason = 'apply') {
    const safe = sanitizeAppearance(state.current);
    state.current = safe;
    const effective = effectiveAnime(safe);

    const effectiveBackground = safe.animeBackgroundActive
      ? safe.anime
      : safe.conventionalBackground;

    [el('loginView'), el('registrationView'), el('launcherView'), el('learningActivationView'), el('learningWorkspaceView')].filter(Boolean).forEach((view) => {
      view.dataset.loginTheme = safe.theme;
      view.dataset.loginAnime = safe.anime;
      view.dataset.loginAnimeEffective = effective;
      view.dataset.loginBackground = effectiveBackground;
    });

    const experience = el('loginExperience');
    if (experience) {
      experience.dataset.loginTheme = safe.theme;
      experience.dataset.animeChoice = safe.anime;
      experience.dataset.animeEffective = effective;
    }

    const selector = {
      off: el('loginAnimeOff'),
      feminina: el('loginAnimeFeminina'),
      masculina: el('loginAnimeMasculina')
    };
    Object.entries(selector).forEach(([value, input]) => {
      if (input) input.checked = safe.anime === value;
    });

    document.documentElement.dataset.loginTheme = safe.theme;
    document.documentElement.dataset.loginAnime = safe.anime;
    document.documentElement.dataset.animeExperience = safe.anime;
    document.documentElement.dataset.animeCharacter = safe.anime;
    document.documentElement.dataset.animeBuiltInTheme = safe.animeThemeActive ? safe.anime : 'off';
    document.documentElement.dataset.animeBuiltInBackground = safe.animeBackgroundActive ? safe.anime : 'off';
    document.documentElement.dataset.loginBackground = effectiveBackground;
    document.documentElement.dataset.conventionalTheme = safe.conventionalTheme;
    document.documentElement.dataset.conventionalBackground = safe.conventionalBackground;
    hydrateSelectorThumbnails();
    updateStatus();

    window.dispatchEvent(new CustomEvent('acms:login-appearance-change', {
      detail: {
        version: VERSION,
        reason,
        appearance: clone(safe),
        effectiveAnime: effective,
        accountResolved: Boolean(state.currentHash),
        authenticated: state.authenticated
      }
    }));
  }

  function setCurrent(next, reason = 'manual') {
    const patch = { ...(next || {}) };
    if (Object.prototype.hasOwnProperty.call(patch, 'anime')) {
      if (patch.anime === 'off') {
        patch.animeThemeActive = false;
        patch.animeBackgroundActive = false;
      } else if (VALID_ANIME.has(patch.anime)) {
        // Selecting an Anime package explicitly restores its approved built-in visual pair.
        patch.animeThemeActive = true;
        patch.animeBackgroundActive = true;
        try { sessionStorage.removeItem('acms:r7b:force-anime-off-session'); } catch {}
      }
    }
    state.current = sanitizeAppearance({ ...state.current, ...patch }, state.current);
    applyToDom(reason);
    if (state.authenticated) applyExperienceToApp(`${reason}-authenticated`);
    return clone(state.current);
  }

  function resetToDefault(reason = 'default') {
    state.currentHash = '';
    state.manualAnimeOverride = false;
    let forcedOff = false;
    try { forcedOff = sessionStorage.getItem('acms:r7b:force-anime-off-session') === '1'; } catch {}
    state.current = { ...(forcedOff ? { ...DEFAULT_APPEARANCE, anime: 'off', theme: 'neon', animeThemeActive: false, animeBackgroundActive: false } : BOOT_APPEARANCE) };
    applyToDom(reason);
  }

  async function resolveStoredAppearance(rawEmail, options = {}) {
    const email = normalizeEmail(rawEmail);
    const validateLoginField = options.validateLoginField !== false;
    const reasonPrefix = String(options.reasonPrefix || 'account').replace(/[^a-z0-9-]/gi, '').slice(0, 32) || 'account';
    const emailInput = el('loginEmail');
    if (!email || (validateLoginField && emailInput && !emailInput.validity.valid)) {
      state.currentHash = '';
      if (state.manualAnimeOverride) {
        state.current = sanitizeAppearance({ ...DEFAULT_APPEARANCE, anime: state.current.anime });
        applyToDom(`${reasonPrefix}-email-invalid-preserve-manual`);
      } else {
        resetToDefault(`${reasonPrefix}-email-invalid-or-empty`);
      }
      return clone(state.current);
    }

    const hash = await hashEmail(email);
    if (!hash) {
      state.currentHash = '';
      setCurrent(DEFAULT_APPEARANCE, `${reasonPrefix}-hash-unavailable`);
      return clone(state.current);
    }
    if (hash === state.currentHash) {
      applyToDom(`${reasonPrefix}-preference-reused`);
      return clone(state.current);
    }

    state.currentHash = hash;
    const saved = readStorageByKey(`${STORAGE_PREFIX}${hash}`);
    if (saved) {
      state.current = saved;
      state.manualAnimeOverride = false;
      applyToDom(`${reasonPrefix}-preference-loaded`);
    } else if (state.manualAnimeOverride) {
      state.current = sanitizeAppearance({ ...DEFAULT_APPEARANCE, anime: state.current.anime });
      applyToDom(`${reasonPrefix}-manual-choice-preserved`);
    } else {
      let forcedOff = false;
      try { forcedOff = sessionStorage.getItem('acms:r7b:force-anime-off-session') === '1'; } catch {}
      state.current = { ...(forcedOff ? BOOT_APPEARANCE : DEFAULT_APPEARANCE) };
      applyToDom(`${reasonPrefix}-default-loaded`);
    }
    return clone(state.current);
  }

  async function resolveForEmail(rawEmail) {
    return resolveStoredAppearance(rawEmail, { validateLoginField: true, reasonPrefix: 'account' });
  }

  async function applyForExternalAccount(rawEmail, reasonPrefix = 'external-account') {
    return resolveStoredAppearance(rawEmail, { validateLoginField: false, reasonPrefix });
  }

  function scheduleEmailResolution() {
    clearTimeout(state.emailTimer);
    state.emailTimer = window.setTimeout(() => {
      resolveForEmail(el('loginEmail')?.value).catch(() => {
        state.currentHash = '';
        resetToDefault('email-resolution-failed');
      });
    }, 320);
  }

  function togglePassword(inputId, buttonId, visibleLabel, hiddenLabel) {
    const input = el(inputId);
    const button = el(buttonId);
    if (!input || !button || button.dataset.visibilityBound) return;
    button.dataset.visibilityBound = '1';
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? hiddenLabel : visibleLabel);
      const icon = button.querySelector('[aria-hidden="true"]');
      if (icon) icon.textContent = show ? '◎' : '◉';
      input.focus({ preventScroll: true });
    });
  }

  function showForgotPassword() {
    state.forgotOpen = true;
    ['configErrorView', 'loginView', 'registrationView', 'appView'].forEach((id) => el(id)?.classList.add('hidden'));
    el('forgotPasswordView')?.classList.remove('hidden');
    window.dispatchEvent(new CustomEvent('acms:forgot-password-visibility', { detail: { open: true } }));
    el('forgotPasswordBackButton')?.focus();
  }

  function hideForgotPassword() {
    state.forgotOpen = false;
    el('forgotPasswordView')?.classList.add('hidden');
    el('registrationView')?.classList.add('hidden');
    el('configErrorView')?.classList.add('hidden');

    // Corrective1: closing Forgot Password must respect the authenticated
    // session. The previous implementation always hid appView and revived
    // loginView, which could visually carry Login into an already-open app.
    if (state.authenticated || window.ACMS_APP_BRIDGE?.getCurrentUser?.()) {
      el('loginView')?.classList.add('hidden');
      el('appView')?.classList.remove('hidden');
      window.dispatchEvent(new CustomEvent('acms:forgot-password-visibility', { detail: { open: false, authenticated: true } }));
      return;
    }

    el('appView')?.classList.add('hidden');
    el('loginView')?.classList.remove('hidden');
    applyToDom('forgot-password-closed');
    window.dispatchEvent(new CustomEvent('acms:forgot-password-visibility', { detail: { open: false, authenticated: false } }));
    el('forgotPasswordButton')?.focus();
  }

  function currentUserEmail() {
    return normalizeEmail(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.email || '');
  }

  function currentUserId() {
    return String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || '').trim();
  }


  /* Corrective1: Character, built-in Theme, and built-in Background are independent.
     A conventional Theme override disables only Anime Theme.
     A conventional Background override disables only Anime Background.
     The Anime character remains active. */
  function applyExperienceToApp(reason = 'experience-app') {
    if (!state.authenticated) return false;
    const preset = experiencePreset();
    document.documentElement.dataset.animeExperienceApp = state.current.anime;
    document.body?.setAttribute('data-anime-experience-app', state.current.anime);
    if (state.current.anime !== 'off' && state.current.animeThemeActive) {
      // RC14: publish the non-Neon foundation immediately, before the lazy Anime
      // runtime finishes loading, so no authenticated lifecycle can fall back to Neon.
      [document.documentElement, document.body].filter(Boolean).forEach((node) => {
        node.dataset.acmsTheme = preset.theme;
        node.dataset.acmsThemeSource = 'anime-package';
        node.dataset.neonThemeDisabled = 'true';
      });
    }
    window.dispatchEvent(new CustomEvent('acms:anime-experience-app-applied', {
      detail: {
        version: VERSION,
        reason,
        mode: state.current.anime,
        package: preset.package || state.current.anime,
        animeThemeActive: Boolean(state.current.animeThemeActive),
        animeBackgroundActive: Boolean(state.current.animeBackgroundActive),
        conventionalTheme: state.current.conventionalTheme,
        conventionalBackground: state.current.conventionalBackground,
        conventionalThemeRendering: !state.current.animeThemeActive,
        conventionalBackgroundRendering: !state.current.animeBackgroundActive,
        background: preset.background
      }
    }));
    return true;
  }

  async function persistAuthenticatedAppearance(reason = 'authenticated', options = {}) {
    const email = currentUserEmail() || normalizeEmail(state.pendingEmail);
    if (!email) return false;
    state.current = sanitizeAppearance(state.current, state.current);
    const localSaved = await saveForEmail(email, state.current);
    const remoteMode = String(options.remoteMode || 'always');
    let remoteSaved = null;
    if (remoteMode === 'always' || (remoteMode === 'if-resolved' && state.remoteResolved)) {
      remoteSaved = await saveRemoteForAuthenticatedUser(state.current);
    }
    const saved = remoteMode === 'never' ? Boolean(localSaved) : Boolean(localSaved && remoteSaved);
    if (saved) {
      state.manualAnimeOverride = false;
      updateStatus(remoteMode === 'never'
        ? 'Preferensi tampilan tersedia pada perangkat ini.'
        : 'Preferensi tampilan tersimpan pada akun dan akan digunakan di perangkat lain setelah login.');
    } else if (localSaved && remoteMode !== 'never') {
      updateStatus('Preferensi diterapkan di perangkat ini, tetapi sinkronisasi akun belum tersedia. Coba simpan lagi saat koneksi stabil.');
    }
    window.dispatchEvent(new CustomEvent('acms:login-appearance-saved', {
      detail: { version: VERSION, reason, saved, localSaved, remoteSaved, remoteResolved: state.remoteResolved, appearance: clone(state.current) }
    }));
    return saved;
  }

  async function resolveAuthenticatedAppearance(reason = 'authenticated') {
    const email = currentUserEmail() || normalizeEmail(state.pendingEmail);
    const remote = await loadRemoteForAuthenticatedUser();
    if (remote.resolved && remote.exists && remote.appearance) {
      state.current = sanitizeAppearance(remote.appearance, DEFAULT_APPEARANCE);
      if (email) await saveForEmail(email, state.current);
      state.manualAnimeOverride = false;
      applyToDom(`${reason}-remote-preference`);
      window.requestAnimationFrame(() => applyExperienceToApp(`${reason}-remote-preference`));
      updateStatus('Preferensi tampilan akun dipulihkan dan berlaku lintas perangkat.');
      return clone(state.current);
    }

    let local = null;
    if (email) {
      try { local = await loadForEmail(email); } catch {}
    }
    if (remote.resolved && !remote.exists) {
      state.current = sanitizeAppearance(local || state.pendingAppearance || DEFAULT_APPEARANCE, DEFAULT_APPEARANCE);
      applyToDom(local ? `${reason}-legacy-local-migrated` : `${reason}-new-account-default`);
      window.requestAnimationFrame(() => applyExperienceToApp(`${reason}-resolved`));
      await persistAuthenticatedAppearance(local ? `${reason}-legacy-local-migrated` : `${reason}-default-created`, { remoteMode: 'always' });
      return clone(state.current);
    }

    // Fail-safe: a temporary control-plane/R2 failure must never overwrite a
    // potentially existing remote preference with a guessed default. Use the
    // local cache (or Masculina default) only for this device until sync works.
    state.current = sanitizeAppearance(local || state.pendingAppearance || DEFAULT_APPEARANCE, DEFAULT_APPEARANCE);
    applyToDom(local ? `${reason}-remote-unavailable-local-fallback` : (state.pendingAppearance ? `${reason}-remote-unavailable-session-choice` : `${reason}-remote-unavailable-default`));
    window.requestAnimationFrame(() => applyExperienceToApp(`${reason}-remote-unavailable`));
    updateStatus('Preferensi akun belum dapat disinkronkan. Tampilan perangkat ini tetap digunakan tanpa menimpa pengaturan akun.');
    return clone(state.current);
  }

  function overrideWithConventional(next = {}, reason = 'conventional-override') {
    const patch = {};
    if (VALID_THEMES.has(next.theme)) {
      // RC14: while Anime is active this is a stored conventional preference only.
      // It becomes renderable again after Anime OFF; it cannot disable Anime Theme.
      patch.conventionalTheme = next.theme;
      patch.animeThemeActive = state.current.anime !== 'off';
    }
    if (VALID_BACKGROUNDS.has(next.background)) {
      patch.conventionalBackground = next.background;
      patch.animeBackgroundActive = false;
    }
    if (!Object.keys(patch).length) return clone(state.current);
    state.current = sanitizeAppearance({ ...state.current, ...patch }, state.current);
    applyToDom(reason);
    if (state.authenticated) applyExperienceToApp(`${reason}-authenticated`);
    window.dispatchEvent(new CustomEvent('acms:anime-conventional-override', {
      detail: {
        version: VERSION,
        reason,
        overriddenTheme: Object.prototype.hasOwnProperty.call(patch, 'animeThemeActive'),
        overriddenBackground: Object.prototype.hasOwnProperty.call(patch, 'animeBackgroundActive'),
        appearance: clone(state.current)
      }
    }));
    return clone(state.current);
  }

  function bindThemeObserver() {
    /* R7-J intentionally does not force a conventional data-acms-theme while Anime Experience is active. */
    return;
  }

  function bind() {
    const emailInput = el('loginEmail');
    emailInput?.addEventListener('input', scheduleEmailResolution);
    emailInput?.addEventListener('change', scheduleEmailResolution);
    emailInput?.addEventListener('blur', scheduleEmailResolution);

    el('loginAnimeSelector')?.addEventListener('change', (event) => {
      const input = event.target.closest('input[name="loginAnimeChoice"]');
      if (!input || !VALID_ANIME.has(input.value)) return;
      state.manualAnimeOverride = true;
      setCurrent({ anime: input.value }, 'login-selector');
    });

    el('loginForm')?.addEventListener('submit', () => {
      state.pendingEmail = normalizeEmail(emailInput?.value);
      state.pendingAppearance = clone(state.current);
      window.dispatchEvent(new CustomEvent('acms:auth-presentation-state', { detail: { state: 'auth-loading' } }));
    });

    el('forgotPasswordButton')?.addEventListener('click', showForgotPassword);
    el('forgotPasswordBackButton')?.addEventListener('click', hideForgotPassword);



    togglePassword('loginPassword', 'loginPasswordToggle', 'Tampilkan kata sandi', 'Sembunyikan kata sandi');

    const compactGroups = [
      { experience: el('loginExperience'), inputs: [el('loginEmail'), el('loginPassword')] }
    ];
    compactGroups.forEach(({ experience, inputs }) => {
      inputs.filter(Boolean).forEach((input) => {
        input.addEventListener('focus', () => {
          if (matchMedia('(max-width: 919px)').matches) experience?.classList.add('auth-input-active');
        });
        input.addEventListener('blur', () => experience?.classList.remove('auth-input-active'));
      });
    });

    window.addEventListener('acms:app-render', () => {
      if (!state.authenticated) return;
      applyExperienceToApp('app-render-entry-preset');
      persistAuthenticatedAppearance('app-render-entry-preset', { remoteMode: 'never' }).catch(() => {});
    });

    window.addEventListener('acms:session-change', (event) => {
      state.authenticated = Boolean(event.detail?.authenticated);
      if (state.authenticated) {
        void resolveAuthenticatedAppearance(state.pendingAppearance ? 'login-success' : 'restored-session');
      } else if (!state.forgotOpen) {
        state.pendingEmail = '';
        state.pendingAppearance = null;
        state.remoteResolved = false;
        state.remoteExists = false;
        state.remoteSyncError = '';
        resetToDefault('unauthenticated-default');
      }
    });

    const errorBox = el('loginError');
    if (errorBox) {
      new MutationObserver(() => {
        if (!errorBox.classList.contains('hidden') && errorBox.textContent.trim()) {
          window.dispatchEvent(new CustomEvent('acms:auth-presentation-state', { detail: { state: 'auth-error' } }));
        }
      }).observe(errorBox, { attributes: true, childList: true, characterData: true, subtree: true });
    }

    bindThemeObserver();
    const initialUser = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    state.authenticated = Boolean(initialUser?.id);
    if (state.authenticated && initialUser?.email) {
      void resolveAuthenticatedAppearance('restored-session-initialized');
    } else {
      resetToDefault('initial-unresolved');
    }
  }

  window.ACMSLoginAppearance = Object.freeze({
    version: VERSION,
    ready: true,
    persistenceEnabled: Boolean(globalThis.crypto?.subtle),
    getDefault: () => ({ ...DEFAULT_APPEARANCE }),
    getCurrent: () => clone(state.current),
    getEffectiveAnime: () => effectiveAnime(),
    hashEmail,
    storageKeyForEmail,
    loadForEmail,
    saveForEmail,
    loadRemoteForAuthenticatedUser,
    saveRemoteForAuthenticatedUser,
    resolveAuthenticatedAppearance,
    applyForEmail: (email) => applyForExternalAccount(email, 'api-external-account'),
    saveForCurrentUser: () => persistAuthenticatedAppearance('api-save-current-user'),
    setAnime: (anime) => VALID_ANIME.has(anime) ? setCurrent({ anime }, 'api-set-anime') : clone(state.current),
    getExperiencePreset: () => ({ ...experiencePreset() }),
    getVisualState: () => clone(state.current),
    applyExperienceToApp,
    overrideWithConventional,
    setTheme: (theme) => VALID_THEMES.has(theme) ? overrideWithConventional({ theme }, 'api-conventional-theme') : clone(state.current),
    setBackgroundMode: (background) => VALID_BACKGROUNDS.has(background) ? overrideWithConventional({ background }, 'api-conventional-background') : clone(state.current),
    resetToDefault,
    showForgotPassword,
    hideForgotPassword
  });

  bind();
  window.dispatchEvent(new CustomEvent('acms:login-appearance-ready', {
    detail: { version: VERSION, persistenceEnabled: Boolean(globalThis.crypto?.subtle) }
  }));
})();
