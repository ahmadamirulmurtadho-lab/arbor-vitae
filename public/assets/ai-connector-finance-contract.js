const text = maxLength => ({ type: 'string', maxLength });
const id = { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' };
const amount = { type: 'number', minimum: 0, maximum: 1000000000000000 };
const balance = { type: 'number', minimum: -1000000000000000, maximum: 1000000000000000 };
const date = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const tx = { transaction_type: { enum: ['income', 'expense', 'transfer', 'debt_increase', 'debt_payment', 'loan_given', 'receivable_payment', 'dividend_income'] }, amount: { ...amount, exclusiveMinimum: 0 }, transaction_date: date, from_account_id: id, to_account_id: id, category_id: id, admin_fee: amount, purpose: text(240), notes: text(2000), evaluation: text(800), reconciliation_plan: text(800) };
const treasury = { name: { ...text(120), minLength: 1 }, kind: { enum: ['cash', 'investment'] } };
const category = { name: { ...text(120), minLength: 1 }, group_kind: { enum: ['income', 'expense', 'transfer', 'debt', 'other'] } };
const recurring = { name: { ...text(160), minLength: 1 }, from_account_id: id, to_account_id: id, amount: { ...amount, exclusiveMinimum: 0 }, due_day: { type: 'integer', minimum: 1, maximum: 31 } };
const write = (id, handler, properties, required, description) => ({ id, handler, write: true, inputSchema: object(properties, required), description });
export const financeDeviceCapabilities = Object.freeze([
  { id: 'query', handler: 'finance.query', write: false, inputSchema: object({ question: { ...text(500), minLength: 1 } }, ['question']), description: 'Run the native Finance query planner for the active loaded period on your paired device. Results stay on the device unless the user separately clicks to share the displayed summary (at most 2000 characters, available to this connection for two minutes). No whole-record sync or key transfer occurs.' },
  ...['treasury', 'transactions', 'categories', 'recurring', 'periods', 'planning'].map(id => ({ id: 'read_' + id, handler: 'read.' + id, write: false, inputSchema: object({}), description: 'Display your native ' + id + ' for the loaded Finance runtime on the paired device. Financial records remain on that device; the MCP receipt contains status only.' })),
  write('create_transaction', 'createTransactionCanonical', tx, ['transaction_type', 'amount', 'transaction_date'], 'Record an income, expense or internal Treasury transfer through the native transaction function. This does not transfer bank funds.'),
  write('update_transaction', 'updateTransactionCanonical', { transaction_id: id, ...tx }, ['transaction_id'], 'Edit one existing transaction through the native function; requires a fresh device review.'),
  write('delete_transaction', 'deleteTransactionCanonical', { transaction_id: id }, ['transaction_id'], 'Delete one transaction through the native function after explicit device confirmation.'),
  write('create_treasury', 'createTreasuryCanonical', treasury, ['name', 'kind'], 'Create one Treasury through the canonical application function.'),
  write('update_treasury', 'updateTreasuryCanonical', { account_id: id, ...treasury }, ['account_id'], 'Edit one Treasury through the canonical application function.'),
  write('set_treasury_active', 'setTreasuryActiveCanonical', { account_id: id, active: { type: 'boolean' } }, ['account_id', 'active'], 'Activate or archive one Treasury while preserving native history.'),
  write('create_category', 'createCategoryCanonical', category, ['name', 'group_kind'], 'Create one transaction category through the native function.'),
  write('update_category', 'updateCategoryCanonical', { category_id: id, ...category }, ['category_id'], 'Update one category through the native function.'),
  write('create_recurring', 'createRecurringCanonical', recurring, Object.keys(recurring), 'Create a native recurring internal Treasury transfer.'),
  write('update_recurring', 'updateRecurringCanonical', { recurring_id: id, ...recurring, active: { type: 'boolean' } }, ['recurring_id'], 'Update one native recurring transfer.'),
  write('delete_recurring', 'deleteRecurringCanonical', { recurring_id: id }, ['recurring_id'], 'Delete one native recurring transfer after device review.'),
  write('set_opening_balance', 'setOpeningBalanceCanonical', { account_id: id, amount: balance }, ['account_id', 'amount'], 'Set the opening balance for a Treasury in the active native period.'),
  write('set_actual_balance', 'setActualBalanceCanonical', { account_id: id, amount: balance, actual_balance_date: date }, ['account_id', 'amount', 'actual_balance_date'], 'Set a native actual balance and its observation date.'),
  write('set_planning', 'planning.savePlan', { account_id: id, mode: { enum: ['budget', 'non_budget'] }, budget_amount: amount, potential_income_amount: amount, budget_is_set: { type: 'boolean' }, potential_income_is_set: { type: 'boolean' } }, ['account_id'], 'Update native Budget/Potential Income planning for the active period.'),
  { id: 'reconcile_budget', handler: 'planning.openReconciliation', write: false, handoff: true, inputSchema: object({ account_id: id }, ['account_id']), description: 'Open the native Budget reconciliation dialog on the paired device. The user completes its existing review and save flow. Opening the dialog is not a completed reconciliation.' }
]);
