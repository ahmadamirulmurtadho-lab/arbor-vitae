(() => {
  'use strict';
  if (window.ACMSLoginAnimeSelectorHotfix7B) return;

  const VERSION = '1.6.0-alpha5-auth-pref-001-account-sync';
  const VALID = new Set(['off', 'feminina', 'masculina']);
  const LABELS = Object.freeze({
    off: 'Nonaktif',
    feminina: 'Feminina',
    masculina: 'Masculina'
  });

  const el = (id) => document.getElementById(id);
  const button = () => el('loginAnimeExperienceButton');
  const popover = () => el('loginAnimeSelectorPopover');
  const selector = () => el('loginAnimeSelector');
  const emailInput = () => el('loginEmail');
  const statusNode = () => el('loginAnimeSelectorStatus');

  function isOpen() {
    return Boolean(popover() && !popover().classList.contains('hidden'));
  }

  function setOpen(open) {
    const panel = popover();
    const trigger = button();
    if (!panel || !trigger) return;
    panel.classList.toggle('hidden', !open);
    trigger.setAttribute('aria-expanded', String(open));
  }

  function sync(reason = 'sync') {
    const current = window.ACMSLoginAppearance?.getCurrent?.();
    const anime = VALID.has(current?.anime) ? current.anime : 'masculina';

    const map = {
      off: el('loginAnimeOff'),
      feminina: el('loginAnimeFeminina'),
      masculina: el('loginAnimeMasculina')
    };
    Object.entries(map).forEach(([value, input]) => {
      if (input) input.checked = value === anime;
    });

    const trigger = button();
    if (trigger) {
      trigger.dataset.anime = anime;
      trigger.title = `Anime Experience: ${LABELS[anime]}`;
    }

    const status = statusNode();
    if (status) {
      status.textContent = anime === 'off'
        ? 'Anime nonaktif untuk tampilan ini.'
        : `${LABELS[anime]} aktif untuk tampilan ini.`;
    }

    window.dispatchEvent(new CustomEvent('acms:login-anime-selector-sync', {
      detail: { version: VERSION, reason, anime }
    }));
  }

  async function persistForTypedEmail() {
    const rawEmail = emailInput()?.value?.trim() || '';
    if (!rawEmail || !rawEmail.includes('@')) return false;
    const current = window.ACMSLoginAppearance?.getCurrent?.();
    if (!VALID.has(current?.anime)) return false;
    try {
      const key = await window.ACMSLoginAppearance?.saveForEmail?.(rawEmail, current);
      return Boolean(key);
    } catch (_) {
      return false;
    }
  }

  function bind() {
    const trigger = button();
    const panel = popover();
    const choices = selector();
    if (!trigger || !panel || !choices || trigger.dataset.r7Hotfix2Bound === '1') return;
    trigger.dataset.r7Hotfix2Bound = '1';

    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setOpen(!isOpen());
    });

    choices.addEventListener('change', (event) => {
      const input = event.target.closest('input[name="loginAnimeChoice"]');
      if (!input || !VALID.has(input.value)) return;

      // login-appearance.js owns the actual state change. It is bound earlier in defer order.
      window.setTimeout(async () => {
        sync('choice-change');
        const persisted = await persistForTypedEmail();
        const status = statusNode();
        if (status && emailInput()?.value?.trim()) {
          status.textContent = persisted
            ? `${LABELS[input.value]} disimpan sebagai cache perangkat ini dan akan disinkronkan setelah login.`
            : `${LABELS[input.value]} diterapkan untuk sesi login ini.`;
        }
        window.dispatchEvent(new CustomEvent('acms:login-anime-choice-persisted', {
          detail: { version: VERSION, anime: input.value, persisted, emailProvided: Boolean(emailInput()?.value?.trim()) }
        }));
      }, 0);
    });

    document.addEventListener('click', (event) => {
      if (!isOpen()) return;
      if (panel.contains(event.target) || trigger.contains(event.target)) return;
      setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        setOpen(false);
        trigger.focus();
      }
    });

    window.addEventListener('acms:login-appearance-change', () => sync('appearance-change'));
    window.addEventListener('acms:login-appearance-saved', () => sync('appearance-saved'));
    window.addEventListener('acms:session-change', () => setOpen(false));

    sync('initial');
  }

  window.ACMSLoginAnimeSelectorHotfix7B = Object.freeze({
    version: VERSION,
    open: () => setOpen(true),
    close: () => setOpen(false),
    sync
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind, { once: true });
  } else {
    bind();
  }
})();
