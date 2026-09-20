(() => {
  "use strict";

  const SESSION_KEY = "acms_supabase_session_v2";
  const FOCUS_STORAGE_VERSION = "v1";
  const FOCUS_DEFAULTS = Object.freeze({
    focus_kicker: "Ruang pribadi",
    focus_title: "Focus First",
    focus_subtitle: "Catatan, Companion, motivasi, target, dan pengingat dalam satu ruang pribadi."
  });
  const FIELD_RULES = Object.freeze({
    app_name: { max: 80, label: "nama aplikasi", scope: "branding" },
    app_subtitle: { max: 120, label: "subjudul aplikasi", scope: "branding" },
    focus_kicker: { max: 40, label: "label Focus First", scope: "focus" },
    focus_title: { max: 80, label: "judul Focus First", scope: "focus" },
    focus_subtitle: { max: 180, label: "deskripsi Focus First", scope: "focus" }
  });

  let brandingSaveQueue = Promise.resolve();

  function readSession() {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    } catch {
      return null;
    }
  }

  function userId() {
    return readSession()?.user?.id || "";
  }

  function notify(message, type = "success", duration = 3200) {
    const node = document.getElementById("toast");
    if (!node) return;
    node.textContent = message;
    node.className = `toast ${type}`;
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => node.classList.add("hidden"), duration);
  }

  function normalizeText(value, max) {
    return String(value || "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim()
      .slice(0, max);
  }

  function focusStorageKey(id = userId()) {
    return id ? `acms_focus_inline_copy:${FOCUS_STORAGE_VERSION}:${id}` : "";
  }

  function readFocusCopy() {
    const key = focusStorageKey();
    if (!key) return { ...FOCUS_DEFAULTS };
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "null");
      if (!raw || typeof raw !== "object") return { ...FOCUS_DEFAULTS };
      return {
        focus_kicker: normalizeText(raw.focus_kicker || FOCUS_DEFAULTS.focus_kicker, FIELD_RULES.focus_kicker.max),
        focus_title: normalizeText(raw.focus_title || FOCUS_DEFAULTS.focus_title, FIELD_RULES.focus_title.max),
        focus_subtitle: normalizeText(raw.focus_subtitle || FOCUS_DEFAULTS.focus_subtitle, FIELD_RULES.focus_subtitle.max)
      };
    } catch {
      return { ...FOCUS_DEFAULTS };
    }
  }

  function writeFocusCopy(field, value) {
    const key = focusStorageKey();
    if (!key) throw new Error("Masuk terlebih dahulu untuk mengubah teks Focus First.");
    const current = readFocusCopy();
    const next = { ...current, [field]: value };
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  }

  function applyFocusCopy() {
    const copy = userId() ? readFocusCopy() : FOCUS_DEFAULTS;
    const ids = {
      focus_kicker: "focusInlineKicker",
      focus_title: "focusInlineTitle",
      focus_subtitle: "focusInlineSubtitle"
    };
    Object.entries(ids).forEach(([field, id]) => {
      const node = document.getElementById(id);
      if (!node || node.dataset.inlineEditing === "true") return;
      if (node.textContent !== copy[field]) node.textContent = copy[field];
    });
  }

  function restoreNode(node, value) {
    node.textContent = value;
    node.dataset.inlineEditing = "false";
    node.dataset.inlineSaving = "false";
    node.removeAttribute("contenteditable");
    node.removeAttribute("aria-multiline");
  }

  function beginEdit(node) {
    if (!userId() || node.dataset.inlineEditing === "true" || node.dataset.inlineSaving === "true") return;
    const field = node.dataset.inlineEdit;
    const rule = FIELD_RULES[field];
    if (!rule) return;
    node.dataset.inlineOriginal = node.textContent || "";
    node.dataset.inlineEditing = "true";
    node.setAttribute("contenteditable", "plaintext-only");
    node.setAttribute("role", "textbox");
    node.setAttribute("aria-label", `Edit ${rule.label}`);
    node.setAttribute("aria-multiline", "false");
    node.spellcheck = true;
    node.focus({ preventScroll: true });

    const selection = window.getSelection?.();
    if (selection && document.createRange) {
      const range = document.createRange();
      range.selectNodeContents(node);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  async function saveBranding(field, value) {
    brandingSaveQueue = brandingSaveQueue.then(async () => {
      const api = window.ACMSPersonalization;
      if (!api?.saveInlineBrandingPatch) throw new Error("Modul personalisasi belum siap.");
      return api.saveInlineBrandingPatch({ [field]: value });
    });
    return brandingSaveQueue;
  }

  async function commitEdit(node) {
    if (node.dataset.inlineEditing !== "true" || node.dataset.inlineCommitting === "true") return;
    const field = node.dataset.inlineEdit;
    const rule = FIELD_RULES[field];
    if (!rule) return;
    const original = node.dataset.inlineOriginal || "";
    const value = normalizeText(node.textContent, rule.max);
    node.dataset.inlineCommitting = "true";
    node.dataset.inlineEditing = "false";
    node.removeAttribute("contenteditable");
    node.removeAttribute("aria-multiline");

    if (!value) {
      restoreNode(node, original);
      delete node.dataset.inlineCommitting;
      notify(`${rule.label.charAt(0).toUpperCase() + rule.label.slice(1)} tidak boleh kosong.`, "warning");
      return;
    }
    if (value === normalizeText(original, rule.max)) {
      restoreNode(node, value);
      delete node.dataset.inlineCommitting;
      return;
    }

    node.textContent = value;
    node.dataset.inlineSaving = "true";
    try {
      if (rule.scope === "branding") {
        await saveBranding(field, value);
      } else {
        writeFocusCopy(field, value);
        applyFocusCopy();
        window.dispatchEvent(new CustomEvent("acms:focus-inline-copy-saved", { detail: { field, value } }));
      }
      node.dataset.inlineSaving = "false";
      notify("Teks berhasil disimpan.");
    } catch (error) {
      restoreNode(node, original);
      notify(error?.message || "Teks gagal disimpan.", "error", 5200);
    } finally {
      delete node.dataset.inlineCommitting;
      delete node.dataset.inlineOriginal;
    }
  }

  function cancelEdit(node) {
    if (node.dataset.inlineEditing !== "true") return;
    const original = node.dataset.inlineOriginal || "";
    node.dataset.inlineCancelled = "true";
    restoreNode(node, original);
    delete node.dataset.inlineOriginal;
    requestAnimationFrame(() => delete node.dataset.inlineCancelled);
  }

  function enforceLength(node) {
    const rule = FIELD_RULES[node.dataset.inlineEdit];
    if (!rule) return;
    const text = String(node.textContent || "");
    if (text.length <= rule.max) return;
    node.textContent = text.slice(0, rule.max);
    const selection = window.getSelection?.();
    if (selection && document.createRange) {
      const range = document.createRange();
      range.selectNodeContents(node);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  function bind() {
    document.addEventListener("click", (event) => {
      const node = event.target.closest?.("[data-inline-edit]");
      if (!node || node.dataset.inlineEditing === "true") return;
      beginEdit(node);
    });

    document.addEventListener("keydown", (event) => {
      const node = event.target.closest?.("[data-inline-edit][data-inline-editing=\"true\"]");
      if (!node) return;
      if (event.key === "Enter") {
        event.preventDefault();
        node.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        cancelEdit(node);
        node.blur();
      }
    });

    document.addEventListener("input", (event) => {
      const node = event.target.closest?.("[data-inline-edit][data-inline-editing=\"true\"]");
      if (node) enforceLength(node);
    });

    document.addEventListener("paste", (event) => {
      const node = event.target.closest?.("[data-inline-edit][data-inline-editing=\"true\"]");
      if (!node) return;
      event.preventDefault();
      const text = event.clipboardData?.getData("text/plain") || "";
      document.execCommand?.("insertText", false, text.replace(/[\r\n\t]+/g, " "));
      enforceLength(node);
    });

    document.addEventListener("blur", (event) => {
      const node = event.target.closest?.("[data-inline-edit]");
      if (!node || node.dataset.inlineCancelled === "true") return;
      commitEdit(node);
    }, true);

    window.addEventListener("acms:session-change", () => setTimeout(applyFocusCopy, 0));
    window.addEventListener("acms:app-render", applyFocusCopy);
    window.addEventListener("storage", (event) => {
      if (event.key === focusStorageKey()) applyFocusCopy();
    });
  }

  function init() {
    bind();
    applyFocusCopy();
    document.querySelectorAll("[data-inline-edit]").forEach((node) => {
      const rule = FIELD_RULES[node.dataset.inlineEdit];
      if (!rule) return;
      node.title = `Klik untuk mengedit ${rule.label}`;
    });
  }

  init();
})();
