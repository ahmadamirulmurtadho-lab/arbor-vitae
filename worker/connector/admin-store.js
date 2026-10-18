import { hash, problem, random, seal, unseal } from './security.js';

async function load(s, b) {
  const op = await s.get(`admin:${b.id}`);
  const connection = op && await s.get(`connection:${op.connection}`);
  if (!op || op.user_id !== b.user_id || (b.connection && op.connection !== b.connection)) throw problem('not_found', 404);
  if (!connection || connection.revoked || connection.user_id !== b.user_id || !connection.scopes.includes(op.scope || 'system:write')) throw problem('connection_inactive', 403);
  const detail = await unseal(op.detail, s.env, op.audience);
  return { op, detail };
}
async function visible(s, op) {
  const state = op.state === 'awaiting_confirmation' && op.approve_until <= Date.now() ? 'expired' : op.state;
  return { ok: true, state, operation_id: op.id, expires_at: op.approve_until, ...(op.result ? { result: await unseal(op.result, s.env, op.audience) } : {}) };
}
export async function adminStore(s, path, b) {
  if (path === '/admin/prepare') {
    const index = `admin-index-v2:${b.connection}:${b.tool}:${b.request_id}`;
    const existing = await s.get(index);
    if (existing) {
      const { op } = await load(s, { id: existing.id, user_id: b.user_id, connection: b.connection });
      if (op.digest !== b.digest) throw problem('idempotency_conflict', 409);
      return visible(s, op);
    }
    const connection = await s.get(`connection:${b.connection}`);
    const scope = b.scope || 'system:write';
    if (!['system:write', 'learning:admin'].includes(scope) || !connection || connection.revoked || connection.user_id !== b.user_id || !connection.scopes.includes(scope)) throw problem('connection_inactive', 403);
    const id = random(), approve_until = Math.min(Date.now() + 600000, connection.expires);
    const op = { id, user_id: b.user_id, connection: b.connection, scope, audience: connection.audience, digest: b.digest, tool: b.tool, group: b.group, target: await hash(b.target), state: 'awaiting_confirmation', approve_until, detail: await seal({ args: b.args }, s.env, connection.audience) };
    await s.put(`admin:${id}`, op, 86400000);
    await s.put(index, { id }, 86400000);
    await s.audit('admin_prepared', b.user_id, { tool: b.tool, operation: id, digest: b.digest });
    return visible(s, op);
  }
  const { op, detail } = await load(s, b);
  if (path === '/admin/load') return { ...await visible(s, op), tool: op.tool, scope: op.scope || 'system:write', args: detail.args, digest: op.digest };
  if (path === '/admin/preview') {
    if (op.state !== 'awaiting_confirmation' || op.approve_until <= Date.now()) throw problem('operation_not_pending', 409);
    const nonce = random();
    await s.db.put(`admin:${op.id}`, { ...op, review: { nonce: await hash(nonce), browser: b.browser, snapshot: b.snapshot, digest: b.digest, expires: Date.now() + 120000 } });
    return { nonce, digest: b.digest };
  }
  if (path === '/admin/begin') {
    const review = op.review;
    if (op.state !== 'awaiting_confirmation' || op.approve_until <= Date.now() || !review || review.expires <= Date.now() || review.nonce !== await hash(b.nonce || '') || review.browser !== b.browser || review.digest !== b.digest || review.snapshot !== b.snapshot) throw problem('confirmation_invalid_or_stale', 409);
    if (!b.approved) {
      await s.db.put(`admin:${op.id}`, { ...op, state: 'rejected', review: null });
      await s.audit('admin_rejected', b.user_id, { operation: op.id, tool: op.tool });
      return visible(s, { ...op, state: 'rejected' });
    }
    const lock = `admin-lock:${op.group}:${op.target}`;
    if (await s.get(lock)) throw problem('admin_target_busy', 409);
    await s.put(lock, { id: op.id }, 86400000);
    await s.db.put(`admin:${op.id}`, { ...op, state: 'executing', review: null, lock });
    await s.audit('admin_confirmed', b.user_id, { tool: op.tool, operation: op.id, digest: op.digest, review_digest: b.digest });
    return { ok: true, state: 'executing' };
  }
  if (path === '/admin/finish') {
    if (op.state !== 'executing') throw problem('operation_not_executing', 409);
    const result = await seal(b.result, s.env, op.audience);
    await s.db.put(`admin:${op.id}`, { ...op, result, state: b.outcome });
    if(op.lock&&b.outcome!=='uncertain'&&(await s.get(op.lock))?.id===op.id)await s.db.delete(op.lock);
    await s.audit('admin_finished', b.user_id, { operation: op.id, tool: op.tool, outcome: b.outcome });
    return visible(s, { ...op, state: b.outcome, result });
  }
  throw problem('unknown_admin_operation', 404);
}
