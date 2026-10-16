(() => {
  'use strict';
  const match = /^#ai-connect=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  if (!match) return;
  const destination = '/ai-connector?pending=' + match[1];
  let returning = false;
  function resume() {
    const bridge = window.ACMS_APP_BRIDGE;
    const user = bridge?.getCurrentUser?.();
    if (returning || !user?.id || bridge.isDemoMode?.()) return;
    let saved;
    try {
      const raw = sessionStorage.getItem('acms_supabase_session_v2') || localStorage.getItem('acms_supabase_session_v2');
      saved = raw && JSON.parse(raw);
    } catch {}
    if (saved?.user?.id !== user.id || typeof saved?.access_token !== 'string' || !saved.access_token || !Number.isFinite(saved.expires_at) || saved.expires_at * 1000 <= Date.now()) {
      bridge.notify?.('Sesi belum dapat dibaca oleh halaman koneksi. Periksa izin penyimpanan situs di browser, lalu masuk kembali.', 'warning', 10000);
      return;
    }
    returning = true;
    queueMicrotask(() => location.replace(destination));
  }
  const notice = document.getElementById('loginNotice');
  if (notice) {
    notice.textContent = 'Masuk untuk melanjutkan koneksi AI. Setelah login, halaman izin akan terbuka otomatis. Jangan menekan Kembali di browser.';
    notice.classList.remove('hidden');
  }
  window.addEventListener('acms:session-change', resume);
  window.addEventListener('acms:session-refreshed', resume);
  resume();
})();
