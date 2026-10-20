export const SCOPES = Object.freeze({
  'arbor:read': 'Read your account access, policies and shared music catalog.',
  'learning:read': 'Read accessible Learning catalogs, Thalamus favorites and supported source content with page/section references.',
  'productivity:read':'Read native calendar, alarms, notes and focus through a separately paired device and explicit result sharing. Device keys remain local.',
  'productivity:write':'Request native calendar, alarm, note and focus changes on a paired device with per-operation review. Does not grant Finance or administrator access.',
  'learning:write': 'Add or remove your Thalamus favorites.',
  'learning:admin': 'Curate Encephalon/Thalamus with current learning.manage permission. Explicit administrator delegation permits covered changes without app unlock/review; other connections require native confirmation.',
  'finance:read': 'Read your payment/referral/reward status and Finance records. Direct server Finance requires separate persistent Finance consent and verified migration; legacy device mode keeps results local unless explicitly shared.',
  'finance:write': 'Write your own Finance records. With separate persistent Finance consent and verified migration, operations run on the server while the app is closed. Legacy device mode retains human review. Does not move bank funds.',
  'system:read': 'Read System Maintainer status with current administrator permission.',
  'admin:read': 'Read account feature policies, payment submissions, and available payment-proof images allowed by current administrator permissions.',
  'system:write': 'Run covered administrator account/payment actions with an explicit administrator delegation grant and current native permissions. Other connections require native unlock and confirmation. Payment approval can use a visually reviewed proof amount when explicitly requested; it does not verify bank settlement.'
});
export const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const enc = new TextEncoder();
export const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export const hash = async text => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
export const canonical = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
export function problem(code, status = 400) { return Object.assign(new Error(code), { status }); }
export function json(value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
}
export async function bounded(request, max = 32768) {
  if (Number(request.headers.get('content-length')) > max) throw problem('request_too_large', 413);
  const reader = request.body?.getReader();
  if (!reader) return '';
  let length = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) { await reader.cancel(); throw problem('request_too_large', 413); }
    chunks.push(value);
  }
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  return new TextDecoder().decode(data);
}
export async function bodyJson(request, max) {
  try { return JSON.parse(await bounded(request, max)); }
  catch (error) { if (error.status) throw error; throw problem('invalid_json'); }
}
export function origin(env) {
  const url = new URL(env.AV_CONNECTOR_ORIGIN || 'https://connector.invalid');
  if (url.origin !== env.AV_CONNECTOR_ORIGIN || (url.protocol !== 'https:' && !(env.AV_CONNECTOR_DEV === 'true' && url.hostname === '127.0.0.1'))) throw problem('connector_origin_not_configured', 503);
  return url.origin;
}
export function sameOrigin(request, env, required = false) {
  const value = request.headers.get('Origin');
  if ((required && !value) || (value && value !== origin(env))) throw problem('invalid_origin', 403);
}
export function scopes(value) {
  if (typeof value !== 'string' || value.length > 256) throw problem('invalid_scope');
  const result = [...new Set(value.split(' ').filter(Boolean))];
  if (!result.length || result.some(item => !Object.hasOwn(SCOPES, item))) throw problem('invalid_scope');
  return result;
}
export function redirectUri(value, env) {
  let url;
  try { url = new URL(value); } catch { throw problem('invalid_redirect_uri'); }
  if (url.username || url.password || url.hash || (url.protocol !== 'https:' && !(env.AV_CONNECTOR_DEV === 'true' && url.protocol === 'http:' && url.hostname === '127.0.0.1'))) throw problem('invalid_redirect_uri');
  return url.href;
}
async function sessionKey(env) {
  const raw = env.AV_CONNECTOR_SESSION_KEY;
  if (!/^[0-9a-f]{64}$/i.test(raw || '')) throw problem('connector_key_not_configured', 503);
  const bytes = Uint8Array.from(raw.match(/../g), x => parseInt(x, 16));
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(value, env, audience) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(audience) }, await sessionKey(env), enc.encode(JSON.stringify(value)));
  return { iv: Array.from(iv), data: Array.from(new Uint8Array(data)) };
}
export async function unseal(value, env, audience) {
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(value.iv), additionalData: enc.encode(audience) }, await sessionKey(env), new Uint8Array(value.data));
  return JSON.parse(new TextDecoder().decode(data));
}
export function upstreamExpiry(token) {
  try {
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(segment));
    if (!Number.isFinite(claims.exp)) throw Error();
    return claims.exp * 1000;
  } catch { throw problem('invalid_upstream_session', 401); }
}
