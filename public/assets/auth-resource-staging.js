(() => {
  'use strict';
  if (window.ACMSAuthResourceStaging) return;

  const VERSION = 'PERF-LAUNCH-012';
  const SELECTOR = 'link[data-acms-deferred-style="app"][data-href]';
  const AUTH_SURFACES = '#loginView,#registrationView,#paymentGateView,#forgotPasswordView,#trustedBootView';
  let activationPromise = null;
  let activationReason = '';

  function links() {
    return [...document.querySelectorAll(SELECTOR)];
  }

  function activate(reason = 'manual') {
    if (activationPromise) return activationPromise;
    activationReason = reason;
    const pending = links().filter((link) => !link.getAttribute('href'));
    document.documentElement.dataset.acmsAppStyles = pending.length ? 'loading' : 'ready';
    document.documentElement.dataset.acmsAppStylesReason = reason;

    activationPromise = Promise.all(pending.map((link) => new Promise((resolve) => {
      const href = link.dataset.href || '';
      if (!href) return resolve({ ok: false, href: '' });
      const finish = (ok) => resolve({ ok, href });
      link.addEventListener('load', () => finish(true), { once: true });
      link.addEventListener('error', () => finish(false), { once: true });
      link.setAttribute('href', href);
    }))).then((results) => {
      const failed = results.filter((item) => !item.ok);
      document.documentElement.dataset.acmsAppStyles = failed.length ? 'partial' : 'ready';
      if (failed.length) document.documentElement.dataset.acmsAppStylesFailed = String(failed.length);
      else delete document.documentElement.dataset.acmsAppStylesFailed;
      window.dispatchEvent(new CustomEvent('acms:deferred-app-styles-ready', {
        detail: { version: VERSION, reason, total: results.length, failed: failed.length }
      }));
      return { ok: failed.length === 0, reason, total: results.length, failed: failed.length };
    });
    return activationPromise;
  }

  function isAuthSurfaceTarget(target) {
    return Boolean(target?.closest?.(AUTH_SURFACES));
  }

  function activateFromAuthInteraction(event) {
    if (!isAuthSurfaceTarget(event.target)) return;
    void activate(`auth-${event.type}`);
  }

  // Real user intent is the safest preload window: registration/payment remain fully
  // styled by their critical CSS while app-only CSS downloads in parallel with auth.
  document.addEventListener('pointerdown', activateFromAuthInteraction, { capture: true, passive: true });
  document.addEventListener('keydown', activateFromAuthInteraction, { capture: true });
  document.addEventListener('submit', activateFromAuthInteraction, { capture: true });

  // Restored/trusted sessions can enter the app without an auth-form interaction.
  const startup = window.ACMSEarlyStartup?.classifyStartup?.();
  if (startup === 'session' || startup === 'trusted') void activate(`startup-${startup}`);

  window.addEventListener('acms:session-change', (event) => {
    if (event.detail?.authenticated) void activate('authenticated-session');
  });
  window.addEventListener('acms:app-render', () => void activate('app-render'));

  window.ACMSAuthResourceStaging = Object.freeze({
    version: VERSION,
    activate,
    getState: () => ({
      reason: activationReason,
      state: document.documentElement.dataset.acmsAppStyles || 'deferred',
      pending: links().filter((link) => !link.getAttribute('href')).length
    })
  });
})();
