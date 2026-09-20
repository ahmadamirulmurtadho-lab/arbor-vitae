(() => {
  'use strict';

  if (window.ACMSAnimeController) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-perf-launch-012';
  const surfaceIds = ['loginAnimeStage', 'appAnimeRail', 'focusAnimeDock'];
  const REDUCED_MOTION_QUERY = window.matchMedia('(prefers-reduced-motion: reduce)');
  const DESKTOP_RAIL_QUERY = window.matchMedia('(min-width: 900px)');
  const POINTER_QUERY = window.matchMedia('(min-width: 900px) and (pointer: fine)');
  const FORCED_COLORS_QUERY = window.matchMedia('(forced-colors: active)');
  const assetFailures = new Set();
  const observedSuppressionNodes = new WeakSet();
  const INPUT_ACTIVITY_TIMEOUT_MS = 850;

  const state = {
    appearance: { theme: 'senja', anime: 'masculina' },
    effectiveAnime: 'masculina',
    forgotOpen: false,
    authenticated: false,
    presentationState: 'idle',
    observersBound: false,
    reducedMotion: REDUCED_MOTION_QUERY.matches,
    motionPaused: document.hidden,
    renderFrame: 0,
    renderAuthPending: false,
    renderAppPending: false,
    pointerBinding: null,
    inputActivityTimer: 0,
    motionProfile: 'full',
    surfaceObserver: null
  };

  const el = (id) => document.getElementById(id);
  const getSurfaces = () => surfaceIds.map(el).filter(Boolean);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const STATE_COPY = Object.freeze({
    idle: {
      captionFeminina: 'Dokter keuangan pribadi Anda',
      captionMasculina: 'Keuangan Anda, kami jaga',
      symbol: ''
    },
    'email-focus': {
      captionFeminina: 'Silakan masukkan email Anda',
      captionMasculina: 'Mari mulai dari email Anda',
      symbol: ''
    },
    'email-typing': {
      captionFeminina: 'Menyiapkan ruang treasury Anda',
      captionMasculina: 'Mengenali akun treasury Anda',
      symbol: ''
    },
    'password-focus': {
      captionFeminina: 'Kata sandi Anda tetap pribadi',
      captionMasculina: 'Privasi kata sandi Anda kami hormati',
      symbol: '◆'
    },
    'password-visible': {
      captionFeminina: 'Pastikan tidak ada orang lain yang melihat',
      captionMasculina: 'Periksa lingkungan Anda sebelum melanjutkan',
      symbol: '◇'
    },
    'auth-success': {
      captionFeminina: 'Akses berhasil, selamat datang kembali',
      captionMasculina: 'Ruang treasury Anda siap digunakan',
      symbol: '✓'
    },
    'focus-board-idle': {
      captionFeminina: 'Temani fokus Anda dengan tenang',
      captionMasculina: 'Mari jaga fokus dan rencana Anda',
      symbol: ''
    },
    'app-rail-idle': {
      captionFeminina: 'Ruang treasury Anda, ditemani dengan tenang',
      captionMasculina: 'Mari kelola treasury dengan tenang',
      symbol: ''
    },
    'auth-loading': {
      captionFeminina: 'Memeriksa akses Anda dengan aman',
      captionMasculina: 'Menyiapkan ruang treasury Anda',
      symbol: '…'
    },
    'auth-error': {
      captionFeminina: 'Silakan periksa kembali data masuk',
      captionMasculina: 'Mari periksa kembali data masuk',
      symbol: '!'
    },

  });

  const FEMININA_ASSET_REVISION = 'rc32a-r2-founder-canonical';
  const FEMININA_CANONICAL_DIR = './assets/anime/feminina/founder-rc30-canonical';

  function versionFemininaAsset(path, suffix = '') {
    const separator = path.includes('?') ? '&' : '?';
    return `${path}${separator}v=${FEMININA_ASSET_REVISION}${suffix}`;
  }

  function characterAsset(anime, context = '') {
    if (anime !== 'feminina') {
      if (context === 'login' || context === 'app-rail' || context === 'focus-board') {
        return './assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral-640.webp?v=perf-launch-012';
      }
      return './assets/anime/masculina/login-preview.webp';
    }
    // RC32A-R2: Founder-provided RC30 front-neutral is the single canonical Fifi model.
    // Use a new physical filename to bypass any immutable stale cache from older builds.
    if (context === 'login' || context === 'app-rail' || context === 'focus-board') {
      return `${FEMININA_CANONICAL_DIR}/feminina_front-640.webp?v=perf-launch-012`;
    }
    return versionFemininaAsset(`${FEMININA_CANONICAL_DIR}/feminina_preview.webp`);
  }

  function retryAsset(anime, primary) {
    if (anime !== 'feminina') return primary;
    return `${primary}&retry=1`;
  }

  function fallbackAsset(anime) {
    return anime === 'feminina'
      ? versionFemininaAsset(`${FEMININA_CANONICAL_DIR}/feminina_preview.webp`, '&fallback=1')
      : './assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral-640.webp?v=perf-launch-012';
  }

  function normalizedAssetUrl(value) {
    try { return new URL(value, document.baseURI).href; }
    catch { return String(value || ''); }
  }

  function markAssetFailure(value) {
    assetFailures.add(normalizedAssetUrl(value));
  }

  function hasAssetFailure(value) {
    return assetFailures.has(normalizedAssetUrl(value));
  }

  function stateCopy(anime, stateName) {
    const copy = STATE_COPY[stateName] || STATE_COPY.idle;
    return {
      caption: anime === 'feminina' ? copy.captionFeminina : copy.captionMasculina,
      symbol: copy.symbol
    };
  }

  function detectMotionProfile() {
    if (state.reducedMotion) return 'static';
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = Boolean(connection?.saveData);
    const lowMemory = Number.isFinite(navigator.deviceMemory) && navigator.deviceMemory <= 2;
    const lowCpu = Number.isFinite(navigator.hardwareConcurrency) && navigator.hardwareConcurrency <= 2;
    return saveData || lowMemory || lowCpu ? 'lite' : 'full';
  }

  function setMotionEnvironment(reason = 'environment') {
    state.reducedMotion = REDUCED_MOTION_QUERY.matches;
    state.motionPaused = document.hidden;
    state.motionProfile = detectMotionProfile();
    document.documentElement.dataset.animeReducedMotion = String(state.reducedMotion);
    document.documentElement.dataset.animeMotionPaused = String(state.motionPaused);
    document.documentElement.dataset.animeMotionProfile = state.motionProfile;
    document.documentElement.dataset.animeMotionReason = reason;
    if (state.reducedMotion || state.motionPaused || state.motionProfile !== 'full' || !POINTER_QUERY.matches) stopLoginPointer(true);
  }

  function stopLoginPointer(reset = true) {
    const binding = state.pointerBinding;
    if (!binding) return;
    binding.target.removeEventListener('pointermove', binding.onMove);
    binding.target.removeEventListener('pointerleave', binding.onLeave);
    binding.target.removeEventListener('pointercancel', binding.onLeave);
    if (binding.frame) window.cancelAnimationFrame(binding.frame);
    if (reset && binding.wrapper?.isConnected) {
      binding.wrapper.style.setProperty('--anime-pointer-x', '0px');
      binding.wrapper.style.setProperty('--anime-pointer-y', '0px');
    }
    state.pointerBinding = null;
  }

  function bindLoginPointer(wrapper) {
    stopLoginPointer(true);
    const target = el('loginExperience');
    if (!target || !wrapper || state.reducedMotion || state.motionPaused || state.motionProfile !== 'full' || !POINTER_QUERY.matches) return;

    const binding = {
      target,
      wrapper,
      frame: 0,
      nextX: 0,
      nextY: 0,
      onMove: null,
      onLeave: null
    };

    const commit = () => {
      binding.frame = 0;
      if (!binding.wrapper.isConnected || state.reducedMotion || state.motionPaused || state.motionProfile !== 'full') return;
      binding.wrapper.style.setProperty('--anime-pointer-x', `${binding.nextX.toFixed(2)}px`);
      binding.wrapper.style.setProperty('--anime-pointer-y', `${binding.nextY.toFixed(2)}px`);
    };

    binding.onMove = (event) => {
      if (event.pointerType === 'touch' || state.reducedMotion || state.motionPaused || state.motionProfile !== 'full') return;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const normalizedX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const normalizedY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      binding.nextX = normalizedX * 4;
      binding.nextY = normalizedY * 3;
      if (!binding.frame) binding.frame = window.requestAnimationFrame(commit);
    };

    binding.onLeave = () => {
      binding.nextX = 0;
      binding.nextY = 0;
      if (!binding.frame) binding.frame = window.requestAnimationFrame(commit);
    };

    target.addEventListener('pointermove', binding.onMove, { passive: true });
    target.addEventListener('pointerleave', binding.onLeave, { passive: true });
    target.addEventListener('pointercancel', binding.onLeave, { passive: true });
    state.pointerBinding = binding;
  }

  function setSurfaceViewportState(surface, visible) {
    if (!surface) return;
    surface.dataset.animeInViewport = String(Boolean(visible));
  }

  function bindSurfaceVisibilityObserver() {
    if (!('IntersectionObserver' in window) || state.surfaceObserver) {
      getSurfaces().forEach((surface) => setSurfaceViewportState(surface, true));
      return;
    }
    state.surfaceObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        setSurfaceViewportState(entry.target, entry.isIntersecting && entry.intersectionRatio > 0);
      }
    }, { root: null, threshold: [0, 0.01] });
    getSurfaces().forEach((surface) => state.surfaceObserver.observe(surface));
  }

  function clearInputActivityTimer() {
    if (!state.inputActivityTimer) return;
    window.clearTimeout(state.inputActivityTimer);
    state.inputActivityTimer = 0;
  }

  function setAuthPresentationState(nextState, source = 'input') {
    clearInputActivityTimer();
    state.presentationState = nextState;
    document.documentElement.dataset.animeAuthStateSource = source;
    scheduleRender({ auth: true });
  }

  function bindAuthPresentationInputs() {
    const emailInput = el('loginEmail');
    const passwordInput = el('loginPassword');
    const passwordToggle = el('loginPasswordToggle');
    if (emailInput) {
      emailInput.addEventListener('focus', () => setAuthPresentationState('email-focus', 'email-focus'));
      emailInput.addEventListener('input', () => {
        state.presentationState = 'email-typing';
        scheduleRender({ auth: true });
        clearInputActivityTimer();
        state.inputActivityTimer = window.setTimeout(() => {
          state.inputActivityTimer = 0;
          if (document.activeElement === emailInput) setAuthPresentationState('email-focus', 'email-idle');
        }, INPUT_ACTIVITY_TIMEOUT_MS);
      }, { passive: true });
      emailInput.addEventListener('blur', () => {
        clearInputActivityTimer();
        window.setTimeout(() => {
          if (document.activeElement !== passwordInput) setAuthPresentationState('idle', 'email-blur');
        }, 0);
      });
    }
    if (passwordInput) {
      passwordInput.addEventListener('focus', () => setAuthPresentationState('password-focus', 'password-focus'));
      passwordInput.addEventListener('blur', () => {
        window.setTimeout(() => {
          if (document.activeElement !== emailInput) setAuthPresentationState('idle', 'password-blur');
        }, 0);
      });
    }
    passwordToggle?.addEventListener('click', () => {
      window.setTimeout(() => {
        if (passwordInput?.type === 'text') setAuthPresentationState('password-visible', 'password-toggle');
        else if (document.activeElement === passwordInput || document.activeElement === passwordToggle) setAuthPresentationState('password-focus', 'password-toggle');
      }, 0);
    });
  }

  function clearSurface(surface) {
    if (!surface) return;
    if (surface.id === 'loginAnimeStage') stopLoginPointer(true);
    surface.hidden = true;
    surface.classList.add('hidden');
    surface.setAttribute('aria-hidden', 'true');
    surface.replaceChildren();
    delete surface.dataset.animeState;
    delete surface.dataset.animeContext;
    delete surface.dataset.animeAsset;
    setSurfaceViewportState(surface, false);
  }

  function clearAuthSurfaces() {
    clearSurface(el('loginAnimeStage'));
  }

  function setRailLayoutActive(active, reason = '') {
    const app = el('appView');
    if (!app) return;
    const enabled = Boolean(active);
    app.classList.toggle('anime-rail-active', enabled);
    if (enabled) {
      app.dataset.animeRail = 'active';
      delete app.dataset.animeRailSuppression;
    } else {
      delete app.dataset.animeRail;
      if (reason) app.dataset.animeRailSuppression = reason;
      else delete app.dataset.animeRailSuppression;
    }
    document.documentElement.dataset.animeRailActive = String(enabled);
  }

  function clearFocusDock() {
    clearSurface(el('focusAnimeDock'));
    el('focusBoard')?.removeAttribute('data-anime-effective');
    el('focusBoard')?.removeAttribute('data-anime-state');
    el('focusBoard')?.classList.remove('anime-dock-active');
  }

  function clearAppSurfaces(reason = 'app-surfaces-cleared') {
    clearSurface(el('appAnimeRail'));
    setRailLayoutActive(false, reason);
    clearFocusDock();
  }

  function suppressAll(reason = 'suppressed') {
    stopLoginPointer(true);
    getSurfaces().forEach(clearSurface);
    setRailLayoutActive(false, reason);
    el('focusBoard')?.classList.remove('anime-dock-active');
    document.documentElement.dataset.animeSuppressionReason = reason;
  }

  function createCharacter(anime, stateName, context) {
    const isFocus = context === 'focus-board';
    const isRail = context === 'app-rail';
    const classPrefix = isFocus ? 'focus-anime' : (isRail ? 'app-anime' : 'auth-anime');

    const wrapper = document.createElement('div');
    wrapper.className = `${classPrefix}-character`;
    wrapper.dataset.anime = anime;
    wrapper.dataset.animeState = stateName;
    wrapper.dataset.animeContext = context;
    wrapper.setAttribute('aria-hidden', 'true');
    wrapper.setAttribute('role', 'presentation');
    wrapper.style.setProperty('--anime-pointer-x', '0px');
    wrapper.style.setProperty('--anime-pointer-y', '0px');

    const image = document.createElement('img');
    image.className = `${classPrefix}-character-image`;
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.decoding = 'async';
    image.loading = anime === 'feminina' || context === 'login' ? 'eager' : 'lazy';
    image.fetchPriority = context === 'login' ? 'high' : (anime === 'feminina' ? 'high' : 'low');
    image.width = context === 'login' ? 900 : 426;
    image.height = context === 'login' ? 1100 : 900;
    image.src = characterAsset(anime, context);

    const vignette = document.createElement('span');
    vignette.className = `${classPrefix}-vignette`;
    vignette.setAttribute('aria-hidden', 'true');

    const shield = document.createElement('span');
    shield.className = `${classPrefix}-shield`;
    shield.setAttribute('aria-hidden', 'true');

    const ekg = document.createElement('span');
    ekg.className = `${classPrefix}-ekg`;
    ekg.setAttribute('aria-hidden', 'true');

    const caption = document.createElement('p');
    caption.className = `${classPrefix}-caption`;
    caption.setAttribute('aria-hidden', 'true');

    wrapper.append(image, vignette, shield, ekg);

    if (!isFocus && !isRail) {
      const success = document.createElement('span');
      success.className = 'auth-anime-success-accent';
      success.setAttribute('aria-hidden', 'true');

      const mark = document.createElement('span');
      mark.className = 'auth-anime-state-mark';
      mark.setAttribute('aria-hidden', 'true');
      wrapper.append(success, mark);
    }

    wrapper.append(caption);
    updateCharacterState(wrapper, anime, stateName, context);
    return { wrapper, image };
  }

  function updateCharacterState(wrapper, anime, stateName, context) {
    if (!wrapper) return;
    wrapper.dataset.anime = anime;
    wrapper.dataset.animeState = stateName;
    wrapper.dataset.animeContext = context;
    const copy = stateCopy(anime, stateName);
    const caption = wrapper.querySelector('[class$="-caption"]');
    if (caption) caption.textContent = copy.caption;
    const mark = wrapper.querySelector('.auth-anime-state-mark');
    if (mark) mark.textContent = copy.symbol;
  }

  function privacyVaultOpen() {
    return Boolean(document.querySelector('.privacy-vault-overlay'));
  }

  function blockingModalOpen() {
    return Boolean(document.querySelector('.modal-overlay:not(.hidden)'));
  }

  function canRender(context) {
    if (state.forgotOpen) return { allowed: false, reason: 'forgot-password' };
    if (FORCED_COLORS_QUERY.matches) return { allowed: false, reason: 'forced-colors' };
    if (state.effectiveAnime === 'off') return { allowed: false, reason: 'anime-off' };
    if (privacyVaultOpen()) return { allowed: false, reason: 'privacy-vault-open' };
    if (document.hidden) return { allowed: false, reason: 'document-hidden' };

    if (context === 'app-rail') {
      const app = el('appView');
      if (!state.authenticated) return { allowed: false, reason: 'unauthenticated' };
      if (!app || app.classList.contains('hidden')) return { allowed: false, reason: 'app-hidden' };
      if (!DESKTOP_RAIL_QUERY.matches) return { allowed: false, reason: 'non-desktop' };
      if (!app.classList.contains('sidebar-collapsed')) return { allowed: false, reason: 'sidebar-open' };
      if (document.body.classList.contains('focus-background-mode')) return { allowed: false, reason: 'focus-background-mode' };
      if (document.body.classList.contains('printing-report') || window.matchMedia('print').matches) return { allowed: false, reason: 'print-mode' };
      if (blockingModalOpen()) return { allowed: false, reason: 'modal-open' };
    }

    if (context === 'focus-board') {
      if (!state.authenticated) return { allowed: false, reason: 'unauthenticated' };
      if (el('appView')?.classList.contains('hidden')) return { allowed: false, reason: 'app-hidden' };
      if (!el('tab-focus')?.classList.contains('active')) return { allowed: false, reason: 'focus-tab-inactive' };
      if (document.body.classList.contains('printing-report') || window.matchMedia('print').matches) return { allowed: false, reason: 'print-mode' };
      if (blockingModalOpen()) return { allowed: false, reason: 'modal-open' };
    }
    return { allowed: true, reason: `${context}-allowed` };
  }

  function handleAssetFailure({ image, stage, experience, context, anime, primary }) {
    // RC32A-R2: canonical Founder RC30 Feminina can recover from a stale immutable asset response.
    // Retry the full-body asset once with a distinct URL before falling back to the
    // lightweight WebP preview. Never treat the first transient failure as terminal.
    if (anime === 'feminina' && image.dataset.freshRetryAttempted !== '1') {
      image.dataset.freshRetryAttempted = '1';
      image.loading = 'eager';
      image.fetchPriority = 'high';
      image.src = retryAsset(anime, primary);
      return;
    }

    markAssetFailure(primary);
    const fallback = fallbackAsset(anime);
    if (image.dataset.fallbackAttempted === '1' || hasAssetFailure(fallback)) {
      markAssetFailure(fallback);
      clearSurface(stage);
      if (experience) experience.dataset.animeEffective = 'off';
      document.documentElement.dataset.animeSuppressionReason = `${context}-asset-load-failed`;
      if (context === 'app-rail') {
        setRailLayoutActive(false, `${context}-asset-load-failed`);
        scheduleRender({ app: true });
      }
      return;
    }
    image.dataset.fallbackAttempted = '1';
    image.classList.add('anime-character-image-fallback');
    image.loading = 'eager';
    image.fetchPriority = 'high';
    image.src = fallback;
  }

  function mountCharacter(stage, experience, context, stateName) {
    const permission = canRender(context);
    if (!permission.allowed) {
      clearSurface(stage);
      if (experience) experience.dataset.animeEffective = 'off';
      document.documentElement.dataset.animeSuppressionReason = permission.reason;
      return false;
    }

    const anime = state.effectiveAnime;
    const primary = characterAsset(anime, context);
    const fallback = fallbackAsset(anime);
    if (hasAssetFailure(primary) && hasAssetFailure(fallback)) {
      clearSurface(stage);
      if (experience) experience.dataset.animeEffective = 'off';
      document.documentElement.dataset.animeSuppressionReason = `${context}-asset-unavailable`;
      return false;
    }

    let wrapper = stage.firstElementChild;
    const reusable = wrapper
      && wrapper.dataset.anime === anime
      && wrapper.dataset.animeContext === context;

    if (reusable) {
      updateCharacterState(wrapper, anime, stateName, context);
    } else {
      const created = createCharacter(anime, stateName, context);
      wrapper = created.wrapper;
      const image = created.image;
      image.addEventListener('error', () => {
        const failedSrc = image.currentSrc || image.src;
        markAssetFailure(failedSrc);
        handleAssetFailure({ image, stage, experience, context, anime, primary });
      });
      image.addEventListener('load', () => {
        if (image.dataset.freshRetryAttempted === '1' && image.dataset.fallbackAttempted !== '1') {
          assetFailures.delete(normalizedAssetUrl(primary));
        }
        if (image.dataset.fallbackAttempted === '1' && (image.naturalWidth < 16 || image.naturalHeight < 32)) {
          markAssetFailure(image.currentSrc || image.src);
          clearSurface(stage);
          if (experience) experience.dataset.animeEffective = 'off';
          document.documentElement.dataset.animeSuppressionReason = `${context}-fallback-too-small`;
          if (context === 'app-rail') setRailLayoutActive(false, `${context}-fallback-too-small`);
          return;
        }
        stage.dataset.animeAsset = image.dataset.fallbackAttempted === '1' ? 'fallback' : 'primary';
      });
      stage.replaceChildren(wrapper);
    }

    stage.hidden = false;
    stage.classList.remove('hidden');
    stage.setAttribute('aria-hidden', 'true');
    stage.dataset.animeState = stateName;
    stage.dataset.animeContext = context;
    setSurfaceViewportState(stage, true);
    if (experience) {
      experience.dataset.animeEffective = anime;
      experience.dataset.animeState = stateName;
    }
    delete document.documentElement.dataset.animeSuppressionReason;

    if (context === 'login') bindLoginPointer(wrapper);
    else if (state.pointerBinding) stopLoginPointer(true);
    return true;
  }

  function renderLogin() {
    const stage = el('loginAnimeStage');
    const loginView = el('loginView');
    const experience = el('loginExperience');
    if (!stage || !loginView || !experience) return;

    const loginVisible = !loginView.classList.contains('hidden');
    if (!loginVisible || state.authenticated) {
      clearSurface(stage);
      experience.dataset.animeEffective = 'off';
      return;
    }
    mountCharacter(stage, experience, 'login', state.presentationState || 'idle');
  }

  function placeFocusDock(stage, board) {
    const mobile = window.matchMedia('(max-width: 980px)').matches;
    const toolbar = board.querySelector('.focus-toolbar');
    const layout = board.querySelector('.focus-content-layout');
    const target = mobile ? toolbar : layout;
    if (target && stage.parentElement !== target) target.appendChild(stage);
    stage.classList.toggle('focus-anime-mobile-toolbar', mobile);
    board.classList.toggle('focus-anime-toolbar-layout', mobile);
  }

  function renderFocusDock() {
    const stage = el('focusAnimeDock');
    const board = el('focusBoard');
    if (!stage || !board) return false;
    placeFocusDock(stage, board);
    const rendered = mountCharacter(stage, board, 'focus-board', 'focus-board-idle');
    board.classList.toggle('anime-dock-active', rendered);
    if (!rendered) board.classList.remove('anime-dock-active');
    return rendered;
  }

  function renderAppRail() {
    const stage = el('appAnimeRail');
    if (!stage) return false;
    const rendered = mountCharacter(stage, null, 'app-rail', 'app-rail-idle');
    setRailLayoutActive(rendered, rendered ? '' : (document.documentElement.dataset.animeSuppressionReason || 'rail-not-allowed'));
    return rendered;
  }

  function renderVisibleAuthSurface() {
    renderLogin();
  }

  function renderAppSurfaces() {
    const railRendered = renderAppRail();
    if (railRendered) {
      clearFocusDock();
      return;
    }
    clearSurface(el('appAnimeRail'));
    setRailLayoutActive(false, document.documentElement.dataset.animeSuppressionReason || 'rail-inactive');
    renderFocusDock();
  }

  function scheduleRender({ auth = false, app = false } = {}) {
    state.renderAuthPending ||= Boolean(auth);
    state.renderAppPending ||= Boolean(app);
    if (state.renderFrame) return;
    state.renderFrame = window.requestAnimationFrame(() => {
      state.renderFrame = 0;
      const renderAuth = state.renderAuthPending;
      const renderApp = state.renderAppPending;
      state.renderAuthPending = false;
      state.renderAppPending = false;
      if (renderAuth) renderVisibleAuthSurface();
      if (renderApp) renderAppSurfaces();
    });
  }

  function updateFromAppearance(detail = {}) {
    state.appearance = detail.appearance || window.ACMSLoginAppearance?.getCurrent?.() || state.appearance;
    state.effectiveAnime = detail.effectiveAnime || window.ACMSLoginAppearance?.getEffectiveAnime?.() || 'off';
    document.documentElement.dataset.animeChoice = state.appearance.anime || 'off';
    document.documentElement.dataset.animeEffective = state.effectiveAnime;
    scheduleRender({ auth: true, app: true });
  }

  function observeSuppressionNode(node) {
    if (!node || observedSuppressionNodes.has(node)) return;
    observedSuppressionNodes.add(node);
    const observer = new MutationObserver(() => scheduleRender({ app: true }));
    observer.observe(node, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }

  function bindSurfaceObservers() {
    if (state.observersBound) return;
    state.observersBound = true;

    const bodyClassObserver = new MutationObserver(() => scheduleRender({ app: true }));
    bodyClassObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    document.querySelectorAll('.modal-overlay').forEach(observeSuppressionNode);
    const bodyChildObserver = new MutationObserver((mutations) => {
      let relevant = false;
      for (const mutation of mutations) {
        for (const node of [...mutation.addedNodes, ...mutation.removedNodes]) {
          if (!(node instanceof Element)) continue;
          if (node.matches('.privacy-vault-overlay, .modal-overlay') || node.querySelector?.('.privacy-vault-overlay, .modal-overlay')) {
            relevant = true;
            if (node.matches('.modal-overlay')) observeSuppressionNode(node);
            node.querySelectorAll?.('.modal-overlay').forEach(observeSuppressionNode);
          }
        }
      }
      if (relevant) scheduleRender({ app: true });
    });
    bodyChildObserver.observe(document.body, { childList: true });

    ['tab-focus', 'appView'].forEach((id) => observeSuppressionNode(el(id)));

    ['loginView', 'registrationView'].forEach((id) => {
      const node = el(id);
      if (!node) return;
      const observer = new MutationObserver(() => scheduleRender({ auth: true }));
      observer.observe(node, { attributes: true, attributeFilter: ['class', 'hidden'] });
    });

    window.addEventListener('resize', () => scheduleRender({ auth: true, app: true }), { passive: true });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') scheduleRender({ app: true });
    });

    REDUCED_MOTION_QUERY.addEventListener?.('change', () => {
      setMotionEnvironment('reduced-motion-change');
      scheduleRender({ auth: true, app: true });
    });
    DESKTOP_RAIL_QUERY.addEventListener?.('change', () => scheduleRender({ app: true }));
    POINTER_QUERY.addEventListener?.('change', () => {
      if (!POINTER_QUERY.matches) stopLoginPointer(true);
      scheduleRender({ auth: true });
    });
    FORCED_COLORS_QUERY.addEventListener?.('change', () => scheduleRender({ auth: true, app: true }));
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    connection?.addEventListener?.('change', () => {
      setMotionEnvironment('connection-profile-change');
      scheduleRender({ auth: true, app: true });
    });
  }


  window.addEventListener('acms:login-appearance-change', (event) => updateFromAppearance(event.detail));
  window.addEventListener('acms:forgot-password-visibility', (event) => {
    state.forgotOpen = Boolean(event.detail?.open);
    if (state.forgotOpen) suppressAll('forgot-password');
    else scheduleRender({ auth: true, app: true });
  });
  window.addEventListener('acms:auth-presentation-state', (event) => {
    setAuthPresentationState(String(event.detail?.state || 'idle'), 'external-event');
  });
  window.addEventListener('acms:session-change', (event) => {
    state.authenticated = Boolean(event.detail?.authenticated);
    if (state.authenticated) clearAuthSurfaces();
    else clearAppSurfaces('session-ended');
    scheduleRender({ auth: true, app: true });
  });
  window.addEventListener('acms:tab-change', () => scheduleRender({ app: true }));
  window.addEventListener('acms:app-render', () => scheduleRender({ app: true }));
  window.addEventListener('acms:anime-settings-sync', () => scheduleRender({ app: true }));
  document.addEventListener('visibilitychange', () => {
    setMotionEnvironment(document.hidden ? 'document-hidden' : 'document-visible');
    if (!document.hidden) scheduleRender({ auth: true, app: true });
  });

  state.appearance = window.ACMSLoginAppearance?.getCurrent?.() || state.appearance;
  state.effectiveAnime = window.ACMSLoginAppearance?.getEffectiveAnime?.() || state.effectiveAnime;
  state.authenticated = Boolean(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id);
  setMotionEnvironment('controller-initialization');
  clearAppSurfaces('controller-initialization');
  bindSurfaceVisibilityObserver();
  bindAuthPresentationInputs();
  bindSurfaceObservers();
  scheduleRender({ auth: true, app: true });

  window.ACMSAnimeController = Object.freeze({
    version: VERSION,
    suppressAll,
    renderLogin,
    renderFocusDock,
    renderAppRail,
    renderAppSurfaces,
    pauseMotion(reason = 'manual') {
      state.motionPaused = true;
      document.documentElement.dataset.animeMotionPaused = 'true';
      document.documentElement.dataset.animeMotionReason = reason;
      stopLoginPointer(true);
    },
    resumeMotion(reason = 'manual') {
      state.motionPaused = document.hidden;
      document.documentElement.dataset.animeMotionPaused = String(state.motionPaused);
      document.documentElement.dataset.animeMotionReason = reason;
      scheduleRender({ auth: true, app: true });
    },
    getStatus() {
      return {
        version: VERSION,
        appearance: { ...state.appearance },
        effectiveAnime: state.effectiveAnime,
        authenticated: state.authenticated,
        presentationState: state.presentationState,
        reducedMotion: state.reducedMotion,
        motionPaused: state.motionPaused,
        motionProfile: state.motionProfile,
        pointerFollowActive: Boolean(state.pointerBinding),
        failedAssets: [...assetFailures],
        surfaces: getSurfaces().map((surface) => ({
          id: surface.id,
          hidden: surface.hidden,
          animeState: surface.dataset.animeState || '',
          animeContext: surface.dataset.animeContext || '',
          animeAsset: surface.dataset.animeAsset || ''
        }))
      };
    }
  });

  window.dispatchEvent(new CustomEvent('acms:anime-controller-ready', {
    detail: window.ACMSAnimeController.getStatus()
  }));
})();
