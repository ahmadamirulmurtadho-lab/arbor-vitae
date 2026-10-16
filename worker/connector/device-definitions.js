import { financeDeviceCapabilities } from '../../public/assets/ai-connector-finance-contract.js';
const id = { type: 'string', pattern: '^[A-Za-z0-9_-]{43}$' };
const requestId = { type: 'string', pattern: '^[A-Za-z0-9_-]{16,80}$' };
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const deviceOutput = object({ ok: { const: true }, state: { enum: ['prepared', 'paired', 'pending', 'handoff', 'complete', 'failed', 'uncertain', 'revoked', 'expired'] }, device_id: id, operation_id: id, handoff_url: { type: 'string' }, result_delivery: { enum: ['device_only', 'user_shared_summary'] }, summary: { type: 'string', maxLength: 2000 } }, ['ok', 'state']);
export const deviceTools = [
  { name: 'arbor_pair_finance_device', module: 'device', path: '/api/connector-device', method: 'POST', handler: 'device', deviceAction: 'pair', scope: 'finance:read', mutation: true, description: 'Prepare pairing of this OAuth connection with a signed-in Arbor Finance tab. The human separately approves reading and optional writing. Pairing does not expose vault keys or financial records. Use the returned handoff URL.', inputSchema: object({ allow_write: { type: 'boolean' }, request_id: requestId }), outputSchema: deviceOutput },
  ...financeDeviceCapabilities.map(capability => ({ name: 'arbor_finance_' + capability.id, module: 'device', path: '/api/connector-device', method: capability.write ? 'POST' : 'GET', handler: 'device', deviceAction: 'operation', capability: capability.id, scope: capability.write ? 'finance:write' : 'finance:read', mutation: capability.write, destructive: capability.write, description: capability.description + ' Requires an actively paired signed-in device, an unlocked vault and explicit per-operation human review. Offline operations remain pending. Financial results stay local by default; only the query tool supports a separately approved bounded summary. Retry only with the same request_id.', inputSchema: object({ device_id: id, input: capability.inputSchema, request_id: requestId }), outputSchema: deviceOutput }))
];
for (const tool of deviceTools.filter(tool => tool.capability)) {
  const capability = financeDeviceCapabilities.find(item => item.id === tool.capability);
  if (capability.id === 'reconcile_budget') { tool.description += ' For server Finance use arbor_finance_adjust_budget with a real target period and amount; this legacy tool only opens a device dialog.'; continue; }
  const legacy = tool.inputSchema;
  const properties = { ...capability.inputSchema.properties, expected_revision: { type: 'integer', minimum: 1 } };
  const required = [...(capability.inputSchema.required || [])];
  if (capability.id === 'set_planning') properties.expected_plan_revision = { type: 'integer', minimum: 1 };
  if (capability.id === 'create_transaction') {
    properties.transaction_date = { type: 'string', maxLength: 20, description: 'ISO date, today/hari ini, or yesterday/kemarin; interpreted in the approved account time zone (Asia/Jakarta by default).' };
    required.splice(required.indexOf('transaction_date'), 1);
  }
  if (!capability.write) {
    Object.assign(properties, { offset: { type: 'integer', minimum: 0 }, limit: { type: 'integer', minimum: 1, maximum: 100 }, from_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }, to_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } });
  }
  tool.inputSchema = { type: 'object', properties: { device_id: id, input: { type: 'object' }, request_id: requestId }, required: ['input', 'request_id'], additionalProperties: false, oneOf: [legacy, object({ input: object(properties, required), request_id: requestId })] };
  tool.outputSchema = { type: 'object', required: ['ok', 'state'], properties: { ...deviceOutput.properties, revision: { type: 'integer' }, changes: { type: 'array', items: { type: 'object', additionalProperties: true } }, records: { type: 'array', items: { type: 'object', additionalProperties: true } }, offset: { type: 'integer' }, next_offset: { type: ['integer', 'null'] }, period: { type: 'object', additionalProperties: true }, transaction_count: { type: 'integer' }, income: { type: 'number' }, expense: { type: 'number' }, cashflow: { type: 'number' }, treasury: { type: 'array', items: { type: 'object', additionalProperties: true } } }, additionalProperties: false };
  tool.description = capability.description + ' With an active server Finance delegation and completed migration, omit device_id to operate directly on the account server while the app is closed, without vault/UI confirmation. Use approved Treasury/category defaults; never guess a required Treasury. Reads support bounded pagination; query summaries use explicit from_date/to_date or the current period. Updates/deletions require expected_revision from a fresh read. Legacy device_id requests retain their original device review contract. Reuse request_id only for identical retries; complete means durably saved, never merely queued.';
}
