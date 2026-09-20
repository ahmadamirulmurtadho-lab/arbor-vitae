// ACMS RC35NR-A1.3 — client-safe production configuration only.
// NEVER place GEMINI_API_KEY, service_role, Neon DB password, or private secrets here.
window.ACMS_CONFIG = Object.freeze({
  // Supabase is AUTH only. Publishable key is intentionally client-safe.
  supabaseUrl: "https://ahmhaankoxbnywkqyrdd.supabase.co",
  supabasePublishableKey: "sb_publishable_drbiil8NrsArDV-8sLcX8Q_VLExwzDl",

  // Neon Data API HTTPS endpoint (PostgREST-compatible).
  neonDataApiUrl: "https://ep-green-term-azp31bhm.apirest.c-3.ap-southeast-1.aws.neon.tech/neondb/rest/v1"
});
