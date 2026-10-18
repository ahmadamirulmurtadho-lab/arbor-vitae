import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, USER_A, USER_B } from './AI_CONNECTOR_001_helpers.mjs';
import { store } from '../worker/connector/store.js';
import { hash, seal } from '../worker/connector/security.js';
import { OPERATION_LEASE_MS } from '../worker/connector/operations.js';

const request = (id, overrides = {}) => ({ protocol: 2, connection: 'fixture-connection', user_id: USER_A, tool: 'arbor_add_book_from_drive', id, digest: 'digest-' + id, resource: 'library:source:' + id, ...overrides });
const begin = (f, b) => store(f.env, '/idempotency/begin', b);
const ticket = (b, op) => ({ ...b, token: op.token, fence: op.fence });
const finish = (f, b, op, result = { ok: true }) => store(f.env, '/idempotency/finish', { ...ticket(b, op), phase: 'COMPLETE', result });

test('reproduces legacy cross-tool request namespace collision and 24-hour per-tool blocking', async () => {
  const f = fixture(), b = request('legacy'); delete b.protocol;
  await begin(f, b);
  await assert.rejects(begin(f, { ...b, tool: 'arbor_add_thalamus_link', digest: 'another-payload' }), /idempotency_conflict/);
  await assert.rejects(begin(f, { ...b, id: 'another', digest: 'another-payload' }), /concurrent_mutation/);
  const held = await f.db.get('mutation:' + await hash(USER_A + ':' + b.tool));
  assert.ok(held.expires - Date.now() > 23 * 3600000);
});
test('different sources and modules run without a shared false global lock', async () => {
  const f = fixture();
  const results = await Promise.all(Array.from({ length: 10 }, (_, i) => begin(f, request('source-' + i))));
  assert.equal(results.filter(x => x.state === 'new').length, 10);
  assert.equal((await begin(f, request('thalamus', { tool: 'arbor_add_thalamus_link', resource: 'catalog:thalamus' }))).state, 'new');
});
test('shared resource is queued and can resume with the same identity after the owner finishes', async () => {
  const f = fixture(), a = request('first', { resource: 'catalog:thalamus' }), b = request('second', { resource: a.resource });
  const owner = await begin(f, a), queued = await begin(f, b);
  assert.equal(queued.phase, 'QUEUED'); assert.equal(queued.token, undefined);
  await finish(f, a, owner);
  const next = await begin(f, b); assert.equal(next.state, 'new'); assert.ok(next.fence > owner.fence);
});
test('request IDs are scoped by tool and exact retries return the stored result without another execution', async () => {
  const f = fixture(), b = request('same-request'), op = await begin(f, b);
  await finish(f, b, op, { book: { id: 'book-a' } });
  assert.deepEqual((await begin(f, b)).result, { book: { id: 'book-a' } });
  await assert.rejects(begin(f, { ...b, digest: 'changed' }), /same_tool_request_id_different_payload/);
  assert.equal((await begin(f, { ...b, tool: 'arbor_add_thalamus_link', digest: 'other-tool', resource: 'catalog:thalamus' })).state, 'new');
});
test('an interrupted validation is safely requeued and gets a new fencing token', async t => {
  const f = fixture(), b = request('validation'), owner = await begin(f, b), now = Date.now();
  t.mock.method(Date, 'now', () => now + OPERATION_LEASE_MS + 1);
  const next = await begin(f, b);
  assert.equal(next.state, 'new'); assert.notEqual(next.token, owner.token); assert.ok(next.fence > owner.fence);
  await assert.rejects(finish(f, b, owner), /lease_lost/);
  await finish(f, b, next);
});
test('crash after execution becomes uncertain; an old owner cannot finish or release a newer lease', async t => {
  const f = fixture(), b = request('crashed', { resource: 'library:book:a' }), owner = await begin(f, b);
  await store(f.env, '/idempotency/phase', { ...ticket(b, owner), phase: 'EXECUTING' });
  const now = Date.now(); t.mock.method(Date, 'now', () => now + OPERATION_LEASE_MS + 1);
  assert.equal((await begin(f, b)).phase, 'UNCERTAIN');
  const other = request('replacement', { resource: b.resource }), next = await begin(f, other);
  assert.equal(next.phase,'QUEUED');assert.equal(next.reason,'resource_requires_native_readback');
  await assert.rejects(finish(f,b,owner),/lease_lost/);
  await store(f.env,'/idempotency/reconcile',{...b,phase:'COMPLETE',result:{ok:true,readback:true}});
  const replacement=await begin(f,other);assert.ok(replacement.fence>owner.fence);
  await assert.rejects(finish(f,b,owner),/lease_lost/);
  await finish(f,other,replacement);
});
test('failed operations release their resource and replay their original failure', async () => {
  const f = fixture(), b = request('failed'), op = await begin(f, b), result = { isError: true, content: [{ type: 'text', text: 'SOURCE_UNAVAILABLE' }] };
  await store(f.env, '/idempotency/finish', { ...ticket(b, op), phase: 'FAILED', result });
  assert.deepEqual((await begin(f, b)).result, result);
  assert.equal((await begin(f, request('new', { resource: b.resource }))).state, 'new');
});
test('uncertain results can only be settled by matching native reconciliation and retain idempotency', async () => {
  const f = fixture(), b = request('uncertain'), op = await begin(f, b);
  await store(f.env, '/idempotency/finish', { ...ticket(b, op), phase: 'UNCERTAIN', result: { isError: true } });
  await assert.rejects(store(f.env, '/idempotency/reconcile', { ...b, digest: 'wrong', phase: 'COMPLETE', result: {} }), /not_reconcilable/);
  const value = { book: { id: 'readback-book' } };
  await store(f.env, '/idempotency/reconcile', { ...b, phase: 'COMPLETE', result: value });
  assert.deepEqual((await begin(f, b)).result, value);
});
test('status is account-bound, does not expose result or lease secrets, and does not expire completed idempotency', async t => {
  const f = fixture(), b = request('status'), op = await begin(f, b);
  await finish(f, b, op, { private: 'not-status-output' });
  await assert.rejects(store(f.env, '/idempotency/status', { ...b, user_id: USER_B }), /not_found/);
  const now = Date.now(); t.mock.method(Date, 'now', () => now + 40 * 86400000);
  await f.object.alarm();
  const status = await store(f.env, '/idempotency/status', b);
  assert.equal(status.phase, 'COMPLETE'); assert.equal(status.result, undefined); assert.equal(status.token, undefined);
  assert.deepEqual((await begin(f, b)).result, { private: 'not-status-output' });
});
test('legacy pending records and active locks are preserved and surfaced for native readback', async () => {
  const f = fixture(), b = request('legacy-pending');
  await begin(f, { ...b, protocol: undefined });
  const key = 'mutation:' + await hash(USER_A + ':' + b.tool), old = await f.db.get(key);
  assert.equal((await begin(f, b)).phase, 'UNCERTAIN');
  assert.deepEqual(await f.db.get(key), old);
  assert.equal((await begin(f, request('unrelated-source'))).state, 'new');
});
test('legacy completed retries migrate without rerunning a successful write', async () => {
  const f = fixture(), b = request('legacy-complete'), result = { structuredContent: { data: { book: { id: 'existing' } } } };
  await f.db.put(`operation:${b.connection}:${b.id}`, { digest: b.digest, state: 'complete', expires: Date.now() + 86400000, encrypted_result: await seal(result, f.env, 'operation:' + b.connection + ':' + b.id) });
  assert.deepEqual((await begin(f, b)).result, result);
  assert.equal((await store(f.env, '/idempotency/status', b)).phase, 'COMPLETE');
});

test('MCP retry reconciles a persisted import after a lost response without another publication',async()=>{
 const {handleConnector}=await import('../worker/connector/index.js');const {grant,ADMIN}=await import('./AI_CONNECTOR_001_helpers.mjs');
 const f=fixture();let writes=0,readbacks=0;
 const book={id:USER_A,title:'Persisted despite lost response'};
 const handler=request=>handleConnector(request,f.env,{authenticate:f.authenticate,dispatch:async request=>{
  const path=new URL(request.url).pathname;
  if(path==='/api/learning/library/import-status'){readbacks++;return Response.json({ok:true,book,cover:{status:'catalog_readback_reconciled'}});}
  if(path==='/api/learning/library/books'){writes++;return Response.json({ok:false,error:{code:'FIXTURE_RESPONSE_LOST'}},{status:503});}
  throw Error('Unexpected fixture route');
 }});
 const g=await grant(handler,ADMIN,'arbor:read learning:write');
 const args={source:'https://drive.google.com/file/d/source_fixture_12345/view',request_id:'uncertain_native_retry_001'};
 const call=async()=>{const response=await handler(new Request('https://arbor.test/mcp',{method:'POST',headers:{Authorization:'Bearer '+g.tokens.access_token,Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'arbor_add_book_from_drive',arguments:args}})}));return (await response.json()).result;};
 assert.equal((await call()).isError,true);const reconciled=await call();assert.equal(reconciled.isError,undefined);assert.equal(reconciled.structuredContent.data.book.id,USER_A);assert.equal(writes,1);assert.equal(readbacks,1);
 assert.equal((await call()).structuredContent.data.book.id,USER_A);assert.equal(writes,1);assert.equal(readbacks,1);
});

test('MCP output contracts admit queued and validating mutation receipts as well as native completion',async()=>{
 const {default:Ajv}=await import('ajv');const {registry,describe}=await import('../worker/connector/registry.js');const {operationEnvelope}=await import('../worker/connector/mutation.js');
 const ajv=new Ajv({strict:false});
 for(const name of ['arbor_add_book_from_drive','arbor_admin_add_library_book','arbor_admin_render_library_cover','arbor_add_thalamus_link']){
  const validate=ajv.compile(describe(registry.get(name)).outputSchema);
  for(const phase of ['QUEUED','VALIDATING','EXECUTING','UNCERTAIN'])assert.equal(validate(operationEnvelope({phase,state:phase.toLowerCase(),operation_id:'fixture-operation',updated_at:Date.now()}).structuredContent),true,name+': '+JSON.stringify(validate.errors));
 }
});
