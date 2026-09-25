(() => {
  'use strict';

  if (window.ACMSAnimeSettings) return;

  const VERSION = '1.6.0-alpha5-auth-pref-001-account-sync';
  const VALID_ANIME = new Set(['off', 'feminina', 'masculina']);
  const LABELS = Object.freeze({
    off: 'Anime Nonaktif',
    feminina: 'Anime Feminina',
    masculina: 'Anime Masculina'
  });

  const el = (id) => document.getElementById(id);

  function activeTheme() {
    const fromBody = document.body?.dataset.acmsTheme;
    if (['neon', 'senja', 'feminina'].includes(fromBody)) return fromBody;
    return window.ACMSLoginAppearance?.getCurrent?.().theme || 'senja';
  }

  function activeAnime() {
    const anime = window.ACMSLoginAppearance?.getCurrent?.().anime;
    return VALID_ANIME.has(anime) ? anime : 'masculina';
  }

  function setNotice(message = '', type = 'success') {
    const node = el('settingsAnimeSaveNotice');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('hidden', !message);
    node.classList.toggle('error', type === 'error');
    node.classList.toggle('warning', type === 'warning');
  }

  function updateBadge(anime) {
    const badge = el('settingsAnimeStatusBadge');
    if (!badge) return;
    badge.className = 'status-badge neutral';
    if (anime === 'off') {
      badge.textContent = 'Nonaktif';
      return;
    }
    badge.textContent = 'Paket aktif';
    badge.classList.add('good');
  }

  function sync(reason = 'sync') {
    const anime = activeAnime();
    const theme = activeTheme(); // legacy preference retained for settings only
    const map = {
      off: el('settingsAnimeOff'),
      feminina: el('settingsAnimeFeminina'),
      masculina: el('settingsAnimeMasculina')
    };
    Object.entries(map).forEach(([value, input]) => {
      if (input) input.checked = anime === value;
    });

    const label = el('settingsAnimeActiveLabel');
    if (label) label.textContent = LABELS[anime];

    const status = el('settingsAnimeCompatibilityStatus');
    if (status) {
      const financeStyleLearning = window.ACMSFinanceStyle?.isLearning?.() === true
        || document.body?.dataset?.financeStyle === 'learning'
        || document.documentElement?.dataset?.financeStyle === 'learning';
      if (anime === 'off') {
        status.textContent = financeStyleLearning
          ? 'Anime Experience nonaktif. Gaya Arbor Learning tetap memakai tampilan Finance terang tanpa paket Anime.'
          : 'Anime Experience nonaktif. Tema dan Background konvensional yang tersimpan kembali menjadi tampilan aktif.';
      } else if (financeStyleLearning) {
        status.textContent = `${LABELS[anime]} aktif sebagai karakter saja. Gaya Arbor Learning mengendalikan warna, background, dan layout Finance.`;
      } else {
        const visual = window.ACMSLoginAppearance?.getVisualState?.() || {};
        status.textContent = visual.animeThemeActive && visual.animeBackgroundActive
          ? `${LABELS[anime]} aktif dengan Theme dan Background bawaan Anime.`
          : `${LABELS[anime]} tetap aktif sebagai karakter; Theme/Background konvensional sedang digunakan.`;
      }
    }

    document.documentElement.dataset.settingsAnime = anime;
    document.documentElement.dataset.settingsAnimeEffective = anime === 'off' ? 'off' : anime;
    updateBadge(anime);

    window.dispatchEvent(new CustomEvent('acms:anime-settings-sync', {
      detail: { version: VERSION, reason, anime, theme }
    }));
  }

  function setBusy(button, busy) {
    if (!button) return;
    if (busy) {
      button.dataset.previousText = button.textContent;
      button.textContent = 'Menyimpan…';
      button.disabled = true;
    } else {
      button.textContent = button.dataset.previousText || 'Simpan pilihan Anime';
      button.disabled = false;
    }
  }

  async function save(event) {
    event?.preventDefault?.();
    const button = el('saveAnimeAppearanceButton');
    setNotice('');
    setBusy(button, true);
    try {
      if (!window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.email) {
        throw new Error('Akun aktif tidak ditemukan. Silakan login kembali.');
      }
      const saved = await window.ACMSLoginAppearance?.saveForCurrentUser?.();
      if (!saved) throw new Error('Preferensi belum berhasil disinkronkan ke akun. Coba lagi saat koneksi stabil.');
      sync('saved');
      setNotice('Pilihan Anime berhasil disimpan pada akun dan akan dipulihkan setelah login di perangkat lain.');
    } catch (error) {
      setNotice(error?.message || 'Pilihan Anime gagal disimpan.', 'error');
    } finally {
      setBusy(button, false);
    }
  }

  function bind() {
    el('settingsAnimeSelector')?.addEventListener('change', (event) => {
      const input = event.target.closest('input[name="settingsAnimeChoice"]');
      if (!input || !VALID_ANIME.has(input.value)) return;
      window.ACMSLoginAppearance?.setAnime?.(input.value);
      setNotice('Pilihan diterapkan sebagai pratinjau. Tekan “Simpan pilihan Anime” agar tersimpan untuk akun ini.', 'warning');
      sync('settings-preview');
    });

    el('animeSettingsForm')?.addEventListener('submit', save);

    window.addEventListener('acms:login-appearance-change', () => sync('appearance-change'));
    window.addEventListener('acms:login-appearance-saved', () => sync('appearance-saved'));
    window.addEventListener('acms:app-render', () => sync('app-render'));
    window.addEventListener('acms:session-change', () => setTimeout(() => sync('session-change'), 0));
    window.addEventListener('acms:anime-controller-ready', () => sync('controller-ready'));

    sync('initial');
  }

  window.ACMSAnimeSettings = Object.freeze({
    version: VERSION,
    sync,
    save,
    getCurrent() {
      return { anime: activeAnime(), theme: activeTheme() };
    }
  });

  bind();
})();
