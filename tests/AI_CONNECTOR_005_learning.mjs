import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleConnector } from '../worker/connector/index.js';
import { delegatedRequestContext } from '../worker/connector/delegation.js';
import { cleanThalamusResource } from '../worker/thalamus.js';
import { fixture, grant, ADMIN, USER_A } from './AI_CONNECTOR_001_helpers.mjs';
const bookId = '40000000-0000-4000-8000-000000000004';
function setup() {
  const f = fixture(), writes = [], behavior = { nextWriteStatus: 200 };
  const catalog = { revision: 'revision-1', categories: [{ id: 'medical-education', name: 'Medical Education' }], resources: [{ id: 'retained', url: 'https://example.org/old' }] };
  const book = { id: bookId, title: 'Cardiology', updated_at: 'revision-1', publisher: 'Retained', labels: ['Medicine'] };
  const handler = request => handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async request => {
    const path = new URL(request.url).pathname;
    if (request.method !== 'GET') {
      const body = await request.json(); writes.push({ path, method: request.method, body, context: delegatedRequestContext(request) });
      if (behavior.nextWriteStatus !== 200) {
        const status = behavior.nextWriteStatus;
        behavior.nextWriteStatus = 200;
        return Response.json({ ok: false, error: { code: 'LIBRARY_SOURCE_UPSTREAM_FAILED' } }, { status });
      }
      if (path.endsWith('/thalamus/catalog')) Object.assign(catalog, body.catalog, { revision: 'revision-2' });
      else Object.assign(book, body, { id: bookId });
      return Response.json({ ok: true, book, catalog });
    }
    return Response.json(path.endsWith('/thalamus/catalog') ? { ok: true, catalog } : { ok: true, books: [book], labels: [] });
  } });
  const mcp = async (g, name, args = {}) => {
    const response = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: name === 'tools/list' ? name : 'tools/call', params: { name, arguments: args } }) }));
    return response.json();
  };
  return { ...f, mcp, handler, writes, book, catalog, behavior };
}
test('Student can add a Drive book directly under native ownership; scopes do not grant curator roles', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'learning:read learning:write learning:admin');
  const names = (await f.mcp(g, 'tools/list')).result.tools.map(tool => tool.name);
  assert.ok(names.includes('arbor_add_book_from_drive')); assert.ok(!names.includes('arbor_admin_delete_library_book'));
  const args = { source: 'https://drive.google.com/file/d/fixture-book/view', metadata: { title: 'Actual source title' }, request_id: 'learning_drive_direct_01' };
  const saved = await f.mcp(g, 'arbor_add_book_from_drive', args);
  assert.equal(saved.result.structuredContent.data.book.id, bookId);
  assert.equal(f.writes[0].path, '/api/learning/library/books');
  assert.equal(f.writes[0].body.title, args.metadata.title); assert.equal(f.writes[0].body.source, args.source);
  assert.deepEqual(await f.mcp(g, 'arbor_add_book_from_drive', args), saved); assert.equal(f.writes.length, 1);
  const found = await f.mcp(g, 'arbor_get_library_book', { book_id: bookId }); assert.equal(found.result.structuredContent.data.book.title, args.metadata.title);
  assert.equal((await f.mcp(g, 'arbor_add_book_from_drive', { ...args, user_id: ADMIN })).result.isError, true);
});
test('Curator edits execute without native unlock, preserve metadata, and reject stale revisions', async () => {
  const f = setup(), g = await grant(f.handler, ADMIN, 'learning:admin');
  const args = { book_id: bookId, expected_updated_at: 'revision-1', metadata: { title: 'Updated' }, request_id: 'learning_direct_edit_01' };
  const result = await f.mcp(g, 'arbor_admin_update_library_book', args);
  assert.equal(result.result.structuredContent.data.state, 'complete');
  assert.equal(f.writes[0].context.admin, true); assert.equal(f.writes[0].body.publisher, 'Retained');
  f.book.updated_at = 'revision-2';
  const stale = await f.mcp(g, 'arbor_admin_update_library_book', { ...args, request_id: 'learning_stale_edit_02' });
  assert.equal(stale.result.structuredContent.data.state, 'failed'); assert.equal(f.writes.length, 1);
});
test('An uncertain curator upload can be checked and a later upload is not blocked by its finished lock', async () => {
  const f = setup(), g = await grant(f.handler, ADMIN, 'learning:admin');
  const source = 'https://drive.google.com/file/d/fixture-book/view';
  const first = { source, metadata: { title: 'First book' }, request_id: 'learning_uncertain_book_01' };
  f.behavior.nextWriteStatus = 502;
  const uncertain = await f.mcp(g, 'arbor_admin_add_library_book', first);
  assert.equal(uncertain.result.structuredContent.data.state, 'uncertain');
  assert.deepEqual(await f.mcp(g, 'arbor_admin_add_library_book', first), uncertain);
  assert.equal(f.writes.length, 1);
  const second = await f.mcp(g, 'arbor_admin_add_library_book', { ...first, metadata: { title: 'Second book' }, request_id: 'learning_next_book_02' });
  assert.equal(second.result.structuredContent.data.state, 'complete');
  assert.equal(f.writes.length, 2);
});
test('Thalamus link automation persists a pending-verification publication and preserves other resources', async () => {
  const f = setup(), g = await grant(f.handler, ADMIN, 'learning:admin');
  const args = { url: 'https://example.org/new', name: 'Actual website title', request_id: 'thalamus_direct_link_01' };
  const saved = await f.mcp(g, 'arbor_add_thalamus_link', args);
  assert.equal(saved.result.structuredContent.data.state, 'complete');
  const resource = f.catalog.resources.find(row => row.url === args.url);
  assert.equal(resource.published, true); assert.equal(resource.verification_status, 'pending'); assert.equal(resource.verified_at, null);
  assert.equal(cleanThalamusResource(resource).verification_status, 'pending');
  assert.equal(f.catalog.resources[0].id, 'retained'); assert.equal(f.writes[0].body.expected_revision, 'revision-1');
  assert.deepEqual(await f.mcp(g, 'arbor_add_thalamus_link', args), saved); assert.equal(f.writes.length, 1);
});
test('Revoking a curator role stops subsequent direct operations', async () => {
  const f = setup(); f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'ACTIVE' }));
  const g = await grant(f.handler, USER_A, 'learning:admin');
  f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'REVOKED' }));
  const result = await f.mcp(g, 'arbor_add_thalamus_link', { url: 'https://example.org/', request_id: 'revoked_curator_link_01' });
  assert.equal(result.error.code, -32602); assert.equal(f.writes.length, 0);
});
