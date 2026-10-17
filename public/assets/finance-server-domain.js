const common = 'id user_id created_at updated_at';
const fields = {
  acms_settings: 'period_start_day base_date report_note report_title signatory_name signatory_role acms_logo_path starter_categories_seeded admin_fee_presets selected_builtin_stamp custom_stamp_path show_powered_by',
  acms_accounts: 'name kind opening_balance sort_order active icon_key custom_logo_path planning_mode',
  acms_categories: 'name group_kind sort_order active icon_key custom_logo_path',
  acms_transactions: 'transaction_date transaction_type amount admin_fee admin_fee_id admin_parent_id from_account_id to_account_id category_id valuation_direction compliance_status purpose evaluation reconciliation_plan notes recurring_transfer_id',
  acms_recurring_transfers: 'name from_account_id to_account_id amount due_day active',
  acms_periods: 'period_start period_end status period_kind is_active opening_source source_period_start source_period_deleted',
  acms_period_balances: 'account_id period_start opening_balance actual_closing_balance actual_balance_date status source source_period_start source_period_deleted notes finalized_at',
  acms_treasury_plans: 'account_id period_start budget_amount budget_is_set potential_income_amount potential_income_is_set',
  acms_treasury_budget_adjustments: 'account_id target_period_start source_period_start adjustment_amount reason',
  acms_period_debt_summary: 'period_start outstanding_amount note receivable_amount receivable_note',
  acms_spending_characters: 'label color sort_order active',
  acms_planning_statuses: 'system_key label color sort_order active',
  acms_category_classifications: 'category_id spending_character_id planning_status_id',
  acms_transaction_classifications: 'transaction_id source_category_id spending_character_id planning_status_id',
  acms_period_closure_log_v1_3: 'period_start next_period_start status request_balances current_before_rows current_finalized_rows carry_forward_rows finalized_at reopened_at'
};
export const financeTables = Object.freeze(Object.keys(fields));
export const financeFields = Object.freeze(Object.fromEntries(Object.entries(fields).map(([table, value]) => [table, new Set((common + ' ' + value).split(' '))])));
export const financeError = (code, status = 400) => Object.assign(Error(code), { status });
export const stable = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
export function decodeLegacyFeeEnvelope(table, input) {
  const row = { ...input }, field = table === 'acms_transactions' ? 'notes' : table === 'acms_settings' ? 'report_note' : null;
  if (!field || typeof row[field] !== 'string') return row;
  let data; try { data = JSON.parse(row[field]); } catch { return row; }
  if (data?.format !== 'arbor-vitae.admin-fees.v1') return row;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (table === 'acms_transactions' && ((uuid.test(data.fee_id) && !data.parent_id) || (uuid.test(data.parent_id) && !data.fee_id)) && (data.notes === null || typeof data.notes === 'string')) {
    row.notes = data.notes;
    if (data.fee_id) row.admin_fee_id = data.fee_id;
    if (data.parent_id) row.admin_parent_id = data.parent_id;
  } else if (table === 'acms_settings' && typeof data.report_note === 'string' && Array.isArray(data.presets) && data.presets.length === 3 && data.presets.every(n => Number.isSafeInteger(n) && n >= 0)) {
    row.report_note = data.report_note; row.admin_fee_presets = data.presets;
  }
  return row;
}
export function localDate(relative = 'today', zone = 'Asia/Jakarta', now = Date.now()) {
  let current;
  try { current = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)); }
  catch { throw financeError('INVALID_TIME_ZONE'); }
  const parts = current.match(/\d+/g);
  const date = parts[0].length === 4 ? current : `${parts[2]}-${parts[0]}-${parts[1]}`;
  if (relative === 'today' || relative === 'hari ini') return date;
  if (relative === 'yesterday' || relative === 'kemarin') return new Date(Date.parse(date + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(relative) || new Date(relative + 'T00:00:00Z').toISOString().slice(0, 10) !== relative) throw financeError('INVALID_DATE');
  return relative;
}
export function recordId(table, record, owner) {
  const id = table === 'acms_settings' ? owner : table === 'acms_category_classifications' ? record.category_id : table === 'acms_transaction_classifications' ? record.transaction_id : record.id;
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id || '')) throw financeError('INVALID_RECORD_ID');
  return id;
}
export function cleanFinanceRecord(table, value, owner, { migration = false } = {}) {
  if (!financeFields[table] || !value || typeof value !== 'object' || Array.isArray(value)) throw financeError('INVALID_FINANCE_RECORD');
  if (value.user_id && value.user_id !== owner) throw financeError('ACCOUNT_ISOLATION', 403);
  const result = { user_id: owner };
  for (const [key, item] of Object.entries(value)) {
    if (['_av_revision', '_av_pending'].includes(key) || (migration && ['privacy_version', 'encryption_version'].includes(key))) continue;
    if (!financeFields[table].has(key)) throw financeError('UNSUPPORTED_FINANCE_FIELD:' + key);
    if (typeof item === 'string' && (item.length > 16000 || item.includes('\u0000'))) throw financeError('FINANCE_FIELD_TOO_LARGE');
    if (typeof item === 'number' && (!Number.isFinite(item) || Math.abs(item) > 1e15)) throw financeError('INVALID_FINANCE_NUMBER');
    result[key] = item;
  }
  result.user_id = owner;
  if (migration && ['name', 'label'].some(key => typeof result[key] === 'string' && /^[•]+$/.test(result[key]))) throw financeError('MIGRATION_DECRYPTION_INCOMPLETE', 409);
  const inspect = item => { if (!item || typeof item !== 'object') return; for (const [key, nested] of Object.entries(item)) { if (key.endsWith('_cipher')) throw financeError('MIGRATION_DECRYPTION_INCOMPLETE', 409); if (key === 'user_id' && nested !== owner) throw financeError('ACCOUNT_ISOLATION', 403); inspect(nested); } };
  inspect(result);
  recordId(table, result, owner);
  if (new TextEncoder().encode(stable(result)).length > (table === 'acms_period_closure_log_v1_3' ? 512000 : 64000)) throw financeError('FINANCE_RECORD_TOO_LARGE', 413);
  return result;
}
export function validateFinanceRecord(table, row, find, periods, { migration = false } = {}) {
  const ref = (target, id) => { if (id && !find(target, id)) throw financeError('FINANCE_REFERENCE_NOT_FOUND', 409); };
  for (const key of ['account_id', 'from_account_id', 'to_account_id']) ref('acms_accounts', row[key]);
  for (const key of ['category_id', 'source_category_id']) ref('acms_categories', row[key]);
  ref('acms_spending_characters', row.spending_character_id); ref('acms_planning_statuses', row.planning_status_id);
  if (table === 'acms_transaction_classifications') ref('acms_transactions', row.transaction_id);
  for (const key of ['amount', 'admin_fee', 'budget_amount', 'potential_income_amount', 'outstanding_amount', 'receivable_amount']) if (row[key] !== undefined && (typeof row[key] !== 'number' || !Number.isFinite(row[key]) || row[key] < 0 || Math.round(row[key] * 100) / 100 !== row[key])) throw financeError('INVALID_AMOUNT');
  for (const key of ['opening_balance', 'actual_closing_balance', 'adjustment_amount']) if (row[key] !== null && row[key] !== undefined && (typeof row[key] !== 'number' || !Number.isFinite(row[key]) || Math.round(row[key] * 100) / 100 !== row[key])) throw financeError('INVALID_AMOUNT');
  if (table === 'acms_accounts' && (!String(row.name || '').trim() || !['cash', 'investment'].includes(row.kind))) throw financeError('INVALID_TREASURY');
  if (table === 'acms_categories' && (!String(row.name || '').trim() || !['income', 'expense', 'transfer', 'debt', 'other'].includes(row.group_kind))) throw financeError('INVALID_CATEGORY');
  if (table === 'acms_transactions') {
    if (!(row.amount > 0) && !(row.admin_parent_id && row.amount === 0)) throw financeError('INVALID_AMOUNT');
    if (!['income', 'expense', 'transfer', 'valuation', 'debt_increase', 'debt_payment', 'loan_given', 'receivable_payment', 'dividend_income'].includes(row.transaction_type)) throw financeError('INVALID_TRANSACTION_TYPE');
    localDate(row.transaction_date);
    if (['expense', 'transfer', 'debt_payment', 'loan_given'].includes(row.transaction_type) && !row.from_account_id) throw financeError('SOURCE_TREASURY_REQUIRED');
    if (['income', 'transfer', 'debt_increase', 'receivable_payment', 'dividend_income', 'valuation'].includes(row.transaction_type) && !row.to_account_id) throw financeError('DESTINATION_TREASURY_REQUIRED');
    if (['expense', 'debt_payment', 'loan_given'].includes(row.transaction_type) && row.to_account_id || ['income', 'valuation', 'debt_increase', 'receivable_payment', 'dividend_income'].includes(row.transaction_type) && row.from_account_id) throw financeError('INVALID_TREASURY_DIRECTION');
    if (row.valuation_direction != null && ![-1, 1].includes(row.valuation_direction)) throw financeError('INVALID_VALUATION_DIRECTION');
    if (row.transaction_type === 'transfer' && row.from_account_id === row.to_account_id) throw financeError('SAME_TREASURY_TRANSFER');
    if (!migration && periods.some(p => p.status === 'finalized' && p.period_start <= row.transaction_date && p.period_end >= row.transaction_date)) throw financeError('PERIOD_FINALIZED', 409);
  }
  if (table === 'acms_recurring_transfers' && (!(row.amount > 0) || !row.from_account_id || !row.to_account_id || row.from_account_id === row.to_account_id || !Number.isInteger(row.due_day) || row.due_day < 1 || row.due_day > 31)) throw financeError('INVALID_RECURRING_TRANSFER');
  if (table === 'acms_periods') {
    localDate(row.period_start); localDate(row.period_end);
    if (row.period_end < row.period_start || periods.some(p => p.id !== row.id && p.period_start <= row.period_end && p.period_end >= row.period_start)) throw financeError('PERIOD_OVERLAP', 409);
  }
  if (table === 'acms_period_balances') {
    localDate(row.period_start);
    if (!migration && periods.some(p => p.period_start === row.period_start && p.status === 'finalized')) throw financeError('PERIOD_FINALIZED', 409);
    if (row.actual_balance_date) { localDate(row.actual_balance_date); const period = periods.find(p => p.period_start === row.period_start); if (!period || row.actual_balance_date < period.period_start || row.actual_balance_date > period.period_end) throw financeError('ACTUAL_DATE_OUTSIDE_PERIOD'); }
  }
}
export function transactionEffect(tx, accountId) {
  let value = 0;
  const amount = Math.round(Number(tx.amount || 0) * 100);
  if (['expense', 'transfer', 'debt_payment', 'loan_given'].includes(tx.transaction_type) && tx.from_account_id === accountId) value -= amount;
  if (['income', 'transfer', 'debt_increase', 'receivable_payment', 'dividend_income'].includes(tx.transaction_type) && tx.to_account_id === accountId) value += amount;
  if (tx.transaction_type === 'valuation' && tx.to_account_id === accountId) value += amount * (Number(tx.valuation_direction) === -1 ? -1 : 1);
  return value / 100;
}
export async function adminFeeRows(payload, before, rows) {
  if (before?.admin_parent_id) throw financeError('EDIT_FEE_THROUGH_PARENT');
  const existing = before?.admin_fee_id ? rows.find(row => row.id === before.admin_fee_id && row.admin_parent_id === before.id) : null;
  if (before?.admin_fee_id && !existing) throw financeError('ADMIN_FEE_REFERENCE_MISSING', 409);
  const fee = Number(payload.admin_fee ?? existing?.amount ?? 0), parent = { ...payload };
  if (!Number.isSafeInteger(fee) || fee < 0) throw financeError('INVALID_ADMIN_FEE');
  delete parent.admin_fee;
  if (!fee && !existing) return [parent];
  if (parent.transaction_type === 'valuation') throw financeError('VALUATION_ADMIN_FEE_NOT_SUPPORTED');
  const account = parent.from_account_id || parent.to_account_id;
  if (!account) throw financeError('ADMIN_FEE_TREASURY_REQUIRED');
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('arbor-vitae.admin-fees.v1:' + parent.id))).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 128; bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
  parent.admin_fee_id = existing?.id || `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return [parent, { id: parent.admin_fee_id, user_id: parent.user_id, transaction_date: parent.transaction_date, transaction_type: 'expense', amount: fee, from_account_id: account, to_account_id: null, category_id: null, valuation_direction: 1, compliance_status: 'Patuh', purpose: 'Biaya admin', evaluation: null, reconciliation_plan: null, notes: null, admin_parent_id: parent.id }];
}

export function financeFilter(table, key, raw) {
  if (!financeFields[table]?.has(key) || !/^[a-z_]+$/.test(key) || typeof raw !== 'string') throw financeError('UNSUPPORTED_FINANCE_FILTER');
  const dot = raw.indexOf('.'), op = raw.slice(0, dot), text = raw.slice(dot + 1);
  if (!['eq', 'neq', 'gte', 'lte', 'gt', 'lt', 'in', 'is'].includes(op)) throw financeError('UNSUPPORTED_FINANCE_FILTER');
  if (op === 'in') { if (!/^\([0-9a-fA-F,\-]+\)$/.test(text) || text.split(',').length > 100) throw financeError('INVALID_IN_FILTER'); return { key, op, value: text.slice(1, -1).split(',') }; }
  if (op === 'is') { if (text !== 'null') throw financeError('INVALID_NULL_FILTER'); return { key, op, value: null }; }
  const numeric = /^(amount|admin_fee|opening_balance|actual_closing_balance|adjustment_amount|budget_amount|potential_income_amount|outstanding_amount|receivable_amount|sort_order|due_day|period_start_day|valuation_direction)$/;
  const value = text === 'true' ? true : text === 'false' ? false : numeric.test(key) && text !== '' && Number.isFinite(Number(text)) ? Number(text) : text;
  return { key, op, value };
}
export function financeFilters(table, query = {}) {
  const terms = [];
  for (const [key, raw] of Object.entries(query)) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key)) continue;
    if (key === 'and' || key === 'or') {
      if (typeof raw !== 'string' || !raw.startsWith('(') || !raw.endsWith(')') || raw.length > 10000) throw financeError('INVALID_GROUP_FILTER');
      const children = raw.slice(1, -1).split(',').map(term => { const dot = term.indexOf('.'); return financeFilter(table, term.slice(0, dot), term.slice(dot + 1)); });
      if (!children.length || children.length > 100) throw financeError('INVALID_GROUP_FILTER');
      terms.push({ group: key, children });
    } else terms.push(financeFilter(table, key, raw));
  }
  return terms;
}
export function filterFinanceRows(table, rows, query = {}, range = [0, 99]) {
  const terms = financeFilters(table, query);
  const matches = (row, term) => {
    if (term.group) return term.group === 'and' ? term.children.every(t => matches(row, t)) : term.children.some(t => matches(row, t));
    const a = row[term.key], b = term.value;
    return ({ eq: () => a === b, neq: () => a != null && a !== b, gte: () => a != null && a >= b, lte: () => a != null && a <= b, gt: () => a != null && a > b, lt: () => a != null && a < b, in: () => b.includes(a), is: () => a == null })[term.op]();
  };
  const orders = String(query.order || 'id.asc').split(',').map(order => { const [key, direction = 'asc'] = order.split('.'); if (!financeFields[table]?.has(key) || !['asc', 'desc'].includes(direction)) throw financeError('INVALID_ORDER'); return { key, direction }; });
  const offset = Number(query.offset || range[0] || 0), limit = Math.min(1000, Number(query.limit || range[1] - range[0] + 1));
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1) throw financeError('INVALID_PAGE');
  return rows.filter(row => terms.every(term => matches(row, term))).sort((a, b) => { for (const { key, direction } of orders) { const cmp = a[key] === b[key] ? 0 : a[key] == null ? -1 : b[key] == null ? 1 : a[key] < b[key] ? -1 : 1; if (cmp) return direction === 'desc' ? -cmp : cmp; } return String(a.id || '').localeCompare(String(b.id || '')); }).slice(offset, offset + limit);
}
