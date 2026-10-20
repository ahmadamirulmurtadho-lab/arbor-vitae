(() => {
  'use strict';
  if (window.ACMSAnimePackageR7B) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-perf-launch-012';
  const PACKAGES = Object.freeze({
    feminina: Object.freeze({
      mode: 'feminina',
      foundationTheme: 'feminina',
      backgroundDesktop: './assets/anime/feminina/experience-background-founder-20260810-1448.webp?v=perf-launch-012',
      backgroundMobile: './assets/anime/feminina/experience-background-founder-20260810-900.webp?v=perf-launch-012'
    }),
    masculina: Object.freeze({
      mode: 'masculina',
      foundationTheme: 'senja',
      backgroundDesktop: './assets/anime/masculina/experience-background-founder-20260810-1448.webp?v=perf-launch-012',
      backgroundMobile: './assets/anime/masculina/experience-background-founder-20260810-900.webp?v=perf-launch-012'
    })
  });

  const state = { authenticated: false, active: 'off' };

  function visualState() {
    return window.ACMSLoginAppearance?.getVisualState?.() || window.ACMSLoginAppearance?.getCurrent?.() || {};
  }

  function activeMode() {
    const mode = visualState().anime || 'off';
    return PACKAGES[mode] ? mode : 'off';
  }

  function clearPackage(reason = 'package-off') {
    const root = document.documentElement;
    const body = document.body;
    [root, body].filter(Boolean).forEach((node) => {
      node.removeAttribute('data-anime-package-active');
      node.removeAttribute('data-anime-session-theme');
      node.removeAttribute('data-anime-theme-active');
      node.removeAttribute('data-anime-theme-isolated');
      node.removeAttribute('data-anime-background-active');
      node.removeAttribute('data-neon-theme-disabled');
      if (node.dataset.acmsThemeSource === 'anime-package') {
        node.removeAttribute('data-acms-theme');
        delete node.dataset.acmsThemeSource;
      }
      node.style.removeProperty('--anime-package-background');
      node.style.removeProperty('--anime-session-background');
      if (node.dataset.acmsBackgroundSource === 'anime-package') {
        node.style.removeProperty('--acms-custom-background');
        delete node.dataset.acmsBackgroundSource;
      }
    });
    root?.removeAttribute('data-anime-experience-app');
    body?.removeAttribute('data-anime-experience-app');
    state.active = 'off';
    window.dispatchEvent(new CustomEvent('acms:anime-package-released', {
      detail: { version: VERSION, reason }
    }));
    return true;
  }

  function applyPackage(reason = 'package-apply') {
    if (!state.authenticated) return false;
    if(['learning','portal'].includes(window.ArborSurface?.getCurrent?.()))return clearPackage('isolated-surface');
    const mode = activeMode();
    const pkg = PACKAGES[mode];
    if (!pkg) return clearPackage(`${reason}:off`);

    const visual = visualState();
    const financeStyleLearning = window.ACMSFinanceStyle?.isLearning?.() === true
      || document.body?.dataset?.financeStyle === 'learning'
      || document.documentElement?.dataset?.financeStyle === 'learning';
    const builtInTheme = Boolean(visual.animeThemeActive) && !financeStyleLearning;
    const builtInBackground = Boolean(visual.animeBackgroundActive) && !financeStyleLearning;
    const root = document.documentElement;
    const body = document.body;
    const backgroundPath = window.matchMedia?.('(max-width: 899px)')?.matches ? pkg.backgroundMobile : pkg.backgroundDesktop;
    const absoluteBackground = new URL(backgroundPath, document.baseURI).href;
    const cssBg = `url("${absoluteBackground}")`;

    [root, body].filter(Boolean).forEach((node) => {
      // Character/runtime remains active independently from visual package overrides.
      node.dataset.animePackageActive = mode;
      node.dataset.animeExperienceApp = mode;

      if (builtInTheme) {
        node.dataset.animeThemeActive = mode;
        node.dataset.animeThemeIsolated = mode;
        // RC14 hard isolation: never leave Anime on the legacy/default Neon base.
        // The package owns the state, while its approved Senja/Feminina foundation
        // supplies coverage for components outside the dedicated Anime stylesheet.
        node.dataset.acmsTheme = pkg.foundationTheme;
        node.dataset.acmsThemeSource = 'anime-package';
        node.dataset.neonThemeDisabled = 'true';
      } else {
        node.removeAttribute('data-anime-theme-active');
        node.removeAttribute('data-anime-theme-isolated');
        node.removeAttribute('data-neon-theme-disabled');
        if (node.dataset.acmsThemeSource === 'anime-package') {
          node.removeAttribute('data-acms-theme');
          delete node.dataset.acmsThemeSource;
        }
      }

      if (builtInBackground) {
        node.dataset.animeBackgroundActive = mode;
        node.style.setProperty('--anime-package-background', cssBg);
        node.classList.remove('acms-theme-background-only');
        node.style.setProperty('--acms-custom-background', 'none');
        node.dataset.acmsBackgroundSource = 'anime-package';
      } else {
        node.removeAttribute('data-anime-background-active');
        node.style.removeProperty('--anime-package-background');
        if (node.dataset.acmsBackgroundSource === 'anime-package') {
          node.style.removeProperty('--acms-custom-background');
          delete node.dataset.acmsBackgroundSource;
        }
      }
    });

    state.active = mode;
    window.dispatchEvent(new CustomEvent('acms:anime-package-applied', {
      detail: {
        version: VERSION,
        reason,
        mode,
        background: backgroundPath,
        animeThemeActive: builtInTheme,
        animeBackgroundActive: builtInBackground,
        conventionalThemeRendering: !builtInTheme,
        conventionalBackgroundRendering: !builtInBackground
      }
    }));
    return true;
  }

  function sync(reason = 'sync') {
    if (!state.authenticated) return clearPackage(`${reason}:unauthenticated`);
    return applyPackage(reason);
  }

  window.addEventListener('acms:session-change', (event) => {
    state.authenticated = Boolean(event.detail?.authenticated);
    window.requestAnimationFrame(() => sync(state.authenticated ? 'session-login' : 'session-logout'));
  });

  window.addEventListener('acms:app-render', () => {
    if (state.authenticated) sync('app-render');
  });

  window.addEventListener('acms:anime-experience-app-applied', () => {
    if (state.authenticated) sync('experience-app-applied');
  });

  window.addEventListener('acms:login-appearance-change', () => {
    if (state.authenticated) sync('appearance-change');
  });

  window.addEventListener('acms:login-appearance-saved', () => {
    if (state.authenticated) sync('appearance-saved');
  });

  function bind() {
    state.authenticated = Boolean(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id);
    sync('initial');
  }

  window.ACMSAnimePackageR7B = Object.freeze({
    version: VERSION,
    apply: applyPackage,
    release: clearPackage,
    sync,
    getState: () => ({ ...state })
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
