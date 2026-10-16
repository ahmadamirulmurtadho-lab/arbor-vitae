import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleConnector } from '../worker/connector/index.js';
import { fixture, grant, jwt, ADMIN, USER_A, USER_B } from './AI_CONNECTOR_001_helpers.mjs';
import { store } from '../worker/connector/store.js';
import { registry } from '../worker/connector/registry.js';

const policy = { features: { fifi: 'paused', fafa: 'active', dokter_ami: 'active', clinic: 'active', music: 'active' }, clinic_citation_mode: 'generic' };
function setup() {
  const f = fixture(), writes = [];
  const browserTokens = new Map([ADMIN, USER_A, USER_B].map(user => [user, jwt(user)]));
  let revision = 1, outcome = 200;
  const handler = request => handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async r => {
    const path = new URL(r.url).pathname;
    if (path === '/api/maintainer-status') return Response.json({ ok: true, unlocked: r.headers.get('X-ACMS-Maintainer-Unlock') === 'fixture-unlock' });
    if (r.method === 'POST') { writes.push({ path, body: await r.json(), unlock: r.headers.get('X-ACMS-Maintainer-Unlock') }); return outcome === 200 ? Response.json({ ok: true, audit_logged: true, action: 'APPLY' }) : Response.json({ ok: false, error: { code: 'STORAGE_ERROR' } }, { status: outcome }); }
    if (path === '/api/maintainer-account-policy') return Response.json({ ok: true, policy: { revision }, effective_policy: { revision }, global_default: { revision }, policy_source: 'GLOBAL_DEFAULT' });
    if (path === '/api/maintainer-payment-submissions') return Response.json({ ok: true, submissions: [{ user_id: USER_B, submission_id: USER_A, status: 'PENDING_REVIEW', confirmed_payment_amount_idr: revision }], truncated: false });
    return Response.json({ ok: true, administrators: [{ user_id: USER_B, status: 'ACTIVE', referral_reward_percent: revision }], invites: [{ invite_id: USER_A, email: 'admin@example.test', status: 'PENDING', revision }] });
  } });
  const mcp = async (tokens, name, args = {}) => {
    const r = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + tokens.access_token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: name === 'tools/list' ? name : 'tools/call', params: name === 'tools/list' ? {} : { name, arguments: args } }) }));
    return { status: r.status, body: await r.json() };
  };
  const browser = async (route, body, user = ADMIN, options = {}) => {
    const r = await handler(new Request('https://arbor.test/oauth/admin/' + route, { method: 'POST', headers: { Origin: 'https://arbor.test', Authorization: 'Bearer ' + browserTokens.get(user), 'Content-Type': 'application/json', 'X-ACMS-Maintainer-Unlock': 'fixture-unlock', ...options }, body: JSON.stringify(body) }));
    return { status: r.status, body: await r.json() };
  };
  const prepare = async (user = ADMIN, request_id = 'admin_request_fixture_001') => {
    const g = await grant(handler, user, 'system:read system:write');
    const args = { target_user_id: USER_B, policy, request_id };
    const data = (await mcp(g.tokens, 'arbor_admin_set_account_policy', args)).body.result?.structuredContent.data;
    return { ...g, args, id: data?.operation_id, data };
  };
  const confirm = (id, preview, approved = true, extra = {}, user = ADMIN) => browser('confirm', { id, nonce: preview.nonce, digest: preview.digest, approved, confirmation_text: 'SETUJU', ...extra }, user);
  return { ...f, handler, mcp, browser, prepare, confirm, writes, bump: () => revision++, fail: () => outcome = 503 };
}

test('Admin tools follow delegated permissions; ordinary accounts cannot discover or queue them', async () => {
  const s = setup(), ordinary = await grant(s.handler, USER_A, 'system:read system:write');
  assert.ok(!(await s.mcp(ordinary.tokens, 'tools/list')).body.result.tools.some(x => x.name.startsWith('arbor_admin_')));
  const legacy = await grant(s.handler, ADMIN, 'system:read');
  assert.ok(!(await s.mcp(legacy.tokens, 'tools/list')).body.result.tools.some(x => x.name.startsWith('arbor_admin_')));
  assert.equal((await s.mcp(ordinary.tokens, 'arbor_admin_revoke_administrator', { user_id: USER_B, request_id: 'admin_request_fixture_001' })).body.error.code, -32602);
  s.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'ACTIVE' }));
  const names = (await s.mcp(ordinary.tokens, 'tools/list')).body.result.tools.map(x => x.name);
  assert.ok(names.includes('arbor_admin_set_account_policy')); assert.ok(names.includes('arbor_admin_subscription_action'));
  assert.ok(!names.includes('arbor_admin_revoke_administrator')); assert.ok(!names.includes('arbor_admin_invite_administrator'));
});

test('Prepare is idempotent, does not execute, and completed outcomes are polled without repeating writes', async () => {
  const s = setup(), g = await s.prepare();
  assert.equal(g.data.state, 'awaiting_confirmation'); assert.equal(s.writes.length, 0);
  assert.match(g.data.confirmation_url, /\/#ai-admin=/);
  const retry = await s.mcp(g.tokens, 'arbor_admin_set_account_policy', g.args);
  assert.equal(retry.body.result.structuredContent.data.operation_id, g.id);
  assert.equal((await s.mcp(g.tokens, 'arbor_admin_set_account_policy', { ...g.args, target_user_id: USER_A })).status, 409);
  const preview = await s.browser('preview', { id: g.id }); assert.equal(preview.status, 200);
  const confirmed = await s.confirm(g.id, preview.body); assert.equal(confirmed.body.state, 'complete');
  assert.equal(s.writes.length, 1); assert.equal(s.writes[0].body.mode, 'apply'); assert.equal(s.writes[0].unlock, 'fixture-unlock');
  assert.equal(s.writes[0].body.request_id, undefined);
  assert.equal((await s.mcp(g.tokens, 'arbor_admin_set_account_policy', g.args)).body.result.structuredContent.data.state, 'complete');
  assert.equal(s.writes.length, 1);
  assert.equal((await s.confirm(g.id, preview.body)).status, 409);
});

test('Browser confirmation rejects OAuth tokens, other accounts, missing unlock and cross-origin requests', async () => {
  const s = setup(), g = await s.prepare();
  assert.equal((await s.browser('preview', { id: g.id }, ADMIN, { Authorization: 'Bearer ' + g.tokens.access_token })).status, 401);
  assert.equal((await s.browser('preview', { id: g.id }, USER_A)).status, 404);
  assert.equal((await s.browser('preview', { id: g.id }, ADMIN, { 'X-ACMS-Maintainer-Unlock': '' })).status, 403);
  assert.equal((await s.browser('preview', { id: g.id }, ADMIN, { Origin: 'https://evil.test' })).status, 403);
  assert.equal(s.writes.length, 0);
});

test('Confirmation binds exact payload, current snapshot, nonce, session and explicit human phrase', async () => {
  const s = setup(), g = await s.prepare();
  const preview = (await s.browser('preview', { id: g.id })).body;
  for (const extra of [{ confirmation_text: 'yes' }, { nonce: 'forged' }, { digest: 'forged' }, { args: { target_user_id: ADMIN } }]) {
    assert.notEqual((await s.confirm(g.id, preview, true, extra)).status, 200);
  }
  const switched = await s.browser('confirm', { id: g.id, nonce: preview.nonce, digest: preview.digest, approved: true, confirmation_text: 'SETUJU' }, ADMIN, { Authorization: 'Bearer ' + jwt(ADMIN, 7200) });
  assert.equal(switched.status, 409);
  s.bump(); assert.equal((await s.confirm(g.id, preview)).status, 409);
  const renewed = (await s.browser('preview', { id: g.id })).body;
  assert.equal((await s.confirm(g.id, preview)).status, 409);
  assert.equal((await s.confirm(g.id, renewed)).body.state, 'complete');
  assert.equal(s.writes.length, 1);
});

test('Revoking delegated role or OAuth connection blocks an already prepared action', async () => {
  const s = setup();
  s.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'ACTIVE' }));
  const g = await s.prepare(USER_A);
  const preview = (await s.browser('preview', { id: g.id }, USER_A)).body;
  s.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'REVOKED' }));
  assert.equal((await s.confirm(g.id, preview, true, {}, USER_A)).status, 403);
  const f = await s.prepare();
  const fresh = (await s.browser('preview', { id: f.id })).body;
  await store(s.env, '/revoke', { token: f.tokens.access_token, client_id: f.client.client_id });
  assert.equal((await s.confirm(f.id, fresh)).status, 403);
  assert.equal(s.writes.length, 0);
});

test('Rejection and expiry cannot execute; uncertain outcomes remain locked and are not retried', async () => {
  const s = setup(), g = await s.prepare();
  const preview = (await s.browser('preview', { id: g.id })).body;
  assert.equal((await s.confirm(g.id, preview, false)).body.state, 'rejected');
  assert.equal((await s.confirm(g.id, preview)).status, 409);
  const h = await s.prepare(ADMIN, 'admin_request_fixture_002');
  const hPreview = (await s.browser('preview', { id: h.id })).body;
  const previewKey = 'admin:' + h.id;
  s.db.items.set(previewKey, { ...s.db.items.get(previewKey), review: { ...s.db.items.get(previewKey).review, expires: 0 } });
  assert.equal((await s.confirm(h.id, hPreview)).status, 409);
  const key = 'admin:' + h.id; s.db.items.set(key, { ...s.db.items.get(key), approve_until: 0 });
  assert.equal((await s.confirm(h.id, hPreview)).status, 409);
  const j = await s.prepare(ADMIN, 'admin_request_fixture_003');
  const jPreview = (await s.browser('preview', { id: j.id })).body;
  s.fail(); assert.equal((await s.confirm(j.id, jPreview)).body.state, 'uncertain');
  const k = await s.prepare(ADMIN, 'admin_request_fixture_004');
  const kPreview = (await s.browser('preview', { id: k.id })).body;
  assert.equal((await s.confirm(k.id, kPreview)).status, 409);
  assert.equal(s.writes.length, 1);
});

test('Payment approval requires actual amount and schemas reject hidden unlock, identity and path overrides', async () => {
  const tool = registry.get('arbor_admin_subscription_action');
  const input = { user_id: USER_B, submission_id: USER_A, action: 'APPROVE', request_id: 'admin_request_fixture_001' };
  assert.equal(tool.inputValidator(input), false);
  assert.equal(tool.inputValidator({ ...input, confirmed_payment_amount_idr: 50000 }), true);
  for (const extra of [{ unlock_token: 'secret' }, { actor_user_id: ADMIN }, { path: '/api/maintainer-provider-credentials' }, { confirmed_payment_amount_idr: -1 }]) assert.equal(tool.inputValidator({ ...input, confirmed_payment_amount_idr: 50000, ...extra }), false);
});

test('Admin payloads and completed results are encrypted; parallel confirmation dispatches once and is audited', async () => {
  const s = setup(), g = await s.prepare();
  const preview = (await s.browser('preview', { id: g.id })).body;
  const replies = await Promise.all(Array.from({ length: 8 }, () => s.confirm(g.id, preview)));
  assert.equal(replies.filter(x => x.body.state === 'complete').length, 1);
  assert.equal(s.writes.length, 1);
  const stored = JSON.stringify([...s.db.items]);
  assert.ok(!stored.includes('fixture-unlock')); assert.ok(!stored.includes('"features"')); assert.ok(!stored.includes('"audit_logged"'));
  assert.ok(stored.includes('admin_confirmed')); assert.ok(stored.includes('admin_finished'));
});
