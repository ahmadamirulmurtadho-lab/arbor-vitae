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
    const unlocked = Boolean(window.ACMS_PRIVACY?.isUnlocked?.());
    badge.className = `status-badge ${unlocked ? "good" : user ? "warn" : "neutral"}`;
    badge.textContent = unlocked ? "Aktif" : user ? "Terkunci" : "Belum masuk";
    text.textContent = unlocked
      ? "Aktif pada perangkat ini"
      : user
        ? "Brankas sedang terkunci"
        : "Masuk ke akun untuk memeriksa brankas";

    const version = document.querySelector('meta[name="acms-version"]')?.content || "1.5.10";
    const build = document.querySelector('meta[name="acms-build-id"]')?.content || `ACMS-${version}`;
    if (versionNode) versionNode.textContent = `ACMS v${version}`;
    if (buildNode) buildNode.textContent = `Build ${build}`;
  }

  window.addEventListener("acms:app-render", updatePrivacyStatus);
  window.addEventListener("acms:session-change", updatePrivacyStatus);
  window.addEventListener("DOMContentLoaded", updatePrivacyStatus, { once: true });
})();
