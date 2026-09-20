(() => {
  'use strict';
  if (window.ACMSLoginBrandingHotfix7C) return;

  const VERSION = '1.6.0-alpha5-r7-hotfix7c';
  const DEFAULT_LOGO = './assets/logos/acms-founder-finance-tree-20260917-640.webp';
  const image = () => document.getElementById('loginBrandLogo');

  function absolute(value) {
    try { return new URL(String(value || ''), document.baseURI).href; }
    catch { return ''; }
  }

  function isPersonal(node) {
    return node?.dataset?.loginLogoSource === 'personal-cache'
      || String(node?.src || '').startsWith('blob:');
  }

  function sync(reason = 'sync') {
    const node = image();
    if (!node || isPersonal(node)) return false;

    const current = absolute(node.getAttribute('src') || node.src);
    const expected = absolute(DEFAULT_LOGO);
    if (current !== expected) node.setAttribute('src', DEFAULT_LOGO);

    node.alt = 'Logo ACMS';
    node.dataset.loginLogoSource = node.dataset.loginLogoSource || 'default';
    node.dataset.hotfix7cBrandingReason = reason;
    return true;
  }

  [
    'DOMContentLoaded',
    'acms:login-logo-cache-ready',
    'acms:login-identity-recognition',
    'acms:login-appearance-change',
    'acms:branding-consistency-applied'
  ].forEach((name) => {
    if (name === 'DOMContentLoaded') {
      if (document.readyState === 'loading') document.addEventListener(name, () => sync(name), { once: true });
      else sync('already-ready');
    } else {
      window.addEventListener(name, () => requestAnimationFrame(() => sync(name)));
    }
  });

  window.ACMSLoginBrandingHotfix7C = Object.freeze({ version: VERSION, sync, defaultLogo: DEFAULT_LOGO });
})();