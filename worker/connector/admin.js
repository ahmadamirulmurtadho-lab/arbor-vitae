import { resolveAdministratorActor } from '../administrator.js';
import { permits, registry } from './registry.js';
import { bodyJson, bounded, canonical, hash, json, origin, problem, sameOrigin } from './security.js';
import { store } from './store.js';
import { learningReview } from './learning-definitions.js';
import { bindDelegatedRequest } from './delegation.js';
import { beginMutation, executeMutation, finishMutation, reconcileKnownMutation, mutationFailurePhase } from './mutation.js';

export async function prepareAdmin(tool, args, session, env) {
  const operation = await store(env, '/admin/prepare', { connection: session.connection, user_id: session.user.id, tool: tool.name, scope: tool.scope, group: tool.group, target: args.source || tool.target(args), request_id: args.request_id, digest: await hash(canonical([tool.name, args])), args });
  const data = { ...operation, ...(operation.state === 'awaiting_confirmation' ? { confirmation_url: origin(env) + '/#ai-admin=' + operation.operation_id } : {}) };
  return { structuredContent: { data, untrusted_content: true }, content: [{ type: 'text', text: JSON.stringify(data) }] };
}
function forwarded(request, env, path, method = 'GET', body) {
  const headers = { Authorization: request.headers.get('Authorization') || '', Origin: origin(env), 'Content-Type': 'application/json', 'X-ACMS-Maintainer-Unlock': request.headers.get('X-ACMS-Maintainer-Unlock') || '' };
  return new Request(new URL(path, origin(env)), { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
}
async function native(request, env, dispatch, path, method, body) {
  const response = await dispatch(forwarded(request, env, path, method, body));
  const data = JSON.parse(await bounded(response, path === '/api/learning/thalamus/catalog' ? 4 * 1024 * 1024 : 1024 * 1024));
  if (!response.ok || !data?.ok) throw problem(typeof data.error?.code === 'string' ? data.error.code : 'native_admin_error', response.status >= 400 ? response.status : 502);
  return data;
}
function mutationResult(tool,args,data){
  if(tool.catalogResult)return {ok:data.ok,catalog:data.catalog,catalog_revision:String(data.catalog?.revision||'')};
  if(tool.group==='thalamus'){
    const resource=data.catalog?.resources?.find(item=>args.resource?item.id===args.resource.id:item.url===new URL(args.url).href);
    data={ok:data.ok,resource,catalog_revision:String(data.catalog?.revision||'')};
  }
  return Object.fromEntries(Object.keys(tool.outputSchema.properties).filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]));
}
async function snapshot(tool, args, request, env, dispatch) {
  if(tool.group==='lesson-material'){
    const data=await native(request,env,dispatch,`/api/learning/lessons/${args.block_id}/${args.subject_id}/catalog`);
    if(data.revision!==args.expected_revision)throw problem('LESSON_REVISION_CONFLICT',409);
    const item=data.materials?.find(m=>m.id===args.material_id);if(!item)throw problem('LESSON_NOT_FOUND',404);return item;
  }
  if(tool.group==='library-label'){
    const data=await native(request,env,dispatch,'/api/maintainer-library-labels');
    if(args.label_id){const label=data.labels?.find(l=>l.id===args.label_id);if(!label)throw problem('LABEL_NOT_FOUND',404);if(label.updated_at!==args.expected_updated_at)throw problem('LABEL_CONFLICT',409);return label;}
    return data;
  }
  if(tool.group==='learning-class'){
    const data=await native(request,env,dispatch,'/api/maintainer-learning?scope=catalog');
    if(String(data.catalog?.updated_at||'')!==String(args.expected_updated_at||''))throw problem('LEARNING_CATALOG_CONFLICT',409);
    return data.catalog;
  }
  if(tool.group==='shared-music'){
    const current=await native(request,env,dispatch,'/api/maintainer-shared-music');
    if(args.music_id&&!current.items?.some(item=>item.music_id===args.music_id))throw problem('music_not_found',404);
    return current;
  }
  if(tool.group==='library-cover-run'){
    if(args.run_id)return (await native(request,env,dispatch,'/api/learning/library/cover-management?action=report&run_id='+encodeURIComponent(args.run_id))).result;
    const data=await native(request,env,dispatch,'/api/learning/library/books'),ids=args.book_ids;
    if(ids?.some(id=>!data.books?.some(book=>book.id===id)))throw problem('library_book_not_visible',404);
    return {books:ids?data.books.filter(book=>ids.includes(book.id)):[],total:data.books?.length||0};
  }
  if(tool.group==='library-cover-revert'){
    const data=await native(request,env,dispatch,'/api/learning/library/books'),book=data.books?.find(book=>book.id===args.book_id);
    if(!book)throw problem('library_book_not_visible',404);
    if(book.updated_at!==args.expected_updated_at||book.cover_version!==args.expected_cover_version)throw problem('native_revision_changed',409);
    return book;
  }
  if(tool.group==='library-cover'){const data=await native(request,env,dispatch,'/api/learning/library/books');const ids=args.book_ids||[args.book_id];if(ids.some(id=>!data.books?.some(book=>book.id===id)))throw problem('library_book_not_visible',404);return {books:data.books.filter(book=>ids.includes(book.id))};}
  if (['library-create', 'library-book', 'thalamus'].includes(tool.group)) {
    const path = tool.group === 'thalamus' ? '/api/learning/thalamus/catalog' : '/api/learning/library/books';
    const current = learningReview(tool, args, await native(request, env, dispatch, path));
    if (!current) throw problem('library_book_not_visible', 404);
    if ((tool.group === 'library-book' && current.updated_at !== args.expected_updated_at) || (tool.group === 'thalamus' && !tool.autoRevision && String(current.revision || '') !== args.expected_revision)) throw problem('native_revision_changed', 409);
    return current;
  }
  if (tool.group === 'account-policy') {
    const data = await native(request, env, dispatch, '/api/maintainer-account-policy?target_user_id=' + encodeURIComponent(args.target_user_id));
    return { policy: data.policy, effective_policy: data.effective_policy, global_default: data.global_default, policy_source: data.policy_source };
  }
  if (tool.group === 'subscription') {
    const data = await native(request, env, dispatch, '/api/maintainer-payment-submissions');
    const item = data.submissions?.find(row => row.user_id === args.user_id && row.submission_id === args.submission_id);
    if (!item) throw problem('payment_not_in_review_page', 404);
    const keys = ['user_id', 'submission_id', 'display_name', 'email', 'status', 'proof_available', 'access_status', 'access_valid_from', 'access_valid_until', 'access_lifetime', 'confirmed_payment_amount_idr', 'payment_amount_rupiah_snapshot', 'referral_reward_granted'];
    return { submission: Object.fromEntries(keys.filter(key => Object.hasOwn(item, key)).map(key => [key, item[key]])), subscription_policy: data.policy || null, referral_policy: data.referral_policy || null, referral: item.referral || null, referral_reward_rate_percent: item.referral_reward_rate_percent ?? null };
  }
  const data = await native(request, env, dispatch, '/api/maintainer-administrators');
  if (tool.group === 'administrator') {
    const item = data.administrators?.find(row => row.user_id === args.user_id);
    if (!item) throw problem('administrator_not_found', 404);
    return item;
  }
  const invitations = data.invites || [];
  if (args.invite_id) {
    const item = invitations.find(row => row.invite_id === args.invite_id);
    if (!item) throw problem('invite_not_found', 404);
    return item;
  }
  return { email: args.email, current_invites: invitations.filter(row => row.email === args.email.trim().toLowerCase()) };
}
export async function executeDelegatedAdmin(tool, args, session, env, dispatch) {
  if (!session.delegation?.admin && !(tool.scope === 'learning:admin' && session.scopes.includes('learning:admin'))) throw problem('admin_delegation_required', 403);
  const ticket = await beginMutation(env, tool, args, session);
  if(ticket.replay){try{return await reconcileKnownMutation(env,tool,args,ticket,dispatch,new Request(origin(env)+'/mcp',{headers:{Authorization:'Bearer '+session.token,Origin:origin(env)}}))||ticket.replay;}catch{return ticket.replay;}}
  const execute = request => dispatch(bindDelegatedRequest(request, { ...session, request_id: args.request_id, operation: ticket }, tool));
  const request = new Request(origin(env) + '/mcp', { headers: { Authorization: 'Bearer ' + session.token, Origin: origin(env) } });
  let state = 'failed', result, dispatched = false;
  try {
    const current = await snapshot(tool, args, request, env, execute);
    if (tool.group === 'subscription' && args.action === 'APPROVE' && !current.submission.proof_available) throw problem('payment_proof_missing', 409);
    const mutation = forwarded(request, env, tool.route ? tool.route(args) : tool.path, tool.nativeMethod || 'POST', tool.payload(args, current));
    await executeMutation(env, ticket);
    dispatched = true;
    const response = await execute(mutation);
    const data = JSON.parse(await bounded(response, ['thalamus','learning-class'].includes(tool.group) ? 4 * 1024 * 1024 : 32768));
    if (!response.ok) { state=mutationFailurePhase(data.error?.code,response.status).toLowerCase(); result = { code: data.error?.code || 'native_admin_error', status: response.status }; }
    else { const selected = mutationResult(tool,args,data); if (!tool.outputValidator(selected)) throw problem('invalid_native_admin_output', 502); state = 'complete'; result = selected; }
  } catch (error) { state = !dispatched || error.status && error.status < 500 ? 'failed' : 'uncertain'; result = { code: error.status ? error.message : dispatched ? 'outcome_uncertain_do_not_retry' : 'invalid_request_or_source_unavailable' }; }
  const data = { ok: true, state, operation_id: ticket.operation.operation_id, result };
  const envelope = { structuredContent: { data, untrusted_content: true }, content: [{ type: 'text', text: JSON.stringify(data) }], ...(state !== 'complete' ? { isError: true } : {}) };
  await finishMutation(env, ticket, state.toUpperCase(), envelope);
  await store(env, '/audit', { action: 'delegated_admin', user_id: session.user.id, connection: session.connection, request_id: args.request_id, tool: tool.name, target: tool.target(args), outcome: state });
  return envelope;
}
export async function adminRequest(request, env, { authenticate, dispatch }) {
  sameOrigin(request, env, true);
  if (request.method !== 'POST') throw problem('method_not_allowed', 405);
  const b = await bodyJson(request, 4096);
  if (!b || !/^[A-Za-z0-9_-]{43}$/.test(b.id || '') || Object.keys(b).some(key => !['id', 'nonce', 'digest', 'approved', 'confirmation_text'].includes(key))) throw problem('invalid_request');
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const operation = await store(env, '/admin/load', { id: b.id, user_id: auth.user.id });
  const tool = registry.get(operation.tool);
  const actor = await resolveAdministratorActor(env, auth.user);
  if (!tool?.confirmation || !permits(tool, { scopes: [operation.scope] }, actor)) throw problem('admin_permission_denied', 403);
  const path = new URL(request.url).pathname;
  if (path === '/oauth/admin/status') return json({ ok: true, state: operation.state, operation_id: operation.operation_id, result: operation.result });
  if (!['/oauth/admin/preview', '/oauth/admin/confirm'].includes(path)) throw problem('not_found', 404);
  const status = await native(request, env, dispatch, '/api/maintainer-status');
  if (!status.unlocked) throw problem('MAINTAINER_UNLOCK_REQUIRED', 403);
  const current = await snapshot(tool, operation.args, request, env, dispatch);
  const snapshotHash = await hash(canonical(current)), browser = await hash(request.headers.get('Authorization') || '');
  if (path === '/oauth/admin/preview') {
    const review = await store(env, '/admin/preview', { id: b.id, user_id: auth.user.id, browser, snapshot: snapshotHash, digest: await hash(canonical([operation.digest, current])) });
    return json({ ok: true, operation_id: b.id, administrator: { user_id: auth.user.id, role: actor.role }, tool: tool.name, description: tool.description, args: operation.args, current, ...review });
  }
  if (typeof b.approved !== 'boolean' || (b.approved && b.confirmation_text !== 'SETUJU')) throw problem('explicit_confirmation_required', 400);
  const begin = await store(env, '/admin/begin', { id: b.id, user_id: auth.user.id, browser, snapshot: snapshotHash, digest: b.digest, nonce: b.nonce, approved: b.approved });
  if (!b.approved) return json(begin);
  let result, outcome = 'uncertain';
  try {
    const response = await dispatch(forwarded(request, env, tool.route ? tool.route(operation.args) : tool.path, tool.nativeMethod || 'POST', tool.payload(operation.args, current)));
    const raw = JSON.parse(await bounded(response, ['thalamus','learning-class'].includes(tool.group) ? 4 * 1024 * 1024 : 32768));
    if (response.ok) {
      const selected = mutationResult(tool,operation.args,raw);
      if (!tool.outputValidator(selected)) throw problem('invalid_native_admin_output', 502);
      result = selected; outcome = 'complete';
    } else {
      result = { ok: false, status: response.status, code: raw.error?.code || 'native_admin_error' };
      outcome = [401, 403].includes(response.status) ? 'failed' : 'uncertain';
    }
  } catch { result = { ok: false, code: 'outcome_uncertain_do_not_retry' }; }
  return json(await store(env, '/admin/finish', { id: b.id, user_id: auth.user.id, result, outcome }));
}
