import { hash, problem, random, seal, unseal } from './security.js';

export const OPERATION_LEASE_MS = 180000;
const phases = new Set(['QUEUED', 'VALIDATING', 'EXECUTING', 'COMPLETE', 'FAILED', 'UNCERTAIN']);
const terminal = new Set(['COMPLETE', 'FAILED', 'UNCERTAIN']);
const operationKey = b => `operation-v2:${b.connection}:${b.tool}:${b.id}`;
const audience = key => 'connector-operation:' + key;
function validate(b) {
  if (!b.connection || !b.user_id || !/^[a-z][a-z0-9_]{2,63}$/.test(b.tool || '') || !/^[A-Za-z0-9_-]{1,80}$/.test(b.id || '')) throw problem('invalid_operation_identity');
}
async function visible(s, key, op, includeResult = false) {
  return { state: op.phase === 'COMPLETE' || op.phase === 'FAILED' ? 'complete' : op.phase.toLowerCase(), phase: op.phase, operation_id: await hash(key), updated_at: op.updated_at,
    ...(op.lease_until && !terminal.has(op.phase) ? { retry_after_ms: Math.max(0, op.lease_until - Date.now()) } : {}),
    ...(includeResult && op.encrypted_result ? { result: await unseal(op.encrypted_result, s.env, audience(key)) } : {}),
    ...(op.reason ? { reason: op.reason } : {}) };
}
async function release(s, key, op) {
  const lock = op.lock && await s.db.get(op.lock);
  if (lock?.operation === key && lock.token === op.token && lock.fence === op.fence) await s.db.put(op.lock, { operation: null, token: null, fence: lock.fence, lease_until: 0, expires: Number.MAX_SAFE_INTEGER });
}
async function expire(s, key, op) {
  if (['VALIDATING', 'EXECUTING'].includes(op.phase) && op.lease_until <= Date.now()) {
    if(op.phase==='VALIDATING')await release(s,key,op);
    else {const held=await s.db.get(op.lock);if(held?.operation===key&&held.token===op.token&&held.fence===op.fence)await s.db.put(op.lock,{...held,lease_until:Number.MAX_SAFE_INTEGER,uncertain:true});}
    op = { ...op, phase: op.phase === 'VALIDATING' ? 'QUEUED' : 'UNCERTAIN', reason: op.phase === 'VALIDATING' ? 'validation_interrupted_requeued' : 'execution_lease_expired_reconcile_before_retry', updated_at: Date.now() };
    await s.db.put(key, op);
  }
  return op;
}
export async function operationStore(s, path, b) {
  validate(b);
  const key = operationKey(b);
  let op = await s.db.get(key);
  if (op && op.user_id !== b.user_id) throw problem('operation_not_found', 404);
  if (op) op = await expire(s, key, op);
  if (path === '/idempotency/status') {
    if (!op) {
      const legacy = await s.get(`operation:${b.connection}:${b.id}`);
      if (!legacy) throw problem('operation_not_found', 404);
      return {state:'uncertain',phase:'UNCERTAIN',legacy_state:legacy.state,legacy:true, reason: 'legacy_record_requires_payload_readback', operation_id: await hash(`operation:${b.connection}:${b.id}`) };
    }
    return visible(s, key, op, false);
  }
  if (path === '/idempotency/begin') {
    if (typeof b.digest !== 'string' || !b.digest || typeof b.resource !== 'string' || !b.resource || b.resource.length > 4096) throw problem('invalid_operation_request');
    if (op && op.digest !== b.digest) throw problem('idempotency_conflict_same_tool_request_id_different_payload', 409);
    if (op && op.phase !== 'QUEUED') return visible(s, key, op, true);
    if (!op) {
      const legacy = await s.get(`operation:${b.connection}:${b.id}`);
      if (legacy?.digest === b.digest && legacy.state === 'complete') {
        const result = legacy.encrypted_result ? await unseal(legacy.encrypted_result, s.env, 'operation:' + b.connection + ':' + b.id) : legacy.result;
        const uncertain = result?.structuredContent?.data?.state === 'uncertain' || result?.content?.some(item => /outcome may be uncertain|outcome_uncertain/i.test(item.text || ''));
        op = { user_id: b.user_id, tool: b.tool, digest: b.digest, phase: uncertain ? 'UNCERTAIN' : result?.isError ? 'FAILED' : 'COMPLETE', encrypted_result: await seal(result, s.env, audience(key)), updated_at: Date.now(), expires: Number.MAX_SAFE_INTEGER };
        await s.db.put(key, op);
        return visible(s, key, op, true);
      }
      if (legacy?.digest === b.digest && legacy.state === 'pending') {
        op = { user_id: b.user_id, tool: b.tool, digest: b.digest, phase: 'UNCERTAIN', reason: 'legacy_pending_requires_native_readback', updated_at: Date.now(), expires: Number.MAX_SAFE_INTEGER };
        await s.db.put(key, op);
        return visible(s, key, op);
      }
      op = { user_id: b.user_id, tool: b.tool, digest: b.digest, phase: 'QUEUED', created_at: Date.now(), updated_at: Date.now(), expires: Number.MAX_SAFE_INTEGER };
      await s.db.put(key, op);
    }
    const lockKey = 'mutation-v2:' + await hash(b.resource), held = await s.db.get(lockKey);
    if(held?.uncertain&&held.operation!==key)return {...await visible(s,key,op),reason:'resource_requires_native_readback',retry_after_ms:5000};
    if (held && held.lease_until > Date.now() && held.operation !== key) return { ...await visible(s, key, op), retry_after_ms: Math.min(5000, held.lease_until - Date.now()) };
    if (held?.operation && held.operation !== key) {
      const previous = await s.db.get(held.operation);
      if (previous) {const expired=await expire(s,held.operation,previous);if(expired.phase==='UNCERTAIN')return {...await visible(s,key,op),reason:'resource_requires_native_readback',retry_after_ms:5000};}
    }
    const fence = (Number(held?.fence) || 0) + 1, token = random(), lease_until = Date.now() + OPERATION_LEASE_MS;
    await s.db.put(lockKey, { operation: key, token, fence, lease_until, expires: Number.MAX_SAFE_INTEGER });
    op = { ...op, phase: 'VALIDATING', lock: lockKey, token, fence, lease_until, updated_at: Date.now() };
    await s.db.put(key, op);
    return { ...await visible(s, key, op), state: 'new', token, fence };
  }
  if (!op) throw problem('operation_not_found', 404);
  if (path === '/idempotency/reconcile') {
    if (op.digest !== b.digest || op.phase !== 'UNCERTAIN' || !['COMPLETE', 'FAILED'].includes(b.phase)) throw problem('operation_not_reconcilable', 409);
    const next = { ...op, phase: b.phase, reason: 'native_readback_reconciled', encrypted_result: await seal(b.result, s.env, audience(key)), updated_at: Date.now() };
    await s.db.put(key, next);
    await release(s, key, op);
    return visible(s, key, next, true);
  }
  const held = op.lock && await s.db.get(op.lock);
  if (terminal.has(op.phase) || op.token !== b.token || op.fence !== b.fence || held?.operation !== key || held?.token !== b.token || held?.fence !== b.fence || op.lease_until <= Date.now()) throw problem('operation_lease_lost_reconcile_before_retry', 409);
  if (path === '/idempotency/phase') {
    if (!['VALIDATING', 'EXECUTING'].includes(b.phase) || op.phase === 'EXECUTING' && b.phase !== 'EXECUTING') throw problem('invalid_operation_transition', 409);
    op = { ...op, phase: b.phase, lease_until: Date.now() + OPERATION_LEASE_MS, updated_at: Date.now() };
    await s.db.put(op.lock, { ...held, lease_until: op.lease_until });
    await s.db.put(key, op);
    return visible(s, key, op);
  }
  if (path === '/idempotency/finish') {
    if (!phases.has(b.phase) || !terminal.has(b.phase)) throw problem('invalid_operation_transition', 409);
    const next = { ...op, phase: b.phase, encrypted_result: await seal(b.result, s.env, audience(key)), updated_at: Date.now() };
    await s.db.put(key, next);
    if(b.phase!=='UNCERTAIN')await release(s,key,op);
    else await s.db.put(op.lock,{...held,lease_until:Number.MAX_SAFE_INTEGER,uncertain:true});
    return visible(s,key,next);
  }
  throw problem('unknown_operation', 404);
}

export async function mutationResource(tool, args, userId) {
  if(tool.group==='library-cover-run')return 'library:cover-command:'+userId+':'+tool.name+':'+args.request_id;
  if(tool.group==='library-cover'&&Array.isArray(args.book_ids))return 'library:cover-batch:'+await hash(canonicalCoverIds(args.book_ids));
  if(tool.name==='arbor_import_library_batch')return 'library:batch:'+await hash(JSON.stringify(args.files.map(file=>file.source).sort()));
  if (tool.group === 'thalamus') return 'catalog:thalamus';
  if (tool.group === 'library-book' || tool.group === 'library-cover' || args.book_id) return 'library:book:' + args.book_id;
  if (tool.group === 'library-create' || tool.name === 'arbor_add_book_from_drive') {
    const value = args.source || args.metadata?.source || args.upload_book_id;
    let source = value;
    try { const u = new URL(value); source = u.hostname === 'drive.google.com' ? 'google:' + (u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/)?.[1] || u.searchParams.get('id') || u.href) : u.href; } catch {}
    return 'library:source:' + await hash(String(source));
  }
  return 'account:' + userId + ':tool:' + tool.name + ':target:' + String(tool.target ? tool.target(args) : args.id || 'account');
}
function canonicalCoverIds(ids){return ids?JSON.stringify([...ids].sort()):'all';}
