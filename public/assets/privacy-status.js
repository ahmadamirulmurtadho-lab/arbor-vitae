(() => {
  "use strict";

  const el = (id) => document.getElementById(id);

  function updatePrivacyStatus() {
    const badge = el("privacyVaultStatusBadge");
    const text = el("privacyVaultStatusText");
    const versionNode = el("privacyReleaseVersion");
    const buildNode = el("privacyBuildIdentifier");
    if (!badge || !text) return;

    const user = window.ACMS_APP_BRIDGE?.getCurrentUser?.();
    const unlocked = Boolean(window.ACMS_FINANCE_SYNC?.isEnabledForUser?.(user?.id));
    badge.className = `status-badge ${unlocked ? "good" : user ? "warn" : "neutral"}`;
    badge.textContent = unlocked ? "Terhubung" : user ? "Belum dibuka" : "Belum masuk";
    const notes=window.ACMS_APP_BRIDGE?.getNotesStorageStatus?.();
    text.textContent = unlocked
      ? notes?.state==='ready'?"Finance terhubung. Catatan terenkripsi di server akun, tanpa PIN.":notes?.state==='unavailable'?"Finance terhubung. Penyimpanan catatan belum dapat diverifikasi.":"Finance terhubung. Penyimpanan catatan belum diperiksa."
      : user
        ? "Buka Finance untuk memuat data"
        : "Masuk ke akun untuk membuka Finance";

    const version = document.querySelector('meta[name="acms-version"]')?.content || "1.5.10";
    const build = document.querySelector('meta[name="acms-build-id"]')?.content || `ACMS-${version}`;
    if (versionNode) versionNode.textContent = `ACMS v${version}`;
    if (buildNode) buildNode.textContent = `Build ${build}`;
  }

  window.addEventListener("acms:app-render", updatePrivacyStatus);
  window.addEventListener("acms:session-change", updatePrivacyStatus);
  window.addEventListener("acms:notes-storage-change", updatePrivacyStatus);
  window.addEventListener("DOMContentLoaded", updatePrivacyStatus, { once: true });
})();
