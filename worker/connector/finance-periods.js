import { financeError, localDate, recordId, stable, transactionEffect } from '../../public/assets/finance-server-domain.js';
const shift = (date, days) => new Date(Date.parse(localDate(date) + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const monthEnd = date => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).toISOString().slice(0, 10);
export function periodOperation(store, body) {
  const { name, input: p = {}, user_id: owner } = body, periods = store.all('acms_periods'), balances = store.all('acms_period_balances'), closures = store.all('acms_period_closure_log_v1_3');
  const transactions = store.all('acms_transactions'), accounts = store.all('acms_accounts'), changes = new Map();
  const save = (table, row) => { const id = recordId(table, row, owner), before = store.get(table, id); const value = { ...row, user_id: owner }; delete value._av_revision; changes.set(table + ':' + id, { table, id, expected_revision: before?._av_revision || 0, record: value }); return value; };
  const remove = (table, row) => changes.set(table + ':' + recordId(table, row, owner), { table, id: recordId(table, row, owner), expected_revision: row._av_revision, deleted: true });
  const fresh = extra => ({ id: crypto.randomUUID(), user_id: owner, ...extra });
  const period = start => { localDate(start); const row = periods.find(item => item.period_start === start); if (!row) throw financeError('PERIOD_NOT_FOUND', 404); return row; };
  const draft = row => { if (row.status === 'finalized') throw financeError('PERIOD_FINALIZED', 409); };
  const inside = (tx, row) => row && tx.transaction_date >= row.period_start && tx.transaction_date <= row.period_end;
  const apply = result => ({ data: result, ...(changes.size ? store.changes([...changes.values()], owner, { canonical: true }) : { ok: true, state: 'complete' }) });
  const reopenCheck = current => {
    const log = closures.find(row => row.period_start === current.period_start && row.status === 'finalized');
    const no = reason => ({ can_reopen: false, reason });
    if (!log) return no('Log finalisasi tidak ditemukan.');
    if (periods.some(row => row.period_start > current.period_start && row.status === 'finalized')) return no('Periode setelahnya sudah ditutup.');
    const next = periods.find(row => row.period_start === log.next_period_start);
    if (transactions.some(tx => inside(tx, next))) return no('Periode berikutnya sudah memiliki transaksi.');
    const rows = balances.filter(row => row.period_start === log.next_period_start);
    if (!Array.isArray(log.carry_forward_rows) || rows.length !== log.carry_forward_rows.length) return no('Saldo berikutnya telah berubah.');
    for (const expected of log.carry_forward_rows) {
      const actual = rows.find(row => row.id === expected.id);
      if (!actual || actual.account_id !== expected.account_id || actual.opening_balance !== expected.opening_balance || actual.actual_closing_balance != null || actual.status !== 'draft' || actual.source !== 'carry_forward') return no('Carry-forward berbeda dengan log finalisasi.');
    }
    return { can_reopen: true, reason: 'Carry-forward terverifikasi.', next_period_start: log.next_period_start };
  };
  if (name === 'acms_ensure_period_for_date_v1_4') {
    const date = localDate(p.p_date || 'today', store.meta('defaults', {}).time_zone || 'Asia/Jakarta');
    let current = periods.find(row => inside({ transaction_date: date }, row)), created = false;
    for (const row of periods) if (row.is_active && row.id !== current?.id) save('acms_periods', { ...row, is_active: false });
    if (!current) {
      let start = date.slice(0, 7) + '-01', end = monthEnd(date);
      for (const row of periods) { if (row.period_end < date && row.period_end >= start) start = shift(row.period_end, 1); if (row.period_start > date && row.period_start <= end) end = shift(row.period_start, -1); }
      current = fresh({ period_start: start, period_end: end, status: 'draft', period_kind: start.endsWith('-01') && end === monthEnd(start) ? 'regular' : 'transition', is_active: true, opening_source: 'manual' }); created = true;
    }
    if (!current.is_active || created) save('acms_periods', { ...current, is_active: true });
    return apply({ ...current, is_active: true, created });
  }
  if (name === 'acms_check_reopen_period_v1_4') return { data: reopenCheck(period(p.p_period_start)) };
  if (name === 'acms_finalize_period_v1_4') {
    const current = period(p.p_period_start); draft(current);
    localDate(p.p_next_period_start);
    if (shift(current.period_end, 1) !== p.p_next_period_start || !Array.isArray(p.p_balances) || !p.p_balances.length) throw financeError('INVALID_FINALIZATION');
    if (periods.some(row => row.period_start > current.period_start && row.status === 'finalized')) throw financeError('LATER_PERIOD_FINALIZED', 409);
    const nextStart = p.p_next_period_start;
    let next = periods.find(row => row.period_start === nextStart);
    if (!next) {
      let end = monthEnd(nextStart); for (const row of periods) if (row.period_start > nextStart && row.period_start <= end) end = shift(row.period_start, -1);
      next = fresh({ period_start: nextStart, period_end: end, status: 'draft', period_kind: nextStart.endsWith('-01') && end === monthEnd(nextStart) ? 'regular' : 'transition', opening_source: 'carry_forward', source_period_start: current.period_start });
    }
    draft(next);
    if (transactions.some(tx => inside(tx, next)) || balances.some(row => row.period_start === nextStart)) throw financeError('NEXT_PERIOD_HAS_DATA', 409);
    const seen = new Set(), beforeRows = [], currentRows = [], carryRows = [], now = new Date().toISOString();
    for (const item of p.p_balances) {
      if (seen.has(item.account_id) || !accounts.some(row => row.id === item.account_id)) throw financeError('INVALID_FINALIZATION_TREASURY'); seen.add(item.account_id);
      for (const field of ['opening_balance', 'actual_closing_balance', 'theoretical_closing_balance']) if (item[field] != null && (typeof item[field] !== 'number' || !Number.isFinite(item[field]))) throw financeError('INVALID_AMOUNT');
      const before = balances.find(row => row.account_id === item.account_id && row.period_start === current.period_start);
      const opening = Number(item.opening_balance || 0), actual = item.actual_closing_balance == null || item.actual_closing_balance === '' ? Number(item.theoretical_closing_balance ?? opening) : Number(item.actual_closing_balance);
      beforeRows.push({ account_id: item.account_id, existed: Boolean(before), row: before || null });
      const finalized = save('acms_period_balances', { ...(before || fresh({})), user_id: owner, account_id: item.account_id, period_start: current.period_start, opening_balance: opening, actual_closing_balance: actual, actual_balance_date: current.period_end, status: 'finalized', source: before?.source || 'manual', notes: '', finalized_at: now });
      const carry = save('acms_period_balances', fresh({ account_id: item.account_id, period_start: nextStart, opening_balance: actual, actual_closing_balance: null, status: 'draft', source: 'carry_forward', source_period_start: current.period_start, source_period_deleted: false, notes: '', actual_balance_date: null }));
      currentRows.push(finalized); carryRows.push(carry);
    }
    if (accounts.filter(row => row.active !== false).some(row => !seen.has(row.id))) throw financeError('ALL_ACTIVE_TREASURIES_REQUIRED');
    save('acms_period_closure_log_v1_3', { ...(closures.find(row => row.period_start === current.period_start) || fresh({})), period_start: current.period_start, next_period_start: nextStart, status: 'finalized', request_balances: p.p_balances, current_before_rows: beforeRows, current_finalized_rows: currentRows, carry_forward_rows: carryRows, finalized_at: now, reopened_at: null });
    for (const row of periods) if (row.id !== current.id && row.id !== next.id && row.is_active) save('acms_periods', { ...row, is_active: false });
    save('acms_periods', { ...current, status: 'finalized', is_active: false }); save('acms_periods', { ...next, is_active: true, opening_source: 'carry_forward', source_period_start: current.period_start });
    return apply({ period_start: current.period_start, period_end: current.period_end, next_period_start: nextStart, next_period_end: next.period_end, accounts_processed: seen.size });
  }
  if (name === 'acms_reopen_period_v1_4') {
    const current = period(p.p_period_start), check = reopenCheck(current);
    if (!check.can_reopen) throw financeError('PERIOD_REOPEN_BLOCKED', 409);
    const log = closures.find(row => row.period_start === current.period_start && row.status === 'finalized');
    for (const item of log.carry_forward_rows) remove('acms_period_balances', store.get('acms_period_balances', item.id));
    for (const item of log.current_before_rows) {
      if (item.existed) save('acms_period_balances', item.row);
      else { const row = balances.find(row => row.account_id === item.account_id && row.period_start === current.period_start); if (row) remove('acms_period_balances', row); }
    }
    save('acms_period_closure_log_v1_3', { ...log, status: 'reopened', reopened_at: new Date().toISOString() });
    for (const row of periods) if (row.id !== current.id && row.is_active) save('acms_periods', { ...row, is_active: false });
    save('acms_periods', { ...current, status: 'draft', is_active: true });
    return apply({ period_start: current.period_start, carry_forward_rows_deleted: log.carry_forward_rows.length, current_rows_restored: log.current_before_rows.length });
  }
  if (['acms_preview_period_split_v1_4', 'acms_split_active_period_v1_4'].includes(name)) {
    const current = period(p.p_old_period_start); draft(current); const start = localDate(p.p_new_start), end = localDate(p.p_new_end);
    if (start < current.period_start || end > current.period_end || end < start) throw financeError('INVALID_PERIOD_SPLIT');
    const segment = (start, end) => ({ start, end, transaction_count: transactions.filter(tx => tx.transaction_date >= start && tx.transaction_date <= end).length });
    const preview = { old_period: { start: current.period_start, end: current.period_end, status: current.status }, before_period: start > current.period_start ? segment(current.period_start, shift(start, -1)) : null, active_period: segment(start, end), after_period: end < current.period_end ? segment(shift(end, 1), current.period_end) : null, opening_balance_date: shift(start, -1), has_gap: false, has_overlap: false };
    if (name === 'acms_preview_period_split_v1_4') return { data: preview };
    for (const row of periods) if (row.is_active && row.id !== current.id) save('acms_periods', { ...row, is_active: false });
    let inserted = 0;
    if (start === current.period_start) save('acms_periods', { ...current, period_end: end, period_kind: start.endsWith('-01') && end === monthEnd(start) ? 'regular' : 'transition', is_active: true });
    else {
      const items = p.p_opening_balances, active = accounts.filter(row => row.active !== false);
      if (!Array.isArray(items) || items.length !== active.length || new Set(items.map(row => row.account_id)).size !== items.length || active.some(row => !items.some(item => item.account_id === row.id))) throw financeError('ALL_ACTIVE_TREASURIES_REQUIRED');
      save('acms_periods', { ...current, period_end: shift(start, -1), period_kind: 'transition', is_active: false });
      const source = items.some(row => row.source === 'manual') ? 'manual' : items.length && items.every(row => row.source === 'actual') ? 'actual' : 'calculated';
      save('acms_periods', fresh({ period_start: start, period_end: end, status: 'draft', period_kind: 'transition', is_active: true, opening_source: source, source_period_start: current.period_start, source_period_deleted: false }));
      for (const item of items) { save('acms_period_balances', fresh({ account_id: item.account_id, period_start: start, opening_balance: item.opening_balance, actual_closing_balance: null, status: 'draft', source: ['manual', 'actual', 'calculated'].includes(item.source) ? item.source : 'calculated', source_period_start: current.period_start, source_period_deleted: false, actual_balance_date: null, notes: '' })); inserted++; }
    }
    if (end < current.period_end) save('acms_periods', fresh({ period_start: shift(end, 1), period_end: current.period_end, status: 'draft', period_kind: 'transition', is_active: false, opening_source: 'calculated', source_period_start: start }));
    return apply({ ...preview, applied: true, opening_balance_rows_written: inserted });
  }
  if (['acms_period_delete_preview_v1_4', 'acms_delete_periods_v1_4'].includes(name)) {
    if (!['all', 'active', 'range'].includes(p.p_mode)) throw financeError('INVALID_PERIOD_DELETE_MODE');
    if (p.p_mode === 'active') localDate(p.p_active_start);
    if (p.p_mode === 'range' && (localDate(p.p_to_start) < localDate(p.p_from_start))) throw financeError('INVALID_DATE_RANGE');
    const selected = periods.filter(row => p.p_mode === 'all' || p.p_mode === 'active' && row.period_start === p.p_active_start || p.p_mode === 'range' && row.period_start >= p.p_from_start && row.period_start <= p.p_to_start);
    if (!selected.length) return { data: { mode: p.p_mode, periods: [], total_rows: 0, reason: 'no_data', applied: false } };
    const starts = new Set(selected.map(row => row.period_start)), deletedTx = transactions.filter(row => p.p_mode === 'all' || selected.some(period => inside(row, period))), ids = new Set(deletedTx.map(row => row.id));
    const classes = store.all('acms_transaction_classifications').filter(row => p.p_mode === 'all' || ids.has(row.transaction_id)), deletedBalances = balances.filter(row => p.p_mode === 'all' || starts.has(row.period_start)), debts = store.all('acms_period_debt_summary').filter(row => p.p_mode === 'all' || starts.has(row.period_start)), logs = closures.filter(row => p.p_mode === 'all' || starts.has(row.period_start));
    const total = deletedTx.length + classes.length + deletedBalances.length + debts.length + logs.length;
    const preview = { mode: p.p_mode, periods: selected.map(row => ({ start: row.period_start, end: row.period_end, active: row.is_active, status: row.status })), period_count: selected.length, transaction_count: deletedTx.length, classification_count: classes.length, balance_count: deletedBalances.length, debt_count: debts.length, closure_count: logs.length, total_rows: total };
    if (name === 'acms_period_delete_preview_v1_4') return { data: preview };
    for (const [table, rows] of [['acms_transactions', deletedTx], ['acms_transaction_classifications', classes], ['acms_period_balances', deletedBalances], ['acms_period_debt_summary', debts], ['acms_period_closure_log_v1_3', logs], ['acms_periods', selected]]) for (const row of rows) remove(table, row);
    let marked = 0;
    for (const row of balances) if (!starts.has(row.period_start) && starts.has(row.source_period_start)) { save('acms_period_balances', { ...row, source_period_deleted: true }); marked++; }
    for (const row of periods) if (!starts.has(row.period_start) && starts.has(row.source_period_start)) save('acms_periods', { ...row, source_period_deleted: true });
    const active = periods.find(row => row.is_active);
    if (p.p_mode === 'all') {
      const today = localDate('today', store.meta('defaults', {}).time_zone || 'Asia/Jakarta');
      save('acms_periods', fresh({ period_start: today.slice(0, 7) + '-01', period_end: monthEnd(today), status: 'draft', period_kind: 'regular', is_active: true, opening_source: 'manual' }));
    } else if (active && starts.has(active.period_start)) save('acms_periods', fresh({ period_start: active.period_start, period_end: active.period_end, status: 'draft', period_kind: 'transition', is_active: true, opening_source: 'manual', source_period_start: null, source_period_deleted: false }));
    else if (!active) { const latest = periods.filter(row => !starts.has(row.period_start)).sort((a, b) => b.period_start.localeCompare(a.period_start))[0]; if (latest) save('acms_periods', { ...latest, is_active: true }); }
    return apply({ ...preview, applied: true, transactions_deleted: deletedTx.length, classification_rows_deleted: classes.length, balances_deleted: deletedBalances.length, debt_rows_deleted: debts.length, closure_rows_deleted: logs.length, period_metadata_deleted: selected.length, preserved_openings_marked: marked, total_rows_deleted: total });
  }
  throw financeError('SERVER_PERIOD_OPERATION_NOT_IMPLEMENTED', 501);
}
