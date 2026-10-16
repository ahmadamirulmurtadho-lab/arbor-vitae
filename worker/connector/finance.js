import { bodyJson, canonical, hash, json, origin, problem, sameOrigin } from './security.js';
import { financeTables } from '../../public/assets/finance-server-domain.js';

export async function financeCall(env, owner, path, body = {}) {
  const namespace = env.AV_CONNECTOR_STORE;
  if (!namespace) throw problem('FINANCE_STORE_UNAVAILABLE', 503);
  const response = await namespace.get(namespace.idFromName('finance-v1:' + await hash(owner))).fetch(new Request('https://internal/finance/' + path, { method: 'POST', body: JSON.stringify({ ...body, user_id: owner }) }));
  const value = await response.json();
  if (!response.ok) throw problem(value.error || 'FINANCE_UNAVAILABLE', response.status);
  return value;
}
async function access(request, env, dispatch) {
  const response = await dispatch(new Request(origin(env) + '/api/access/status', { headers: { Authorization: request.headers.get('Authorization') || '', Origin: origin(env) } }));
  if (!response.ok) throw problem('FINANCE_ACCESS_UNAVAILABLE', response.status);
  const value = await response.json();
  if (value.access?.allowed !== true && value.access?.services?.acms?.allowed !== true) throw problem('FINANCE_ACCESS_REQUIRED', 403);
}
export async function serverFinanceTool(tool, args, session, env, dispatch) {
  if (env.AV_FINANCE_SERVER_READ_ONLY === 'true' && tool.mutation) throw problem('FINANCE_SERVER_READ_ONLY', 503);
  if (!session.delegation?.finance) throw problem('SERVER_FINANCE_GRANT_REQUIRED', 403);
  await access(new Request(origin(env), { headers: { Authorization: 'Bearer ' + session.token } }), env, dispatch);
  const requestId = args.request_id;
  const digest = await hash(canonical([tool.capability, args.input]));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(session.user.id + ':' + requestId))).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
  const recordId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  const data = await financeCall(env, session.user.id, 'tool', { capability: tool.capability, input: args.input, request_id: requestId, digest, record_id: recordId, connection: session.connection });
  if (!tool.outputValidator(data)) throw problem('INVALID_FINANCE_OUTPUT', 502);
  return { structuredContent: { data, untrusted_content: true }, content: [{ type: 'text', text: JSON.stringify(data) }] };
}
export async function handleFinanceRequest(request, env, { authenticate, dispatch }) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/api/finance/')) return null;
  try {
    sameOrigin(request, env, true);
    if (request.method !== 'POST') throw problem('method_not_allowed', 405);
    const auth = await authenticate(request, env); if (auth.error) return auth.error;
    const body = await bodyJson(request, 1024 * 1024);
    if (!body || typeof body !== 'object' || Array.isArray(body) || 'user_id' in body || 'connection' in body) throw problem('invalid_finance_request');
    const action = path.slice('/api/finance/'.length);
    if (!['status', 'pull', 'push', 'defaults', 'native/query', 'native/rpc', 'migration/batch', 'migration/commit', 'activate-empty', 'activity'].includes(action)) throw problem('not_found', 404);
    if (env.AV_FINANCE_SERVER_READ_ONLY === 'true' && ['push', 'defaults', 'native/rpc', 'migration/batch', 'migration/commit', 'activate-empty'].includes(action) && !(action === 'native/rpc' && ['acms_check_reopen_period_v1_4', 'acms_preview_period_split_v1_4', 'acms_period_delete_preview_v1_4'].includes(body.name))) throw problem('FINANCE_SERVER_READ_ONLY', 503);
    if (action !== 'status' && action !== 'activity') await access(request, env, dispatch);
    if (action === 'activate-empty' || action === 'migration/commit') {
      const inventory = [];
      if (action === 'migration/commit' && (!Array.isArray(body.manifest?.inventory) || body.manifest.inventory.length !== financeTables.length)) throw problem('MIGRATION_INVENTORY_REQUIRED', 409);
      const base = String(env.ACMS_NEON_DATA_API_URL || '').replace(/\/$/, '');
      if (!/^https:\/\/[^/]+\/.*rest\/v1$/.test(base)) throw problem('LEGACY_FINANCE_SOURCE_UNAVAILABLE', 503);
      for (const table of financeTables) {
        let response;
        try { response = await fetch(base + '/' + table + '?select=user_id&limit=1', { headers: { Authorization: request.headers.get('Authorization') || '', Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' }, signal: AbortSignal.timeout(15000) }); }
        catch { throw problem('LEGACY_FINANCE_SOURCE_UNAVAILABLE', 503); }
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          if (response.status === 404 && ['PGRST205', '42P01'].includes(failure.code)) { inventory.push({ table, count: 0 }); continue; }
          throw problem('LEGACY_FINANCE_INVENTORY_INCOMPLETE', 409);
        }
        const rows = await response.json(); if (!Array.isArray(rows)) throw problem('LEGACY_FINANCE_SOURCE_UNAVAILABLE', 503);
        if (action === 'activate-empty' && rows.length) throw problem('LEGACY_VAULT_MIGRATION_REQUIRED', 409);
        const total = response.headers.get('Content-Range')?.match(/\/(\d+)$/)?.[1];
        if (action === 'migration/commit' && total === undefined && rows.length) throw problem('LEGACY_FINANCE_COUNT_UNVERIFIED', 409);
        inventory.push({ table, count: Number(total || 0) });
      }
      if (action === 'activate-empty') return json(await financeCall(env, auth.user.id, 'enable-empty', { legacy_checked_empty: true }));
      if (inventory.some(item => !body.manifest.inventory.some(expected => expected.table === item.table && expected.count === item.count))) throw problem('MIGRATION_INVENTORY_CHANGED', 409);
    }
    if (body.request_id && !/^[A-Za-z0-9_-]{16,160}$/.test(body.request_id)) throw problem('INVALID_REQUEST_ID');
    const digest = await hash(canonical(body));
    return json(await financeCall(env, auth.user.id, action, { ...body, digest }));
  } catch (error) { return json({ error: error.status ? error.message : 'FINANCE_UNAVAILABLE' }, error.status || 503); }
}
