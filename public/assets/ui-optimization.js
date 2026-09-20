(() => {
  "use strict";

  const modalState = new WeakMap();
  let lastTrigger = null;
  const modalSelector = ".modal-overlay:not(.hidden), .privacy-vault-overlay";
  const focusableSelector = [
    "a[href]", "button:not([disabled])", "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])", "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])"
  ].join(",");

  function visibleModals() {
    return [...document.querySelectorAll(modalSelector)].filter((node) => {
      const style = getComputedStyle(node);
      return style.display !== "none" && style.visibility !== "hidden";
    });
  }

  function currentModal() {
    const rows = visibleModals();
    return rows[rows.length - 1] || null;
  }

  function focusables(modal) {
    return [...modal.querySelectorAll(focusableSelector)].filter((node) => {
      const style = getComputedStyle(node);
      return style.display !== "none" && style.visibility !== "hidden" && node.getClientRects().length > 0;
    });
  }

  function openModal(modal) {
    if (!modalState.has(modal)) {
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      modalState.set(modal, {
        opener: lastTrigger?.isConnected ? lastTrigger : active
      });
    }
    modal.setAttribute("aria-hidden", "false");
    const card = modal.querySelector(".modal-card, .privacy-vault-card");
    if (card && !card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
    document.body.classList.add("modal-open");
    const first = modal.querySelector("[autofocus]") || focusables(modal)[0] || card;
    first?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (!modal.contains(document.activeElement)) first?.focus({ preventScroll: true });
    });
  }

  function closeModal(modal) {
    modal.setAttribute("aria-hidden", "true");
    const state = modalState.get(modal);
    modalState.delete(modal);
    if (!currentModal()) document.body.classList.remove("modal-open");
    const opener = state?.opener;
    if (opener?.isConnected) setTimeout(() => opener.focus({ preventScroll: true }), 0);
  }

  function syncModal(modal) {
    if (!(modal instanceof HTMLElement)) return;
    const visible = modal.matches(".privacy-vault-overlay") || (modal.matches(".modal-overlay") && !modal.classList.contains("hidden"));
    if (visible) openModal(modal);
    else if (modalState.has(modal)) closeModal(modal);
  }

  function closeVisibleStandardModal(modal) {
    if (!modal?.matches(".modal-overlay")) return;
    const closeButton = modal.querySelector('[aria-label="Tutup"], [id^="cancel"], [data-modal-close]');
    closeButton?.click();
  }

  function trapTab(event, modal) {
    const rows = focusables(modal);
    if (!rows.length) {
      event.preventDefault();
      modal.querySelector(".modal-card, .privacy-vault-card")?.focus();
      return;
    }
    const first = rows[0], last = rows[rows.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  }

  function accessibleLabelFor(node) {
    const field = node.dataset.field || "";
    const accountRow = node.closest("[data-account-row]");
    const categoryRow = node.closest("[data-category-row]");
    const recurringRow = node.closest("[data-recurring-row]");
    const characterRow = node.closest("[data-character-row]");
    const planningRow = node.closest("[data-planning-row]");
    const nameFrom = (row) => row?.querySelector('[data-field="name"], [data-field="label"]')?.value?.trim() || "terpilih";
    if (accountRow) return ({name:"Nama treasury",kind:"Jenis treasury",icon_key:"Logo bawaan treasury",logo_file:"Unggah logo treasury"})[field] + ` ${nameFrom(accountRow)}`;
    if (categoryRow) return ({name:"Nama kategori",group_kind:"Jenis transaksi kategori",spending_character_id:"Karakter pengeluaran kategori",planning_status_id:"Status perencanaan kategori"})[field] + ` ${nameFrom(categoryRow)}`;
    if (recurringRow) return ({name:"Nama transfer rutin",from_account_id:"Treasury asal transfer rutin",to_account_id:"Treasury tujuan transfer rutin",amount:"Nominal transfer rutin",due_day:"Tanggal transfer rutin"})[field] + ` ${nameFrom(recurringRow)}`;
    if (characterRow) return ({label:"Nama karakter pengeluaran",color:"Warna karakter pengeluaran"})[field] + ` ${nameFrom(characterRow)}`;
    if (planningRow) return ({label:"Nama status perencanaan",color:"Warna status perencanaan"})[field] + ` ${nameFrom(planningRow)}`;
    return "";
  }

  function enhanceControls(root = document) {
    root.querySelectorAll?.("input, select, textarea").forEach((node) => {
      if (node.type === "hidden" || node.hasAttribute("aria-label") || node.hasAttribute("aria-labelledby") || node.closest("label")) return;
      if (node.id && document.querySelector(`label[for="${CSS.escape(node.id)}"]`)) return;
      const label = accessibleLabelFor(node);
      if (label && !label.startsWith("undefined")) node.setAttribute("aria-label", label);
    });
    root.querySelectorAll?.(".table-shell").forEach((node) => {
      if (!node.hasAttribute("tabindex")) node.tabIndex = 0;
      if (!node.hasAttribute("role")) node.setAttribute("role", "region");
      if (!node.hasAttribute("aria-label")) node.setAttribute("aria-label", "Tabel dapat digulir secara horizontal");
    });
  }


  document.addEventListener("pointerdown", (event) => {
    const trigger = event.target.closest?.("button, a[href], input[type='submit'], input[type='button']");
    if (trigger instanceof HTMLElement) lastTrigger = trigger;
  }, true);

  document.addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key)) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.matches("button, a[href], input[type='submit'], input[type='button']")) lastTrigger = active;
  }, true);

  document.addEventListener("keydown", (event) => {
    const modal = currentModal();
    if (!modal) return;
    if (event.key === "Tab") trapTab(event, modal);
    if (event.key === "Escape" && modal.matches(".modal-overlay")) {
      event.preventDefault();
      closeVisibleStandardModal(modal);
    }
  }, true);

  document.addEventListener("focusin", (event) => {
    const modal = currentModal();
    if (!modal || modal.contains(event.target)) return;
    const first = focusables(modal)[0] || modal.querySelector(".modal-card, .privacy-vault-card");
    first?.focus({ preventScroll: true });
  });

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "attributes") syncModal(mutation.target);
      for (const node of mutation.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(".modal-overlay, .privacy-vault-overlay")) syncModal(node);
        node.querySelectorAll?.(".modal-overlay, .privacy-vault-overlay").forEach(syncModal);
        enhanceControls(node);
      }
      for (const node of mutation.removedNodes) {
        if (node instanceof HTMLElement && modalState.has(node)) closeModal(node);
      }
    }
  });

  function init() {
    enhanceControls(document);
    document.querySelectorAll(".modal-overlay, .privacy-vault-overlay").forEach(syncModal);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
