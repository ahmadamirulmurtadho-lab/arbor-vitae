import {unseal} from '../worker/connector/security.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleConnector } from '../worker/connector/index.js';
import { fixture, grant, USER_A, USER_B, jwt } from './AI_CONNECTOR_001_helpers.mjs';
import { executeFinanceOperation } from '../public/assets/ai-connector-device.js';
import { store } from '../worker/connector/store.js';
import fs from 'node:fs';
import vm from 'node:vm';

function setup() {
  const f = fixture(); let access = true;
  const handler = request => handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async () => Response.json({ ok: true, access: { allowed: access } }) });
  const mcp = async (g, name, args) => {
    const r = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }));
    const body = await r.json(); return { status: r.status, body, data: body.result?.structuredContent?.data };
  };
  const browser = async (action, body, user = USER_A, headers = {}) => {
    const r = await handler(new Request('https://arbor.test/oauth/device/' + action, { method: 'POST', headers: { Origin: 'https://arbor.test', Authorization: 'Bearer ' + jwt(user), 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }));
    return { status: r.status, data: await r.json() };
  };
  const pair = async (g, write = true, request_id = 'device_pair_request_01') => {
    const prepared = await mcp(g, 'arbor_pair_finance_device', { allow_write: write, request_id });
    const approved = await browser('pair-approve', { id: prepared.data.device_id, read: true, write });
    return { ...approved.data, prepared };
  };
  const prepare = (g, pair, request_id = 'finance_request_0001') => mcp(g, 'arbor_finance_create_transaction', { device_id: pair.device_id, input: { transaction_type: 'expense', amount: 25000, transaction_date: '2026-10-16' }, request_id });
  const review = (id, p) => browser('review', { id, device_token: p.device_token, snapshot: 'a'.repeat(43) });
  const begin = (id, p, nonce, snapshot = 'a'.repeat(43)) => browser('begin', { id, device_token: p.device_token, nonce, snapshot });
  return { ...f, handler, mcp, browser, pair, prepare, review, begin, denyAccess: () => access = false };
}
test('Device pairing requires both scopes for writes and explicit account-bound consent; CSRF and OAuth bearer cannot substitute for browser auth', async () => {
  const f = setup(), read = await grant(f.handler, USER_A, 'finance:read');
  assert.equal((await f.mcp(read, 'arbor_pair_finance_device', { allow_write: true, request_id: 'device_pair_invalid01' })).status, 403);
  const g = await grant(f.handler, USER_A, 'finance:read finance:write');
  const prepared = await f.mcp(g, 'arbor_pair_finance_device', { allow_write: true, request_id: 'device_pair_valid001' });
  const id = prepared.data.device_id;
  assert.equal((await f.browser('pair-load', { id }, USER_B)).status, 404);
  assert.equal((await f.browser('pair-load', { id }, USER_A, { Origin: 'https://evil.test' })).status, 403);
  assert.equal((await f.browser('pair-load', { id }, USER_A, { Authorization: 'Bearer ' + g.tokens.access_token })).status, 401);
  assert.equal((await f.browser('pair-approve', { id, read: false, write: true })).status, 409);
  assert.equal((await f.browser('pair-approve', { id, read: true, write: true })).status, 200);
  assert.equal((await f.browser('pair-approve', { id, read: true, write: true })).status, 409);
});

test('Expired pairing is labelled before approval and account-bound server mode can execute without a legacy vault', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'finance:read');
  const prepared = await f.mcp(g, 'arbor_pair_finance_device', { allow_write: false, request_id: 'expired_pair_fixture_014' });
  const id = prepared.data.device_id, record = await f.db.get('device:' + id);
  await f.db.put('device:' + id, { ...record, until: Date.now() - 1 });
  assert.equal((await f.browser('pair-load', { id })).data.state, 'expired');
  assert.equal((await f.browser('pair-approve', { id, read: true, write: false })).status, 409);
  let calls = 0;
  const runtime = { ACMS_PRIVACY: { isUnlocked: () => false }, ACMS_FINANCE_SYNC: { isEnabledForUser: actor => actor === USER_A }, ACMS_APP_BRIDGE: { getCurrentUser: () => ({ id: USER_A }), isDemoMode: () => false, isFinanceDataReady: () => true, createTransactionCanonical: async () => { calls++; return { ok: true }; } } };
  assert.deepEqual(await executeFinanceOperation('create_transaction', {}, runtime), { ok: true });
  assert.equal(calls, 1);
  runtime.ACMS_APP_BRIDGE.getCurrentUser = () => ({ id: USER_B });
  await assert.rejects(executeFinanceOperation('create_transaction', {}, runtime));
  runtime.ACMS_APP_BRIDGE.getCurrentUser = () => ({ id: USER_A });
  runtime.ACMS_APP_BRIDGE.isFinanceDataReady = () => false;
  await assert.rejects(executeFinanceOperation('create_transaction', {}, runtime));
  assert.equal(calls, 1);
});
test('Operations stay pending until device approval, reject stale/replayed review and deduplicate requests', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'finance:read finance:write'), p = await f.pair(g);
  const op = await f.prepare(g, p), id = op.data.operation_id;
  assert.equal(op.data.state, 'pending'); assert.equal(op.data.result_delivery, 'device_only');
  assert.equal((await f.prepare(g, p)).data.operation_id, id);
  const altered = await f.mcp(g, 'arbor_finance_create_transaction', { device_id: p.device_id, input: { transaction_type: 'expense', amount: 26000, transaction_date: '2026-10-16' }, request_id: 'finance_request_0001' });
  assert.equal(altered.status, 409);
  const review = await f.review(id, p);
  assert.equal((await f.begin(id, p, review.data.nonce, 'b'.repeat(43))).status, 409);
  const attempts = await Promise.all([f.begin(id, p, review.data.nonce), f.begin(id, p, review.data.nonce)]);
  assert.deepEqual(attempts.map(x => x.status).sort(), [200, 409]);
  const receipt = attempts.find(x => x.status === 200).data.receipt;
  assert.equal((await f.browser('finish', { id, device_token: p.device_token, receipt, state: 'complete', financial_records: [{ amount: 1 }] })).status, 400);
  assert.equal((await f.browser('finish', { id, device_token: p.device_token, receipt, state: 'complete' })).data.state, 'complete');
  assert.equal((await f.prepare(g, p)).data.state, 'complete');
  assert.ok(!JSON.stringify([...f.db.items]).includes('"amount":25000'), 'no plaintext operation amount field');
  const stored = await f.db.get('device-operation:' + id);
  assert.ok(Array.isArray(stored.detail.data)); assert.equal(stored.detail.iv.length, 12);
  assert.equal((await unseal(stored.detail, f.env, 'https://arbor.test/mcp')).amount, 25000);
  await assert.rejects(unseal(stored.detail, f.env, 'wrong-audience'));
  assert.equal(Object.hasOwn(stored, 'input'), false);
});
test('Pair/account revocation, wrong device secrets and native access denial stop execution', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'finance:read finance:write'), p = await f.pair(g);
  const id = (await f.prepare(g, p)).data.operation_id;
  assert.equal((await f.browser('load', { id, device_token: 'wrong' })).status, 403);
  assert.equal((await f.browser('load', { id, device_token: p.device_token }, USER_B)).status, 404);
  await f.browser('pair-revoke', { id: p.device_id });
  assert.equal((await f.review(id, p)).status, 403);
  const next = await f.pair(g, true, 'device_pair_request_02');
  const nextOp = (await f.prepare(g, next, 'finance_request_0002')).data.operation_id;
  await store(f.env, '/revoke', { token: g.tokens.access_token, client_id: g.client.client_id });
  assert.equal((await f.review(nextOp, next)).status, 403);
  const other = setup(), user = await grant(other.handler, USER_A, 'finance:read finance:write');
  const pair = await other.pair(user); other.denyAccess();
  assert.equal((await other.browser('pair-load', { id: pair.device_id })).status, 403);
});
test('Uncertain writes retain the account lock, including across OAuth connections; no blind retry', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'finance:read finance:write'), p = await f.pair(g);
  const id = (await f.prepare(g, p)).data.operation_id, nonce = (await f.review(id, p)).data.nonce;
  const receipt = (await f.begin(id, p, nonce)).data.receipt;
  assert.equal((await f.browser('finish', { id, device_token: p.device_token, receipt, state: 'uncertain' })).data.state, 'uncertain');
  const h = await grant(f.handler, USER_A, 'finance:read finance:write'), q = await f.pair(h);
  assert.equal((await f.prepare(h, q)).status, 409);
  const second = (await f.prepare(h, q, 'finance_request_0002')).data.operation_id;
  const review = await f.review(second, q);
  assert.equal((await f.begin(second, q, review.data.nonce)).status, 409);
});
test('Read-only pairing cannot run writes, and registry rejects identity or credential override fields', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'finance:read finance:write'), p = await f.pair(g, false);
  assert.equal((await f.prepare(g, p)).status, 403);
  const bad = await f.mcp(g, 'arbor_finance_query', { device_id: p.device_id, input: { question: 'saldo', user_id: USER_B }, request_id: 'device_read_request01' });
  assert.equal(bad.body.result.isError, true);
  const good = await f.mcp(g, 'arbor_finance_query', { device_id: p.device_id, input: { question: 'saldo' }, request_id: 'device_read_request02' });
  assert.equal(good.data.state, 'pending'); assert.equal(good.data.result_delivery, 'device_only');
  assert.equal(Object.hasOwn(good.data, 'balance'), false);
});
test('Device execution uses canonical handlers, refuses demo/locked vault and leaves reconciliation as a native handoff', async () => {
  const calls = [], runtime = { ACMS_APP_BRIDGE: { getCurrentUser: () => ({ id: USER_A }), isDemoMode: () => false, isFinanceDataReady: () => true, createTransactionCanonical: async input => { calls.push(input); return { transaction: { id: USER_A } }; } }, ACMS_PRIVACY: { isUnlocked: () => true }, ACMS_FINANCE_PLANNING: { openReconciliation: async id => calls.push(id) } };
  const input = { transaction_type: 'expense', amount: 25000, transaction_date: '2026-10-16', mutation_id: 'stable-receipt' };
  await executeFinanceOperation('create_transaction', input, runtime); assert.deepEqual(calls[0], input);
  runtime.ACMS_APP_BRIDGE.isFinanceDataReady = () => false;
  await assert.rejects(executeFinanceOperation('create_transaction', input, runtime)); assert.equal(calls.length, 1);
  runtime.ACMS_APP_BRIDGE.isFinanceDataReady = () => true;
  runtime.ACMS_PRIVACY.isUnlocked = () => false;
  await assert.rejects(executeFinanceOperation('create_transaction', input, runtime)); assert.equal(calls.length, 1);
  runtime.ACMS_PRIVACY.isUnlocked = () => true; runtime.ACMS_APP_BRIDGE.isDemoMode = () => true;
  await assert.rejects(executeFinanceOperation('create_transaction', input, runtime)); assert.equal(calls.length, 1);
  runtime.ACMS_APP_BRIDGE.isDemoMode = () => false;
  const handoff = await executeFinanceOperation('reconcile_budget', { account_id: USER_B }, runtime);
  assert.equal(handoff.handoff, true); assert.equal(calls[1], USER_B);
});

test('Only a separately approved bounded query summary reaches MCP; no automatic result upload, cross-account access or raw retention', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'finance:read'), p = await f.pair(g, false);
  const args = { device_id: p.device_id, input: { question: 'pengeluaran bulan ini' }, request_id: 'device_share_query001' };
  const id = (await f.mcp(g, 'arbor_finance_query', args)).data.operation_id;
  const nonce = (await f.review(id, p)).data.nonce, receipt = (await f.begin(id, p, nonce)).data.receipt;
  await f.browser('finish', { id, device_token: p.device_token, receipt, state: 'complete' });
  assert.equal((await f.mcp(g, 'arbor_finance_query', args)).data.summary, undefined);
  assert.equal((await f.browser('share', { id, device_token: p.device_token, summary: 'x'.repeat(2001) })).status, 400);
  const summary = 'Selected fixture summary: expense Rp25.000';
  assert.equal((await f.browser('share', { id, device_token: p.device_token, summary }, USER_B)).status, 404);
  assert.equal((await f.browser('share', { id, device_token: p.device_token, summary })).status, 200);
  assert.equal((await f.mcp(g, 'arbor_finance_query', args)).data.summary, summary);
  assert.ok(!JSON.stringify([...f.db.items]).includes(summary));
  const key = 'device-share:' + id, record = await f.db.get(key); await f.db.put(key, { ...record, expires: 0 });
  assert.equal((await f.mcp(g, 'arbor_finance_query', args)).data.summary, undefined);
});

test('Finance questions use the existing canonical query engine with the actual loaded period', async () => {
  const snapshot = { period: { start: '2026-10-01', end: '2026-10-31' }, accounts: [], categories: [], transactions: [{ transaction_type: 'expense', transaction_date: '2026-10-16', amount: 25000 }, { transaction_type: 'income', transaction_date: '2026-10-15', amount: 500000 }, { transaction_type: 'expense', transaction_date: '2026-09-15', amount: 999999 }], summary: { metrics: [] } };
  const runtime = { ACMS_APP_BRIDGE: { getCurrentUser: () => ({ id: USER_A }), isDemoMode: () => false, isFinanceDataReady: () => true, getCompanionFinanceSnapshot: () => snapshot }, ACMS_PRIVACY: { isUnlocked: () => true } };
  vm.runInNewContext(fs.readFileSync('public/assets/companion-finance-query.js', 'utf8'), { window: runtime });
  const result = await executeFinanceOperation('query', { question: 'Berapa pengeluaran bulan ini?' }, runtime);
  assert.equal(result.totals.expense, 25000); assert.equal(result.totals.income, 500000);
  assert.equal(result.period.start, '2026-10-01');
  assert.ok(runtime.ACMSCompanionFinanceQuery.format(result).includes('25.000'));
});
