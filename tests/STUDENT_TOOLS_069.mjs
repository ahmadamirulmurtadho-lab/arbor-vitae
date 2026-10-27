import test from 'node:test';
import assert from 'node:assert/strict';
import defaults from '../public/assets/student-tools/catalog.json' with {type: 'json'};
import {readStudentCatalog, changeStudentCatalog, publicStudentCatalog, studentBrowserResponse} from '../worker/student-tools-catalog.js';
import {studentFavorites} from '../worker/student-tools-favorites.js';
import {handleStudentTools} from '../worker/student-tools.js';
import {ArborExploreSession} from '../worker/explore.js';
import {hash} from '../worker/connector/security.js';

const owner = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
export function bucket() {
  const records = new Map(); let serial = 0;
  return {records, get: async key => {const r = records.get(key); return r ? {etag: r.etag, json: async () => JSON.parse(r.value)} : null;}, put: async (key, value, options = {}) => {
    const old = records.get(key); if (options.onlyIf?.etagMatches && old?.etag !== options.onlyIf.etagMatches || options.onlyIf?.etagDoesNotMatch === '*' && old) return null;
    const row = {value, etag: String(++serial)}; records.set(key, row); return row;
  }};
}
const environment = () => ({ACMS_USER_ASSETS: bucket()});
const admin = {user: {id: owner}, can_manage: true};
const member = {user: {id: owner}};
const change = async (env, body) => changeStudentCatalog(env, admin, {...body, expected_revision: (await readStudentCatalog(env)).revision});

test('approved additions preserve the original nine and exclude cancelled LK21 and deferred Cobalt', () => {
  assert.equal(defaults.length, 24); assert.deepEqual(defaults.slice(0, 9).map(i => i.id), Array.from({length: 9}, (_, i) => 'student-' + (i + 1)));
  assert.equal(new Set(defaults.map(i => i.officialUrl)).size, defaults.length);
  assert.ok(defaults.every(i => i.officialUrl.startsWith('https://')));
  assert.ok(!JSON.stringify(defaults).match(/lk21|cobalt/i));
  assert.equal(defaults.find(i => i.name === 'A Soft Murmur').persistentAudio, true);
  assert.equal(defaults.find(i => i.name === 'PDF2Go').officialUrl, 'https://www.pdf2go.com/epub-to-pdf');
});
test('old catalog gets only new defaults without resurrecting deleted original services', async () => {
  const env = environment(); await env.ACMS_USER_ASSETS.put('__student_tools/production/catalog.json', JSON.stringify({revision: 'old', items: defaults.slice(1, 9)}));
  const next = await readStudentCatalog(env); assert.equal(next.items.length, 23); assert.ok(!next.items.some(i => i.id === 'student-1'));
  assert.equal(env.ACMS_USER_ASSETS.records.size, 1);
});
test('archiving hides the service, retains metadata and allows exact restoration', async () => {
  const env = environment(), original = defaults[3];
  const result = await change(env, {action: 'archive', id: original.id}); assert.equal(result.items.length, 23); assert.equal(result.archived_items.length, 1);
  assert.deepEqual(result.archived_items[0], {...original, archived: true});
  const visible = publicStudentCatalog(await readStudentCatalog(env), member); assert.equal(visible.archived_items, undefined); assert.ok(!visible.items.some(i => i.id === original.id));
  const blocked = await studentBrowserResponse(new Request('https://arbor.test/api/student-tools/browser/' + original.id), env).catch(e => e); assert.equal(blocked.status, 404);
  const restored = await change(env, {action: 'unarchive', id: original.id}); assert.deepEqual(restored.items.find(i => i.id === original.id), {...original, archived: false});
});
test('reordering includes archived rows once and persists across catalog reads', async () => {
  const env = environment(); await change(env, {action: 'archive', id: 'student-2'});
  const ids = defaults.map(i => i.id).reverse(); await change(env, {action: 'reorder', ids});
  assert.deepEqual((await readStudentCatalog(env)).items.map(i => i.id), ids);
  assert.deepEqual((await readStudentCatalog(env)).items.map(i => i.sortOrder), ids.map((_, i) => i + 1));
  await change(env, {action: 'unarchive', id: 'student-2'}); assert.deepEqual(publicStudentCatalog(await readStudentCatalog(env), member).items.map(i => i.id), ids);
});
test('invalid, stale and forged reorder/archive requests do not modify catalog', async () => {
  const env = environment(), ids = defaults.map(i => i.id);
  for (const invalid of [ids.slice(1), [...ids.slice(1), ids[1]], [...ids.slice(1), 'unknown'], 'student-1']) await assert.rejects(change(env, {action: 'reorder', ids: invalid}), e => e.status === 400);
  for (const action of ['reorder','archive','unarchive']) await assert.rejects(changeStudentCatalog(env, member, {action, ids, id: ids[0], expected_revision: 'initial'}), e => e.status === 403);
  await change(env, {action: 'archive', id: ids[0]}); await assert.rejects(changeStudentCatalog(env, admin, {action: 'reorder', ids, expected_revision: 'initial'}), e => e.status === 409);
});
test('deleting a custom archived service does not leave an archive or silently restore it', async () => {
  const env = environment(); const added = await change(env, {action: 'add', service: {name: 'Test service', officialUrl: 'https://example.org/', description: '', category: 'Test'}}), id = added.items.at(-1).id;
  await change(env, {action: 'archive', id}); await change(env, {action: 'delete', id});
  assert.ok(!(await readStudentCatalog(env)).items.some(i => i.id === id));
  const old = defaults.map(i => i.id); for (const id of old) await change(env, {action: 'delete', id});
  assert.deepEqual((await readStudentCatalog(env)).items, []);
});
test('favorites are per account, idempotent, and retained while a service is archived', async () => {
  const env = environment(); assert.deepEqual((await studentFavorites(env, member)).ids, []);
  let first = await studentFavorites(env, member, {id: 'student-1', favorite: true, expected_revision: 'initial'});
  first = await studentFavorites(env, member, {id: 'student-1', favorite: true, expected_revision: first.revision}); assert.deepEqual(first.ids, ['student-1']);
  assert.deepEqual((await studentFavorites(env, {user: {id: other}})).ids, []);
  await change(env, {action: 'archive', id: 'student-1'}); assert.deepEqual((await studentFavorites(env, member)).ids, ['student-1']);
  await assert.rejects(studentFavorites(env, {user: {id: other}}, {id: 'student-1', favorite: true, expected_revision: 'initial'}), e => e.status === 404);
  await change(env, {action: 'delete', id: 'student-1'});
  assert.deepEqual((await studentFavorites(env, member, {id: 'student-1', favorite: false, expected_revision: first.revision})).ids, []);
});
test('favorite writes reject owner injection, malformed payloads, missing auth and stale revisions', async () => {
  const env = environment(), body = {id: 'student-1', favorite: true, expected_revision: 'initial'};
  for (const extra of [{user_id: other}, {favorite: 'yes'}, {id: 12}]) await assert.rejects(studentFavorites(env, member, {...body, ...extra}), e => e.status === 400);
  await assert.rejects(studentFavorites(env, {}, body), e => e.status === 401);
  await studentFavorites(env, member, body); await assert.rejects(studentFavorites(env, member, body), e => e.status === 409);
  assert.equal(env.ACMS_USER_ASSETS.records.size, 1);
});
test('racing favorite writes and racing catalog reorder preserve exactly one winner', async () => {
  const env = environment(); const results = await Promise.allSettled(['student-1','student-2'].map(id => studentFavorites(env, member, {id, favorite: true, expected_revision: 'initial'})));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1); assert.equal(results.find(r => r.status === 'rejected').reason.status, 409);
  const orders = await Promise.allSettled([defaults.map(i => i.id), defaults.map(i => i.id).reverse()].map(ids => changeStudentCatalog(env, admin, {action: 'reorder', ids, expected_revision: 'initial'})));
  assert.equal(orders.filter(r => r.status === 'fulfilled').length, 1); assert.equal(orders.find(r => r.status === 'rejected').reason.status, 409);
});
test('preview favorite storage cannot modify production favorites', async () => {
  const env = environment(), preview = {...env, AV_CONNECTOR_ORIGIN: 'https://mahasiswa-explore-preview.arborvitae.workers.dev'};
  await studentFavorites(preview, member, {id: 'student-1', favorite: true, expected_revision: 'initial'});
  assert.deepEqual((await studentFavorites(env, member)).ids, []); assert.deepEqual((await studentFavorites(preview, member)).ids, ['student-1']);
});
test('favorites HTTP route enforces methods, media type, origin and auth', async () => {
  const env = environment(), deps = {authorize: async () => member};
  const r = (method, headers = {}) => new Request('https://arbor.test/api/student-tools/favorites', {method, headers});
  assert.equal((await handleStudentTools(r('GET'), env, deps)).status, 200);
  assert.equal((await handleStudentTools(r('DELETE'), env, deps)).status, 405);
  assert.equal((await handleStudentTools(r('POST'), env, deps)).status, 415);
  assert.equal((await handleStudentTools(r('GET', {Origin: 'https://other.test'}), env, deps)).status, 403);
  assert.equal((await handleStudentTools(r('GET'), env, {authorize: async () => ({})})).status, 401);
});
test('demo dispatcher rejects persistent favorites and expires normally without R2 favorite writes', async () => {
  const env = environment(), rows = new Map([['session', {user_id: owner, expires: Date.now() + 300000, token_hash: await hash('test-token')}]]);
  const state = {storage: {get: async key => rows.get(key), put: async (key, value) => rows.set(key, value)}, blockConcurrencyWhile: fn => fn(), waitUntil: () => {}};
  const session = new ArborExploreSession(state, env);
  const request = () => new Request('https://internal/api/student-tools/favorites', {method: 'POST', headers: {'X-Explore-Token': 'test-token', 'Content-Type': 'application/json'}, body: JSON.stringify({id: 'student-1', favorite: true, expected_revision: 'initial'})});
  assert.equal((await session.fetch(request())).status, 403); assert.equal(env.ACMS_USER_ASSETS.records.size, 0);
  rows.get('session').expires = Date.now() - 1; assert.equal((await session.fetch(request())).status, 410);
});
