(() => {
  'use strict';
  if (window.ACMSBrandingIdentityR7I) return;

  const VERSION = '1.6.0-alpha5-r7i-hotfix1';
  const DEFAULT_LOGO = './assets/logos/acms-founder-finance-tree-20260917-640.webp';
  const FIXED_DEFAULT_IDS = ['configBrandLogo'];
  const USER_OVERRIDE_IDS = ['loginBrandLogo', 'brandLogoSidebar', 'brandLogoTop', 'brandLogoReport', 'personalLogoPreview'];
  const LEGACY_LOGO_PATTERN = /(?:steth|stetoskop|old[-_ ]?logo|legacy[-_ ]?logo)/i;
  const observed = new WeakSet();

  function absoluteUrl(value) {
    try { return new URL(String(value || ''), document.baseURI).href; }
    catch { return String(value || ''); }
  }

  function absoluteDefault() {
    return absoluteUrl(DEFAULT_LOGO);
  }

  function needsDefault(node, forceDefault = false) {
    if (!node) return false;
    const raw = String(node.getAttribute('src') || '').trim();
    const currentAbsolute = raw ? absoluteUrl(raw) : '';
    const defaultAbsolute = absoluteDefault();

    // Critical HOTFIX: fixed-brand nodes are only written when their resolved
    // source is actually different. Writing the same src from inside a
    // MutationObserver causes a mutation feedback loop in Chromium.
    if (forceDefault) return currentAbsolute !== defaultAbsolute;
    return !raw || LEGACY_LOGO_PATTERN.test(raw);
  }

  function attachFallback(node, forceDefault = false) {
    if (!node) return false;
    let changed = false;
    if (needsDefault(node, forceDefault)) {
      node.setAttribute('src', DEFAULT_LOGO);
      changed = true;
    }

    const fallback = absoluteDefault();
    if (node.dataset.r7iFallback !== fallback) node.dataset.r7iFallback = fallback;

    // Install one stable fallback handler. It also avoids rewriting the same URL.
    if (node.dataset.r7iFallbackHandler !== '1') {
      node.dataset.r7iFallbackHandler = '1';
      node.addEventListener('error', function handleBrandError() {
        const next = this.dataset.r7iFallback || absoluteDefault();
        if (absoluteUrl(this.getAttribute('src') || this.src) !== next) {
          this.setAttribute('src', DEFAULT_LOGO);
        }
      });
    }
    return changed;
  }

  function sync(reason = 'sync') {
    FIXED_DEFAULT_IDS.forEach((id) => attachFallback(document.getElementById(id), true));
    USER_OVERRIDE_IDS.forEach((id) => attachFallback(document.getElementById(id), false));
    document.documentElement.dataset.acmsDefaultBrand = 'shield-ekg';
    window.dispatchEvent(new CustomEvent('acms:branding-consistency-applied', {
      detail: {
        version: VERSION,
        reason,
        defaultLogo: DEFAULT_LOGO,
        customLogoOverridePreserved: true,
        nicknameIndependentFromSignatory: true
      }
    }));
  }

  function observeBrandNodes() {
    [...FIXED_DEFAULT_IDS, ...USER_OVERRIDE_IDS].forEach((id) => {
      const node = document.getElementById(id);
      if (!node || observed.has(node)) return;
      observed.add(node);
      node.dataset.r7iObserved = '1';
      const forceDefault = FIXED_DEFAULT_IDS.includes(id);
      new MutationObserver(() => {
        // Idempotent: no write occurs when src is already the expected value.
        attachFallback(node, forceDefault);
      }).observe(node, { attributes: true, attributeFilter: ['src'] });
    });
  }

  function bind() {
    sync('initial');
    observeBrandNodes();
    ['acms:app-render', 'acms:session-change', 'acms:login-logo-cache-ready', 'acms:login-identity-recognition']
      .forEach((name) => window.addEventListener(name, () => requestAnimationFrame(() => {
        sync(name);
        observeBrandNodes();
      })));
  }

  window.ACMSBrandingIdentityR7I = Object.freeze({
    version: VERSION,
    sync,
    defaultLogo: DEFAULT_LOGO
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
