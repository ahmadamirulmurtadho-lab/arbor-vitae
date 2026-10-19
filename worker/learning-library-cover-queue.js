import { canonical, hash } from './connector/security.js';

export const coverRunPrefix = '__learning/library/cover-runs/';
const prefix=coverRunPrefix;
const failure = (code, status = 409) => Object.assign(new Error(code), { code, status });
const metadata = { contentType: 'application/json', cacheControl: 'private, no-store' };
const key = id => prefix + id + '.json';
const terminal = phase => ['COMPLETE', 'FAILED'].includes(phase);
export function publicCoverRun(run, { offset = 0, limit = 10 } = {}) {
  const counts = run.items.reduce((result, item) => { result[item.phase] = (result[item.phase] || 0) + 1; return result; }, {});
  return { run_id: run.id, phase: run.phase, paused:run.paused===true,total: run.items.length, counts, background: Boolean(run.connection), created_at: run.created_at, updated_at: run.updated_at, items: run.items.slice(offset, offset + limit), offset, next_offset: offset + limit < run.items.length ? offset + limit : null, browser_verified: false };
}
export async function readCoverRun(env, id, actorUserId) {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(id || '')) throw failure('COVER_RUN_NOT_FOUND', 404);
  const object = await env.ACMS_USER_ASSETS.get(key(id));
  if (!object) throw failure('COVER_RUN_NOT_FOUND', 404);
  const run = JSON.parse(await object.text());
  if (actorUserId && run.actor_user_id !== actorUserId) throw failure('COVER_RUN_NOT_FOUND', 404);
  return { object, run };
}
export async function enqueueCoverRun(env, { actorUserId, requestId, books, bookIds, connection = null, resource = null }) {
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(requestId || '')) throw failure('COVER_REQUEST_ID_INVALID', 400);
  if (bookIds && (!Array.isArray(bookIds) || bookIds.length < 1 || bookIds.length > 10 || new Set(bookIds).size !== bookIds.length || bookIds.some(id => !books.some(book => book.id === id)))) throw failure('COVER_BATCH_LIMIT', 400);
  const id = await hash(actorUserId + ':' + requestId), digest = await hash(canonical(bookIds ? [...bookIds].sort() : 'all'));
  const previous = await env.ACMS_USER_ASSETS.get(key(id));
  if (previous) {
    const run = JSON.parse(await previous.text());
    if (run.actor_user_id !== actorUserId || run.digest !== digest) throw failure('COVER_IDEMPOTENCY_CONFLICT');
    return publicCoverRun(run);
  }
  const selected = bookIds ? bookIds.map(id => books.find(book => book.id === id)) : books;
  const run = { id, digest, actor_user_id: actorUserId, connection, resource, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), phase: 'QUEUED', items: selected.map(book => ({ book_id: book.id, title: book.title, previous_cover_version: book.cover_version || 0, phase: 'QUEUED', attempts: 0 })) };
  if (!await env.ACMS_USER_ASSETS.put(key(id), JSON.stringify(run), { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: metadata })) return enqueueCoverRun(env, { actorUserId, requestId, books, bookIds, connection, resource });
  return publicCoverRun(run);
}
export async function pumpCoverRun(env, id, actorUserId, { process, reconcile, maxItems = 1, retryBookId = null } = {}) {
  let { object, run } = await readCoverRun(env, id, actorUserId);
  if(run.paused)return publicCoverRun(run);
  if (run.lease_until > Date.now()) return publicCoverRun(run);
  const token = crypto.randomUUID();
  run = { ...run, lease_token: token, lease_until: Date.now() + 120000 };
  if (!await env.ACMS_USER_ASSETS.put(key(id), JSON.stringify(run), { onlyIf: { etagMatches: object.etag }, httpMetadata: metadata })) return publicCoverRun((await readCoverRun(env, id, actorUserId)).run);
  const save = async () => {
    const current = await readCoverRun(env, id, actorUserId);
    if (current.run.lease_token !== token || run.lease_until <= Date.now()) throw failure('COVER_RUN_OWNER_CHANGED');
    run.paused=current.run.paused===true;
    run.updated_at = new Date().toISOString(); run.lease_until = Date.now() + 120000;
    if (!await env.ACMS_USER_ASSETS.put(key(id), JSON.stringify(run), { onlyIf: { etagMatches: current.object.etag }, httpMetadata: metadata })) {
      const retry=await readCoverRun(env,id,actorUserId);if(retry.run.lease_token!==token)throw failure('COVER_RUN_OWNER_CHANGED');run.paused=retry.run.paused===true;
      if(!await env.ACMS_USER_ASSETS.put(key(id),JSON.stringify(run),{onlyIf:{etagMatches:retry.object.etag},httpMetadata:metadata}))throw failure('COVER_RUN_OWNER_CHANGED');
    }
  };
  try {
    const started = Date.now(); let handled = 0;
    const cursor=Number.isSafeInteger(run.cursor)?run.cursor:0,ordered=[...run.items.slice(cursor),...run.items.slice(0,cursor)];
    const confirm=async(item,quarantine=true)=>{
      if(quarantine&&(item.reconciliation_attempts||0)>=3){item.phase='UNCERTAIN';item.manual_review=true;item.code='COVER_MANUAL_RECONCILIATION_REQUIRED';item.next_retry_at=Number.MAX_SAFE_INTEGER;await save();return null;}
      if(quarantine){item.reconciliation_attempts=(item.reconciliation_attempts||0)+1;await save();}
      try{return await reconcile(item.book_id);}catch(error){
        if(error.code==='COVER_RUN_OWNER_CHANGED')throw error;
        item.phase=Number(error.status)>=400&&Number(error.status)<500&&Number(error.status)!==409?'FAILED':'UNCERTAIN';item.code=typeof error.code==='string'?error.code:'COVER_RECONCILIATION_REQUIRED';item.dead_letter=item.phase==='FAILED';item.next_retry_at=Date.now()+60000;await save();return null;
      }
    };
    for (const item of ordered) {
      if(run.paused)break;
      if (handled >= Math.min(10, maxItems) || Date.now() - started > 20000) break;
      if (retryBookId && item.book_id !== retryBookId) continue;
      if (retryBookId && ['FAILED','RETRYABLE'].includes(item.phase)) { item.phase = 'QUEUED'; item.attempts = 0; item.dead_letter = false;item.next_retry_at=0; }
      if (terminal(item.phase)) continue;
      if(item.next_retry_at>Date.now())continue;
      run.cursor=(run.items.indexOf(item)+1)%Math.max(1,run.items.length);
      if (item.needs_browser) {
        handled++;
        const confirmed=await confirm(item,false);if(!confirmed)continue;
        if(confirmed?.status==='COVER_READY'){item.phase='COMPLETE';item.result=confirmed;item.needs_browser=false;await save();}
        else item.next_retry_at=Date.now()+60000;
        continue;
      }
      if (['VALIDATING', 'SEARCHING', 'RENDERING', 'UPLOADING', 'VERIFYING', 'UNCERTAIN'].includes(item.phase)) {
        handled++;
        const confirmed = await confirm(item);if(!confirmed)continue;
        if (confirmed?.status === 'COVER_READY') { Object.assign(item, { phase: 'COMPLETE', result: confirmed }); await save(); continue; }
        if (!confirmed?.operation_phase || confirmed?.operation_phase === 'FAILED' || confirmed?.operation_phase === 'RETRYABLE') item.phase = 'RETRYABLE';
        else { item.phase = 'UNCERTAIN'; item.code = 'COVER_RECONCILIATION_REQUIRED';item.next_retry_at=Date.now()+60000; await save(); continue; }
        await save();continue;
      }
      if (item.next_retry_at > Date.now() || item.needs_browser) continue;
      if(item.attempts>=3){item.phase='FAILED';item.dead_letter=true;await save();continue;}
      handled++; item.attempts++; item.phase = 'VALIDATING'; await save();
      const heartbeat = async phase => { item.phase = phase; await save(); };
      try {
        const result = await process(item.book_id, heartbeat);
        item.result = result; item.code = result.code;
        if (result.status === 'COVER_READY' || result.kept) item.phase = 'COMPLETE';
        else if (result.phase === 'UNCERTAIN' || result.status === 'COVER_RENDER_PENDING') item.phase = 'UNCERTAIN';
        else if (result.code === 'COVER_PDF_RENDER_SIZE_LIMIT' || result.needs_browser) { item.phase = 'RETRYABLE'; item.needs_browser = true; }
        else if (item.attempts < 3 && /TIMEOUT|UNAVAILABLE|BUSY|OWNER_CHANGED/.test(result.code || '')) { item.phase = 'RETRYABLE'; item.next_retry_at = Date.now() + 30000 * 2 ** item.attempts; }
        else { item.phase = 'FAILED'; item.dead_letter = true; }
      } catch (error) {
        item.phase = Number(error.status)>=400&&Number(error.status)<500&&Number(error.status)!==409?'FAILED':'UNCERTAIN';item.dead_letter=item.phase==='FAILED'; item.code = typeof error.code==='string'?error.code:'COVER_RECONCILIATION_REQUIRED';
      }
      await save();
    }
    run.phase = run.items.every(item => terminal(item.phase)) ? run.items.some(item => item.phase === 'FAILED') ? 'FAILED' : 'COMPLETE' : run.items.some(item => item.phase === 'UNCERTAIN') ? 'UNCERTAIN' : 'QUEUED';
    await save();
  } finally {
    const current = await readCoverRun(env, id, actorUserId);
    if (current.run.lease_token === token) await env.ACMS_USER_ASSETS.put(key(id), JSON.stringify({ ...run,paused:current.run.paused===true, lease_until: 0 }), { onlyIf: { etagMatches: current.object.etag }, httpMetadata: metadata });
  }
  return publicCoverRun(run);
}
export async function pauseCoverRun(env,id,actorUserId,paused){
  if(typeof paused!=='boolean')throw failure('COVER_PAUSE_INVALID',400);
  for(let attempt=0;attempt<3;attempt++){
    const {object,run}=await readCoverRun(env,id,actorUserId),next={...run,paused,updated_at:new Date().toISOString()};
    if(await env.ACMS_USER_ASSETS.put(key(id),JSON.stringify(next),{onlyIf:{etagMatches:object.etag},httpMetadata:metadata}))return publicCoverRun(next);
  }
  throw failure('COVER_RUN_OWNER_CHANGED');
}
const commandKey=async(actor,tool,requestId)=>'__learning/library/cover-run-commands/'+await hash(actor+':'+tool+':'+requestId)+'.json';
export async function writeCoverRunReceipt(env,context,result){
  if(!context?.operation)return result;
  const record={digest:context.operation.digest,result,completed_at:new Date().toISOString()};
  const receiptKey=await commandKey(context.user.id,context.tool,context.request_id);
  if(!await env.ACMS_USER_ASSETS.put(receiptKey,JSON.stringify(record),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:metadata})){
    const prior=await readCoverRunReceipt(env,context.user.id,context.tool,context.request_id);if(prior?.digest!==record.digest)throw failure('COVER_IDEMPOTENCY_CONFLICT');return prior.result;
  }
  return result;
}
export async function readCoverRunReceipt(env,actor,tool,requestId){
  if(!/^arbor_[a-z_]{3,70}$/.test(tool||'')||!/^[A-Za-z0-9_-]{16,80}$/.test(requestId||''))throw failure('COVER_REQUEST_ID_INVALID',400);
  const object=await env.ACMS_USER_ASSETS.get(await commandKey(actor,tool,requestId));return object?JSON.parse(await object.text()):null;
}
