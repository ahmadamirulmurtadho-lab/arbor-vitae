(() => {
  "use strict";

  const PREFIX = "acms:v1.3:help";
  const knownKeys = new Set();
  const el = (id) => document.getElementById(id);

  function userId() {
    return window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest";
  }

  function storageKey(helpKey) {
    return `${PREFIX}:${userId()}:${helpKey}`;
  }

  function isDismissed(helpKey) {
    try {
      return localStorage.getItem(storageKey(helpKey)) === "dismissed";
    } catch {
      return false;
    }
  }

  function setDismissed(helpKey, dismissed) {
    try {
      if (dismissed) localStorage.setItem(storageKey(helpKey), "dismissed");
      else localStorage.removeItem(storageKey(helpKey));
    } catch {
      // Preferensi bantuan bersifat opsional; kegagalan storage tidak boleh mengganggu aplikasi.
    }
  }

  function enhancePanel(panel) {
    const helpKey = panel.dataset.helpKey;
    if (!helpKey) return;
    knownKeys.add(helpKey);
    panel.classList.add("dismissible-help-enhanced");
    panel.classList.toggle("hidden", isDismissed(helpKey));
    if (panel.querySelector(".dismissible-help-close")) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "dismissible-help-close";
    button.setAttribute("aria-label", "Tutup panduan");
    button.setAttribute("aria-expanded", "true");
    button.title = "Tutup panduan";
    button.textContent = "×";
    button.addEventListener("click", () => {
      setDismissed(helpKey, true);
      button.setAttribute("aria-expanded", "false");
      panel.classList.add("hidden");
    });
    panel.append(button);
  }

  function apply() {
    document.querySelectorAll("[data-dismissible-help][data-help-key]").forEach(enhancePanel);
  }

  function globalToggleKey() {
    return `${PREFIX}:${userId()}:__global__`;
  }

  function globalHidden() {
    try {
      return localStorage.getItem(globalToggleKey()) === "hidden";
    } catch {
      return false;
    }
  }

  function setGlobalHidden(hidden) {
    try {
      if (hidden) localStorage.setItem(globalToggleKey(), "hidden");
      else localStorage.removeItem(globalToggleKey());
    } catch {
      // preferensi opsional
    }
  }

  function updateGlobalToggleButton() {
    const button = el("restoreHelpPanelsButton");
    if (!button) return;
    const hidden = globalHidden();
    button.dataset.helpToggleState = hidden ? "show" : "hide";
    button.textContent = hidden ? "Tampilkan semua panduan" : "Sembunyikan semua panduan";
    button.setAttribute("aria-pressed", hidden ? "false" : "true");
  }

  function showAll() {
    knownKeys.forEach((helpKey) => setDismissed(helpKey, false));
    document.querySelectorAll("[data-dismissible-help][data-help-key]").forEach((panel) => {
      panel.classList.remove("hidden");
      panel.querySelector(".dismissible-help-close")?.setAttribute("aria-expanded", "true");
    });
  }

  function hideAll() {
    document.querySelectorAll("[data-dismissible-help][data-help-key]").forEach((panel) => {
      const helpKey = panel.dataset.helpKey;
      if (helpKey) setDismissed(helpKey, true);
      panel.classList.add("hidden");
      panel.querySelector(".dismissible-help-close")?.setAttribute("aria-expanded", "false");
    });
  }

  function syncGlobalPreference() {
    if (globalHidden()) hideAll();
    else showAll();
    updateGlobalToggleButton();
  }

  function toggleAll() {
    const nextHidden = !globalHidden();
    setGlobalHidden(nextHidden);
    syncGlobalPreference();
    window.ACMS_APP_BRIDGE?.notify?.(nextHidden ? "Semua panduan disembunyikan." : "Semua panduan ditampilkan kembali.");
  }


  // R6 Final — Catatan UI: hanya teks penjelas antarmuka, bukan data/catatan pengguna.
  const NOTE_PREFIX = "acms:v1.6:interface-notes";
  const NOTE_SELECTORS = [
    ".field-help",
    ".panel-heading p",
    ".report-delete-hint",
    ".print-settings-note",

    // R7 HOTFIX4 — explanatory dashboard notes/formulas.
    "#summaryCards .summary-meta",
    ".dashboard-composition-note",
    "#accountCards .account-sub",
    "#debtSummaryCard .debt-summary-card > p:first-of-type",
    "[data-interface-note]"
  ];

  function noteGlobalKey() {
    return `${NOTE_PREFIX}:${userId()}:__global__`;
  }

  function notesHidden() {
    try {
      const value = localStorage.getItem(noteGlobalKey());
      return value !== "shown"; // Default desktop/mobile: catatan antarmuka tersembunyi.
    } catch {
      return true;
    }
  }

  function setNotesHidden(hidden) {
    try {
      localStorage.setItem(noteGlobalKey(), hidden ? "hidden" : "shown");
    } catch {
      // Preferensi tampilan opsional; jangan ganggu aplikasi jika storage gagal.
    }
  }

  function interfaceNoteElements() {
    const nodes = new Set();
    NOTE_SELECTORS.forEach((selector) => {
      document.querySelectorAll(selector).forEach((node) => {
        // Jangan pernah menyembunyikan isi Catatan Papan Fokus, textarea, label, atau data pengguna.
        if (node.closest("#focusNotesGrid, #focusNoteModal, textarea, .focus-note-card")) return;
        if (node.matches("input, textarea, select, label, .summary-value, .summary-label")) return;
        if (node.closest(".planning-warning, .notice.warning, .status-badge")) return;
        nodes.add(node);
      });
    });
    return [...nodes];
  }

  function updateNotesToggleButton() {
    const button = el("toggleInterfaceNotesButton");
    if (!button) return;
    const hidden = notesHidden();
    button.dataset.noteToggleState = hidden ? "show" : "hide";
    button.textContent = hidden ? "Tampilkan semua catatan" : "Sembunyikan semua catatan";
    button.setAttribute("aria-pressed", hidden ? "false" : "true");
  }

  function syncNotesPreference() {
    const hidden = notesHidden();
    interfaceNoteElements().forEach((node) => {
      node.classList.toggle("acms-interface-note-hidden", hidden);
    });
    document.documentElement.classList.toggle("acms-interface-notes-hidden", hidden);
    updateNotesToggleButton();
  }

  function toggleInterfaceNotes() {
    const nextHidden = !notesHidden();
    setNotesHidden(nextHidden);
    syncNotesPreference();
    window.ACMS_APP_BRIDGE?.notify?.(
      nextHidden ? "Semua catatan tampilan disembunyikan." : "Semua catatan tampilan ditampilkan kembali."
    );
  }

  function init() {
    apply();
    syncGlobalPreference();
    syncNotesPreference();
    el("restoreHelpPanelsButton")?.addEventListener("click", toggleAll);
    el("toggleInterfaceNotesButton")?.addEventListener("click", toggleInterfaceNotes);
    window.addEventListener("acms:app-render", () => { apply(); syncGlobalPreference(); syncNotesPreference(); });
    window.addEventListener("acms:session-change", () => { apply(); syncGlobalPreference(); syncNotesPreference(); });
  }

  init();
})();
