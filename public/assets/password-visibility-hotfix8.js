(() => {
  'use strict';

  if (window.ACMSPasswordVisibilityHotfix8) return;

  const VERSION = '1.6.0-alpha5-r7-hotfix8';
  const input = () => document.getElementById('loginPassword');
  const button = () => document.getElementById('loginPasswordToggle');

  function iconFor(visible) {
    return visible ? '◉' : '◌';
  }

  function sync({ notifyAnime = true } = {}) {
    const field = input();
    const toggle = button();
    if (!field || !toggle) return false;

    const visible = field.type === 'text';
    toggle.setAttribute('aria-pressed', visible ? 'true' : 'false');
    toggle.setAttribute('aria-label', visible ? 'Sembunyikan sandi' : 'Tampilkan sandi');
    toggle.title = visible ? 'Sembunyikan sandi' : 'Tampilkan sandi';

    const icon = toggle.querySelector('[aria-hidden="true"]') || toggle.querySelector('.icon') || toggle;
    if (icon && icon === toggle) {
      toggle.dataset.passwordVisible = visible ? 'true' : 'false';
    } else if (icon) {
      icon.textContent = iconFor(visible);
    }

    if (notifyAnime) {
      window.dispatchEvent(new CustomEvent('acms:password-visibility-changed', {
        detail: { visible, version: VERSION }
      }));
    }
    return visible;
  }

  function toggleVisibility(event) {
    const field = input();
    if (!field) return;

    event?.preventDefault?.();
    event?.stopImmediatePropagation?.();

    field.type = field.type === 'password' ? 'text' : 'password';
    sync({ notifyAnime: true });

    // Keep typing flow intact after pressing the eye button.
    try {
      field.focus({ preventScroll: true });
      const len = field.value.length;
      field.setSelectionRange?.(len, len);
    } catch (_) {}
  }

  function bind() {
    const toggle = button();
    const field = input();
    if (!toggle || !field || toggle.dataset.hotfix8Bound === '1') return;

    toggle.dataset.hotfix8Bound = '1';

    // Capture phase guarantees HOTFIX8 is authoritative even if older listeners remain.
    toggle.addEventListener('click', toggleVisibility, true);
    field.addEventListener('input', () => sync({ notifyAnime: false }));
    sync({ notifyAnime: false });
  }

  window.ACMSPasswordVisibilityHotfix8 = Object.freeze({
    version: VERSION,
    sync,
    toggle: toggleVisibility
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind, { once: true });
  } else {
    bind();
  }
})();