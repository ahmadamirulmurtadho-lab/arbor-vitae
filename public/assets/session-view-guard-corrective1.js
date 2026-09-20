(() => {
  'use strict';
  if (window.ACMSSessionViewGuardCorrective1) return;

  const VERSION = '1.6.0-alpha5-r7-corrective1';
  const el = (id) => document.getElementById(id);

  function hardHide(node) {
    if (!node) return;
    node.classList.add('hidden');
    node.hidden = true;
    node.setAttribute('aria-hidden', 'true');
  }

  function sync(authenticated, reason = 'session-change') {
    const root = document.documentElement;
    if (!root) return;

    if (authenticated) {
      root.dataset.acmsSessionAuthenticated = 'true';

      // App is the only ordinary view allowed after successful authentication.
      ['loginView', 'forgotPasswordView', 'registrationView', 'configErrorView']
        .forEach((id) => hardHide(el(id)));

      const app = el('appView');
      if (app && !app.classList.contains('hidden')) {
        app.hidden = false;
        app.removeAttribute('aria-hidden');
      }
    } else {
      delete root.dataset.acmsSessionAuthenticated;

      // showLogin() runs before the session event. If it has already chosen
      // Login as the active unauthenticated surface, release our hidden attr.
      const login = el('loginView');
      if (login && !login.classList.contains('hidden')) {
        login.hidden = false;
        login.removeAttribute('aria-hidden');
      }
    }

    window.dispatchEvent(new CustomEvent('acms:session-view-guard-sync', {
      detail: { version: VERSION, authenticated: Boolean(authenticated), reason }
    }));
  }

  window.addEventListener('acms:session-change', (event) => {
    sync(Boolean(event.detail?.authenticated), 'session-change');
  });

  window.ACMSSessionViewGuardCorrective1 = Object.freeze({
    version: VERSION,
    sync
  });
})();