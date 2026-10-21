import { periodOperation } from './finance-periods.js';
import { financeTables, financeFields, cleanFinanceRecord, validateFinanceRecord, recordId, stable, financeError, localDate, transactionEffect, adminFeeRows, financeFilters } from '../../public/assets/finance-server-domain.js';

export class FinanceStore {
  constructor(storage) {
    this.storage = storage;
    this.sql = storage.sql;
    if (!this.sql) throw financeError('FINANCE_SQLITE_REQUIRED', 503);
    this.sql.exec('CREATE TABLE IF NOT EXISTS finance_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS finance_records (table_name TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, revision INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(table_name,id))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS finance_records_revision ON finance_records(revision)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS finance_operations (id TEXT PRIMARY KEY, digest TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS finance_migration_rows (migration_id TEXT NOT NULL, table_name TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(migration_id,table_name,id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS finance_migration_batches (migration_id TEXT NOT NULL, batch_id TEXT NOT NULL, digest TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(migration_id,batch_id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS finance_audit (sequence INTEGER PRIMARY KEY, detail TEXT NOT NULL)');
  }
  meta(key, fallback = null) { const row = this.sql.exec('SELECT value FROM finance_meta WHERE key=?', key).toArray()[0]; return row ? JSON.parse(row.value) : fallback; }
  setMeta(key, value) { this.sql.exec('INSERT INTO finance_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value)); }
  owner(userId) { const owner = this.meta('owner'); if (owner && owner !== userId) throw financeError('ACCOUNT_ISOLATION', 403); if (!owner) this.setMeta('owner', userId); }
  get(table, id) { const row = this.sql.exec('SELECT body,revision FROM finance_records WHERE table_name=? AND id=? AND deleted=0', table, id).toArray()[0]; return row ? { ...JSON.parse(row.body), _av_revision: row.revision } : null; }
  all(table, max = 10000) { const rows = this.sql.exec('SELECT body,revision FROM finance_records WHERE table_name=? AND deleted=0 ORDER BY id LIMIT ?', table, max + 1).toArray(); if (rows.length > max) throw financeError('FINANCE_QUERY_REQUIRES_PAGINATION', 413); return rows.map(row => ({ ...JSON.parse(row.body), _av_revision: row.revision })); }
  status() { return { ok: true, enabled: this.meta('enabled', false), revision: this.meta('revision', 0), defaults: this.meta('defaults', { time_zone: 'Asia/Jakarta' }), migration: this.meta('migration'), counts: this.sql.exec('SELECT table_name,COUNT(*) AS count FROM finance_records WHERE deleted=0 GROUP BY table_name').toArray() }; }
  replay(id, digest) { const row = this.sql.exec('SELECT digest,result FROM finance_operations WHERE id=?', id).toArray()[0]; if (!row) return null; if (row.digest !== digest) throw financeError('IDEMPOTENCY_CONFLICT', 409); return JSON.parse(row.result); }
  atomic(id, digest, action, detail = {}) {
    if (!/^[A-Za-z0-9_-]{16,160}$/.test(id || '')) throw financeError('REQUEST_ID_REQUIRED');
    return this.storage.transactionSync(() => {
      const prior = this.replay(id, digest); if (prior) return prior;
      const result = action();
      this.sql.exec('INSERT INTO finance_operations VALUES(?,?,?,?)', id, digest, JSON.stringify(result), new Date().toISOString());
      this.sql.exec('INSERT INTO finance_audit(detail) VALUES(?)', JSON.stringify({ at: new Date().toISOString(), request_id: id, action: detail.action || 'sync', connection: detail.connection || null, targets: detail.targets || [], status: 'complete' }));
      return result;
    });
  }
  changes(changes, owner, { migration = false, canonical = false } = {}) {
    if (!Array.isArray(changes) || !changes.length || changes.length > 100) throw financeError('INVALID_CHANGE_BATCH');
    changes = [...changes];
    for (const item of [...changes]) if (item.table === 'acms_transactions' && item.deleted) { const child = this.get('acms_transaction_classifications', item.id); if (child && !changes.some(change => change.table === 'acms_transaction_classifications' && change.id === item.id)) changes.push({ table: 'acms_transaction_classifications', id: item.id, expected_revision: child._av_revision, deleted: true }); }
    if (changes.length > 100) throw financeError('CHANGE_BATCH_TOO_LARGE');
    const overlay = new Map();
    for (const change of changes) {
      if (!financeFields[change.table] || !/^[0-9a-f-]{36}$/i.test(change.id || '')) throw financeError('INVALID_CHANGE_TARGET');
      const existing = this.sql.exec('SELECT revision FROM finance_records WHERE table_name=? AND id=?', change.table, change.id).toArray()[0];
      if (!migration && (!Number.isInteger(change.expected_revision) || change.expected_revision !== (existing?.revision || 0))) throw financeError('REVISION_CONFLICT', 409);
      if (overlay.has(change.table + ':' + change.id)) throw financeError('DUPLICATE_CHANGE_TARGET');
      const previous = this.get(change.table, change.id);
      if (!migration && !canonical && previous && change.table === 'acms_transactions' && this.all('acms_periods').some(p => p.status === 'finalized' && p.period_start <= previous.transaction_date && p.period_end >= previous.transaction_date)) throw financeError('PERIOD_FINALIZED', 409);
      let record = null;
      if (!change.deleted) {
        record = cleanFinanceRecord(change.table, change.record, owner, { migration });
        if (recordId(change.table, record, owner) !== change.id) throw financeError('RECORD_ID_MISMATCH');
      }
      overlay.set(change.table + ':' + change.id, record);
    }
    const find = (table, id) => overlay.has(table + ':' + id) ? overlay.get(table + ':' + id) : this.get(table, id);
    const periods = [...this.all('acms_periods').filter(row => !overlay.has('acms_periods:' + row.id)), ...changes.filter(row => row.table === 'acms_periods' && !row.deleted).map(row => overlay.get(row.table + ':' + row.id))];
    if (periods.filter(row => row.is_active).length > 1) throw financeError('MULTIPLE_ACTIVE_PERIODS', 409);
    for (const change of changes) {
      const row = overlay.get(change.table + ':' + change.id);
      if (row) {
        validateFinanceRecord(change.table, row, find, periods, { migration: migration || canonical });
        if (!migration && !canonical && change.table === 'acms_periods') { const before = this.get(change.table, change.id); if (before && (before.period_start !== row.period_start || before.period_end !== row.period_end)) throw financeError('CHANGE_PERIOD_THROUGH_CANONICAL_OPERATION'); }
        const unique = { acms_accounts: ['name'], acms_categories: ['name'], acms_recurring_transfers: ['name'], acms_period_balances: ['account_id', 'period_start'], acms_treasury_plans: ['account_id', 'period_start'], acms_period_debt_summary: ['period_start'], acms_period_closure_log_v1_3: ['period_start'] }[change.table];
        if (unique) { const candidates = [...this.all(change.table).filter(item => !overlay.has(change.table + ':' + recordId(change.table, item, owner))), ...changes.filter(item => item.table === change.table && !item.deleted).map(item => overlay.get(item.table + ':' + item.id))]; if (candidates.some(item => recordId(change.table, item, owner) !== change.id && unique.every(key => key === 'name' ? String(item[key]).trim().toLocaleLowerCase('id-ID') === String(row[key]).trim().toLocaleLowerCase('id-ID') : item[key] === row[key]))) throw financeError('FINANCE_UNIQUE_CONFLICT', 409); }

        if (!migration && !canonical && ['acms_periods', 'acms_period_balances'].includes(change.table) && (row.status === 'finalized' || this.get(change.table, change.id)?.status === 'finalized') && this.get(change.table, change.id)?.status !== row.status) throw financeError('FINALIZE_THROUGH_CANONICAL_OPERATION');
      } else if (!migration && !canonical) {
        if (change.table === 'acms_periods') throw financeError('DELETE_PERIOD_THROUGH_CANONICAL_OPERATION');
        const old = this.get(change.table, change.id);
        if (old && change.table === 'acms_transactions' && periods.some(p => p.status === 'finalized' && p.period_start <= old.transaction_date && p.period_end >= old.transaction_date)) throw financeError('PERIOD_FINALIZED', 409);
        if (change.table === 'acms_accounts' || change.table === 'acms_categories') {
          const keys = change.table === 'acms_accounts' ? ['from_account_id', 'to_account_id', 'account_id'] : ['category_id', 'source_category_id'];
          for (const key of keys) {
            const found = this.sql.exec(`SELECT table_name,id FROM finance_records WHERE deleted=0 AND json_extract(body,'$.${key}')=? LIMIT 1`, change.id).toArray();
            if (found.some(ref => !overlay.has(ref.table_name + ':' + ref.id) || overlay.get(ref.table_name + ':' + ref.id))) throw financeError('FINANCE_RECORD_HAS_REFERENCES', 409);
          }
        }
      }
    }
    let revision = this.meta('revision', 0);
    const applied = [];
    for (const change of changes) {
      const record = overlay.get(change.table + ':' + change.id);
      revision++;
      if (record) { record.updated_at = new Date().toISOString(); record.created_at ||= this.get(change.table, change.id)?.created_at || record.updated_at; }
      this.sql.exec('INSERT INTO finance_records VALUES(?,?,?,?,?) ON CONFLICT(table_name,id) DO UPDATE SET body=excluded.body,revision=excluded.revision,deleted=excluded.deleted', change.table, change.id, JSON.stringify(record || {}), revision, record ? 0 : 1);
      applied.push({ table: change.table, id: change.id, revision, deleted: !record, ...(record ? { record } : {}) });
    }
    this.setMeta('revision', revision);
    return { ok: true, state: 'complete', revision, changes: applied };
  }
  query(table, query = {}, range = [0, 99]) {
    if (!financeFields[table]) throw financeError('UNSUPPORTED_FINANCE_TABLE');
    const clauses = ['table_name=?', 'deleted=0'], values = [table];
    const compile = term => {
      if (term.group) return '(' + term.children.map(compile).join(term.group === 'and' ? ' AND ' : ' OR ') + ')';
      const expression = `json_extract(body,'$.${term.key}')`;
      if (term.op === 'is') return expression + ' IS NULL';
      if (term.op === 'in') { values.push(JSON.stringify(term.value)); return expression + ' IN (SELECT value FROM json_each(?))'; }
      values.push(typeof term.value === 'boolean' ? Number(term.value) : term.value);
      return expression + ({ eq: '=', neq: '!=', gte: '>=', lte: '<=', gt: '>', lt: '<' }[term.op]) + '?';
    };
    clauses.push(...financeFilters(table, query).map(compile));
    const orders = String(query.order || 'id.asc').split(',').map(order => { const [key, direction = 'asc'] = order.split('.'); if (!financeFields[table].has(key) || !/^[a-z_]+$/.test(key) || !['asc', 'desc'].includes(direction)) throw financeError('INVALID_ORDER'); return `json_extract(body,'$.${key}') ${direction.toUpperCase()}`; });
    const offset = Number(query.offset || range[0] || 0), limit = Math.min(1000, Number(query.limit || (range[1] - range[0] + 1) || 100));
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1) throw financeError('INVALID_PAGE');
    return this.sql.exec(`SELECT body,revision FROM finance_records WHERE ${clauses.join(' AND ')} ORDER BY ${orders.join(',')} LIMIT ? OFFSET ?`, ...values, limit, offset).toArray().map(row => {
      const value = { ...JSON.parse(row.body), _av_revision: row.revision };
      if (!query.select || query.select === '*') return value;
      const selected = query.select.split(','); if (selected.some(key => !financeFields[table].has(key))) throw financeError('UNSUPPORTED_FINANCE_PROJECTION');
      return Object.fromEntries([...selected, '_av_revision'].filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]]));
    });
  }
  effects(accountId, from, to) {
    let cents = 0;
    for (const row of this.sql.exec("SELECT body FROM finance_records WHERE table_name='acms_transactions' AND deleted=0 AND json_extract(body,'$.transaction_date')>=? AND json_extract(body,'$.transaction_date')<?", from, to)) cents += Math.round(transactionEffect(JSON.parse(row.body), accountId) * 100);
    return cents / 100;
  }
  opening(accountId, date, periods = this.all('acms_periods'), balances = this.all('acms_period_balances')) {
    const containing = periods.find(row => row.period_start <= date && row.period_end >= date);
    const start = containing?.period_start || date.slice(0, 7) + '-01';
    const direct = balances.find(row => row.account_id === accountId && row.period_start === start);
    let opening = direct?.opening_balance;
    if (opening == null) {
      const anchor = balances.filter(row => row.account_id === accountId && row.period_start < start).sort((a, b) => b.period_start.localeCompare(a.period_start))[0];
      if (anchor) {
        const anchorPeriod = periods.find(row => row.period_start === anchor.period_start), end = anchorPeriod?.period_end || new Date(Date.UTC(Number(anchor.period_start.slice(0, 4)), Number(anchor.period_start.slice(5, 7)), 0)).toISOString().slice(0, 10);
        const next = new Date(Date.parse(end + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
        opening = (anchor.actual_closing_balance ?? (Number(anchor.opening_balance || 0) + this.effects(accountId, anchor.period_start, next))) + this.effects(accountId, next, start);
      } else {
        const settings = this.all('acms_settings')[0], base = settings?.base_date || date;
        const basePeriod = periods.find(row => row.period_start <= base && row.period_end >= base)?.period_start || base.slice(0, 7) + '-01';
        opening = basePeriod === start ? Number(this.get('acms_accounts', accountId)?.opening_balance || 0) : 0;
      }
    }
    return opening + this.effects(accountId, start, date);
  }
  async tool(body) {
    if (!this.meta('enabled', false)) throw financeError('MIGRATION_REQUIRED', 409);
    const { capability: operation, input = {}, request_id: requestId, digest, user_id: owner } = body;
    const readMap = { read_treasury: 'acms_accounts', read_transactions: 'acms_transactions', read_categories: 'acms_categories', read_recurring: 'acms_recurring_transfers', read_periods: 'acms_periods', read_planning: 'acms_treasury_plans', read_settings: 'acms_settings', read_budget_adjustments: 'acms_treasury_budget_adjustments', read_debt: 'acms_period_debt_summary' };
    if (readMap[operation] || operation === 'read_records') {
      const dates = [input.from_date && 'transaction_date.gte.' + localDate(input.from_date), input.to_date && 'transaction_date.lte.' + localDate(input.to_date)].filter(Boolean);
      const query = { order: 'id.asc', ...(operation === 'read_transactions' && dates.length ? { and: '(' + dates.join(',') + ')' } : {}) };
      const table = readMap[operation] || input.table;
      if (!financeTables.includes(table)) throw financeError('INVALID_FINANCE_TABLE');
      const rows = this.query(table, query, [input.offset || 0, (input.offset || 0) + (input.limit || 50) - 1]);
      return { ok: true, state: 'complete', records: rows, offset: input.offset || 0, next_offset: rows.length === (input.limit || 50) ? (input.offset || 0) + rows.length : null, ...(operation === 'read_treasury' ? { defaults: this.meta('defaults', { time_zone: 'Asia/Jakarta' }) } : {}) };
    }
    if (['query', 'dashboard', 'audit_report'].includes(operation)) {
      const defaults = this.meta('defaults', { time_zone: 'Asia/Jakarta' }), today = localDate('today', defaults.time_zone);
      const periods = this.all('acms_periods'), reference = input.from_date ? localDate(input.from_date) : today;
      const period = periods.find(row => row.period_start <= reference && row.period_end >= reference) || periods.find(row => row.is_active) || periods.sort((a, b) => b.period_start.localeCompare(a.period_start))[0];
      const from = input.from_date ? localDate(input.from_date) : period?.period_start || today, to = input.to_date ? localDate(input.to_date) : period?.period_end || today;
      if (from > to) throw financeError('INVALID_DATE_RANGE');
      const accounts = this.all('acms_accounts'), balances = this.all('acms_period_balances'), plans = this.all('acms_treasury_plans'), adjustments = this.all('acms_treasury_budget_adjustments');
      let count = 0, incomeCents = 0, expenseCents = 0;
      const effects = Object.fromEntries(accounts.map(account => [account.id, 0])), spent = { ...effects }, signatures = new Map();
      for (const row of this.sql.exec("SELECT body FROM finance_records WHERE table_name='acms_transactions' AND deleted=0 AND json_extract(body,'$.transaction_date')>=? AND json_extract(body,'$.transaction_date')<=?", from, to)) {
        const tx = JSON.parse(row.body); count++;
        if (['income', 'dividend_income'].includes(tx.transaction_type)) incomeCents += Math.round(tx.amount * 100);
        if (tx.transaction_type === 'expense') expenseCents += Math.round(tx.amount * 100);
        if (tx.transaction_type === 'expense' && tx.from_account_id) spent[tx.from_account_id] = (spent[tx.from_account_id] || 0) + Math.round(tx.amount * 100);
        const signature = stable([tx.transaction_date, tx.transaction_type, tx.amount, tx.from_account_id, tx.to_account_id, tx.purpose]);
        if (!signatures.has(signature)) signatures.set(signature, []);
        signatures.get(signature).push(tx.id);
        for (const account of accounts) effects[account.id] += Math.round(transactionEffect(tx, account.id) * 100);
      }
      const treasury = accounts.map(account => {
        const balance = balances.find(row => row.account_id === account.id && row.period_start === from);
        return { id: account.id, name: account.name, main_budget: defaults.treasury_id === account.id && account.planning_mode === 'budget' && account.active !== false, opening_balance: this.opening(account.id, from, periods, balances), mutation: effects[account.id] / 100, theoretical_balance: this.opening(account.id, from, periods, balances) + effects[account.id] / 100, actual_balance: balance?.actual_closing_balance ?? null, actual_balance_date: balance?.actual_balance_date || null, planning: (() => { const selected = periods.find(p => p.period_start <= from && p.period_end >= from), plan = plans.find(row => row.account_id === account.id && row.period_start === selected?.period_start), budget = account.planning_mode === 'budget' && plan?.budget_is_set ? plan.budget_amount : null, total = adjustments.filter(row => row.account_id === account.id && row.target_period_start === selected?.period_start).reduce((sum, row) => sum + Math.round(row.adjustment_amount * 100), 0) / 100; const expense = selected ? this.sql.exec("SELECT COALESCE(SUM(ROUND(json_extract(body,'$.amount')*100)),0) AS amount FROM finance_records WHERE table_name='acms_transactions' AND deleted=0 AND json_extract(body,'$.transaction_type')='expense' AND json_extract(body,'$.from_account_id')=? AND json_extract(body,'$.transaction_date')>=? AND json_extract(body,'$.transaction_date')<=?", account.id, selected.period_start, selected.period_end).toArray()[0].amount / 100 : null; return { period_start: selected?.period_start || null, original_budget: budget, budget_adjustments: budget === null ? null : total, effective_budget: budget === null ? null : Math.max(0, budget + total), spent: expense, remaining_budget: budget === null ? null : Math.max(0, budget + total) - expense, potential_income: plan?.potential_income_is_set ? plan.potential_income_amount : null }; })() };
      });
      const duplicates = [...signatures.values()].filter(ids => ids.length > 1);
      const reconciliation = treasury.filter(row => row.actual_balance !== null && row.actual_balance_date >= from && row.actual_balance_date <= to).map(row => { const next = new Date(Date.parse(row.actual_balance_date + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10), recomputed = row.opening_balance + this.effects(row.id, from, next); return { account_id: row.id, actual_balance_date: row.actual_balance_date, recorded_actual_balance: row.actual_balance, recomputed_balance_at_observation: recomputed, difference: Math.round((row.actual_balance - recomputed) * 100) / 100 }; });
      const result = { ok: true, state: 'complete', revision: this.meta('revision', 0), period: { from, to, time_zone: defaults.time_zone }, transaction_count: count, income: incomeCents / 100, expense: expenseCents / 100, cashflow: (incomeCents - expenseCents) / 100, treasury, defaults, reconciliation, duplicate_candidates: duplicates.slice(0, 50), duplicate_candidates_has_more: duplicates.length > 50 };
      if (operation === 'audit_report') result.report_comparison = ['income', 'expense', 'cashflow'].filter(name => input[name] !== undefined).map(name => ({ field: name, supplied_report: input[name], recomputed: result[name], difference: Math.round((input[name] - result[name]) * 100) / 100 }));
      return result;
    }
    const replay = this.replay(requestId, digest); if (replay) return replay;
    const defaults = this.meta('defaults', { time_zone: 'Asia/Jakarta' }), changes = [], today = localDate('today', defaults.time_zone);
    const periods = this.all('acms_periods'), period = periods.find(row => row.period_start <= today && row.period_end >= today) || periods.find(row => row.is_active);
    const change = (table, row, before = null) => { changes.push({ table, id: recordId(table, row, owner), expected_revision: before?._av_revision || 0, record: row }); };
    const requireRow = (table, id) => { const row = this.get(table, id); if (!row) throw financeError('FINANCE_RECORD_NOT_FOUND', 404); return row; };
    const expected = row => { if (input.expected_revision !== undefined && (!Number.isInteger(input.expected_revision) || input.expected_revision !== row._av_revision)) throw financeError('EXPECTED_REVISION_REQUIRED', 409); };
    if (['create_transaction', 'update_transaction'].includes(operation)) {
      const before = operation === 'update_transaction' ? requireRow('acms_transactions', input.transaction_id) : null;
      if (before) expected(before);
      const row = { ...(before || {}), ...input, id: before?.id || body.record_id, user_id: owner };
      delete row.transaction_id; delete row.expected_revision; delete row._av_revision;
      row.transaction_date = localDate(row.transaction_date || 'today', defaults.time_zone);
      const accounts = this.all('acms_accounts').filter(account => account.active !== false);
      const main = accounts.find(account => account.id === defaults.treasury_id && account.planning_mode === 'budget');
      if (row.transaction_type === 'expense' && !row.from_account_id && main) row.from_account_id = main.id;
      const missing = ['expense', 'debt_payment', 'loan_given', 'transfer'].includes(row.transaction_type) && !row.from_account_id || ['income', 'debt_increase', 'receivable_payment', 'dividend_income', 'valuation', 'transfer'].includes(row.transaction_type) && !row.to_account_id;
      if (missing) return { ok: true, state: 'needs_account', records: accounts, defaults, message: 'Pilih kantong untuk transaksi ini. Kantong Budget utama hanya dapat diatur di aplikasi.' };
      for (const id of [row.from_account_id, row.to_account_id].filter(Boolean)) if (!accounts.some(account => account.id === id)) throw financeError('TREASURY_NOT_ACTIVE', 409);
      row.category_id ||= defaults.category_id || null;
      row.valuation_direction ??= 1; row.compliance_status ||= 'Patuh';
      if (row.transaction_type === 'valuation') { const account = requireRow('acms_accounts', row.to_account_id); if (account.kind !== 'investment') throw financeError('VALUATION_REQUIRES_INVESTMENT'); const through = new Date(Date.parse(row.transaction_date + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10); const value = this.opening(account.id, row.transaction_date) + this.effects(account.id, row.transaction_date, through) - (before && before.transaction_date === row.transaction_date ? transactionEffect(before, account.id) : 0); if (value <= 0 || value + transactionEffect(row, account.id) < 0) throw financeError('INVALID_INVESTMENT_VALUATION'); }
      const related = before?.admin_fee_id ? [requireRow('acms_transactions', before.admin_fee_id)] : [];
      for (const item of await adminFeeRows(row, before, related)) change('acms_transactions', item, this.get('acms_transactions', item.id));
      const mapping = row.transaction_type === 'expense' && row.category_id ? this.get('acms_category_classifications', row.category_id) : null, priorClass = this.get('acms_transaction_classifications', row.id);
      if (mapping && (mapping.spending_character_id || mapping.planning_status_id)) change('acms_transaction_classifications', { user_id: owner, transaction_id: row.id, source_category_id: row.category_id, spending_character_id: mapping.spending_character_id || null, planning_status_id: mapping.planning_status_id || null }, priorClass);
      else if (priorClass) changes.push({ table: 'acms_transaction_classifications', id: row.id, expected_revision: priorClass._av_revision, deleted: true });
    } else if (operation === 'delete_transaction') {
      const row = requireRow('acms_transactions', input.transaction_id); expected(row);
      if (row.admin_parent_id) throw financeError('DELETE_FEE_THROUGH_PARENT');
      for (const item of [row, ...(row.admin_fee_id ? [requireRow('acms_transactions', row.admin_fee_id)] : [])]) changes.push({ table: 'acms_transactions', id: item.id, expected_revision: item._av_revision, deleted: true });
    } else if (['create_treasury', 'create_category', 'create_recurring'].includes(operation)) {
      const table = { create_treasury: 'acms_accounts', create_category: 'acms_categories', create_recurring: 'acms_recurring_transfers' }[operation];
      const existing = this.all(table).find(row => String(row.name).trim().toLocaleLowerCase('id-ID') === String(input.name).trim().toLocaleLowerCase('id-ID'));
      if (existing) return this.atomic(requestId, digest, () => ({ ok: true, state: 'complete', revision: this.meta('revision', 0), records: [existing], changes: [] }), { action: operation, connection: body.connection, targets: [existing.id] });
      change(table, { ...input, name: String(input.name || '').trim().replace(/\s+/g, ' '), id: body.record_id, user_id: owner, active: true, ...(table === 'acms_accounts' ? { opening_balance: 0, sort_order: 0 } : {}) });
    } else if (['update_treasury', 'set_treasury_active', 'update_category', 'update_recurring', 'delete_recurring'].includes(operation)) {
      const table = operation.includes('treasury') ? 'acms_accounts' : operation.includes('category') ? 'acms_categories' : 'acms_recurring_transfers';
      const id = input.account_id || input.category_id || input.recurring_id, before = requireRow(table, id); expected(before);
      if (operation === 'delete_recurring') changes.push({ table, id, expected_revision: before._av_revision, deleted: true });
      else { const row = { ...before, ...input }; for (const key of ['account_id', 'category_id', 'recurring_id', 'expected_revision', '_av_revision']) delete row[key]; change(table, row, before); }
    } else if (['set_opening_balance', 'set_actual_balance'].includes(operation)) {
      if (!period) throw financeError('PERIOD_REQUIRED', 409);
      const existing = this.query('acms_period_balances', { account_id: 'eq.' + input.account_id, period_start: 'eq.' + period.period_start }, [0, 0])[0];
      if (existing) expected(existing);
      const row = { ...(existing || { id: body.record_id, opening_balance: this.opening(input.account_id, period.period_start), status: 'draft', source: 'manual' }), user_id: owner, account_id: input.account_id, period_start: period.period_start };
      delete row._av_revision;
      if (operation === 'set_opening_balance') row.opening_balance = input.amount;
      else { row.actual_closing_balance = input.amount; row.actual_balance_date = input.actual_balance_date; }
      change('acms_period_balances', row, existing);
    } else if (operation === 'delete_category') {
      const row = requireRow('acms_categories', input.category_id); expected(row);
      for (const mapping of this.query('acms_category_classifications', { category_id: 'eq.' + row.id })) changes.push({ table: 'acms_category_classifications', id: recordId('acms_category_classifications', mapping, owner), expected_revision: mapping._av_revision, deleted: true });
      changes.push({ table: 'acms_categories', id: row.id, expected_revision: row._av_revision, deleted: true });
    } else if (operation === 'adjust_budget') {
      if (!period) throw financeError('PERIOD_REQUIRED', 409);
      const account = requireRow('acms_accounts', input.account_id), target = localDate(input.target_period_start), nextStart = new Date(Date.parse(period.period_end + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
      if (![period.period_start, nextStart].includes(target)) throw financeError('INVALID_ADJUSTMENT_PERIOD');
      const plans = this.all('acms_treasury_plans'), targetPlan = plans.find(row => row.account_id === account.id && row.period_start === target), activePlan = plans.find(row => row.account_id === account.id && row.period_start === period.period_start);
      const original = target === period.period_start ? account.planning_mode === 'budget' && targetPlan?.budget_is_set ? targetPlan.budget_amount : null : targetPlan?.budget_is_set ? targetPlan.budget_amount : activePlan?.budget_is_set ? activePlan.budget_amount : null;
      if (original == null) throw financeError('ORIGINAL_BUDGET_REQUIRED', 409);
      const adjustments = this.all('acms_treasury_budget_adjustments').filter(row => row.account_id === account.id && row.target_period_start === target).reduce((sum, row) => sum + Math.round(row.adjustment_amount * 100), 0);
      const amount = input.adjustment_amount;
      if (typeof amount !== 'number' || !Number.isFinite(amount) || Math.abs(amount) < 0.01 || Math.round(amount * 100) / 100 !== amount || Math.round(original * 100) + adjustments + Math.round(amount * 100) < 0) throw financeError('INVALID_BUDGET_ADJUSTMENT');
      change('acms_treasury_budget_adjustments', { id: body.record_id, user_id: owner, account_id: account.id, target_period_start: target, source_period_start: period.period_start, adjustment_amount: amount, reason: String(input.reason || '').trim().slice(0, 500) });
    } else if (operation === 'set_planning') {
      if (!period) throw financeError('PERIOD_REQUIRED', 409);
      const account = requireRow('acms_accounts', input.account_id); expected(account);
      const existing = this.query('acms_treasury_plans', { account_id: 'eq.' + account.id, period_start: 'eq.' + period.period_start }, [0, 0])[0];
      if (existing && input.expected_plan_revision !== undefined && input.expected_plan_revision !== existing._av_revision) throw financeError('EXPECTED_PLAN_REVISION_REQUIRED', 409);
      const row = { ...(existing || { id: body.record_id, budget_amount: 0, budget_is_set: false, potential_income_amount: 0, potential_income_is_set: false }), user_id: owner, account_id: account.id, period_start: period.period_start };
      for (const key of ['budget_amount', 'budget_is_set', 'potential_income_amount', 'potential_income_is_set']) if (input[key] !== undefined) row[key] = input[key];
      if (input.budget_amount !== undefined && input.budget_is_set === undefined) row.budget_is_set = true;
      if (input.potential_income_amount !== undefined && input.potential_income_is_set === undefined) row.potential_income_is_set = true;
      const mode = input.mode || account.planning_mode || 'non_budget';
      if (mode === 'budget' && !row.budget_is_set) throw financeError('BUDGET_AMOUNT_REQUIRED');
      if (mode !== 'budget') row.budget_is_set = false;
      if (!row.potential_income_is_set) row.potential_income_amount = 0;
      delete row._av_revision; const updated = { ...account, planning_mode: mode }; delete updated._av_revision;
      change('acms_accounts', updated, account); change('acms_treasury_plans', row, existing);
    } else throw financeError('UNSUPPORTED_FINANCE_CAPABILITY', 501);
    return this.atomic(requestId, digest, () => {
      const result = this.changes(changes, owner);
      if (['create_transaction', 'update_transaction'].includes(operation)) {
        const ids = new Set(changes.flatMap(change => [change.record?.from_account_id, change.record?.to_account_id]).filter(Boolean));
        result.treasury = [...ids].map(id => { const account = this.get('acms_accounts', id); return { id, name: account.name }; });
      }
      return result;
    }, { action: operation, connection: body.connection, targets: changes.map(row => row.id) });
  }
  nativeRpc(body) {
    if (!this.meta('enabled', false)) throw financeError('MIGRATION_REQUIRED', 409);
    if (['acms_check_reopen_period_v1_4', 'acms_preview_period_split_v1_4', 'acms_period_delete_preview_v1_4'].includes(body.name)) return periodOperation(this, body);
    return this.atomic(body.request_id, body.digest, () => {
      if(body.input?.expected_revision!==undefined&&body.input.expected_revision!==this.meta('revision',0))throw financeError('REVISION_CONFLICT',409);
      return periodOperation(this, body);
    }, { action: body.name });
  }
  async run(path, body) {
    this.owner(body.user_id);
    if (path === '/finance/status') return this.status();
    if (path === '/finance/activity') return { ok: true, activity: this.sql.exec('SELECT detail FROM finance_audit ORDER BY sequence DESC LIMIT 50').toArray().map(row => JSON.parse(row.detail)) };
    if (path === '/finance/tool') return this.tool(body);
    if (path === '/finance/native/rpc') return this.nativeRpc(body);
    if (path === '/finance/native/query-batch') {
      if (!this.meta('enabled', false)) throw financeError('MIGRATION_REQUIRED', 409);
      if (!Array.isArray(body.queries) || !body.queries.length || body.queries.length > 8) throw financeError('INVALID_QUERY_BATCH');
      return { data: body.queries.map(item => this.query(item.table, item.query, item.range)), revision:this.meta('revision',0) };
    }
    if (path === '/finance/native/query') { if (!this.meta('enabled', false)) throw financeError('MIGRATION_REQUIRED', 409); return { data: this.query(body.table, body.query, body.range), revision:this.meta('revision',0) }; }
    if (path === '/finance/enable-empty') {
      if (!body.legacy_checked_empty) throw financeError('MIGRATION_REQUIRED', 409);
      this.setMeta('enabled', true); return this.status();
    }
    if (path === '/finance/pull') {
      const after = Number(body.after || 0), limit = Math.min(200, Math.max(1, Number(body.limit || 100)));
      if (!Number.isSafeInteger(after) || after < 0) throw financeError('INVALID_CURSOR');
      const rows = []; let bytes = 0, hasMore = false;
      for (const row of this.sql.exec('SELECT * FROM finance_records WHERE revision>? ORDER BY revision LIMIT ?', after, limit + 1)) { if (rows.length >= limit || rows.length && bytes + row.body.length > 700000) { hasMore = true; break; } rows.push(row); bytes += row.body.length; }
      return { ok: true, enabled: this.meta('enabled', false), changes: rows.map(row => ({ table: row.table_name, id: row.id, revision: row.revision, deleted: !!row.deleted, ...(!row.deleted ? { record: JSON.parse(row.body) } : {}) })), cursor: rows.at(-1)?.revision || after, has_more: hasMore, revision: this.meta('revision', 0) };
    }
    if (path === '/finance/push') {
      if (!this.meta('enabled', false)) throw financeError('MIGRATION_REQUIRED', 409);
      return this.atomic(body.request_id, body.digest, () => {
        if(body.expected_revision!==undefined&&body.expected_revision!==this.meta('revision',0))throw financeError('REVISION_CONFLICT',409);
        return this.changes(body.changes, body.user_id);
      }, { action: body.action, connection: body.connection, targets: (body.changes || []).map(row => row.id) });
    }
    if (path === '/finance/defaults') {
      const d = body.defaults;
      if (!d || Object.keys(d).some(key => !['treasury_id', 'category_id', 'time_zone'].includes(key))) throw financeError('INVALID_DEFAULTS');
      for (const [field, table] of [['treasury_id', 'acms_accounts'], ['category_id', 'acms_categories']]) if (d[field] && !this.get(table, d[field])) throw financeError('DEFAULT_RECORD_NOT_FOUND');
      if (d.time_zone) try { new Intl.DateTimeFormat('en', { timeZone: d.time_zone }); } catch { throw financeError('INVALID_TIME_ZONE'); }
      if (d.treasury_id) { const account = this.get('acms_accounts', d.treasury_id); if (account.planning_mode !== 'budget' || account.active === false) throw financeError('MAIN_TREASURY_REQUIRES_ACTIVE_BUDGET', 409); }
      this.setMeta('defaults', { time_zone: 'Asia/Jakarta', ...this.meta('defaults', {}), ...d }); return this.status();
    }
    if (path === '/finance/migration/batch') {
      const { migration_id: migrationId, batch_id: batchId, digest, records } = body;
      if (!/^[0-9a-f-]{36}$/i.test(migrationId || '') || !/^[A-Za-z0-9_-]{1,100}$/.test(batchId || '') || !Array.isArray(records) || records.length > 100) throw financeError('INVALID_MIGRATION_BATCH');
      return this.storage.transactionSync(() => {
        const old = this.sql.exec('SELECT digest FROM finance_migration_batches WHERE migration_id=? AND batch_id=?', migrationId, batchId).toArray()[0];
        if (old) { if (old.digest !== digest) throw financeError('MIGRATION_SOURCE_CHANGED', 409); return { ok: true, state: 'staged', duplicate: true, digest, batch_id: batchId, count: this.sql.exec('SELECT count FROM finance_migration_batches WHERE migration_id=? AND batch_id=?', migrationId, batchId).toArray()[0].count }; }
        for (const item of records) {
          const record = cleanFinanceRecord(item.table, item.record, body.user_id, { migration: true }), id = recordId(item.table, record, body.user_id);
          this.sql.exec('INSERT INTO finance_migration_rows VALUES(?,?,?,?) ON CONFLICT(migration_id,table_name,id) DO UPDATE SET body=excluded.body', migrationId, item.table, id, JSON.stringify(record));
        }
        this.sql.exec('INSERT INTO finance_migration_batches VALUES(?,?,?,?)', migrationId, batchId, digest, records.length);
        this.setMeta('migration', { id: migrationId, state: 'staged', updated_at: new Date().toISOString() });
        return { ok: true, state: 'staged', digest, batch_id: batchId, count: records.length };
      });
    }
    if (path === '/finance/migration/commit') {
      return this.storage.transactionSync(() => {
        if (this.meta('migration')?.id === body.migration_id && this.meta('migration')?.state === 'complete') return this.status();
        const batches = this.sql.exec('SELECT batch_id,digest,count FROM finance_migration_batches WHERE migration_id=? ORDER BY batch_id', body.migration_id).toArray();
        if (stable(batches) !== stable(body.manifest?.batches) || !Array.isArray(body.manifest?.tables) || stable([...body.manifest.tables].sort()) !== stable([...financeTables].sort())) throw financeError('MIGRATION_MANIFEST_MISMATCH', 409);
        if (body.manifest.inventory) { const counts = this.sql.exec('SELECT table_name,COUNT(*) AS count FROM finance_migration_rows WHERE migration_id=? GROUP BY table_name', body.migration_id).toArray(); if (financeTables.some(table => (counts.find(row => row.table_name === table)?.count || 0) !== body.manifest.inventory.find(row => row.table === table)?.count)) throw financeError('MIGRATION_TABLE_COUNT_MISMATCH', 409); }
        const conflicts = this.sql.exec('SELECT m.table_name,m.id FROM finance_migration_rows m JOIN finance_records r ON m.table_name=r.table_name AND m.id=r.id WHERE m.migration_id=? AND r.deleted=0 AND m.body<>r.body LIMIT 21', body.migration_id).toArray();
        if (conflicts.length) return { ok: false, state: 'conflict', conflicts: conflicts.slice(0, 20), has_more: conflicts.length > 20 };
        const find = (table, id) => { const staged = this.sql.exec('SELECT body FROM finance_migration_rows WHERE migration_id=? AND table_name=? AND id=?', body.migration_id, table, id).toArray()[0]; return staged ? JSON.parse(staged.body) : this.get(table, id); };
        const stagedPeriods = this.sql.exec('SELECT body FROM finance_migration_rows WHERE migration_id=? AND table_name=?', body.migration_id, 'acms_periods').toArray().map(row => JSON.parse(row.body));
        const periods = [...this.all('acms_periods').filter(row => !stagedPeriods.some(p => p.id === row.id)), ...stagedPeriods];
        let revision = this.meta('revision', 0), count = 0;
        for (const item of this.sql.exec('SELECT * FROM finance_migration_rows WHERE migration_id=?', body.migration_id)) {
          const row = JSON.parse(item.body); validateFinanceRecord(item.table_name, row, find, periods, { migration: true });
          if (!this.get(item.table_name, item.id)) { revision++; this.sql.exec('INSERT INTO finance_records VALUES(?,?,?,?,0) ON CONFLICT(table_name,id) DO UPDATE SET body=excluded.body,revision=excluded.revision,deleted=0', item.table_name, item.id, item.body, revision); }
          count++;
        }
        if (count !== batches.reduce((sum, batch) => sum + batch.count, 0)) throw financeError('MIGRATION_COUNT_MISMATCH', 409);
        this.setMeta('revision', revision); this.setMeta('enabled', true); this.setMeta('migration', { id: body.migration_id, state: 'complete', records: count, verified_at: new Date().toISOString(), legacy_backup_retained: true });
        return this.status();
      });
    }
    throw financeError('UNSUPPORTED_FINANCE_OPERATION', 404);
  }
}
