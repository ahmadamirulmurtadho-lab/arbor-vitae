(() => {
  'use strict';
  if (window.ACMSAnimeRuntimeLoaderHotfix7B) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-rc34-r1-feminina-background';
  const RUNTIME_CSS = [
    './assets/anime.css?v=1.6.0-alpha5-r7-fix9-rc25-focus-parity',
    './assets/anime-experience-login.css?v=059',
    './assets/anime-package-hotfix7b.css?v=1.6.0-alpha5-r7-fix9-rc34-r1-feminina-background',
    './assets/login-character-interaction-hotfix7d.css?v=1.6.0-alpha5-r7-fix9-rc7-login-lock',
    './assets/anime-foreground-hotfix7f.css?v=1.6.0-alpha5-r7-fix9-rc31r1-desktop-feminina',
    './assets/character-message-r7e.css?v=1.6.0-alpha5-r7-fix9-rc2',
    './assets/anime-sidebar-behavior-hotfix7f.css?v=1.6.0-alpha5-r7-fix9-rc2',
    './assets/anime-rotation-hotfix7e.css?v=1.6.0-alpha5-r7-fix9-rc2',
    './assets/anime-theme-isolation-corrective3.css?v=1.6.0-alpha5-r7-fix9-rc34-r1-feminina-background',
    './assets/anime-theme-isolation-fix6.css?v=1.6.0-alpha5-r7-fix9-rc34-r1-feminina-background',
    './assets/focus-mobile-anime-hotfix7f.css?v=1.6.0-alpha5-r7-fix9-rc25-focus-parity',
    './assets/anime-neon-residue-fix8.css?v=1.6.0-alpha5-r7-fix9-rc6-theme-runtime',
    './assets/login-mobile-anchor.css?v=mobile-drag-055'
  ];
  const RUNTIME_JS = [
    './assets/anime-controller-hotfix7f.js?v=1.6.0-alpha5-r7-fix9-rc32a-r2-founder-canonical',
    './assets/anime-package-r7b-hotfix7b.js?v=surface-057',
    './assets/anime-rotation-core-hotfix7e.js?v=1.6.0-alpha5-r7-fix9-rc32a-r2-founder-canonical',
    './assets/login-character-interaction-hotfix7e.js?v=1.6.0-alpha5-r7-fix9-rc7-login-anchor',
        './assets/character-message-r7-hotfix4.js?v=1.6.0-alpha5-r7-fix9-rc2',
        './assets/anime-companion-interaction-hotfix7ef.js?v=1.6.0-alpha5-r7-fix9-rc31r1-desktop-feminina',
    './assets/anime-sidebar-behavior-hotfix7f.js?v=1.6.0-alpha5-r7-fix9-rc2'
  ];

  const state = { loaded: false, loading: null, reloadScheduled: false, pendingHardUnload: '' };
  const activeAnime = () => {
    if(['learning','portal'].includes(window.ArborSurface?.getCurrent?.()))return 'off';
    const anime = window.ACMSLoginAppearance?.getCurrent?.()?.anime || 'off';
    return anime === 'feminina' || anime === 'masculina' ? anime : 'off';
  };

  function loadCss(href) {
    if ([...document.styleSheets].some((sheet) => sheet.href === new URL(href, document.baseURI).href)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.dataset.animeRuntime = '1';
      link.onload = () => resolve();
      link.onerror = () => reject(new Error(`Anime CSS gagal dimuat: ${href}`));
      document.head.appendChild(link);
    });
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.dataset.animeRuntime = '1';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Anime runtime gagal dimuat: ${src}`));
      document.body.appendChild(script);
    });
  }

  async function ensureLoaded(reason = 'activate') {
    if (activeAnime() === 'off') return false;
    if (state.loaded) {
      window.ACMSAnimePackageR7B?.sync?.(`loader-${reason}`);
      return true;
    }
    if (state.loading) return state.loading;
    state.loading = (async () => {
      document.documentElement.dataset.animeRuntimeLoading = activeAnime();
      for(const src of RUNTIME_JS){const href=new URL(src,document.baseURI).href;if(!document.querySelector('link[rel="preload"][href="'+href+'"]')){const link=document.createElement('link');link.rel='preload';link.as='script';link.href=href;document.head.append(link);}}
      await Promise.all(RUNTIME_CSS.map(loadCss));
      for (const src of RUNTIME_JS) await loadScript(src);
      state.loaded = true;
      delete document.documentElement.dataset.animeRuntimeLoading;
      document.documentElement.dataset.animeRuntimeLoaded = 'true';
      window.dispatchEvent(new CustomEvent('acms:anime-runtime-loaded', { detail: { version: VERSION, reason, anime: activeAnime() } }));

      // Corrective1: OFF may be selected while CSS/JS are still loading.
      // Preserve that intent and hard-unload immediately after loading completes.
      if ((window.ACMSLoginAppearance?.getCurrent?.()?.anime||'off') === 'off' || state.pendingHardUnload) {
        const unloadReason = state.pendingHardUnload || 'runtime-finished-after-off';
        state.pendingHardUnload = '';
        window.setTimeout(() => scheduleHardUnload(unloadReason), 0);
      }
      if(['learning','portal'].includes(window.ArborSurface?.getCurrent?.()))document.querySelectorAll('link[data-anime-runtime]').forEach(link=>{link.disabled=true;});
      return true;
    })().catch((error) => {
      console.error('[ACMS Anime Runtime]', error);
      delete document.documentElement.dataset.animeRuntimeLoading;
      return false;
    }).finally(() => { state.loading = null; });
    return state.loading;
  }

  function clearRenderedAnime(reason = 'off') {
    ['loginAnimeStage','appAnimeRail','focusAnimeDock'].forEach((id) => {
      const node = document.getElementById(id);
      if (!node) return;
      node.replaceChildren();
      node.hidden = true;
      node.classList.add('hidden');
      node.setAttribute('aria-hidden','true');
    });
    window.ACMSAnimePackageR7B?.release?.(`loader-${reason}`);
    const app = document.getElementById('appView');
    app?.classList.remove('anime-rail-active');
    document.getElementById('focusBoard')?.classList.remove('anime-dock-active','anime-mobile-floating');
  }

  function scheduleHardUnload(reason = 'off') {
    if(['learning','portal'].includes(window.ArborSurface?.getCurrent?.())){
      clearRenderedAnime(reason);
      state.pendingHardUnload='';
      return;
    }
    if (state.reloadScheduled) return;
    if (!state.loaded) {
      if (state.loading) state.pendingHardUnload = reason;
      return;
    }
    state.reloadScheduled = true;
    clearRenderedAnime(reason);
    // A reload is intentional: JavaScript already executed cannot be physically unloaded.
    // Reloading with Anime=off guarantees zero Anime observers/listeners/timers/assets in the new page lifecycle.
    try { sessionStorage.setItem('acms:r7b:force-anime-off-session', '1'); } catch {}
    window.setTimeout(() => window.location.reload(), 90);
  }

  function sync(reason = 'sync') {
    if (activeAnime() === 'off') {
      clearRenderedAnime(reason);
      return false;
    }
    try { sessionStorage.removeItem('acms:r7b:force-anime-off-session'); } catch {}
    ensureLoaded(reason);
    return true;
  }

  window.addEventListener('arbor:surface-change',()=>{
    const isolated=['learning','portal'].includes(window.ArborSurface?.getCurrent?.());
    document.querySelectorAll('link[data-anime-runtime]').forEach(link=>{link.disabled=isolated;});
    if(isolated){clearRenderedAnime('isolated-surface');window.ACMSAnimePackageR7B?.release?.('isolated-surface');}
    else if(window.ArborSurface?.getCurrent?.()==='login'&&activeAnime()==='off'&&state.loaded)scheduleHardUnload('return-login-off');
    else sync('surface-change');
  });

  window.addEventListener('acms:login-appearance-change', (event) => {
    const anime = activeAnime();
    if (anime !== 'off') {
      ensureLoaded('appearance-change');
      return;
    }

    clearRenderedAnime('appearance-off-preview');

    // A stored OFF preference resolved on the login screen must also end the
    // previously executed Anime lifecycle. Authenticated Settings still waits
    // for explicit Save before hard-unload.
    if (
      state.loaded
      && event.detail?.accountResolved
      && !event.detail?.authenticated
    ) {
      scheduleHardUnload('resolved-login-preference-off');
    }
  });

  // Login selector emits this only after its local persistence attempt has completed.
  window.addEventListener('acms:login-anime-choice-persisted', (event) => {
    if (event.detail?.anime === 'off' && activeAnime() === 'off') scheduleHardUnload('login-off');
  });

  // Authenticated settings uses explicit Save. Hard unload only after the OFF preference is saved.
  window.addEventListener('acms:login-appearance-saved', () => {
    if (activeAnime() === 'off') scheduleHardUnload('settings-off-saved');
  });

  window.addEventListener('acms:session-change', (event) => {
    // Logout returns to the unresolved OFF boot state. If Anime JavaScript had
    // executed during the authenticated session, reload once so the new login
    // lifecycle is genuinely Anime-free.
    if (!event.detail?.authenticated && activeAnime() === 'off' && state.loaded) {
      scheduleHardUnload('logout-to-off-login');
    }
  });

  window.addEventListener('acms:anime-conventional-override', () => {
    // Character runtime stays loaded; package sync releases only built-in Theme/Background.
    window.ACMSAnimePackageR7B?.sync?.('conventional-override');
  });

  window.ACMSAnimeRuntimeLoaderHotfix7B = Object.freeze({
    version: VERSION,
    ensureLoaded,
    sync,
    hardUnload: scheduleHardUnload,
    getState: () => ({ loaded: state.loaded, loading: Boolean(state.loading), anime: activeAnime(), pendingHardUnload: state.pendingHardUnload, reloadScheduled: state.reloadScheduled })
  });

  sync('initial');
})();
