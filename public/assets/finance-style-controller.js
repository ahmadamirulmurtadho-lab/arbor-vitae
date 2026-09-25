(() => {
  'use strict';
  if (window.ACMSFinanceStyle) return;

  const VERSION = 'finance-style-022d';
  const VALID = new Set(['classic','learning']);
  const DEFAULT_STYLE = 'classic';
  const el = (id) => document.getElementById(id);

  function userId() {
    return String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || '').trim();
  }

  function storageKey(id = userId()) {
    return id ? `acms.finance-style.v1:${id}` : '';
  }

  function readSaved() {
    const key = storageKey();
    if (!key) return DEFAULT_STYLE;
    try {
      const saved = localStorage.getItem(key);
      return VALID.has(saved) ? saved : DEFAULT_STYLE;
    } catch {
      return DEFAULT_STYLE;
    }
  }

  function persist(style) {
    const key = storageKey();
    if (!key) return false;
    try {
      localStorage.setItem(key, style);
      return true;
    } catch {
      return false;
    }
  }

  function current() {
    const value = document.body?.dataset?.financeStyle || document.documentElement?.dataset?.financeStyle || DEFAULT_STYLE;
    return VALID.has(value) ? value : DEFAULT_STYLE;
  }

  function dockMobileNavigation() {
    const root = el('acmsMainLandmark');
    const more = el('financeStyleMoreMenu');
    const nav = el('financeStyleBottomNav');
    if (!root || !nav) return false;
    if (more && more.parentElement !== root) root.appendChild(more);
    if (nav.parentElement !== root) root.appendChild(nav);
    return nav.parentElement === root;
  }

  function isLearning() {
    return current() === 'learning';
  }

  function syncSettings(style = current(), message = '') {
    const classic = el('financeStyleClassic');
    const learning = el('financeStyleLearning');
    if (classic) classic.checked = style === 'classic';
    if (learning) learning.checked = style === 'learning';
    const badge = el('financeStyleStatusBadge');
    if (badge) {
      badge.textContent = style === 'learning' ? 'Arbor Learning' : 'Classic ACMS';
      badge.className = style === 'learning' ? 'status-badge good' : 'status-badge neutral';
    }
    const notice = el('financeStyleSaveNotice');
    if (notice) {
      notice.textContent = message;
      notice.classList.toggle('hidden', !message);
    }
  }

  function activeCanonicalTab() {
    const active = document.querySelector('.main > .tabs .tab-button.active[data-tab]');
    return active?.dataset?.tab || document.querySelector('.tab-panel.active')?.id?.replace(/^tab-/, '') || 'focus';
  }

  function syncNavigation(tab = activeCanonicalTab()) {
    document.querySelectorAll('[data-finance-style-tab]').forEach((button) => {
      const active = button.dataset.financeStyleTab === tab;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const more = el('financeStyleMoreButton');
    const moreActive = ['focus','balances','settings'].includes(tab);
    if (more) more.classList.toggle('is-active', moreActive);
  }

  function closeMore() {
    const menu = el('financeStyleMoreMenu');
    const button = el('financeStyleMoreButton');
    if (menu) {
      menu.hidden = true;
      menu.setAttribute('aria-hidden', 'true');
    }
    if (button) button.setAttribute('aria-expanded', 'false');
  }

  function toggleMore() {
    if (!isLearning()) return;
    const menu = el('financeStyleMoreMenu');
    const button = el('financeStyleMoreButton');
    if (!menu || !button) return;
    const open = menu.hidden;
    menu.hidden = !open;
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    button.setAttribute('aria-expanded', String(open));
  }

  function activateTab(tab) {
    const canonical = document.querySelector(`.main > .tabs .tab-button[data-tab="${tab}"]`);
    if (!canonical) return false;
    canonical.click();
    closeMore();
    syncNavigation(tab);
    return true;
  }

  async function openCompanionHome() {
    closeMore();
    activateTab('focus');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const companion = window.ACMSFocusCompanion;
    if (!companion?.summonDirect) {
      el('openCompanionButton')?.click();
      return false;
    }
    const opened = await companion.summonDirect('home');
    if (opened) {
      window.dispatchEvent(new CustomEvent('acms:finance-style-companion-open', {
        detail: { version: VERSION, view: 'home' }
      }));
    }
    return Boolean(opened);
  }

  function applyStyle(next, { save = false, reason = 'apply' } = {}) {
    const style = VALID.has(next) ? next : DEFAULT_STYLE;
    dockMobileNavigation();
    [document.documentElement, document.body].filter(Boolean).forEach((node) => {
      node.dataset.financeStyle = style;
      node.classList.toggle('finance-learning-style-active', style === 'learning');
    });
    if (el('appView')) {
      el('appView').dataset.financeStyle = style;
      el('appView').classList.toggle('finance-learning-style-surface', style === 'learning');
    }
    if (save) persist(style);
    closeMore();
    syncSettings(style);
    syncNavigation();
    window.ACMSAnimePackageR7B?.sync?.(`finance-style:${style}`);
    window.ACMSAnimeController?.renderAppSurfaces?.();
    window.dispatchEvent(new CustomEvent('acms:finance-style-change', {
      detail: { version: VERSION, style, reason, persisted: save }
    }));
    return style;
  }

  function loadForSession(reason = 'session') {
    const style = userId() ? readSaved() : DEFAULT_STYLE;
    return applyStyle(style, { save: false, reason });
  }

  function bind() {
    dockMobileNavigation();
    el('financeStyleSettingsForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const selected = document.querySelector('input[name="financeStyleChoice"]:checked')?.value || DEFAULT_STYLE;
      const style = applyStyle(selected, { save: true, reason: 'settings-save' });
      syncSettings(style, style === 'learning'
        ? 'Gaya Arbor Learning aktif. Tema lama tetap tersimpan; Anime dirender sebagai karakter tanpa paket warna pada Finance.'
        : 'Classic ACMS aktif kembali dengan Tema dan Anime lama tetap tersedia.');
    });

    document.querySelectorAll('[data-finance-style-tab]').forEach((button) => {
      button.addEventListener('click', () => activateTab(button.dataset.financeStyleTab));
    });
    el('financeStyleMoreButton')?.addEventListener('click', toggleMore);
    ['financeStyleBottomCompanion','financeStyleDesktopCompanion'].forEach((id) => {
      el(id)?.addEventListener('click', () => { void openCompanionHome(); });
    });

    document.addEventListener('click', (event) => {
      const menu = el('financeStyleMoreMenu');
      const more = el('financeStyleMoreButton');
      if (!menu || menu.hidden) return;
      if (menu.contains(event.target) || more?.contains(event.target)) return;
      closeMore();
    });

    window.addEventListener('acms:tab-change', (event) => syncNavigation(event.detail?.tab || activeCanonicalTab()));
    window.addEventListener('acms:session-change', (event) => {
      if (event.detail?.authenticated) loadForSession('session-authenticated');
      else applyStyle(DEFAULT_STYLE, { save: false, reason: 'session-ended' });
    });
    window.addEventListener('acms:app-render', () => syncNavigation());
    window.addEventListener('acms:anime-settings-sync', () => {
      if (isLearning()) window.ACMSAnimePackageR7B?.sync?.('finance-style-anime-sync');
    });

    loadForSession('initial');
  }

  window.ACMSFinanceStyle = Object.freeze({
    version: VERSION,
    current,
    isLearning,
    applyStyle,
    loadForSession,
    openCompanionHome,
    dockMobileNavigation
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
