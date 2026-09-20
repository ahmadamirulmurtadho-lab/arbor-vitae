(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-r7-fix9-rc32a-r3-mobile-lcp";
  const SESSION_KEY = "acms_supabase_session_v2";
  const TRUSTED_META_KEY = "acms.trusted-device.meta.v1";
  const GATED_CONTROL_IDS = Object.freeze(["loginButton", "openRegistrationButton", "registrationButton", "registrationBackToLoginButton"]);
  let evaluated = false;
  let authReady = false;

  function parseJson(raw) {
    try { return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }

  function readStorage(storage, key) {
    try { return storage?.getItem?.(key) || null; } catch (_) { return null; }
  }


  function readSavedSession() {
    return parseJson(readStorage(window.localStorage, SESSION_KEY))
      || parseJson(readStorage(window.sessionStorage, SESSION_KEY));
  }

  function readTrustedMeta() {
    return parseJson(readStorage(window.localStorage, TRUSTED_META_KEY));
  }

  function configLooksValid() {
    const config = window.ACMS_CONFIG || {};
    const url = String(config.supabaseUrl || "").trim();
    const key = String(config.supabasePublishableKey || config.supabaseAnonKey || "").trim();
    const placeholder = /^(?:ISI_|YOUR_|GANTI_|CHANGE_|PUBLISHABLE_KEY|ANON_KEY|SUPABASE_)/i;
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)
      && key.length >= 20
      && !placeholder.test(key);
  }

  function classifyStartup() {
    if (!configLooksValid()) return "config-error";
    const session = readSavedSession();
    if (session?.access_token && session?.refresh_token) {
      const trusted = readTrustedMeta();
      if (trusted?.enabled === true && trusted?.userId && session?.user?.id === trusted.userId) return "trusted";
      return "session";
    }
    return "anonymous";
  }

  function revealAnonymousLogin() {
    if (evaluated) return;
    evaluated = true;
    const mode = classifyStartup();
    document.documentElement.dataset.acmsEarlyStartup = mode;
    if (mode !== "anonymous") return;

    const login = document.getElementById("loginView");
    if (!login) return;
    lockAuthControls();
    login.classList.remove("hidden");
    login.dataset.acmsEarlyVisible = "true";
    window.dispatchEvent(new CustomEvent("acms:early-login-visible", {
      detail: { version: VERSION, mode }
    }));
  }

  function lockAuthControls() {
    if (authReady) return;
    document.documentElement.dataset.acmsAuthRuntime = "booting";
    for (const id of GATED_CONTROL_IDS) {
      const control = document.getElementById(id);
      if (!control) continue;
      control.disabled = true;
      control.dataset.acmsAuthBootGated = "true";
      control.setAttribute("aria-disabled", "true");
    }
  }

  function showPreparingNotice(formId) {
    const notice = document.getElementById(formId === "registrationForm" ? "registrationNotice" : "loginNotice");
    if (!notice) return;
    notice.textContent = "Menyiapkan login aman…";
    notice.classList.remove("hidden");
  }

  function blockPrematureAuthSubmit(event) {
    if (authReady) return;
    const form = event.target?.closest?.("form");
    if (!form || !new Set(["loginForm", "registrationForm"]).has(form.id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showPreparingNotice(form.id);
  }

  function releaseAuthControls(event) {
    authReady = true;
    document.documentElement.dataset.acmsAuthRuntime = "ready";
    for (const id of GATED_CONTROL_IDS) {
      const control = document.getElementById(id);
      if (!control || control.dataset.acmsAuthBootGated !== "true") continue;
      control.disabled = false;
      delete control.dataset.acmsAuthBootGated;
      control.removeAttribute("aria-disabled");
    }
    window.dispatchEvent(new CustomEvent("acms:auth-controls-ready", { detail: event?.detail || { version: VERSION } }));
  }

  document.addEventListener("submit", blockPrematureAuthSubmit, true);
  window.addEventListener("acms:auth-ready", releaseAuthControls, { once: true });

  if (document.readyState === "loading") {
    document.addEventListener("readystatechange", () => {
      if (document.readyState === "interactive") revealAnonymousLogin();
    });
  } else {
    revealAnonymousLogin();
  }

  window.ACMSEarlyStartup = Object.freeze({
    version: VERSION,
    classifyStartup,
    isAuthReady: () => authReady
  });
})();
