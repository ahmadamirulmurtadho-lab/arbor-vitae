(() => {
  "use strict";

  const VERSION = "priv-ai-001";
  const CONSENT_VERSION = "2026-10-23.v5-provider-choice-byok";
  const CONSENT_SCOPE = "external_ai_provider_neutral_multimodal_v2";
  const PREFIX = "acms:companion:external-ai-consent:v1";
  const LEGACY_PREFIX = "acms:companion:gemini-consent:v1";
  const AUTHORIZED_PROVIDER_IDS = Object.freeze([
    "gemini",
    "nvidia",
    "grok",
    "gemini_premium",
    "cloudflare_workers_ai",
    "mistral",
    "groq",
    "openrouter",
    "openai_premium"
  ]);
  const PROVIDER_LABELS = Object.freeze({
    gemini:"Google Gemini API",
    nvidia:"NVIDIA NIM API",
    grok:"xAI Grok API",
    gemini_premium:"Google Gemini API (profil berbayar)",
    cloudflare_workers_ai:"Cloudflare Workers AI",
    mistral:"Mistral API",
    groq:"Groq API",
    openrouter:"OpenRouter API",
    openai_premium:"OpenAI API (profil berbayar)"
  });

  let reviewOwner="",reviewReason="";
  function currentUserId() {
    return window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "guest";
  }

  function key() { return `${PREFIX}:${currentUserId()}`; }
  function legacyKey() { return `${LEGACY_PREFIX}:${currentUserId()}`; }

  function read() {
    try {
      const raw = localStorage.getItem(key());
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) { return null; }
  }

  function sameProviderSet(value) {
    if (!Array.isArray(value) || value.length !== AUTHORIZED_PROVIDER_IDS.length) return false;
    const saved = [...new Set(value.map((item)=>String(item||"")))].sort();
    const expected = [...AUTHORIZED_PROVIDER_IDS].sort();
    return saved.length === expected.length && saved.every((item,index)=>item === expected[index]);
  }

  function getState() {
    const saved = read();
    const allowed = Boolean(
      !(reviewOwner===currentUserId()&&reviewReason) &&
      saved?.allowed &&
      saved?.consent_version === CONSENT_VERSION &&
      saved?.consent_scope === CONSENT_SCOPE &&
      sameProviderSet(saved?.provider_ids)
    );
    return Object.freeze({
      allowed,
      requires_review:reviewOwner===currentUserId()&&Boolean(reviewReason),
      review_reason:reviewOwner===currentUserId()?reviewReason:"",
      consent_version: CONSENT_VERSION,
      consent_scope: CONSENT_SCOPE,
      provider_ids: AUTHORIZED_PROVIDER_IDS,
      provider_labels: PROVIDER_LABELS,
      granted_at: allowed ? saved.granted_at || null : null,
      service_disclosure: "provider-neutral-external-ai-multimodal-v2",
      legacy_gemini_consent_present: (()=>{ try { return Boolean(localStorage.getItem(legacyKey())); } catch (_) { return false; } })()
    });
  }

  function emit() {
    window.dispatchEvent(new CustomEvent("acms:companion-consent-change", { detail:getState() }));
  }

  function grant(version = CONSENT_VERSION) {
    if (version !== CONSENT_VERSION) throw new Error("Versi persetujuan layanan AI eksternal tidak dikenali.");
    reviewOwner="";reviewReason="";
    const record = {
      allowed: true,
      consent_version: CONSENT_VERSION,
      consent_scope: CONSENT_SCOPE,
      provider_ids: [...AUTHORIZED_PROVIDER_IDS],
      granted_at: new Date().toISOString()
    };
    localStorage.setItem(key(), JSON.stringify(record));
    try { localStorage.removeItem(legacyKey()); } catch (_) {}
    emit();
    return getState();
  }

  function requireReview(reason){reviewOwner=currentUserId();reviewReason=String(reason||"Persetujuan perlu diperbarui.").slice(0,500);emit();return getState();}

  function revoke() {
    reviewOwner="";reviewReason="";
    try { localStorage.removeItem(key()); } catch (_) {}
    try { localStorage.removeItem(legacyKey()); } catch (_) {}
    emit();
    return getState();
  }

  window.ACMSCompanionConsent = Object.freeze({
    version: VERSION,
    consentVersion: CONSENT_VERSION,
    consentScope: CONSENT_SCOPE,
    authorizedProviderIds: AUTHORIZED_PROVIDER_IDS,
    providerLabels: PROVIDER_LABELS,
    getState,
    requireReview,
    grant,
    revoke,
    requiresConsent: () => !getState().allowed
  });
})();
