(() => {
  'use strict';

  const VERSION = '1.6.0-alpha5-r7-fix9-rc30-persistent-fullscreen';
  const FULLSCREEN_PREF_KEY = 'acms.display.fullscreen.preferred.v1';
  let deferredInstallPrompt = null;
  let initialized = false;

  const el = (id) => document.getElementById(id);
  const standaloneQuery = window.matchMedia?.('(display-mode: standalone)');

  function isStandalone() {
    return Boolean(standaloneQuery?.matches || window.navigator.standalone === true);
  }

  function isIOS() {
    const ua = window.navigator.userAgent || '';
    return /iPad|iPhone|iPod/i.test(ua)
      || (/Macintosh/i.test(ua) && Number(window.navigator.maxTouchPoints || 0) > 1);
  }

  function setInstructions(message = '') {
    const box = el('appInstallInstructions');
    if (!box) return;
    box.textContent = message;
    box.classList.toggle('hidden', !message);
  }

  function syncInstallUI() {
    const button = el('installAppButton');
    const status = el('appDisplayModeStatus');
    const badge = el('appDisplayModeBadge');
    if (!button || !status || !badge) return;

    if (isStandalone()) {
      button.hidden = true;
      button.disabled = true;
      status.textContent = 'Aktif — dibuka sebagai aplikasi';
      badge.textContent = 'Mode aplikasi';
      badge.className = 'status-badge good';
      setInstructions('');
      return;
    }

    button.hidden = false;
    badge.textContent = 'Mode browser';
    badge.className = 'status-badge neutral';

    if (deferredInstallPrompt) {
      button.disabled = false;
      button.textContent = 'Pasang Arbor Vitae sebagai aplikasi';
      status.textContent = 'Siap dipasang pada perangkat ini';
      return;
    }

    if (isIOS()) {
      button.disabled = false;
      button.textContent = 'Cara memasang di iPhone/iPad';
      status.textContent = 'Belum terpasang — tambahkan ke Layar Utama';
      return;
    }

    button.disabled = false;
    button.textContent = 'Lihat cara memasang Arbor Vitae';
    status.textContent = 'Belum terpasang atau prompt belum tersedia';
  }

  async function handleInstallClick() {
    if (isStandalone()) return;

    if (deferredInstallPrompt) {
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        setInstructions(choice?.outcome === 'accepted'
          ? 'Pemasangan diterima. Buka Arbor Vitae dari ikon aplikasi untuk tampilan tanpa bilah alamat.'
          : 'Pemasangan dibatalkan. Anda tetap dapat memasang Arbor Vitae melalui menu browser.');
      } catch (_) {
        setInstructions('Prompt pemasangan tidak dapat dibuka. Gunakan menu browser lalu pilih Instal aplikasi atau Tambahkan ke layar utama.');
      }
      syncInstallUI();
      return;
    }

    if (isIOS()) {
      setInstructions('Di Safari, tekan tombol Bagikan, pilih Tambahkan ke Layar Utama, lalu konfirmasi Tambah. Setelah itu buka Arbor Vitae dari ikon di Layar Utama.');
      return;
    }

    setInstructions('Buka menu browser, lalu pilih Instal Arbor Vitae, Instal aplikasi, atau Tambahkan ke layar utama. Nama pilihan dapat berbeda menurut browser dan perangkat.');
  }

  function fullscreenSupported() {
    return Boolean(document.fullscreenEnabled && document.documentElement?.requestFullscreen);
  }

  function fullscreenPreferred() {
    try { return localStorage.getItem(FULLSCREEN_PREF_KEY) === '1'; } catch (_) { return false; }
  }

  function setFullscreenPreferred(active) {
    window.ACMSBootExperience?.setFullscreenPreferred?.(active);
    if (!window.ACMSBootExperience) {
      try { if (active) localStorage.setItem(FULLSCREEN_PREF_KEY, '1'); else localStorage.removeItem(FULLSCREEN_PREF_KEY); } catch (_) {}
    }
  }

  function syncFullscreenUI() {
    const button = el('toggleFullscreenButton');
    const status = el('fullscreenStatus');
    if (!button || !status) return;

    const active = Boolean(document.fullscreenElement);
    const preferred = fullscreenPreferred();
    button.setAttribute('aria-pressed', String(active));
    button.dataset.preferred = String(preferred);
    button.textContent = active ? 'Keluar dan nonaktifkan otomatis' : (preferred ? 'Masuk layar penuh sekarang' : 'Aktifkan layar penuh');

    if (!fullscreenSupported()) {
      button.disabled = true;
      status.textContent = isStandalone()
        ? 'Mode aplikasi aktif; mode layar penuh tambahan tidak didukung'
        : (preferred ? 'Preferensi tersimpan, tetapi peramban ini tidak mendukung mode layar penuh' : 'Tidak didukung oleh peramban ini');
      return;
    }

    button.disabled = false;
    status.textContent = active ? 'Aktif — preferensi tersimpan di perangkat ini' : (preferred ? 'Preferensi aktif — dicoba otomatis saat aplikasi dibuka berikutnya' : 'Tidak aktif');
  }

  async function toggleFullscreen() {
    if (!fullscreenSupported()) return;
    const status = el('fullscreenStatus');
    try {
      if (document.fullscreenElement) {
        setFullscreenPreferred(false);
        await document.exitFullscreen();
      } else {
        setFullscreenPreferred(true);
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch (_) {
      if (status) status.textContent = fullscreenPreferred() ? 'Preferensi tersimpan — permintaan sesi ini ditolak oleh peramban' : 'Permintaan ditolak oleh peramban';
    }
    syncFullscreenUI();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    el('installAppButton')?.addEventListener('click', handleInstallClick);
    el('toggleFullscreenButton')?.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', syncFullscreenUI);
    window.addEventListener('acms:fullscreen-preference-change', syncFullscreenUI);
    standaloneQuery?.addEventListener?.('change', () => {
      syncInstallUI();
      syncFullscreenUI();
    });
    syncInstallUI();
    syncFullscreenUI();
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    syncInstallUI();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    setInstructions('Arbor Vitae berhasil dipasang. Buka dari ikon aplikasi untuk menggunakan mode tanpa bilah alamat.');
    syncInstallUI();
  });

  window.addEventListener('DOMContentLoaded', init, { once: true });

  window.ACMSDisplayMode = Object.freeze({
    version: VERSION,
    isStandalone,
    fullscreenSupported,
    fullscreenPreferred,
    setFullscreenPreferred,
    refresh() {
      syncInstallUI();
      syncFullscreenUI();
    }
  });
})();
