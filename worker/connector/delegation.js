import { problem } from './security.js';

const trustedRequests = new WeakMap();
export function bindDelegatedRequest(request, session, tool) {
  const learning = tool?.scope === 'learning:admin' && session?.scopes?.includes('learning:admin');
  if ((!session?.delegation?.persistent && !learning) || !session.connection || !session.user?.id) throw problem('delegation_required', 403);
  trustedRequests.set(request, Object.freeze({ user: session.user, connection: session.connection, scopes: session.scopes, admin: (session.delegation?.admin === true || learning) && Boolean(tool?.permission), request_id: session.request_id || null, tool: tool?.name || null, operation: session.operation || null }));
  return request;
}
export function inheritDelegatedRequest(source,target){const context=trustedRequests.get(source);if(context)trustedRequests.set(target,context);return target;}
export function delegatedRequestContext(request) { return trustedRequests.get(request) || null; }

function config(env) {
  const base = String(env.ACMS_SUPABASE_URL || '').replace(/\/$/, '');
  const admin = env.ACMS_SUPABASE_SECRET_KEY || env.ACMS_SUPABASE_SERVICE_ROLE_KEY;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) || !admin) throw problem('persistent_auth_not_configured', 503);
  return { base, admin };
}
async function authCall(env, path, body, admin = true) {
  const c = config(env);
  const headers = { apikey: admin ? c.admin : env.ACMS_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
  if (admin && !c.admin.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + c.admin;
  let response;
  try { response = await fetch(c.base + '/auth/v1' + path, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) }); }
  catch { throw problem('delegated_auth_unavailable', 503); }
  if (!response.ok) {
    if (path.startsWith('/token?') && [400, 401, 403].includes(response.status)) throw problem('delegated_session_revoked', 401);
    throw problem(response.status === 404 || response.status === 401 || response.status === 403 ? 'delegated_account_unavailable' : 'delegated_auth_unavailable', response.status === 404 ? 401 : 503);
  }
  let value;
  try { value = await response.json(); } catch { throw problem('delegated_auth_unavailable', 503); }
  return value;
}
export async function currentDelegatedUser(env, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(userId || '')) throw problem('invalid_delegated_identity', 401);
  const value = await authCall(env, '/admin/users/' + userId);
  const user = value.user || value;
  if (user.id !== userId || user.deleted_at || (user.banned_until && Date.parse(user.banned_until) > Date.now()) || !user.email || !user.email_confirmed_at) throw problem('delegated_account_unavailable', 401);
  return { id: user.id, email: user.email, created_at: user.created_at, email_confirmed_at: user.email_confirmed_at, user_metadata: user.user_metadata || {} };
}
export async function createDelegatedAuth(env, expectedUser) {
  const user = await currentDelegatedUser(env, expectedUser.id);
  const generated = await authCall(env, '/admin/generate_link', { type: 'magiclink', email: user.email });
  const generatedUser = generated.user || generated;
  const properties = generated.properties || generated;
  if (generatedUser.id !== user.id || !properties.hashed_token) throw problem('delegated_identity_mismatch', 401);
  const session = await authCall(env, '/verify', { type: 'magiclink', token_hash: properties.hashed_token }, false);
  if (session.user?.id !== user.id || typeof session.access_token !== 'string' || typeof session.refresh_token !== 'string') throw problem('delegated_identity_mismatch', 401);
  return { token: session.access_token, refresh_token: session.refresh_token, user };
}
export async function refreshDelegatedAuth(env, old) {
  const user = await currentDelegatedUser(env, old.user.id);
  let session;
  try { session = await authCall(env, '/token?grant_type=refresh_token', { refresh_token: old.refresh_token }, false); }
  catch (error) { if (error.message === 'delegated_session_revoked') return createDelegatedAuth(env, user); throw error; }
  if (session.user?.id !== user.id || typeof session.access_token !== 'string' || typeof session.refresh_token !== 'string') throw problem('delegated_identity_mismatch', 401);
  return { token: session.access_token, refresh_token: session.refresh_token, user };
}
