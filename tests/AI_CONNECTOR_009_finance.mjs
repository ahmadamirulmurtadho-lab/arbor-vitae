import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { financeTables, localDate, transactionEffect } from '../public/assets/finance-server-domain.js';
import { hash, canonical } from '../worker/connector/security.js';

test('Server Finance persists while the app is absent, isolates accounts, uses approved defaults and deduplicates writes across restart', async () => {
  assert.equal(localDate('today', 'Asia/Jakarta', Date.parse('2026-10-15T18:30:00Z')), '2026-10-16');
  assert.equal(localDate('kemarin', 'Asia/Jakarta', Date.parse('2026-10-15T18:30:00Z')), '2026-10-15');
  assert.equal(transactionEffect({ transaction_type: 'expense', amount: 35000, from_account_id: 'a' }, 'a'), -35000);
  const root = await mkdtemp(path.join(os.tmpdir(), 'arbor-finance-'));
  const built = await build({ stdin: { contents: `export {ArborConnectorStore} from './worker/connector/store.js'; import {financeCall} from './worker/connector/finance.js'; export default {async fetch(r,e){try{const b=await r.json();return Response.json(await financeCall(e,b.owner,new URL(r.url).pathname.slice(1),b.body))}catch(x){return Response.json({error:x.message},{status:x.status||500})}}}`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', write: false });
  let mf;
  const start = () => new Miniflare({ ...convertV4MiniflareOptions({ modules: true, name: 'server-finance-test', script: built.outputFiles[0].text, compatibilityDate: '2026-08-15', durableObjects: { AV_CONNECTOR_STORE: { className: 'ArborConnectorStore', useSQLite: true } }, bindings: { AV_CONNECTOR_SESSION_KEY: 'ab'.repeat(32) } }), resourcePersistencePath: root, isolatedResourcePersistencePath: root });
  const owner = '20000000-0000-4000-8000-000000000002', other = '30000000-0000-4000-8000-000000000003';
  const treasury = '40000000-0000-4000-8000-000000000004', category = '50000000-0000-4000-8000-000000000005', period = '60000000-0000-4000-8000-000000000006', transaction = '70000000-0000-4000-8000-000000000007';
  const call = async (route, body = {}, account = owner) => { const response = await mf.dispatchFetch('https://finance.test/' + route, { method: 'POST', body: JSON.stringify({ owner: account, body }) }); return { status: response.status, data: await response.json() }; };
  try {
    mf = start();
    assert.equal((await call('status')).data.enabled, false);
    assert.equal((await call('enable-empty')).status, 409);
    assert.equal((await call('enable-empty', { legacy_checked_empty: true })).data.enabled, true);
    const changes = [
      { table: 'acms_accounts', id: treasury, expected_revision: 0, record: { id: treasury, user_id: owner, name: 'Kas uji', kind: 'cash', planning_mode: 'budget', opening_balance: 0, active: true } },
      { table: 'acms_categories', id: category, expected_revision: 0, record: { id: category, user_id: owner, name: 'Makan uji', group_kind: 'expense', active: true } },
      { table: 'acms_periods', id: period, expected_revision: 0, record: { id: period, user_id: owner, period_start: '2026-10-01', period_end: '2026-10-31', status: 'draft', is_active: true } }
    ];
    assert.equal((await call('push', { request_id: 'finance_seed_request_01', digest: 'seed-digest', changes })).data.state, 'complete');
    await call('defaults', { defaults: { treasury_id: treasury, category_id: category, time_zone: 'Asia/Jakarta' } });
    const input = { transaction_type: 'expense', amount: 35000, transaction_date: 'hari ini', purpose: 'makan siang', notes: 'beli batagor' };
    const request = { capability: 'create_transaction', input, request_id: 'finance_batagor_request_01', digest: await hash(canonical(['create_transaction', input])), record_id: transaction, connection: 'fixture-connection' };
    const outcomes = await Promise.all(Array.from({ length: 5 }, () => call('tool', request)));
    for (const result of outcomes) assert.deepEqual(result, outcomes[0]);
    assert.equal(outcomes[0].data.state, 'complete');
    assert.equal(outcomes[0].data.changes[0].record.from_account_id, treasury);
    assert.equal(outcomes[0].data.changes[0].record.category_id, category);
    assert.equal((await call('tool', { ...request, digest: 'different' })).status, 409);
    await mf.dispose(); mf = start();
    assert.deepEqual(await call('tool', request), outcomes[0]);
    const read = (await call('tool', { capability: 'read_transactions', input: { limit: 10 } })).data;
    assert.equal(read.records.length, 1); assert.equal(read.records[0].amount, 35000);
    assert.equal((await call('status', {}, other)).data.counts.length, 0);
    assert.equal((await call('push', { request_id: 'cross_account_request_01', digest: 'cross', changes: [{ ...changes[0], id: crypto.randomUUID(), record: { ...changes[0].record, id: crypto.randomUUID(), user_id: other } }] })).status, 403);
    const oldRevision = read.records[0]._av_revision;
    const update = { capability: 'update_transaction', input: { transaction_id: transaction, expected_revision: oldRevision, amount: 40000 }, request_id: 'finance_edit_request_01', digest: 'edit' };
    assert.equal((await call('tool', update)).data.state, 'complete');
    assert.equal((await call('tool', { ...update, request_id: 'finance_stale_edit_02', digest: 'stale' })).status, 409);
    assert.equal((await call('tool', { capability: 'query', input: { from_date: '2026-10-01', to_date: '2026-10-31' } })).data.expense, 40000);
    const nativeQuery = await call('native/query', { table: 'acms_transactions', query: { and: '(transaction_date.gte.2026-10-01,transaction_date.lte.2026-10-31)', amount: 'gte.35000', order: 'transaction_date.desc,created_at.desc' }, range: [0, 99] });
    assert.equal(nativeQuery.data.data.length, 1);
    const queryBatch=await call('native/query-batch',{queries:[{table:'acms_accounts'},{table:'acms_transactions',query:{id:'in.('+Array(100).fill(transaction).join(',')+')'}}]});
    assert.equal(queryBatch.status,200);assert.deepEqual(queryBatch.data.data.map(rows=>rows.length),[1,1]);
    assert.equal((await call('native/query-batch',{queries:Array(9).fill({table:'acms_accounts'})})).status,400);
    await call('enable-empty',{legacy_checked_empty:true},other);
    assert.deepEqual((await call('native/query-batch',{queries:[{table:'acms_accounts'},{table:'acms_transactions'}]},other)).data.data,[[],[]]);
    const ensure = await call('native/rpc', { name: 'acms_ensure_period_for_date_v1_4', input: { p_date: '2026-10-16' }, request_id: 'finance_ensure_period_01', digest: 'ensure-period' });
    assert.equal(ensure.data.data.created, false);
    const finalizeBody = { name: 'acms_finalize_period_v1_4', input: { p_period_start: '2026-10-01', p_next_period_start: '2026-11-01', p_balances: [{ account_id: treasury, opening_balance: 100000, actual_closing_balance: 60000, theoretical_closing_balance: 60000 }] }, request_id: 'finance_finalize_period_01', digest: 'finalize-period' };
    const finalized = await call('native/rpc', finalizeBody);
    assert.equal(finalized.status, 200, JSON.stringify(finalized.data)); assert.equal(finalized.data.data.accounts_processed, 1);
    assert.deepEqual(await call('native/rpc', finalizeBody), finalized);
    assert.equal((await call('tool', { ...update, input: { ...update.input, expected_revision: outcomes[0].data.revision + 1, transaction_date: '2026-11-01' }, request_id: 'finance_closed_escape_01', digest: 'closed-escape' })).status, 409);
    const check = await call('native/rpc', { name: 'acms_check_reopen_period_v1_4', input: { p_period_start: '2026-10-01' } });
    assert.equal(check.data.data.can_reopen, true);
    const reopened = await call('native/rpc', { name: 'acms_reopen_period_v1_4', input: { p_period_start: '2026-10-01' }, request_id: 'finance_reopen_period_01', digest: 'reopen-period' });
    assert.equal(reopened.status, 200, JSON.stringify(reopened.data)); assert.equal(reopened.data.data.carry_forward_rows_deleted, 1);
    const migrationId = crypto.randomUUID(), migrant = { ...changes[0].record, name: 'Conflicting original backup' };
    const batch = { migration_id: migrationId, batch_id: 'batch_0001', digest: 'migration-digest', records: [{ table: 'acms_accounts', record: migrant }] };
    assert.equal((await call('migration/batch', batch)).data.state, 'staged');
    assert.equal((await call('migration/batch', batch)).data.duplicate, true);
    assert.equal((await call('migration/batch', { ...batch, digest: 'changed' })).status, 409);
    const committed = await call('migration/commit', { migration_id: migrationId, manifest: { tables: financeTables, batches: [{ batch_id: 'batch_0001', digest: 'migration-digest', count: 1 }] } });
    assert.equal(committed.data.state, 'conflict');
    assert.equal((await call('tool', { capability: 'read_treasury', input: {} })).data.records[0].name, 'Kas uji');
    const successfulId = crypto.randomUUID(), id2 = crypto.randomUUID(), spending = crypto.randomUUID(), planning = crypto.randomUUID();
    const originals = [...changes.map(item => ({ table: item.table, record: { ...item.record, user_id: other } })),
      { table: 'acms_accounts', record: { id: id2, user_id: other, name: 'Rekening uji kedua', kind: 'cash', active: true, opening_balance: 0 } },
      { table: 'acms_transactions', record: { id: transaction, user_id: other, transaction_date: '2026-10-16', transaction_type: 'expense', amount: 35000, from_account_id: treasury, to_account_id: null, category_id: category } },
      { table: 'acms_settings', record: { user_id: other, base_date: '2026-10-01', period_start_day: 1, selected_builtin_stamp: null, custom_stamp_path: null, show_powered_by: true } },
      { table: 'acms_recurring_transfers', record: { id: crypto.randomUUID(), user_id: other, name: 'Transfer internal uji', from_account_id: treasury, to_account_id: id2, amount: 1000, due_day: 15, active: true } },
      { table: 'acms_period_balances', record: { id: crypto.randomUUID(), user_id: other, account_id: treasury, period_start: '2026-10-01', opening_balance: 100000, actual_closing_balance: null, status: 'draft', source: 'manual' } },
      { table: 'acms_treasury_plans', record: { id: crypto.randomUUID(), user_id: other, account_id: treasury, period_start: '2026-10-01', budget_amount: 50000, budget_is_set: true, potential_income_amount: 20000, potential_income_is_set: true } },
      { table: 'acms_treasury_budget_adjustments', record: { id: crypto.randomUUID(), user_id: other, account_id: treasury, target_period_start: '2026-10-01', source_period_start: '2026-10-01', adjustment_amount: 5000, reason: 'Fixture rekonsiliasi' } },
      { table: 'acms_period_debt_summary', record: { id: crypto.randomUUID(), user_id: other, period_start: '2026-10-01', outstanding_amount: 1000, note: 'Fixture utang', receivable_amount: 2000, receivable_note: 'Fixture piutang' } },
      { table: 'acms_spending_characters', record: { id: spending, user_id: other, label: 'Kebutuhan uji', color: '#245b43', active: true } },
      { table: 'acms_planning_statuses', record: { id: planning, user_id: other, system_key: 'planned', label: 'Terencana uji', color: '#245b43', active: true } },
      { table: 'acms_category_classifications', record: { user_id: other, category_id: category, spending_character_id: spending, planning_status_id: planning } },
      { table: 'acms_transaction_classifications', record: { user_id: other, transaction_id: transaction, source_category_id: category, spending_character_id: spending, planning_status_id: planning } },
      { table: 'acms_period_closure_log_v1_3', record: { id: crypto.randomUUID(), user_id: other, period_start: '2026-10-01', next_period_start: '2026-11-01', status: 'reopened', request_balances: [], current_before_rows: [], current_finalized_rows: [], carry_forward_rows: [], finalized_at: '2026-10-01T00:00:00Z', reopened_at: '2026-10-01T01:00:00Z' } }
    ];
    const staged = await call('migration/batch', { migration_id: successfulId, batch_id: 'batch_0001', digest: 'complete-snapshot', records: originals }, other);
    assert.equal(staged.data.count, 16);
    const manifest = { tables: financeTables, inventory: financeTables.map(table => ({ table, count: originals.filter(item => item.table === table).length })), batches: [{ batch_id: 'batch_0001', digest: 'complete-snapshot', count: 16 }] };
    const migrated = await call('migration/commit', { migration_id: successfulId, manifest }, other);
    assert.equal(migrated.status, 200, JSON.stringify(migrated.data)); assert.equal(migrated.data.migration.records, 16); assert.equal(migrated.data.enabled, true);
    assert.deepEqual(await call('migration/commit', { migration_id: successfulId, manifest }, other), migrated);
    assert.deepEqual((await call('tool', { capability: 'read_transactions', input: {} }, other)).data.records.map(row => [row.id, row.amount]), [[transaction, 35000]]);

  } finally { await mf?.dispose().catch(() => {}); await rm(root, { recursive: true, force: true }); }
});
