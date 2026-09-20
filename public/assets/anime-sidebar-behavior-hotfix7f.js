(() => {
  'use strict';
  if (window.ACMSAnimeSidebarBehaviorR7H) return;

  const VERSION = '1.6.0-alpha5-r7-hotfix7f';
  const DESKTOP = window.matchMedia('(min-width: 900px)');
  let frame = 0;
  let lastSignature = '';
  let pendingReason = 'initial';

  const el = (id) => document.getElementById(id);
  const isVisible = (node) => Boolean(node && !node.hidden && !node.classList.contains('hidden') && node.firstElementChild);
  const packageActive = () => Boolean(document.body?.dataset?.animePackageActive || document.documentElement?.dataset?.animePackageActive);

  function describe() {
    const app = el('appView');
    const focusTab = el('tab-focus');
    const desktop = DESKTOP.matches;
    if (!app || app.classList.contains('hidden') || !packageActive()) {
      return { viewport: desktop ? 'desktop' : 'mobile', navigationState: desktop ? 'open' : 'compact', visible: false, surfaceId: '' };
    }

    if (desktop) {
      const collapsed = app.classList.contains('sidebar-collapsed');
      const rail = el('appAnimeRail');
      return {
        viewport: 'desktop',
        navigationState: collapsed ? 'closed' : 'open',
        visible: collapsed && isVisible(rail),
        surfaceId: collapsed && isVisible(rail) ? 'appAnimeRail' : ''
      };
    }

    const dock = el('focusAnimeDock');
    const focusActive = Boolean(focusTab?.classList.contains('active'));
    return {
      viewport: 'mobile',
      navigationState: 'compact',
      visible: focusActive && isVisible(dock),
      surfaceId: focusActive && isVisible(dock) ? 'focusAnimeDock' : ''
    };
  }

  function emit(reason = pendingReason) {
    const detail = { version: VERSION, reason, ...describe() };
    const signature = `${detail.viewport}|${detail.navigationState}|${detail.visible ? 1 : 0}|${detail.surfaceId}`;
    if (signature === lastSignature) return false;
    lastSignature = signature;

    if (document.body) {
      document.body.dataset.animeCompanionViewport = detail.viewport;
      document.body.dataset.animeCompanionNavigation = detail.navigationState;
      document.body.dataset.animeCompanionVisible = detail.visible ? 'true' : 'false';
    }

    window.dispatchEvent(new CustomEvent('acms:anime-companion-visibility', { detail }));
    return true;
  }

  function schedule(reason = 'sync') {
    pendingReason = reason;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      // Controller surfaces are rendered in requestAnimationFrame too; a second frame reads final visibility.
      requestAnimationFrame(() => emit(pendingReason));
    });
  }

  function observe(node, options) {
    if (!node) return;
    new MutationObserver(() => schedule('surface-change')).observe(node, options);
  }

  function bind() {
    const app = el('appView');
    const focus = el('tab-focus');
    const rail = el('appAnimeRail');
    const dock = el('focusAnimeDock');

    observe(app, { attributes: true, attributeFilter: ['class', 'hidden'] });
    observe(focus, { attributes: true, attributeFilter: ['class', 'hidden'] });
    observe(rail, { childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    observe(dock, { childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    if (document.body) observe(document.body, { attributes: true, attributeFilter: ['data-anime-package-active'] });

    window.addEventListener('acms:sidebar-state-change', (event) => schedule(event.detail?.collapsed ? 'sidebar-closed' : 'sidebar-open'));
    window.addEventListener('acms:tab-change', () => schedule('tab-change'));
    window.addEventListener('acms:app-render', () => schedule('app-render'));
    window.addEventListener('acms:anime-package-applied', () => schedule('anime-package-applied'));
    window.addEventListener('acms:anime-package-released', () => schedule('anime-package-released'));
    window.addEventListener('resize', () => schedule('viewport-change'), { passive: true });
    DESKTOP.addEventListener?.('change', () => schedule('viewport-mode-change'));

    schedule('initial');
  }

  window.ACMSAnimeSidebarBehaviorR7H = Object.freeze({
    version: VERSION,
    sync: (reason = 'api') => schedule(reason),
    getState: () => ({ ...describe() })
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
