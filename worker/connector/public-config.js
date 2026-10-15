import { json, problem } from './security.js';

export function connectorPublicConfig(env) {
  try {
    const supabaseUrl = String(env.ACMS_SUPABASE_URL || '').replace(/\/$/, '');
    const key = String(env.ACMS_SUPABASE_PUBLISHABLE_KEY || '');
    const neonDataApiUrl = String(env.ACMS_NEON_DATA_API_URL || '').replace(/\/$/, '');
    let publicKey = /^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(key);
    if (!publicKey && key.split('.').length === 3) {
      try { publicKey = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon'; } catch { publicKey = false; }
    }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(supabaseUrl) || !publicKey || !/^https:\/\/[a-z0-9.-]+\/[^\s?#]*rest\/v1$/i.test(neonDataApiUrl)) throw problem('staging_public_config_missing', 503);
    const config = { supabaseUrl, supabasePublishableKey: key, neonDataApiUrl };
    return new Response('window.ACMS_CONFIG = Object.freeze(' + JSON.stringify(config) + ');\n', { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return json({ error: 'staging_public_config_missing' }, 503); }
}
