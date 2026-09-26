(() => {
  'use strict';
  if (window.ACMSFinanceStyle) return;

  const VERSION = 'finance-style-024a';
  const VALID = new Set(['classic','learning']);
  const DEFAULT_STYLE = 'classic';
  const el = (id) => document.getElementById(id);
  let clockTimer = 0;
  let financeCompanionOriginalParent = null;
  let financeCompanionClosing = false;

  function monthValueFromDate(value = new Date()) {
    const date = value instanceof Date ? value : new Date(String(value).length === 7 ? `${value}-01T12:00:00` : value);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2,'0')}`;
  }

  function shiftMonthValue(value, delta) {
    const base = new Date(`${value || monthValueFromDate()}-01T12:00:00`);
    if (Number.isNaN(base.getTime())) return monthValueFromDate();
    base.setMonth(base.getMonth() + Number(delta || 0));
    return monthValueFromDate(base);
  }

  function snapshotPeriodMonth() {
    const start = window.ACMS_APP_BRIDGE?.getSnapshot?.()?.period?.start || '';
    return /^\d{4}-\d{2}/.test(start) ? start.slice(0,7) : monthValueFromDate();
  }

  function updateClock() {
    const now = new Date();
    const dateNode = el('financeTimeDate');
    const clockNode = el('financeTimeClock');
    if (dateNode) {
      dateNode.textContent = new Intl.DateTimeFormat('id-ID', {
        weekday:'short', day:'2-digit', month:'short', year:'numeric'
      }).format(now).replace(/\./g,'');
    }
    if (clockNode) {
      clockNode.textContent = new Intl.DateTimeFormat('id-ID', {
        hour:'2-digit', minute:'2-digit', hour12:false
      }).format(now).replace('.',':');
    }
  }

  function syncPeriodPickerMonth(value = snapshotPeriodMonth()) {
    const input = el('financePeriodMonth');
    if (input && /^\d{4}-\d{2}$/.test(value)) input.value = value;
    return input?.value || value;
  }

  function closePeriodPicker({ restoreFocus = false } = {}) {
    const picker = el('financePeriodPicker');
    const chip = el('financeTimeChip');
    if (!picker) return false;
    picker.hidden = true;
    picker.setAttribute('aria-hidden','true');
    chip?.setAttribute('aria-expanded','false');
    document.body.classList.remove('finance-period-picker-open');
    if (restoreFocus) chip?.focus?.();
    return true;
  }

  function openPeriodPicker() {
    if (!isLearning()) return false;
    closeMore();
    const picker = el('financePeriodPicker');
    const chip = el('financeTimeChip');
    if (!picker) return false;
    syncPeriodPickerMonth();
    picker.hidden = false;
    picker.setAttribute('aria-hidden','false');
    chip?.setAttribute('aria-expanded','true');
    document.body.classList.add('finance-period-picker-open');
    requestAnimationFrame(() => el('financePeriodMonth')?.focus?.({preventScroll:true}));
    return true;
  }

  async function applySelectedPeriod() {
    const input = el('financePeriodMonth');
    const value = String(input?.value || '').trim();
    if (!/^\d{4}-\d{2}$/.test(value)) return false;
    const applyButton = el('financePeriodPickerApply');
    if (applyButton) applyButton.disabled = true;
    try {
      const request = window.ACMS_APP_BRIDGE?.requestPeriodDate;
      if (typeof request !== 'function') return false;
      await request(`${value}-01`);
      closePeriodPicker({restoreFocus:true});
      return true;
    } finally {
      if (applyButton) applyButton.disabled = false;
    }
  }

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
    const picker = el('financePeriodPicker');
    if (!root || !nav) return false;
    if (more && more.parentElement !== root) root.appendChild(more);
    if (nav.parentElement !== root) root.appendChild(nav);
    if (picker && picker.parentElement !== root) root.appendChild(picker);
    return nav.parentElement === root && (!picker || picker.parentElement === root);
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

  function companionDirectActive() {
    return document.body?.classList.contains('finance-companion-direct-mode') === true;
  }

  function syncCompanionNavState(active = companionDirectActive()) {
    ['financeStyleBottomCompanion','financeStyleDesktopCompanion'].forEach((id) => {
      const button = el(id);
      if (!button) return;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
  }

  function setCompanionDirectMode(active) {
    const wasDirect = companionDirectActive();
    const enabled = Boolean(active && isLearning());
    document.body?.classList.toggle('finance-companion-direct-mode', enabled);
    syncCompanionNavState(enabled);
    if (enabled) {
      document.querySelectorAll('[data-finance-style-tab]').forEach((button) => {
        button.classList.remove('is-active');
        button.removeAttribute('aria-current');
      });
      el('financeStyleMoreButton')?.classList.remove('is-active');
    } else if (wasDirect) {
      window.setTimeout(() => {
        const orb = el('acmsCompanionOrb');
        if (orb && !companionDirectActive()) orb.hidden = true;
      }, 0);
    }
    return enabled;
  }

  function restoreFinanceCompanionPanel() {
    const panel = el('focusCompanionPanel');
    if (panel && financeCompanionOriginalParent && panel.parentElement !== financeCompanionOriginalParent) {
      financeCompanionOriginalParent.appendChild(panel);
    }
  }

  function closeFinanceCompanionDirect({ dismiss = true } = {}) {
    const portal = el('financeCompanionPortal');
    if (!portal && !companionDirectActive()) return false;
    financeCompanionClosing = true;
    try {
      if (dismiss) window.ACMSFocusCompanion?.emergencyDismiss?.();
    } finally {
      restoreFinanceCompanionPanel();
      if (portal) {
        portal.hidden = true;
        portal.setAttribute('aria-hidden','true');
      }
      setCompanionDirectMode(false);
      financeCompanionClosing = false;
      syncNavigation();
    }
    return true;
  }

  function syncNavigation(tab = activeCanonicalTab()) {
    const direct = companionDirectActive();
    document.querySelectorAll('[data-finance-style-tab]').forEach((button) => {
      const active = !direct && button.dataset.financeStyleTab === tab;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    const more = el('financeStyleMoreButton');
    const moreActive = !direct && ['focus','balances','settings'].includes(tab);
    if (more) more.classList.toggle('is-active', moreActive);
    syncCompanionNavState(direct);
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

  function activateTab(tab, { preserveCompanion = false } = {}) {
    const canonical = document.querySelector(`.main > .tabs .tab-button[data-tab="${tab}"]`);
    if (!canonical) return false;
    if (!preserveCompanion && companionDirectActive()) closeFinanceCompanionDirect();
    canonical.click();
    closeMore();
    syncNavigation(tab);
    return true;
  }

  async function openCompanionHome() {
    closeMore();
    const portal = el('financeCompanionPortal');
    const panel = el('focusCompanionPanel');
    const companion = window.ACMSFocusCompanion;
    if (!portal || !panel || !companion?.summonDirect) {
      el('openCompanionButton')?.click();
      return false;
    }
    if (!financeCompanionOriginalParent) financeCompanionOriginalParent = panel.parentElement;
    portal.appendChild(panel);
    portal.hidden = false;
    portal.setAttribute('aria-hidden','false');
    setCompanionDirectMode(true);
    const opened = await companion.summonDirect('home');
    if (!opened) {
      closeFinanceCompanionDirect({ dismiss:false });
      return false;
    }
    syncNavigation();
    window.dispatchEvent(new CustomEvent('acms:finance-style-companion-open', {
      detail: { version: VERSION, view: 'home', direct: true, portal: true }
    }));
    return true;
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
    if (style !== 'learning') {
      closePeriodPicker();
      if (companionDirectActive()) closeFinanceCompanionDirect();
    }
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
    updateClock();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = window.setInterval(updateClock, 30000);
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
    el('financeTimeChip')?.addEventListener('click', () => {
      const picker = el('financePeriodPicker');
      if (picker?.hidden) openPeriodPicker();
      else closePeriodPicker({restoreFocus:true});
    });
    ['financePeriodPickerClose','financePeriodPickerCancel'].forEach((id) => {
      el(id)?.addEventListener('click', () => closePeriodPicker({restoreFocus:true}));
    });
    document.querySelectorAll('[data-period-quick]').forEach((button) => {
      button.addEventListener('click', () => {
        const delta = Number(button.dataset.periodQuick || 0);
        const base = delta === 0 ? monthValueFromDate() : snapshotPeriodMonth();
        syncPeriodPickerMonth(delta === 0 ? base : shiftMonthValue(base,delta));
      });
    });
    el('financePeriodPickerApply')?.addEventListener('click', () => { void applySelectedPeriod(); });
    el('financePeriodPicker')?.addEventListener('click', (event) => {
      if (event.target === event.currentTarget) closePeriodPicker({restoreFocus:true});
    });
    ['financeStyleBottomCompanion','financeStyleDesktopCompanion'].forEach((id) => {
      el(id)?.addEventListener('click', () => { void openCompanionHome(); });
    });

    const companionPanel = el('focusCompanionPanel');
    if (companionPanel && typeof MutationObserver === 'function') {
      const observer = new MutationObserver(() => {
        if (companionPanel.hidden && companionDirectActive() && !financeCompanionClosing) {
          closeFinanceCompanionDirect({ dismiss:false });
        }
      });
      observer.observe(companionPanel, { attributes:true, attributeFilter:['hidden'] });
    }

    document.addEventListener('click', (event) => {
      const menu = el('financeStyleMoreMenu');
      const more = el('financeStyleMoreButton');
      if (menu && !menu.hidden && !menu.contains(event.target) && !more?.contains(event.target)) closeMore();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !el('financePeriodPicker')?.hidden) {
        event.preventDefault();
        closePeriodPicker({restoreFocus:true});
      }
    });

    window.addEventListener('acms:tab-change', (event) => syncNavigation(event.detail?.tab || activeCanonicalTab()));
    window.addEventListener('acms:session-change', (event) => {
      if (event.detail?.authenticated) loadForSession('session-authenticated');
      else applyStyle(DEFAULT_STYLE, { save: false, reason: 'session-ended' });
    });
    window.addEventListener('acms:app-render', () => {
      syncNavigation();
      updateClock();
      if (!el('financePeriodPicker')?.hidden) syncPeriodPickerMonth();
    });
    window.addEventListener('acms:period-change', () => {
      if (!el('financePeriodPicker')?.hidden) syncPeriodPickerMonth();
    });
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
    dockMobileNavigation,
    setCompanionDirectMode,
    closeFinanceCompanionDirect,
    openPeriodPicker,
    closePeriodPicker,
    applySelectedPeriod,
    updateClock
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
