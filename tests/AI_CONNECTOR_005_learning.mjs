import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleConnector } from '../worker/connector/index.js';
import { fixture, grant, ADMIN, USER_A, USER_B, jwt } from './AI_CONNECTOR_001_helpers.mjs';
const bookId = '40000000-0000-4000-8000-000000000004';
function setup() {
  const f = fixture(), writes = [];
  let revision = 'revision-1';
  const handler = request => handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async request => {
    const path = new URL(request.url).pathname;
    if (request.method !== 'GET') { writes.push({ path, method: request.method, body: await request.json() }); return Response.json({ ok: true, book: { id: bookId }, catalog: { revision: 'next' } }); }
    if (path.endsWith('/maintainer-status')) return Response.json({ ok: true, unlocked: request.headers.get('X-ACMS-Maintainer-Unlock') === 'unlock' });
    if (path.endsWith('/thalamus/catalog')) return Response.json({ ok: true, catalog: { revision, resources: [{ id: 'retained' }] } });
    return Response.json({ ok: true, books: [{ id: bookId, title: 'Cardiology', description: 'Heart', labels: [{ id: USER_A, name: 'Medicine' }], updated_at: revision, publisher: 'Retained' }, { id: USER_B, title: 'Other' }], labels: [{ id: USER_A, name: 'Medicine' }] });
  } });
  const mcp = async (g, name, args = {}) => {
    const r = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: name === 'tools/list' ? name : 'tools/call', params: { name, arguments: args } }) }));
    return { status: r.status, data: await r.json() };
  };
  const browser = async (path, body) => {
    const r = await handler(new Request('https://arbor.test/oauth/admin/' + path, { method: 'POST', headers: { Origin: 'https://arbor.test', Authorization: 'Bearer ' + jwt(ADMIN), 'Content-Type': 'application/json', 'X-ACMS-Maintainer-Unlock': 'unlock' }, body: JSON.stringify(body) }));
    return { status: r.status, data: await r.json() };
  };
  return { ...f, handler, mcp, browser, writes, bump: () => revision = 'revision-2' };
}
test('Library search filters only the native account-visible catalog; scopes never grant curator roles', async () => {
  const f = setup(), g = await grant(f.handler, USER_A, 'learning:read learning:admin system:write');
  const search = (await f.mcp(g, 'arbor_search_library', { query: 'heart' })).data.result;
  assert.equal(search.structuredContent.data.books.length, 1);
  assert.equal(search.structuredContent.data.books[0].id, bookId);
  const book = (await f.mcp(g, 'arbor_get_library_book', { book_id: ADMIN })).data.result;
  assert.equal(book.structuredContent.data.book, null);
  const names = (await f.mcp(g, 'tools/list')).data.result.tools.map(x => x.name);
  assert.ok(!names.includes('arbor_admin_add_library_book'));
  assert.ok(!names.includes('arbor_admin_get_library_source'));
  assert.equal((await f.mcp(g, 'arbor_admin_add_library_book', {})).data.error.code, -32602);
  assert.equal(f.writes.length, 0);
});
test('Library metadata patch waits for review, detects native changes and preserves unspecified fields', async () => {
  const f = setup(), g = await grant(f.handler, ADMIN, 'learning:admin');
  const prepared = (await f.mcp(g, 'arbor_admin_update_library_book', { book_id: bookId, expected_updated_at: 'revision-1', metadata: { title: 'Updated' }, request_id: 'learning_update_001' })).data.result.structuredContent.data;
  assert.equal(prepared.state, 'awaiting_confirmation'); assert.equal(f.writes.length, 0);
  const preview = (await f.browser('preview', { id: prepared.operation_id })).data;
  f.bump();
  const stale = await f.browser('confirm', { id: prepared.operation_id, nonce: preview.nonce, digest: preview.digest, approved: true, confirmation_text: 'SETUJU' });
  assert.equal(stale.status, 409); assert.equal(f.writes.length, 0);
  const renewed = (await f.mcp(g, 'arbor_admin_update_library_book', { book_id: bookId, expected_updated_at: 'revision-2', metadata: { title: 'Updated' }, request_id: 'learning_update_002' })).data.result.structuredContent.data;
  const fresh = (await f.browser('preview', { id: renewed.operation_id })).data;
  const result = await f.browser('confirm', { id: renewed.operation_id, nonce: fresh.nonce, digest: fresh.digest, approved: true, confirmation_text: 'SETUJU' });
  assert.equal(result.data.state, 'complete');
  assert.equal(f.writes[0].method, 'PATCH'); assert.equal(f.writes[0].path, '/api/learning/library/books/' + bookId);
  assert.equal(f.writes[0].body.publisher, 'Retained'); assert.equal(f.writes[0].body.expected_updated_at, 'revision-2');
  assert.deepEqual(f.writes[0].body.labels, ['Medicine']);
});
test('Thalamus confirmed replacement preserves unrelated resources and native expected revision', async () => {
  const f = setup(), g = await grant(f.handler, ADMIN, 'learning:admin');
  const resource = { id: 'new-resource', name: 'New', organization: 'Org', specialty: 'Medicine', type: 'Reference', description: 'Resource', access: 'free', url: 'https://example.org/', category_id: 'medicine', published: false };
  const prepared = (await f.mcp(g, 'arbor_admin_save_thalamus_resource', { resource, expected_revision: 'revision-1', request_id: 'thalamus_change_001' })).data.result.structuredContent.data;
  const preview = (await f.browser('preview', { id: prepared.operation_id })).data;
  const r = await f.browser('confirm', { id: prepared.operation_id, nonce: preview.nonce, digest: preview.digest, approved: true, confirmation_text: 'SETUJU' });
  assert.equal(r.data.state, 'complete'); assert.equal(f.writes[0].body.catalog.resources.length, 2);
  assert.equal(f.writes[0].body.catalog.resources[0].id, 'retained');
  assert.equal(f.writes[0].body.expected_revision, 'revision-1');
});

test('New curation needs renewed OAuth consent and a still-active curator role at confirmation', async () => {
  const f = setup(), old = await grant(f.handler, ADMIN, 'system:write admin:read');
  assert.ok(!(await f.mcp(old, 'tools/list')).data.result.tools.some(tool => tool.name === 'arbor_admin_delete_library_book'));
  f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'ACTIVE' }));
  const g = await grant(f.handler, USER_A, 'learning:admin');
  const op = (await f.mcp(g, 'arbor_admin_delete_library_book', { book_id: bookId, expected_updated_at: 'revision-1', request_id: 'learning_delete_request01' })).data.result.structuredContent.data;
  f.records.set(`__administrator/role/${USER_A}.json`, JSON.stringify({ user_id: USER_A, status: 'REVOKED' }));
  const request = new Request('https://arbor.test/oauth/admin/preview', { method: 'POST', headers: { Origin: 'https://arbor.test', Authorization: 'Bearer ' + jwt(USER_A), 'Content-Type': 'application/json', 'X-ACMS-Maintainer-Unlock': 'unlock' }, body: JSON.stringify({ id: op.operation_id }) });
  assert.equal((await f.handler(request)).status, 403); assert.equal(f.writes.length, 0);
});

test('Single-book deletion, cover removal and ready-upload publication preserve typed native contracts', async () => {
  for (const [name, args, method, check] of [
    ['arbor_admin_delete_library_book', { book_id: bookId, expected_updated_at: 'revision-1' }, 'DELETE', body => assert.equal(body.confirm_book_id, bookId)],
    ['arbor_admin_remove_library_cover', { book_id: bookId, expected_updated_at: 'revision-1' }, 'PATCH', body => { assert.equal(body.remove_cover, true); assert.equal(body.title, 'Cardiology'); }],
    ['arbor_admin_publish_uploaded_book', { upload_book_id: bookId, metadata: { title: 'Uploaded' } }, 'POST', body => { assert.equal(body.upload_book_id, bookId); assert.equal(body.source, undefined); }]
  ]) {
    const f = setup(), g = await grant(f.handler, ADMIN, 'learning:admin');
    const op = (await f.mcp(g, name, { ...args, request_id: 'learning_contract_001' })).data.result.structuredContent.data;
    assert.equal(f.writes.length, 0);
    const review = (await f.browser('preview', { id: op.operation_id })).data;
    const done = await f.browser('confirm', { id: op.operation_id, nonce: review.nonce, digest: review.digest, approved: true, confirmation_text: 'SETUJU' });
    assert.equal(done.data.state, 'complete'); assert.equal(f.writes.length, 1); assert.equal(f.writes[0].method, method); check(f.writes[0].body);
  }
});
