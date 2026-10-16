(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-r7-fix9-rc31-trusted-device-mobile";
  const SESSION_KEY = "acms_supabase_session_v2";
  const el = (id) => document.getElementById(id);
  let startupRunning = false;
  let actionRunning = false;

  function meta() { return window.ACMS_PRIVACY?.getTrustedDeviceMeta?.() || null; }
  function isEnabled() { const value = meta(); return Boolean(value?.enabled && value?.userId); }
  function isEnabledForUser(userId) { const value = meta(); return Boolean(value?.enabled && value?.userId && value.userId === userId); }
  function persistentSessionUserId() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.user?.id || null;
    } catch (_) { return null; }
  }

  async function requestDurableStorage() {
    const storage = navigator.storage;
    if (!storage?.persist) return { supported: false, granted: false };
    try {
      if (await storage.persisted?.()) return { supported: true, granted: true };
      return { supported: true, granted: Boolean(await storage.persist()) };
    } catch (_) {
      return { supported: true, granted: false };
    }
  }
  function shouldOfferStartup() {
    const currentMeta = meta();
    return Boolean(currentMeta?.enabled && currentMeta?.userId && persistentSessionUserId() === currentMeta.userId);
  }

  function setStatus(text, tone = "neutral") {
    const status = el("trustedDeviceStatus");
    const badge = el("trustedDeviceBadge");
    if (status) status.textContent = text;
    if (badge) {
      badge.textContent = tone === "good" ? "Perangkat tepercaya" : tone === "warn" ? "Perlu perhatian" : "Tidak aktif";
      badge.className = `status-badge ${tone === "good" ? "good" : tone === "warn" ? "warn" : "neutral"}`;
    }
  }

  function syncUI() {
    const toggle = el("trustedDeviceLoginToggle");
    const action = el("trustedDeviceActionButton");
    const forget = el("forgetTrustedDeviceButton");
    const card = el("trustedDeviceSetting");
    const currentUser = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    const currentMeta = meta();
    const supported = Boolean(window.crypto?.subtle && window.indexedDB);
    const vaultOnly = Boolean(currentUser?.id && currentMeta?.enabled && currentMeta.userId === currentUser.id);
    const enabledForCurrent = vaultOnly && persistentSessionUserId() === currentUser.id;

    if (toggle) {
      toggle.checked = enabledForCurrent;
      toggle.disabled = !currentUser?.id || !supported || actionRunning;
    }
    if (card) card.dataset.trusted = enabledForCurrent ? "true" : "false";
    if (forget) forget.classList.toggle("hidden", !enabledForCurrent);
    if (action) {
      action.disabled = !currentUser?.id || !supported || actionRunning;
      action.textContent = actionRunning
        ? "Memproses…"
        : enabledForCurrent ? "Simpan login aktif" : "Aktifkan simpan login";
      action.classList.toggle("primary", !enabledForCurrent);
      action.setAttribute("aria-pressed", String(enabledForCurrent));
    }

    if (!supported) setStatus("Browser ini tidak mendukung Web Crypto/IndexedDB yang dibutuhkan.", "warn");
    else if (!currentUser?.id) setStatus("Login diperlukan untuk mengatur perangkat tepercaya.");
    else if (enabledForCurrent) setStatus("Simpan login aktif. Kunci Finance dipulihkan secara lokal tanpa mengetik PIN.", "good");
    else if (vaultOnly) setStatus("Finance tanpa PIN aktif di browser ini. Login akun tetap diperlukan saat sesi berakhir.", "good");
    else if (currentMeta?.enabled && currentMeta.userId !== currentUser.id) setStatus("Perangkat ini menyimpan akses untuk akun lain. Mengaktifkan Simpan login akan menggantinya.", "warn");
    else setStatus("Tidak aktif — kata sandi dan PIN akan diminta kembali setelah sesi perangkat berakhir.");
    const noPin = el("trustedDeviceNoPinButton");
    if (noPin) { noPin.hidden = window.ACMS_FINANCE_SYNC?.isEnabledForUser?.(currentUser?.id) === true; noPin.disabled = !currentUser?.id || !supported || actionRunning; noPin.textContent = vaultOnly ? "Minta PIN Finance lagi di perangkat ini" : "Finance tanpa PIN di perangkat ini"; }
  }

  async function enableForCurrentUser() {
    const user = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    if (!user?.id) throw new Error("Login diperlukan sebelum menyimpan akses perangkat.");
    const currentMeta = meta();
    if (currentMeta?.enabled && currentMeta.userId && currentMeta.userId !== user.id) {
      await window.ACMS_PRIVACY?.forgetTrustedDevice?.(currentMeta.userId);
    }

    // Mobile browsers may evict best-effort storage more aggressively. Request durable storage
    // when available, but do not block supported browsers that legitimately deny the request.
    const durableStorage = await requestDurableStorage();
    await window.ACMS_PRIVACY?.enableTrustedDevice?.();

    const persisted = window.ACMS_APP_BRIDGE?.setTrustedSessionPersistence?.(true);
    const persistedUserId = persistentSessionUserId();
    if (!persisted || persistedUserId !== user.id) {
      await window.ACMS_PRIVACY?.forgetTrustedDevice?.(user.id);
      window.ACMS_APP_BRIDGE?.setTrustedSessionPersistence?.(false);
      throw new Error("Sesi tidak dapat dipulihkan dari penyimpanan perangkat ini. Periksa izin penyimpanan browser.");
    }

    // Final cross-owner round-trip contract: after the auth session is persisted, prove once
    // more that the IndexedDB CryptoKey + wrapped DEK are still readable. Activation remains
    // atomic: if this final check fails, do not leave a half-enabled trusted device/session.
    try {
      await window.ACMS_PRIVACY?.verifyTrustedDevicePersistence?.(user.id);
    } catch (error) {
      await window.ACMS_PRIVACY?.forgetTrustedDevice?.(user.id);
      window.ACMS_APP_BRIDGE?.setTrustedSessionPersistence?.(false);
      throw error;
    }
    syncUI();
    const message = durableStorage.supported && !durableStorage.granted
      ? "Simpan login aktif. Browser memakai penyimpanan best-effort; jangan bersihkan data situs jika ingin akses tetap tersimpan."
      : "Simpan login aktif pada perangkat ini.";
    window.ACMS_APP_BRIDGE?.notify?.(message, durableStorage.supported && !durableStorage.granted ? "warning" : "success", 6500);
  }

  async function forgetCurrentDevice({ notify = true } = {}) {
    const currentMeta = meta();
    await window.ACMS_PRIVACY?.forgetTrustedDevice?.(currentMeta?.userId || null);
    window.ACMS_APP_BRIDGE?.setTrustedSessionPersistence?.(false);
    syncUI();
    if (notify) window.ACMS_APP_BRIDGE?.notify?.("Login tersimpan pada perangkat ini telah dihapus.", "success", 5000);
  }

  async function setEnabled(desired) {
    if (actionRunning) return;
    actionRunning = true;
    syncUI();
    try {
      if (desired) await enableForCurrentUser();
      else await forgetCurrentDevice();
    } catch (error) {
      window.ACMS_APP_BRIDGE?.notify?.(error?.message || "Pengaturan simpan login gagal diubah.", "error", 7000);
    } finally {
      actionRunning = false;
      syncUI();
    }
  }

  async function onToggle(event) { await setEnabled(Boolean(event.currentTarget?.checked)); }
  async function onAction() {
    const user = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    await setEnabled(!(isEnabledForUser(user?.id || "") && persistentSessionUserId() === user?.id));
  }

  async function onNoPin() {
    const user = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    if (actionRunning || !user?.id) return;
    const enabled = isEnabledForUser(user.id);
    if (!enabled && !window.confirm("Aktifkan Finance tanpa mengetik PIN pada browser ini? Kunci vault akan disimpan dengan kunci perangkat di IndexedDB. Siapa pun yang dapat masuk ke akun Anda pada profil browser ini dapat membuka Finance tanpa PIN tambahan. Gunakan hanya perangkat pribadi yang terkunci. PIN dan recovery key tetap dapat dipakai di perangkat lain. Login akun dan persetujuan setiap operasi AI tetap berlaku.")) return;
    actionRunning = true; syncUI();
    try {
      if (enabled) await forgetCurrentDevice({ notify: false });
      else await window.ACMS_PRIVACY.enableTrustedDevice();
      window.ACMS_APP_BRIDGE?.notify?.(enabled ? "Kunci tersimpan dihapus. PIN diperlukan saat vault dibuka pada sesi berikutnya." : "Finance tanpa PIN aktif di browser ini. Data vault tetap terenkripsi dan login akun tetap diperlukan.", "success", 7000);
    } catch (error) { window.ACMS_APP_BRIDGE?.notify?.(error.message || "Pengaturan tanpa PIN belum tersimpan.", "error", 7000); }
    finally { actionRunning = false; syncUI(); }
  }

  async function runStartupBoot(task) {
    if (startupRunning) throw new Error("Boot Arbor Vitae sedang berjalan.");
    startupRunning = true;
    const view = el("trustedBootView");
    const powerSurface = el("trustedBootPowerSurface");
    const powerButton = el("trustedBootPowerButton");
    const sequence = el("trustedBootSequence");
    const screen = sequence;
    const logo = el("trustedBootLogo");
    const halo = el("trustedBootHalo");
    const progress = el("trustedBootProgress");
    const status = el("trustedBootStatus");
    if (!view || !powerButton || !sequence) { startupRunning = false; return task(); }

    view.classList.remove("hidden");
    view.setAttribute("aria-hidden", "false");
    powerSurface?.removeAttribute("hidden");
    sequence.setAttribute("hidden", "");
    if (status) status.textContent = "";

    return new Promise((resolve, reject) => {
      const handlePower = async () => {
        powerButton.removeEventListener("click", handlePower);
        powerButton.disabled = true;
        window.ACMSBootExperience?.requestPreferredFullscreen?.();
        window.ACMSBootExperience?.playClick?.({ volume: .14, rate: .9 });
        powerSurface?.setAttribute("hidden", "");
        sequence.removeAttribute("hidden");
        if (status) status.textContent = "Memulihkan sesi dan brankas pribadi…";
        let taskResult;
        let taskError = null;
        const taskPromise = Promise.resolve().then(task).then((value) => { taskResult = value; }).catch((error) => { taskError = error; });
        try {
          await Promise.all([
            window.ACMSBootExperience?.runBootSequence?.({ screen, logo, halo, progress, finalFade: false }) || Promise.resolve(),
            taskPromise
          ]);
          if (taskError) throw taskError;
          if (status) status.textContent = "Arbor Vitae siap.";
          await window.ACMSBootExperience?.finishBootScreen?.(screen);
          view.classList.add("hidden");
          view.setAttribute("aria-hidden", "true");
          startupRunning = false;
          resolve(taskResult);
        } catch (error) {
          view.classList.add("hidden");
          view.setAttribute("aria-hidden", "true");
          powerButton.disabled = false;
          startupRunning = false;
          reject(error);
        }
      };
      powerButton.addEventListener("click", handlePower, { once: true });
      powerButton.focus?.({ preventScroll: true });
    });
  }

  function bind() {
    const card = el("trustedDeviceSetting");
    if (card && !el("trustedDeviceNoPinButton")) {
      const button = document.createElement("button"); button.id = "trustedDeviceNoPinButton"; button.type = "button"; button.className = "button";
      button.style.minHeight = "2.75rem"; button.style.maxWidth = "100%"; button.style.whiteSpace = "normal";
      button.addEventListener("click", onNoPin); (card.querySelector(".trusted-device-actions") || card).append(button);
    }
    el("trustedDeviceLoginToggle")?.addEventListener("change", onToggle);
    el("trustedDeviceActionButton")?.addEventListener("click", onAction);
    el("forgetTrustedDeviceButton")?.addEventListener("click", () => forgetCurrentDevice());
    window.addEventListener("acms:session-change", syncUI);
    window.addEventListener("acms:trusted-device-change", syncUI);
    window.addEventListener("acms:trusted-device-storage-error", () => {
      setStatus("Penyimpanan lokal sementara tidak dapat dibaca. Simpan login tidak dihapus; PIN mungkin diperlukan untuk sesi ini.", "warn");
    });
    window.addEventListener("acms:app-render", (event) => { if (event.detail?.tab === "settings") syncUI(); });
    syncUI();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once: true });
  else bind();

  window.ACMSTrustedDevice = Object.freeze({
    version: VERSION,
    isEnabled,
    isEnabledForUser,
    shouldOfferStartup,
    runStartupBoot,
    syncUI,
    forgetCurrentDevice
  });
})();
