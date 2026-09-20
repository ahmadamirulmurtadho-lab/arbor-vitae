(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-r7-fix9-rc30r1-auto-collapse";
  const panels = () => [...document.querySelectorAll("#tab-settings .settings-grid > article.panel")];
  let pendingPanelId = "";

  function clearLegacyPersistence() {
    const userId = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest";
    try { localStorage.removeItem(`acms:v1.5.10:settings-open-panel:${userId}`); } catch {}
  }

  function setPanelOpen(panel, open) {
    if (!panel) return;
    const button = panel.querySelector(":scope > .panel-heading .settings-accordion-toggle");
    panel.classList.toggle("settings-panel-collapsed", !open);
    panel.classList.toggle("settings-panel-expanded", open);
    if (button) {
      button.setAttribute("aria-expanded", open ? "true" : "false");
      button.textContent = open ? "Tutup" : "Buka";
    }
  }

  function closeAll(except = null) {
    panels().forEach((panel) => { if (panel !== except) setPanelOpen(panel, false); });
  }

  function openPanel(panel) {
    if (!panel) return;
    closeAll(panel);
    setPanelOpen(panel, true);
  }

  function closePanel(panel) { if (panel) setPanelOpen(panel, false); }

  function openPanelById(id, { scroll = true } = {}) {
    const panel = document.getElementById(id);
    if (!panel) return false;
    openPanel(panel);
    if (scroll) requestAnimationFrame(() => panel.scrollIntoView({ behavior: "smooth", block: "start" }));
    return true;
  }

  function enhancePanel(panel) {
    const heading = panel.querySelector(":scope > .panel-heading");
    if (!heading || heading.querySelector(".settings-accordion-toggle")) return;
    const title = heading.querySelector("h2, h3")?.textContent?.trim() || "bagian pengaturan";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button settings-accordion-toggle";
    button.setAttribute("aria-label", `Buka atau tutup ${title}`);
    button.setAttribute("aria-expanded", "false");
    button.textContent = "Buka";
    button.addEventListener("click", () => {
      const isOpen = panel.classList.contains("settings-panel-expanded");
      if (isOpen) closePanel(panel); else openPanel(panel);
    });
    heading.append(button);
  }

  function applyLayout() {
    clearLegacyPersistence();
    panels().forEach(enhancePanel);
    closeAll();
    if (pendingPanelId) {
      const id = pendingPanelId;
      pendingPanelId = "";
      requestAnimationFrame(() => openPanelById(id));
    }
  }

  function prepareDeepLink(targetId) {
    if (!targetId) return;
    pendingPanelId = targetId;
  }

  document.addEventListener("click", (event) => {
    const tabButton = event.target.closest(".tab-button[data-tab]");
    if (tabButton && tabButton.dataset.tab !== "settings") {
      pendingPanelId = "";
      closeAll();
      clearLegacyPersistence();
    }

    const deepLink = event.target.closest("[data-settings-panel-target]");
    if (deepLink && !event.target.closest(".dashboard-notice-dismiss")) {
      prepareDeepLink(deepLink.dataset.settingsPanelTarget || "");
      if (!event.target.closest("[data-open-tab-v13],[data-open-tab]")) window.ACMS_APP_BRIDGE?.setTab?.("settings");
    }

    if (event.target.closest("#openPersonalizationButton")) {
      if (window.ACMS_APP_BRIDGE?.getCurrentUser?.()) {
        prepareDeepLink("personalizationPanel");
        window.ACMS_APP_BRIDGE?.setTab?.("settings");
      }
    }

    const stampToggle = event.target.closest("#toggleStampGalleryButton");
    if (stampToggle) {
      const details = document.getElementById("stampGalleryDetails");
      if (!details) return;
      const open = details.classList.contains("hidden");
      details.classList.toggle("hidden", !open);
      stampToggle.setAttribute("aria-expanded", open ? "true" : "false");
      stampToggle.textContent = open ? "Tutup pilihan cap" : "Ubah pilihan cap";
    }
  }, true);

  window.addEventListener("acms:app-render", (event) => {
    if (event.detail?.tab === "settings") panels().forEach(enhancePanel);
    else closeAll();
  });

  window.addEventListener("acms:tab-change", (event) => {
    if (event.detail?.tab === "settings") applyLayout();
    else {
      pendingPanelId = "";
      closeAll();
      clearLegacyPersistence();
    }
  });

  window.addEventListener("acms:settings-open-panel", (event) => {
    const id = event.detail?.panelId;
    if (!id) return;
    prepareDeepLink(id);
    window.ACMS_APP_BRIDGE?.setTab?.("settings");
    requestAnimationFrame(() => {
      if (pendingPanelId === id) {
        pendingPanelId = "";
        openPanelById(id);
      }
    });
  });

  window.addEventListener("DOMContentLoaded", applyLayout, { once: true });

  window.ACMSSettingsAccordion = Object.freeze({
    version: VERSION,
    openPanelById,
    closeAll,
    applyLayout
  });
})();
