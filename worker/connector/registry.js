import {financeTools} from './finance-definitions.js';
import * as compiledValidators from './compiled-validators.js';
import schemaIndex from './compiled-schema-index.json' with {type:'json'};
import { problem, SCOPES } from './security.js';
import { adminTools, approvalSchema } from './admin-definitions.js';
import { learningTools } from './learning-definitions.js';
import { deviceTools } from './device-definitions.js';
import {productivityTools} from './productivity-definitions.js';

function lazyValidator(schema){
  const name=schemaIndex[JSON.stringify(schema)];
  const validate=value=>{const check=compiledValidators[name];if(!check){validate.errors=[{message:'Schema requires build-time compilation'}];return false;}const valid=check(value);validate.errors=check.errors;return valid;};
  return validate;
}
const object = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const text = maxLength => ({ type: 'string', minLength: 1, maxLength });
const record = { type: 'object', additionalProperties: true };
const array = { type: 'array', items: {} };
const resultFields = {
  '/api/version': { build_id: text(200), work_package: text(200) },
  '/api/access/status': { access: record, version: text(200) },
  '/api/account-feature-policy': { policy: record, policy_source: text(200), global_enforced_features: array, has_user_override: { type: 'boolean' } },
  '/api/provider-policy': { policy: record, policy_source: text(200), runtime: record },
  '/api/account-login-appearance': { exists: { type: 'boolean' }, preference: { type: ['object', 'null'] } },
  '/api/learning/catalog': { catalog: record },
  '/api/learning/library/books': { books: array, labels: array, can_manage: { type: 'boolean' }, can_add_drive_book: { type: 'boolean' }, can_upload_pdf: { type: 'boolean' } },
  '/api/learning/general-consent': { document: record, accepted: { type: 'boolean' }, acceptance: { type: ['object', 'null'] } },
  '/api/learning/thalamus/catalog': { catalog: record, can_manage: { type: 'boolean' } },
  '/api/learning/thalamus/favorites': { favorites: { type: 'object', required: ['ids'], properties: { ids: { type: 'array', items: { type: 'string' } }, updated_at: { type: ['string', 'null'] } }, additionalProperties: false } },
  '/api/shared-music': { items: array, global_default: { type: ['object', 'null'] }, builtin_items: array, copyright_warning: { type: 'string' } },
  '/api/payment/config': { config: record, policy: record, access: record, submission: { type: ['object', 'null'] } },
  '/api/referral/me': { referral: record },
  '/api/reward/payout': { payout: record },
  '/api/maintainer-status': { authorized: { const: true }, unlocked: { type: 'boolean' }, unlock_required: { type: 'boolean' }, administrator: record, founder_only_controls: { type: 'boolean' } },
  '/api/maintainer-provider-observability': { privacy: record, registry: {}, apps: {}, scope: { type: 'string' }, target_label: { type: 'string' } },
  '/api/maintainer-provider-registry': { contract: record, registry: {}, app_requirements: {}, failover_policy: {}, consent_contract: record, execution_state: record }
};
function outputFor(path) {
  const fields = resultFields[path];
  if (!fields) throw problem('missing_output_contract', 503);
  return { type: 'object', required: ['ok', Object.keys(fields)[0]], properties: { ok: { const: true }, ...fields }, additionalProperties: false };
}
export const envelope = object({ data: { type: 'object', additionalProperties: true }, untrusted_content: { const: true } }, ['data', 'untrusted_content']);
const read = (name, module, path, scope, description, extra = {}) => ({ name, module, path, scope, description, method: 'GET', inputSchema: object(), outputSchema: outputFor(path), ...extra });

export const moduleDefinitions = [
  {
    id: 'account', tools: [
      read('arbor_get_runtime', 'account', '/api/version', 'arbor:read', 'Read the deployed Arbor Vitae build identifier.'),
      { name: 'arbor_get_operation_status', module: 'account', path: '/api/connector/operations', method: 'GET', handler: 'operation', scope: 'arbor:read', description: 'Inspect an operation from this connection by original tool name and request_id. Reports QUEUED, VALIDATING, EXECUTING, COMPLETE, FAILED or UNCERTAIN. Current permission for the original tool is required. UNCERTAIN requires native readback; never submit the same intended write with a new request ID.', inputSchema: object({ tool_name: text(64), request_id: { type: 'string', pattern: '^[A-Za-z0-9_-]{16,80}$' } }, ['tool_name','request_id']), outputSchema: { type: 'object', properties: { ok: { const: true }, phase: { type: 'string' } }, required: ['ok','phase'], additionalProperties: true } },
      read('arbor_get_access', 'account', '/api/access/status', 'arbor:read', 'Read your own activation and subscription access status.'),
      read('arbor_get_feature_policy', 'account', '/api/account-feature-policy', 'arbor:read', 'Read the effective feature policy for your own account.'),
      read('arbor_get_provider_policy', 'account', '/api/provider-policy', 'arbor:read', 'Read your provider policy and runtime metadata. Does not return provider credentials.'),
      read('arbor_get_login_appearance', 'account', '/api/account-login-appearance', 'arbor:read', 'Read your saved login appearance preferences.'),
    ]
  },
  {
    id: 'learning', tools: [
      read('arbor_list_learning', 'learning', '/api/learning/catalog', 'learning:read', 'Read available Learning blocks and subjects, with existing access gates.'),
      read('arbor_list_library', 'learning', '/api/learning/library/books', 'learning:read', 'Read Encephalon published book metadata and your existing edit permissions. Does not extract book contents or local reading data.'),
      read('arbor_get_learning_consent', 'learning', '/api/learning/general-consent', 'learning:read', 'Read your Learning consent status. Acceptance must happen personally in Arbor Vitae.'),
      read('arbor_list_thalamus', 'learning', '/api/learning/thalamus/catalog', 'learning:read', 'Read the Thalamus catalog with its source verification disclosures and catalog.revision. Pass that exact string to expected_revision when saving a resource; an empty string is the valid initial revision. Read again after a stale-revision conflict.'),
      read('arbor_list_thalamus_favorites', 'learning', '/api/learning/thalamus/favorites', 'learning:read', 'Read your own Thalamus favorite resource IDs.'),
      {
        name: 'arbor_set_thalamus_favorite', module: 'learning', path: '/api/learning/thalamus/favorites', method: 'POST', scope: 'learning:write',
        description: 'Add or remove one Thalamus favorite for your own account. Reversible. Use a unique request_id for each intended change and reuse it only for retries.',
        inputSchema: object({ id: { type: 'string', pattern: '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$' }, favorite: { type: 'boolean' }, request_id: { type: 'string', pattern: '^[A-Za-z0-9_-]{16,80}$' } }, ['id', 'favorite', 'request_id']),
        outputSchema: outputFor('/api/learning/thalamus/favorites'), mutation: true, destructive: true
      }
    ]
  },
  { id: 'auditori', tools: [read('arbor_list_shared_music', 'auditori', '/api/shared-music', 'arbor:read', 'Read legally available shared music metadata. Playback controls remain on your device.')] },
  { id: 'rewards', tools: [
    read('arbor_get_payment_status', 'rewards', '/api/payment/config', 'finance:read', 'Read your subscription payment status and published payment instructions. Does not initiate a payment.'),
    read('arbor_get_referral', 'rewards', '/api/referral/me', 'finance:read', 'Read your own referral identity and reward information.'),
    read('arbor_get_reward_payout', 'rewards', '/api/reward/payout', 'finance:read', 'Read your own reward payout summary. Does not request, cancel or approve a payout.')
  ] },
  { id: 'system', tools: [
    read('arbor_get_maintainer_status', 'system', '/api/maintainer-status', 'system:read', 'Read System Maintainer status. Requires current system.status administrator permission. Does not unlock maintenance.', { permission: 'system.status' }),
    read('arbor_get_provider_observability', 'system', '/api/maintainer-provider-observability', 'system:read', 'Read provider observability metadata for your own administrator account. No prompt or response content.', { permission: 'provider.observability.read' }),
    read('arbor_get_provider_registry', 'system', '/api/maintainer-provider-registry', 'system:read', 'Read provider contracts and capability metadata. Founder administrator only.', { permission: 'founder_only' })
  ] },
  { id: 'admin', tools: adminTools },
  { id: 'library', tools: learningTools },
  { id: 'device', tools: deviceTools },
  { id: 'finance', tools: financeTools },
  { id: 'productivity',tools:productivityTools }
];

export function buildRegistry(modules) {
  const map = new Map();
  for (const module of modules) {
    for (const tool of module.tools) {
      if (tool.module !== module.id || !/^[a-z][a-z0-9_]{2,63}$/.test(tool.name) || map.has(tool.name) || !tool.description || typeof tool.scope !== 'string' || !Object.hasOwn(SCOPES, tool.scope) || !/^\/api\/[a-z0-9/-]+$/.test(tool.path) || !['GET', 'POST'].includes(tool.method) || (tool.method !== 'GET' && !tool.mutation) || (tool.path.startsWith('/api/maintainer-') && !tool.permission)) throw problem('invalid_registry', 503);
      const inputValidator = lazyValidator(tool.inputSchema), outputValidator = lazyValidator(tool.outputSchema);
      if (tool.permission && tool.mutation && tool.confirmation !== true) throw problem('admin_confirmation_required', 503);
      if ((tool.handler && !['device', 'finance', 'operation','personal-device'].includes(tool.handler)) || (tool.handler === 'personal-device'&&tool.module!=='productivity') || (tool.handler === 'device' && tool.module !== 'device') || (tool.handler === 'finance' && tool.module !== 'finance') || (tool.handler === 'operation' && (tool.module !== 'account' || tool.mutation)) || (tool.nativeMethod && !['POST', 'PATCH', 'DELETE'].includes(tool.nativeMethod))) throw problem('invalid_handler', 503);
      const finance = tool.handler === 'finance' || tool.handler === 'device' && Boolean(tool.capability);
      const personal = tool.handler === 'personal-device';
      const capability = Object.freeze({ module: module.id, operation: tool.mutation ? 'write' : 'read', scope: tool.scope, nativePermission: tool.permission || 'authenticated_account', risk: finance ? tool.mutation ? 'account_ledger_write' : 'read' : tool.confirmation ? 'administrator_operation' : tool.mutation ? 'account_write' : 'read', confirmation: personal ? 'scoped_device_pairing_and_each_native_review' : finance ? 'initial_oauth_scope' : tool.scope === 'learning:admin' ? 'initial_learning_scope_and_live_permission' : tool.confirmation ? 'initial_admin_delegation_or_native_review' : 'none', nativeHandler: personal ? 'native_productivity:' + (tool.capability || 'pair') : finance ? 'finance_server:' + tool.capability : tool.path, status: personal ? 'native_device_review' : finance ? 'direct_server' : tool.deprecated ? 'deprecated' : 'native_adapter' });
      map.set(tool.name, Object.freeze({ ...tool, ...(tool.confirmation ? { description: tool.description.replace(/ Prepares a request; requires native System Maintainer unlock and human confirmation in Arbor Vitae\. No change occurs at preparation\./, '') + (tool.scope === 'learning:admin' ? ' Executes directly with learning:admin scope and current native learning.manage permission, without application unlock or repeated confirmation. Complete means the resource was persisted; verify through catalog read tools.' : ' With an explicit persistent administrator delegation grant, executes directly through native permissions and revision checks. Otherwise prepares a request for native unlock and human confirmation.') } : {}), capabilityDescriptor: capability, inputValidator, outputValidator }));
    }
  }
  return map;
}
export const registry = buildRegistry(moduleDefinitions);
export const permits = (tool, session, actor) => session.scopes.includes(tool.scope) && (!tool.permission || (actor?.authorized && (actor.is_founder || actor.permissions?.includes(tool.permission))));
const operationOutput=object({ok:{const:true},state:{enum:['queued','validating','executing','complete','failed','uncertain']},phase:{enum:['QUEUED','VALIDATING','EXECUTING','COMPLETE','FAILED','UNCERTAIN']},operation_id:{type:'string'},updated_at:{type:'number'},retry_after_ms:{type:'number'},reason:{type:'string'},result:{type:'object'},legacy:{type:'boolean'},legacy_state:{type:'string'}},['ok','state','phase','operation_id']);
export function describe(tool) {
  const securitySchemes = [{ type: 'oauth2', scopes: [tool.scope] }];
  const nativeOutput=tool.confirmation?approvalSchema:tool.outputSchema;
  const dataOutput=tool.mutation&&!['finance','device','personal-device'].includes(tool.handler)?{anyOf:[nativeOutput,operationOutput]}:nativeOutput;
  return { name: tool.name, title: tool.name.replace(/^arbor_/, '').replace(/_/g, ' '), description: tool.description, inputSchema: tool.inputSchema, outputSchema: object({ data:dataOutput, untrusted_content: { const: true } }, ['data', 'untrusted_content']), securitySchemes,
    annotations: { readOnlyHint: !tool.mutation, destructiveHint: Boolean(tool.destructive || tool.nativeMethod === 'DELETE' || tool.module === 'admin' && tool.mutation), idempotentHint: true, openWorldHint: Boolean(tool.openWorld) },
    _meta: { securitySchemes, 'arbor/capability': tool.capabilityDescriptor } };
}
