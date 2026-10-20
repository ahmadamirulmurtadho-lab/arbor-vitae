import { bodyJson, hash, json, origin, problem, sameOrigin, bounded } from './security.js';
import { store } from './store.js';

export async function prepareDevice(tool, args, session, env) {
  const family=tool.family==='productivity'?'productivity':'finance';
  if (tool.mutation && tool.deviceAction !== 'pair' && !session.scopes.includes(family+':read')) throw problem('device_read_consent_required', 403);
  const data = await store(env, tool.deviceAction === 'pair' ? '/device/prepare-pair' : '/device/prepare-operation', { ...args, family, capability: tool.capability, connection: session.connection, user_id: session.user.id });
  const id = tool.deviceAction === 'pair' ? data.device_id : data.operation_id;
  const result = { ...data, handoff_url: origin(env) + '/#ai-' + (family==='productivity'?(tool.deviceAction==='pair'?'study-device':'study-operation'):(tool.deviceAction === 'pair' ? 'device' : 'finance')) + '=' + id };
  return { structuredContent: { data: result, untrusted_content: true }, content: [{ type: 'text', text: JSON.stringify(result) }] };
}
export async function deviceRequest(request, env, { authenticate, dispatch }) {
  sameOrigin(request, env, true);
  if (request.method !== 'POST') throw problem('method_not_allowed', 405);
  const action = new URL(request.url).pathname.replace('/oauth/device/', '');
  const fields = { 'pair-load': ['id'], 'pair-approve': ['id', 'read', 'write'], 'pair-revoke': ['id'], load: ['id', 'device_token'], review: ['id', 'device_token', 'snapshot'], begin: ['id', 'device_token', 'snapshot', 'nonce'], finish: ['id', 'device_token', 'receipt', 'state'], share: ['id', 'device_token', 'summary'],reconcile:['id','device_token','receipt','state','snapshot','confirmed'] }[action];
  if (!fields) throw problem('not_found', 404);
  const body = await bodyJson(request, action === 'share' ? 16384 : 4096);
  if (!body || Array.isArray(body) || Object.keys(body).length !== fields.length || fields.some(key => !Object.hasOwn(body, key)) || Object.keys(body).some(key => !fields.includes(key)) || !/^[A-Za-z0-9_-]{43}$/.test(body.id || '') || (body.snapshot && !/^[A-Za-z0-9_-]{43}$/.test(body.snapshot))) throw problem('invalid_device_request');
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const response = await dispatch(new Request(new URL('/api/access/status', origin(env)), { headers: { Authorization: request.headers.get('Authorization') } }));
  const access = JSON.parse(await bounded(response, 65536));
  if (!response.ok || access.access?.allowed !== true) throw problem('finance_access_required', 403);
  return json(await store(env, '/device/' + action, { ...body, user_id: auth.user.id, browser: await hash(request.headers.get('Authorization') || '') }));
}
