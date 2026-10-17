(() => {
  'use strict';
  const META = 'acms.trusted-device.meta.v1', SESSION = 'acms_supabase_session_v2';
  const el = id => document.getElementById(id);
  const meta = () => window.ACMS_PRIVACY?.getTrustedDeviceMeta?.();
  const isEnabledForUser = id => Boolean(id && meta()?.enabled && meta()?.userId === id);
  const isEnabled = () => Boolean(meta()?.enabled);
  function syncUI() {
    const user = window.ACMS_APP_BRIDGE?.getCurrentUser?.(), active = isEnabledForUser(user?.id);
    const button = el('trustedDeviceActionButton');
    if (button) { button.textContent = active ? 'Simpan login aktif' : 'Aktifkan simpan login'; button.disabled = !user?.id; button.setAttribute('aria-pressed', String(active)); }
    if (el('trustedDeviceLoginToggle')) el('trustedDeviceLoginToggle').checked = active;
    if (el('forgetTrustedDeviceButton')) el('forgetTrustedDeviceButton').classList.toggle('hidden', !active);
    if (el('trustedDeviceStatus')) el('trustedDeviceStatus').textContent = active ? 'Login tersimpan pada browser ini.' : 'Login kembali setelah sesi berakhir.';
    if (el('trustedDeviceBadge')) el('trustedDeviceBadge').textContent = active ? 'Aktif' : 'Tidak aktif';
  }
  async function setEnabled(enabled) {
    const bridge = window.ACMS_APP_BRIDGE, user = bridge?.getCurrentUser?.();
    if (!user?.id) return;
    try {
      if (enabled) localStorage.setItem(META, JSON.stringify({ enabled: true, userId: user.id, version: 2 }));
      else localStorage.removeItem(META);
      if (!bridge.setTrustedSessionPersistence(enabled)) throw Error('Pengaturan login belum tersimpan.');
      bridge.notify?.(enabled ? 'Simpan login aktif.' : 'Login tersimpan dihapus.', 'success');
    } catch (error) { bridge.notify?.(error.message, 'error'); }
    syncUI();
  }
  document.addEventListener('DOMContentLoaded', () => {
    el('trustedDeviceActionButton')?.addEventListener('click', () => setEnabled(!isEnabledForUser(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id)));
    el('trustedDeviceLoginToggle')?.addEventListener('change', event => setEnabled(event.target.checked));
    el('forgetTrustedDeviceButton')?.addEventListener('click', () => setEnabled(false));
    syncUI();
  });
  window.addEventListener('acms:session-change', syncUI);
  window.addEventListener('acms:app-render', syncUI);
  window.ACMSTrustedDevice = Object.freeze({ version: 'lifestyle-015', isEnabled, isEnabledForUser, syncUI, forgetCurrentDevice: () => setEnabled(false),
    shouldOfferStartup: () => { try { return isEnabledForUser(JSON.parse(localStorage.getItem(SESSION))?.user?.id); } catch { return false; } },
    runStartupBoot: task => task()
  });
})();
