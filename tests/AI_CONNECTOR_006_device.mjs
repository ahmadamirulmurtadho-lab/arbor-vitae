import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { handleConnector } from '../worker/connector/index.js';
import { financeCall, ensureServerFinance } from '../worker/connector/finance.js';
import { fixture, grant, USER_A, USER_B } from './AI_CONNECTOR_001_helpers.mjs';
import { financeTables } from '../public/assets/finance-server-domain.js';
const budget = '40000000-0000-4000-8000-000000000004', bank = '50000000-0000-4000-8000-000000000005', period = '60000000-0000-4000-8000-000000000006';
async function setup() {
  const built = await build({ stdin: { contents: `export {ArborConnectorStore} from './worker/connector/store.js';export default{fetch(){return new Response('fixture')}}`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'browser', write: false });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: built.outputFiles[0].text, compatibilityDate: '2026-08-15', durableObjects: { AV_CONNECTOR_STORE: { className: 'ArborConnectorStore', useSQLite: true } }, bindings: { AV_CONNECTOR_SESSION_KEY: 'ab'.repeat(32) } }));
  const f = fixture(); f.env.AV_CONNECTOR_STORE = await mf.getDurableObjectNamespace('AV_CONNECTOR_STORE');
  const native = (action, body = {}, owner = USER_A) => financeCall(f.env, owner, action, body);
  await native('enable-empty', { legacy_checked_empty: true }); await native('enable-empty', { legacy_checked_empty: true }, USER_B);
  const seed = [
    ['acms_accounts', { id: budget, name: 'Budget Kos', kind: 'cash', planning_mode: 'budget', active: true, opening_balance: 1000000 }],
    ['acms_accounts', { id: bank, name: 'BNI fixture', kind: 'cash', planning_mode: 'non_budget', active: true, opening_balance: 0 }],
    ['acms_periods', { id: period, period_start: '2026-10-01', period_end: '2026-10-31', is_active: true, status: 'draft' }],
    ['acms_treasury_plans', { id: crypto.randomUUID(), account_id: budget, period_start: '2026-10-01', budget_is_set: true, budget_amount: 500000, potential_income_is_set: false, potential_income_amount: 0 }],
    ['acms_period_debt_summary', { id: crypto.randomUUID(), period_start: '2026-10-01', outstanding_amount: 10000, receivable_amount: 26000 }]
  ];
  await native('push', { request_id: 'direct_finance_fixture_seed', digest: 'seed', changes: seed.map(([table, record]) => ({ table, id: record.id, expected_revision: 0, record: { ...record, user_id: USER_A } })) });
  let allowed = true;
  const handler = request => handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async () => Response.json({ ok: true, access: { allowed } }) });
  const mcp = async (g, name, input = {}, requestId = crypto.randomUUID(), extra = {}) => {
    const response = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: name === 'tools/list' ? name : 'tools/call', params: { name, arguments: { input, request_id: requestId, ...extra } } }) }));
    const body = await response.json(); return { status: response.status, ...body, data: body.result?.structuredContent?.data };
  };
  return { ...f, mf, native, handler, mcp, deny: () => { allowed = false; } };
}
test('Direct Finance routes daily expense to app-defined Budget, asks real choices when unset, and supports change/undo idempotently', async () => {
  const f = await setup();
  try {
    const g = await grant(f.handler, USER_A, 'finance:read finance:write');
    const tx = { transaction_type: 'expense', amount: 35000, purpose: 'Makan kos', transaction_date: '2026-10-16' };
    const choice = await f.mcp(g, 'arbor_finance_create_transaction', tx);
    assert.equal(choice.data.state, 'needs_account'); assert.equal(choice.data.records.length, 2);
    assert.equal((await f.native('native/query', { table: 'acms_transactions' })).data.length, 0);
    await assert.rejects(f.native('defaults', { defaults: { treasury_id: bank } }), /MAIN_TREASURY_REQUIRES_ACTIVE_BUDGET/);
    await f.native('defaults', { defaults: { treasury_id: budget, time_zone: 'Asia/Jakarta' } });
    const saved = await f.mcp(g, 'arbor_finance_create_transaction', tx, 'daily_expense_direct_0001', { device_id: 'x'.repeat(43) });
    assert.equal(saved.data.state, 'complete');
    const record = saved.data.changes.find(row => row.table === 'acms_transactions').record;
    assert.equal(record.from_account_id, budget);
    assert.deepEqual(await f.mcp(g, 'arbor_finance_create_transaction', tx, 'daily_expense_direct_0001', { device_id: 'x'.repeat(43) }), saved);
    const repeated = await f.mcp(g, 'arbor_finance_create_transaction', tx, 'daily_expense_direct_0002');
    const repeatedRecord = repeated.data.changes.find(row => row.table === 'acms_transactions').record;
    assert.notEqual(repeatedRecord.id, record.id);
    assert.equal((await f.native('native/query', { table: 'acms_transactions' })).data.length, 2);
    assert.equal((await f.mcp(g, 'arbor_finance_undo_transaction', { transaction_id: repeatedRecord.id }, 'undo_repeated_expense_0001')).data.state, 'complete');
    const dates = { from_date: '2026-10-01', to_date: '2026-10-31' };
    const dashboard = (await f.mcp(g, 'arbor_finance_read_dashboard', dates)).data;
    assert.equal(dashboard.expense, 35000); assert.equal(dashboard.treasury.find(row => row.id === budget).planning.remaining_budget, 465000);
    const audit = (await f.mcp(g, 'arbor_finance_audit_report', { ...dates, expense: 40000 })).data;
    assert.equal(audit.report_comparison[0].difference, 5000);
    const changed = await f.mcp(g, 'arbor_finance_update_transaction', { transaction_id: record.id, from_account_id: bank });
    assert.equal(changed.data.changes[0].record.from_account_id, bank);
    const stale = await f.mcp(g, 'arbor_finance_update_transaction', { transaction_id: record.id, expected_revision: saved.data.revision, amount: 1 });
    assert.equal(stale.status, 409);
    const undo = await f.mcp(g, 'arbor_finance_undo_transaction', { transaction_id: record.id }, 'undo_daily_expense_0001');
    assert.equal(undo.data.state, 'complete');
    assert.deepEqual(await f.mcp(g, 'arbor_finance_undo_transaction', { transaction_id: record.id }, 'undo_daily_expense_0001'), undo);
    assert.equal((await f.native('native/query', { table: 'acms_transactions' })).data.length, 0);
    assert.equal((await f.mcp(g, 'arbor_finance_read_treasury')).data.defaults.treasury_id, budget);
    const debt = (await f.mcp(g, 'arbor_finance_read_records', { table: 'acms_period_debt_summary' })).data;
    assert.equal(debt.records[0].receivable_amount, 26000);
    const tools = (await f.mcp(g, 'tools/list')).result.tools;
    assert.ok(!tools.some(tool => tool.name === 'arbor_pair_finance_device'));
    assert.ok(!tools.some(tool => /set.*default|set.*main/.test(tool.name)));
    const stalePairResponse = await f.handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'arbor_pair_finance_device', arguments: { allow_write: true, request_id: 'stale_pairing_client_0001' } } }) }));
    const stalePair = await stalePairResponse.json();
    assert.equal(stalePair.result.isError, true);
    assert.match(stalePair.result.content[0].text, /CLIENT_TOOL_DEFINITIONS_STALE/);
    assert.equal(stalePair.result.structuredContent, undefined);
  } finally { await f.mf.dispose(); }
});
test('Read pagination covers every record and remains owner-scoped; write scope and native access are enforced', async () => {
  const f = await setup();
  try {
    const changes = Array.from({ length: 103 }, (_, index) => { const id = crypto.randomUUID(); return { table: 'acms_transactions', id, expected_revision: 0, record: { id, user_id: USER_A, transaction_type: 'expense', transaction_date: '2026-10-16', amount: index + 1, from_account_id: budget } }; });
    for (let offset = 0; offset < changes.length; offset += 100) await f.native('push', { changes: changes.slice(offset, offset + 100), request_id: 'paginated_seed_request_' + offset, digest: 'seed-' + offset });
    const g = await grant(f.handler, USER_A, 'finance:read'), other = await grant(f.handler, USER_B, 'finance:read');
    let offset = 0, rows = [];
    do { const page = (await f.mcp(g, 'arbor_finance_read_transactions', { offset, limit: 30 })).data; rows.push(...page.records); offset = page.next_offset; } while (offset !== null);
    assert.equal(rows.length, 103); assert.equal(new Set(rows.map(row => row.id)).size, 103);
    assert.equal((await f.mcp(other, 'arbor_finance_read_transactions')).data.records.length, 0);
    assert.equal((await f.mcp(g, 'arbor_finance_create_transaction', { transaction_type: 'expense', amount: 1 })).error.code, -32602);
    assert.equal((await f.mcp(g, 'arbor_finance_read_transactions', { user_id: USER_B })).result.isError, true);
    f.deny(); assert.equal((await f.mcp(g, 'arbor_finance_read_transactions')).status, 403);
  } finally { await f.mf.dispose(); }
});
test('Automatic server initialization imports complete plaintext source and refuses unavailable ciphertext without deleting originals', async () => {
  const f = await setup(), originalFetch = globalThis.fetch;
  const owner = '70000000-0000-4000-8000-000000000007';
  f.env.ACMS_NEON_DATA_API_URL = 'https://legacy-fixture.test/rest/v1';
  let encrypted = true, writes = 0;
  globalThis.fetch = async (url, options) => {
    assert.equal(options.method, undefined); // Historical source is read-only.
    const table = new URL(url).pathname.split('/').at(-1);
    assert.ok(financeTables.includes(table));
    const rows = table === 'acms_accounts' ? [{ id: budget, user_id: owner, name: 'Historical', kind: 'cash', active: true, opening_balance: 0, ...(encrypted ? { name_cipher: 'v1.encrypted.old' } : { name_cipher: null }) }] : [];
    writes++; return Response.json(rows, { headers: { 'Content-Range': `0-${Math.max(0, rows.length - 1)}/${rows.length}` } });
  };
  try {
    await assert.rejects(ensureServerFinance(f.env, owner, 'fixture-token'), /LEGACY_KEY_UNAVAILABLE/);
    assert.equal((await f.native('status', {}, owner)).enabled, false);
    encrypted = false;
    assert.equal((await ensureServerFinance(f.env, owner, 'fixture-token')).enabled, true);
    assert.equal((await f.native('native/query', { table: 'acms_accounts' }, owner)).data[0].name, 'Historical');
    assert.ok(writes >= financeTables.length * 2);
  } finally { globalThis.fetch = originalFetch; await f.mf.dispose(); }
});
