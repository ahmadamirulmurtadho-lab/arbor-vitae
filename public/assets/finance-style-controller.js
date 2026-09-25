(() => {
  'use strict';
  if (window.ACMSFinanceStyle) return;

  const VERSION = 'ui-021a';
  const VALID = new Set(['classic', 'learning']);
  const PREFIX = 'acms.finance-style.v1';
  let sessionUserId = '';
  let currentStyle = 'classic';
  let moreOpen = false;

  const el = (id) => document.getElementById(id);
  const userId = () => sessionUserId
    || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id
    || '';

  function storageKey(id = userId()) {
    return `${PREFIX}:${String(id || 'guest')}`;
  }

  function readStyle(id = userId()) {
    try {
      const value = localStorage.getItem(storageKey(id));
      return VALID.has(value) ? value : 'classic';
    } catch {
      return 'classic';
    }
  }

  function persistStyle(style, id = userId()) {
    try { localStorage.setItem(storageKey(id), style); } catch {}
  }

  function setNotice(message = '') {
    const node = el('financeStyleNotice');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('hidden', !message);
  }

  function updateAnimeCopy(style = currentStyle) {
    const description = el('animeSettingsDescription');
    const compatibility = el('settingsAnimeCompatibilityStatus');
    if (style === 'learning') {
      if (description) description.textContent = 'Anime tetap tersedia sebagai karakter dan motion. Pada gaya Arbor Learning, paket warna serta background Anime dinonaktifkan sementara agar Finance tetap memakai presentation layer terang.';
      if (compatibility) compatibility.textContent = 'Gaya Arbor Learning aktif: karakter Anime tetap dapat dirender, sedangkan warna/background Senja atau Feminina tidak diterapkan pada Finance.';
      return;
    }
    if (description) description.textContent = 'Anime Experience adalah paket visual terpadu: background, karakter, warna antarmuka, dan motion. Saat aktif, paket ini menggantikan render Tema/Background konvensional tanpa menghapus pilihan lama Anda.';
  }

  function closeMore() {
    moreOpen = false;
    const sheet = el('financeStyleMoreSheet');
    const button = el('financeStyleMobileMore');
    if (sheet) sheet.hidden = true;
    button?.setAttribute('aria-expanded', 'false');
  }

  function openMore() {
    if (currentStyle !== 'learning') return;
    moreOpen = true;
    const sheet = el('financeStyleMoreSheet');
    const button = el('financeStyleMobileMore');
    if (sheet) sheet.hidden = false;
    button?.setAttribute('aria-expanded', 'true');
  }

  function updateNavigation(tab = window.ACMS_APP_BRIDGE?.getActiveTab?.() || '') {
    document.querySelectorAll('[data-finance-style-tab]').forEach((button) => {
      const active = button.dataset.financeStyleTab === tab;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    document.querySelectorAll('#desktopSidebar .sidebar-tab-button').forEach((button) => {
      if (button.dataset.tab === 'dashboard') button.textContent = currentStyle === 'learning' ? 'Beranda' : 'Dashboard';
    });
  }

  function syncControls(style = currentStyle) {
    const classic = el('financeStyleClassic');
    const learning = el('financeStyleLearning');
    if (classic) classic.checked = style === 'classic';
    if (learning) learning.checked = style === 'learning';
    const status = el('financeStyleStatus');
    if (status) {
      status.textContent = style === 'learning' ? 'Arbor Learning' : 'Classic ACMS';
      status.className = style === 'learning' ? 'status-badge good' : 'status-badge neutral';
    }
    updateAnimeCopy(style);
    updateNavigation();
  }

  function applyStyle(style, { persist = false, reason = 'apply' } = {}) {
    const safe = VALID.has(style) ? style : 'classic';
    currentStyle = safe;
    [document.documentElement, document.body, el('appView')].filter(Boolean).forEach((node) => {
      node.dataset.financeStyle = safe;
    });
    if (persist) persistStyle(safe);
    if (safe !== 'learning') closeMore();
    syncControls(safe);
    window.ACMSAnimePackageR7B?.sync?.(`finance-style:${reason}`);
    window.dispatchEvent(new CustomEvent('acms:finance-style-change', {
      detail: Object.freeze({ version: VERSION, style: safe, reason })
    }));
    return safe;
  }

  function activateTab(name) {
    const tab = String(name || '');
    const button = document.querySelector(`#desktopSidebar .sidebar-tab-button[data-tab="${tab}"], .tabs .tab-button[data-tab="${tab}"]`);
    if (!button) return false;
    button.click();
    closeMore();
    updateNavigation(tab);
    return true;
  }

  async function openCompanionHome() {
    activateTab('focus');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const companion = window.ACMSFocusCompanion;
    if (!companion?.summonDirect) {
      el('openCompanionButton')?.click();
      return false;
    }
    const opened = await companion.summonDirect('home');
    if (opened) {
      document.querySelectorAll('#financeStyleMobileCompanion,#financeStyleDesktopCompanion').forEach((node) => node.classList.add('is-active'));
    }
    closeMore();
    return Boolean(opened);
  }

  function bind() {
    el('financeStyleClassic')?.addEventListener('change', (event) => {
      if (!event.target.checked) return;
      applyStyle('classic', { persist: true, reason: 'user-choice' });
      setNotice('Classic ACMS aktif. Tema dan paket visual lama kembali mengikuti preferensi Anda.');
    });
    el('financeStyleLearning')?.addEventListener('change', (event) => {
      if (!event.target.checked) return;
      applyStyle('learning', { persist: true, reason: 'user-choice' });
      setNotice('Arbor Learning aktif. Tema lama tetap tersimpan; Anime dirender sebagai karakter tanpa paket warna/background.');
    });

    document.querySelectorAll('[data-finance-style-tab]').forEach((button) => {
      button.addEventListener('click', () => activateTab(button.dataset.financeStyleTab));
    });
    el('financeStyleMobileCompanion')?.addEventListener('click', () => { void openCompanionHome(); });
    el('financeStyleDesktopCompanion')?.addEventListener('click', () => { void openCompanionHome(); });
    el('financeStyleMobileMore')?.addEventListener('click', () => moreOpen ? closeMore() : openMore());

    document.addEventListener('pointerdown', (event) => {
      if (!moreOpen) return;
      if (event.target.closest('#financeStyleMoreSheet,#financeStyleMobileMore')) return;
      closeMore();
    });
    window.addEventListener('acms:tab-change', (event) => {
      document.querySelectorAll('#financeStyleMobileCompanion,#financeStyleDesktopCompanion').forEach((node) => node.classList.remove('is-active'));
      updateNavigation(event.detail?.tab || '');
    });
    window.addEventListener('acms:session-change', (event) => {
      sessionUserId = String(event.detail?.userId || '');
      if (!event.detail?.authenticated) {
        applyStyle('classic', { persist: false, reason: 'session-logout' });
        return;
      }
      applyStyle(readStyle(sessionUserId), { persist: false, reason: 'session-login' });
    });
  }

  function init() {
    sessionUserId = String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || '');
    bind();
    applyStyle(readStyle(sessionUserId), { persist: false, reason: 'initial' });
  }

  window.ACMSFinanceStyle = Object.freeze({
    version: VERSION,
    getStyle: () => currentStyle,
    setStyle: (style, options = {}) => applyStyle(style, { persist: options.persist !== false, reason: options.reason || 'api' }),
    readStyle,
    storageKey,
    openCompanionHome,
    getState: () => Object.freeze({ style: currentStyle, userId: userId(), storageKey: storageKey(), moreOpen })
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
