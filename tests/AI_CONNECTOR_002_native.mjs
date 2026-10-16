import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/index.js';
import { fixture, grant, jwt, ADMIN, USER_A, USER_B } from './AI_CONNECTOR_001_helpers.mjs';

function adminJwt() {
  return 'fixture.' + Buffer.from(JSON.stringify({ sub: ADMIN, exp: Math.floor(Date.now() / 1000) + 3600, session_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] })).toString('base64url') + '.fixture';
}

test('Native admin handlers preserve unlock, account ceilings, payment transitions, invitation acceptance and founder authority', async () => {
  const f = fixture();
  f.env.ACMS_SUPABASE_URL = 'https://auth-fixture.supabase.co'; f.env.ACMS_SUPABASE_PUBLISHABLE_KEY = 'fixture-public-key';
  f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'ACTIVE', email: 'delegated@example.test', referral_reward_bps: 500 }));
  const submissionId = '40000000-0000-4000-8000-000000000004';
  const submissionKey = `__payment/submission/${USER_B}/${submissionId}.json`;
  f.records.set(submissionKey, JSON.stringify({ user_id: USER_B, submission_id: submissionId, status: 'PENDING_REVIEW', email: 'customer@example.test', submitted_at: new Date().toISOString(), auto_activate_at: null }));
  f.records.set(`__access/subscription/${USER_B}.json`, JSON.stringify({ user_id: USER_B, status: 'PENDING_REVIEW', last_submission_id: submissionId }));
  f.records.set('__system_maintainer/defaults/account-policy.json', JSON.stringify({ features: { fifi: 'active', fafa: 'active', dokter_ami: 'active', clinic: 'maintenance', music: 'active' }, clinic_citation_mode: 'generic' }));
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (!String(url).endsWith('/auth/v1/user')) throw Error('unexpected upstream');
    const token = options.headers.Authorization.replace('Bearer ', '');
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return Response.json({ id: claims.sub, email: claims.sub === USER_B ? 'newadmin@example.test' : 'founder@example.test', created_at: '2020-01-01T00:00:00Z' });
  };
  const handler = r => worker.fetch(r, f.env, {});
  const browserToken = adminJwt();
  let unlock = '';
  const browser = async (path, body, token = browserToken) => {
    const r = await handler(new Request('https://arbor.test' + path, { method: 'POST', headers: { Origin: 'https://arbor.test', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-ACMS-Maintainer-Unlock': unlock }, ...(body ? { body: JSON.stringify(body) } : {}) }));
    return { response: r, data: await r.json() };
  };
  try {
    const g = await grant(handler, ADMIN, 'system:read system:write admin:read');
    const opened = await browser('/api/maintainer-unlock'); assert.equal(opened.response.status, 200); unlock = opened.data.unlock_token;
    const call = async (name, args) => {
      const r = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }));
      const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data)); assert.equal(data.result?.isError, undefined, JSON.stringify(data)); return data.result.structuredContent.data;
    };
    let sequence = 0;
    const act = async (name, args) => {
      const prepared = await call(name, { ...args, request_id: 'native_admin_request_' + String(++sequence).padStart(3, '0') });
      assert.equal(prepared.state, 'awaiting_confirmation');
      const p = await browser('/oauth/admin/preview', { id: prepared.operation_id }); assert.equal(p.response.status, 200, JSON.stringify(p.data));
      const done = await browser('/oauth/admin/confirm', { id: prepared.operation_id, nonce: p.data.nonce, digest: p.data.digest, approved: true, confirmation_text: 'SETUJU' });
      assert.equal(done.response.status, 200, JSON.stringify(done.data)); assert.equal(done.data.state, 'complete', JSON.stringify(done.data)); return done.data.result;
    };
    assert.equal((await call('arbor_admin_list_payments', {})).submissions.length, 1);
    assert.equal((await call('arbor_admin_get_account_policy', { target_user_id: USER_B })).effective_policy.features.clinic, 'maintenance');
    const policy = { features: { fifi: 'paused', fafa: 'active', dokter_ami: 'active', clinic: 'active', music: 'active' }, clinic_citation_mode: 'generic' };
    await act('arbor_admin_set_account_policy', { target_user_id: USER_B, policy });
    assert.equal((await call('arbor_admin_get_account_policy', { target_user_id: USER_B })).effective_policy.features.clinic, 'maintenance');
    await act('arbor_admin_reset_account_policy', { target_user_id: USER_B });
    assert.equal(f.records.has(`__system_maintainer/account-policy/${USER_B}.json`), false);
    await act('arbor_admin_subscription_action', { user_id: USER_B, submission_id: submissionId, action: 'APPROVE', confirmed_payment_amount_idr: 50000 });
    assert.equal(JSON.parse(f.records.get(submissionKey)).status, 'APPROVED');
    assert.equal(JSON.parse(f.records.get(submissionKey)).confirmed_payment_amount_idr, 50000);
    assert.ok([...f.records.keys()].some(key => key.includes('subscription-action')));
    const invited = await act('arbor_admin_invite_administrator', { email: 'newadmin@example.test', referral_percent: 5 });
    assert.equal(f.records.has(`__administrator/role/${USER_B}.json`), false);
    await act('arbor_admin_resend_invite', { invite_id: invited.invite.invite_id });
    await act('arbor_admin_cancel_invite', { invite_id: invited.invite.invite_id });
    assert.equal(JSON.parse(f.records.get(`__administrator/invite/${invited.invite.invite_id}.json`)).status, 'CANCELLED');
    await act('arbor_admin_set_administrator_commission', { user_id: USER_A, referral_percent: 7.5 });
    assert.equal(JSON.parse(f.records.get(`__administrator/role/${USER_A}.json`)).referral_reward_bps, 750);
    await act('arbor_admin_revoke_administrator', { user_id: USER_A });
    assert.equal(JSON.parse(f.records.get(`__administrator/role/${USER_A}.json`)).status, 'REVOKED');
    await act('arbor_admin_invite_administrator', { email: 'newadmin@example.test', referral_percent: 5 });
    assert.equal(f.records.has(`__administrator/role/${USER_B}.json`), false);
    const acceptance = await browser('/api/administrator/invite/accept', {}, jwt(USER_B));
    assert.equal(acceptance.response.status, 201);
    assert.equal(JSON.parse(f.records.get(`__administrator/role/${USER_B}.json`)).status, 'ACTIVE');
    assert.equal(sequence, 9);
  } finally { globalThis.fetch = original; }
});
