import { canonical, hash, problem, random, seal, unseal } from './security.js';
import { financeDeviceCapabilities } from '../../public/assets/ai-connector-finance-contract.js';
import {productivityCapabilities} from '../../public/assets/ai-connector-productivity-contract.js';

async function connection(s, id, user,family='finance') {
  const c = await s.get('connection:' + id);
  if (!['finance','productivity'].includes(family)||!c || c.revoked || c.user_id !== user || !c.scopes.includes(family+':read')) throw problem('connection_inactive', 403);
  return c;
}
async function pair(s, id, b, requireToken = false) {
  const p = await s.get('device:' + id);
  if (!p || p.user_id !== b.user_id || (b.connection && p.connection !== b.connection)) throw problem('device_not_found', 404);
  const c = await connection(s, p.connection, b.user_id,p.family||'finance');
  if (p.revoked) throw problem('device_revoked', 403);
  if (requireToken && (!p.token || p.token !== await hash(b.device_token || ''))) throw problem('device_not_paired', 403);
  return { p, c };
}
async function visible(s, op) {
  const state = op.started && op.state === 'pending' && Date.now() - op.started > 120000 ? 'uncertain' : !op.started && op.until <= Date.now() ? 'expired' : op.state;
  const shared = await s.get('device-share:' + op.id);
  return { ok: true, state, operation_id: op.id, device_id: op.device, result_delivery: shared ? 'user_shared_summary' : 'device_only', ...(shared ? { summary: (await unseal(shared.encrypted, s.env, shared.audience)).summary } : {}) };
}
export async function deviceStore(s, path, b) {
  if (path === '/device/prepare-pair') {
    const family=b.family||'finance',c = await connection(s, b.connection, b.user_id,family);
    if (b.allow_write && !c.scopes.includes(family+':write')) throw problem('device_write_consent_required', 403);
    const key = 'device-index:' + c.id + ':' + (family==='productivity'?'productivity:':'')+b.request_id, prior = await s.get(key);
    if (prior) {
      const { p } = await pair(s, prior.id, b);
      if (p.requested_write !== b.allow_write) throw problem('idempotency_conflict', 409);
      return { ok: true, state: p.token ? 'paired' : 'prepared', device_id: p.id, result_delivery: 'device_only' };
    }
    const list = await s.db.list({ prefix: 'device-owner:' + await hash(b.user_id) + ':', limit: 21 });
    if (list.size >= 20) throw problem('device_limit', 429);
    const id = random(), ttl = Math.min(c.expires - Date.now(), 8 * 3600000);
    await s.put('device:' + id, { id, family,connection: c.id, user_id: b.user_id, requested_write: b.allow_write, revoked: false, until: Date.now() + 600000 }, ttl);
    await s.put(key, { id }, ttl);
    await s.put('device-owner:' + await hash(b.user_id) + ':' + id, { id }, ttl);
    await s.audit('device_pair_prepared', b.user_id);
    return { ok: true, state: 'prepared', device_id: id, result_delivery: 'device_only' };
  }
  if (['/device/pair-load', '/device/pair-approve', '/device/pair-revoke'].includes(path)) {
    const { p, c } = await pair(s, b.id, b);
    if (path === '/device/pair-load') return { ok: true, state: p.token ? 'paired' : p.until <= Date.now() ? 'expired' : 'prepared', user_id: p.user_id, device_id: p.id, requested_write: p.requested_write, connection_id: c.id, scopes: c.scopes };
    if (path === '/device/pair-revoke') {
      await s.db.put('device:' + p.id, { ...p, revoked: true });
      await s.audit('device_revoked', b.user_id);
      return { ok: true, state: 'revoked' };
    }
    if (p.token || p.until <= Date.now() || b.read !== true || typeof b.write !== 'boolean' || (b.write && (!p.requested_write || !c.scopes.includes((p.family||'finance')+':write')))) throw problem('pairing_consent_invalid', 409);
    const token = random();
    await s.db.put('device:' + p.id, { ...p, token: await hash(token), read: true, write: b.write });
    await s.audit('device_paired', b.user_id, { write: b.write });
    return { ok: true, state: 'paired', device_id: p.id, device_token: token, user_id: p.user_id };
  }
  if (path === '/device/prepare-operation') {
    const { p, c } = await pair(s, b.device_id, b);
    const family=p.family||'finance',capability = (family==='productivity'?productivityCapabilities:financeDeviceCapabilities).find(x => x.id === b.capability);
    if (family!==(b.family||'finance')||!capability || !p.token || !p.read || (capability.write && (!p.write || !c.scopes.includes(family+':write')))) throw problem('device_permission_denied', 403);
    const key = 'device-request:' + await hash(b.user_id) + ':' + (family==='productivity'?family+':'+c.id+':':'')+b.request_id;
    const prior = await s.get(key), digest = await hash(canonical([b.device_id, b.capability, b.input]));
    if (prior) {
      const op = await s.get('device-operation:' + prior.id);
      if (!op || op.connection !== c.id || op.digest !== digest) throw problem('idempotency_conflict', 409);
      return visible(s, op);
    }
    const queueKey = 'device-queue:' + await hash(b.user_id);
    const queue = (await s.get(queueKey))?.items?.filter(item => item.until > Date.now()) || [];
    if (queue.length >= 20) throw problem('device_queue_full', 429);
    const id = random(), until = Math.min(Date.now() + 600000, c.expires);
    const op = { id,family, device: p.id, connection: c.id, user_id: b.user_id, capability: capability.id, write: capability.write, digest, state: 'pending', until, detail: await seal(b.input, s.env, c.audience) };
    await s.put('device-operation:' + id, op, 86400000);
    await s.put(key, { id }, 86400000);
    await s.put(queueKey, { items: [...queue, { id, until }] }, 86400000);
    await s.audit('device_operation_prepared', b.user_id, { capability: capability.id, operation: id });
    return visible(s, op);
  }
  const op = await s.get('device-operation:' + b.id);
  if (!op || op.user_id !== b.user_id) throw problem('operation_not_found', 404);
  const { c } = await pair(s, op.device, b, true);
  if (op.write && !c.scopes.includes((op.family||'finance')+':write')) throw problem('device_write_consent_required', 403);
  if (path === '/device/load') return { ...await visible(s, op), user_id: b.user_id, capability: op.capability, input: await unseal(op.detail, s.env, c.audience) };
  if (path === '/device/share') {
    if ((op.capability !== 'query'&&op.family!=='productivity') || op.write || op.state !== 'complete' || typeof b.summary !== 'string' || !b.summary.trim() || b.summary.length > 2000) throw problem('summary_share_invalid', 400);
    const prior = await s.get('device-share:' + op.id);
    if (prior && (await unseal(prior.encrypted, s.env, c.audience)).summary !== b.summary) throw problem('summary_share_conflict', 409);
    if (!prior) await s.put('device-share:' + op.id, { audience: c.audience, encrypted: await seal({ summary: b.summary }, s.env, c.audience) }, Math.min(120000, c.expires - Date.now()));
    await s.audit('device_summary_shared', b.user_id, { operation: op.id });
    return visible(s, op);
  }
  if (path === '/device/review') {
    if (op.started || op.state !== 'pending' || op.until <= Date.now()) throw problem('operation_not_pending', 409);
    const nonce = random();
    await s.db.put('device-operation:' + op.id, { ...op, review: { nonce: await hash(nonce), snapshot: b.snapshot, browser: b.browser, until: Date.now() + 120000 } });
    return { ok: true, nonce };
  }
  if (path === '/device/begin') {
    const r = op.review;
    if (op.started || op.state !== 'pending' || op.until <= Date.now() || !r || r.until <= Date.now() || r.nonce !== await hash(b.nonce || '') || r.snapshot !== b.snapshot || r.browser !== b.browser) throw problem('review_stale_or_replayed', 409);
    const lock = 'device-write-lock:' + (op.family==='productivity'?'productivity:':'')+await hash(b.user_id);
    if (op.write && await s.get(lock)) throw problem('finance_operation_in_progress', 409);
    const receipt = random();
    if (op.write) await s.put(lock, { id: op.id }, 86400000);
    await s.db.put('device-operation:' + op.id, { ...op, started: Date.now(), receipt: await hash(receipt), review: null });
    await s.audit('device_operation_started', b.user_id, { operation: op.id });
    return { ok: true, state: 'pending', receipt };
  }
  if (path === '/device/finish') {
    if (!op.started || op.receipt !== await hash(b.receipt || '') || !['complete', 'handoff', 'uncertain'].includes(b.state)) throw problem('invalid_device_receipt', 409);
    if (op.state !== 'pending') {
      if (op.state !== b.state) throw problem('receipt_conflict', 409);
      return visible(s, op);
    }
    if(op.family==='productivity'&&op.write&&b.state==='complete'){
      const held=await s.get('device-write-lock:productivity:'+await hash(b.user_id));
      if(held?.id!==op.id)throw problem('operation_owner_changed',409);
    }
    await s.db.put('device-operation:' + op.id, { ...op, state: b.state });
    if (op.write && b.state === 'complete') await s.db.delete('device-write-lock:' + (op.family==='productivity'?'productivity:':'')+await hash(b.user_id));
    await s.audit('device_operation_finished', b.user_id, { operation: op.id, outcome: b.state });
    return visible(s, { ...op, state: b.state });
  }
  if(path==='/device/reconcile'){
    if(op.family!=='productivity'||!op.started||op.receipt!==await hash(b.receipt||'')||b.confirmed!==true||!/^[A-Za-z0-9_-]{43}$/.test(b.snapshot||'')||!['complete','failed'].includes(b.state))throw problem('native_reconciliation_required',409);
    if(!['uncertain','pending'].includes(op.state)){if(op.state===b.state)return visible(s,op);throw problem('receipt_conflict',409);}
    if(op.state==='pending'&&Date.now()-op.started<=120000)throw problem('operation_still_running',409);
    const key='device-write-lock:productivity:'+await hash(b.user_id),held=op.write?await s.get(key):null;
    if(op.write&&held?.id!==op.id)throw problem('operation_owner_changed',409);
    const next={...op,state:b.state,reconciliation:{source:'explicit_native_user_readback',snapshot:b.snapshot,at:Date.now()}};
    await s.db.put('device-operation:'+op.id,next);
    if(op.write)await s.db.delete(key);
    await s.audit('productivity_operation_reconciled',b.user_id,{operation:op.id,outcome:b.state,evidence:b.snapshot});return visible(s,next);
  }
  throw problem('unknown_device_operation', 404);
}
