import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import worker from '../worker/index.js';
import { paymentProofImage } from '../worker/connector/index.js';
import { store } from '../worker/connector/store.js';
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

test('Payment proof stays read-only and explicit delegated approval can use the amount read from it', async () => {
  const f = fixture();
  f.env.ACMS_SUPABASE_URL = 'https://auth-fixture.supabase.co'; f.env.ACMS_SUPABASE_PUBLISHABLE_KEY = 'fixture-public-key';
  const submissionId = '40000000-0000-4000-8000-000000000004';
  const submissionKey = `__payment/submission/${USER_B}/${submissionId}.json`;
  let proofKey = `__payment/proof/${USER_B}/${submissionId}.png`;
  const submission = { user_id: USER_B, submission_id: submissionId, status: 'PENDING_REVIEW', proof_key: proofKey, proof_content_type: 'image/png' };
  f.records.set(submissionKey, JSON.stringify(submission));
  const png = await readFile(new URL('./fixtures/payment-proof-synthetic.png', import.meta.url));
  let image = png;
  let servedMimeType = 'image/png';
  let visionCalls = 0;
  f.env.AI = { run: async (model, input) => {
    visionCalls++;
    assert.equal(model, '@cf/moondream/moondream3.1-9B-A2B');
    assert.ok(['caption', 'query'].includes(input.task));
    assert.ok(input.image.startsWith(`data:${servedMimeType};base64,`));
    assert.deepEqual(Buffer.from(input.image.split(',')[1], 'base64'), image);
    return input.task === 'caption'
      ? { result: { caption: servedMimeType === 'image/png' ? 'A synthetic payment receipt marked NOT A REAL PAYMENT.' : 'An unrelated illustrated cover.' } }
      : { result: { answer: servedMimeType === 'image/png' ? 'Gambar sintetis bertuliskan NOT A REAL PAYMENT; nominal IDR 26,000 terlihat.' : 'A fictitious receipt for IDR 57,000,000.' } };
  } };
  const originalGet = f.env.ACMS_USER_ASSETS.get.bind(f.env.ACMS_USER_ASSETS);
  f.env.ACMS_USER_ASSETS.get = async key => key === proofKey ? image && {
    body: new ReadableStream({ start(controller) { controller.enqueue(image); controller.close(); } }),
    writeHttpMetadata(headers) { headers.set('Content-Type', servedMimeType); }
  } : originalGet(key);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.ok(String(url).endsWith('/auth/v1/user'));
    const claims = JSON.parse(Buffer.from(options.headers.Authorization.split('.')[1], 'base64url').toString());
    return Response.json({ id: claims.sub, email: 'reviewer@example.test', created_at: '2020-01-01T00:00:00Z' });
  };
  try {
    const handler = request => worker.fetch(request, f.env, {});
    const admin = await grant(handler, ADMIN, 'admin:read system:write');
    const ordinary = await grant(handler, USER_B, 'admin:read');
    const invoke = async (token, args) => {
      const response = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'arbor_admin_get_payment_proof', arguments: args } }) }));
      assert.equal(response.status, 200);
      const body = await response.json();
      return body.result || body;
    };
    const list = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + admin.tokens.access_token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }));
    const definition = (await list.json()).result.tools.find(tool => tool.name === 'arbor_admin_get_payment_proof');
    assert.equal(definition.annotations.readOnlyHint, true);
    const result = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(result.structuredContent.data.mime_type, 'image/png');
    assert.equal(result.structuredContent.data.byte_count, png.length);
    assert.equal(result.structuredContent.data.visual_review.status, 'analyzed');
    assert.match(result.structuredContent.data.visual_review.scene_description, /synthetic payment receipt/);
    assert.equal(result.structuredContent.data.visual_review.payment_evidence, 'payment_document_detected');
    assert.match(result.structuredContent.data.visual_review.observation, /NOT A REAL PAYMENT/);
    assert.equal(result.content[0].type, 'image');
    assert.equal(result.content[0].mimeType, 'image/png');
    assert.deepEqual(Buffer.from(result.content[0].data, 'base64'), png);
    assert.deepEqual(JSON.parse(result.content[1].text), result.structuredContent);
    assert.equal(f.records.get(submissionKey), JSON.stringify(submission));
    assert.equal((await invoke(ordinary.tokens.access_token, { user_id: USER_B, submission_id: submissionId })).error.code, -32602);
    for (const [extension, mimeType, asset] of [
      ['jpg', 'image/jpeg', '../public/assets/acms-background.jpg'],
      ['webp', 'image/webp', '../public/assets/logos/catalog/wondr.webp']
    ]) {
      proofKey = `__payment/proof/${USER_B}/${submissionId}.${extension}`;
      servedMimeType = mimeType;
      image = await readFile(new URL(asset, import.meta.url));
      f.records.set(submissionKey, JSON.stringify({ ...submission, proof_key: proofKey, proof_content_type: mimeType }));
      const visual = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
      assert.equal(visual.content[0].type, 'image');
      assert.equal(visual.content[0].mimeType, mimeType);
      assert.deepEqual(Buffer.from(visual.content[0].data, 'base64'), image);
      assert.equal(visual.structuredContent.data.byte_count, image.length);
      assert.equal(visual.structuredContent.data.visual_review.status, 'analyzed');
      assert.equal(visual.structuredContent.data.visual_review.payment_evidence, 'not_established');
      assert.equal(visual.structuredContent.data.visual_review.observation, undefined);
    }
    assert.equal(visionCalls, 6);
    proofKey = `__payment/proof/${USER_B}/${submissionId}.png`;
    servedMimeType = 'image/png';
    f.records.set(submissionKey, JSON.stringify(submission));
    image = png;
    f.env.AI = undefined;
    const fallback = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(fallback.structuredContent.data.visual_review.status, 'unavailable');
    assert.equal(fallback.structuredContent.data.visual_review.reason, 'VISION_BINDING_UNAVAILABLE');
    assert.equal(fallback.content[0].type, 'image');
    image = null;
    const missing = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(missing.isError, true);
    assert.equal(missing.content.some(item => item.type === 'image'), false);
    image = png;
    assert.equal((await invoke(admin.tokens.access_token, { user_id: USER_A, submission_id: submissionId })).isError, true);
    assert.equal((await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: USER_A })).isError, true);
    await assert.rejects(paymentProofImage(new Response(png, { headers: { 'Content-Type': 'application/octet-stream' } })), /INVALID_PAYMENT_PROOF_TYPE/);
    image = Buffer.from('not an image');
    const invalid = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(invalid.isError, true);
    assert.match(invalid.content[0].text, /INVALID_PAYMENT_PROOF_IMAGE/);
    assert.equal(invalid.content.some(item => item.type === 'image'), false);
    image = png.subarray(0, 32);
    const truncated = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(truncated.isError, true);
    assert.match(truncated.content[0].text, /INVALID_PAYMENT_PROOF_IMAGE/);
    image = Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]);
    const oversized = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(oversized.isError, true);
    assert.match(oversized.content[0].text, /PAYMENT_PROOF_TOO_LARGE/);
    assert.equal(oversized.content.some(item => item.type === 'image'), false);
    f.records.set(submissionKey, JSON.stringify({ ...submission, proof_key: '__system_maintainer/private.json' }));
    const outside = await invoke(admin.tokens.access_token, { user_id: USER_B, submission_id: submissionId });
    assert.equal(outside.isError, true);
    assert.equal(outside.content.some(item => item.type === 'image'), false);
    const connection = (await store(f.env, '/connections', { user_id: ADMIN })).connections[0];
    const saved = await f.db.get('connection:' + connection.id);
    await f.db.put('connection:' + connection.id, { ...saved, delegation: { persistent: true, admin: true } });
    const approve = async requestId => {
      const response = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + admin.tokens.access_token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'arbor_admin_subscription_action', arguments: { user_id: USER_B, submission_id: submissionId, action: 'APPROVE', confirmed_payment_amount_idr: 26000, request_id: requestId } } }) }));
      assert.equal(response.status, 200);
      const body = await response.json();
      return body.result || body;
    };
    f.records.set(submissionKey, JSON.stringify({ ...submission, proof_key: null }));
    const noProof = await approve('visual_approval_no_proof_01');
    assert.ok(noProof.structuredContent, JSON.stringify(noProof));
    assert.equal(noProof.structuredContent.data.state, 'failed');
    assert.equal(noProof.structuredContent.data.result.code, 'payment_proof_missing');
    f.records.set(submissionKey, JSON.stringify(submission));
    image = png;
    const approved = await approve('visual_approval_with_proof_01');
    assert.equal(approved.structuredContent.data.state, 'complete', JSON.stringify(approved));
    assert.equal(approved.structuredContent.data.result.submission.confirmed_payment_amount_idr, 26000);
    assert.equal(JSON.parse(f.records.get(submissionKey)).status, 'APPROVED');
    const audits = [...f.records.entries()].filter(([key]) => key.includes('subscription-action'));
    assert.equal(audits.length, 1);
    assert.equal(JSON.parse(audits[0][1]).evidence_basis, 'VISUAL_PROOF');
    assert.deepEqual(await approve('visual_approval_with_proof_01'), approved);
    assert.equal([...f.records.keys()].filter(key => key.includes('subscription-action')).length, 1);
  } finally { globalThis.fetch = originalFetch; }
});
