import test from 'node:test';
import assert from 'node:assert/strict';
import {handleStudentTools, reserveStudentTools} from '../worker/student-tools.js';
import {ArborExploreSession} from '../worker/explore.js';
import {hash} from '../worker/connector/security.js';

const owner = '11111111-1111-4111-8111-111111111111';
const env = {DEEPL_API_KEY: 'fake-deepl-fixture-secret', LANGUAGETOOL_USERNAME: 'fixture@example.test', LANGUAGETOOL_API_KEY: 'fake-lt-fixture-secret'};
const data = {provider: 'deepl', text: 'Hello world', target_language: 'ID', consent: true};
const req = (body = data, extra = {}) => new Request('https://arbor.test/api/student-tools/process', {method: 'POST', headers: {'Content-Type': 'application/json', ...extra}, body: JSON.stringify(body)});
const deps = changes => ({authorize: async () => ({user: {id: owner}}), reserve: async () => {}, fetcher: async () => Response.json({translations: [{text: 'Halo dunia', detected_source_language: 'EN'}]}), ...changes});

test('access/origin errors do not call provider or reserve quota', async () => {
  let sent = 0; const options = deps({reserve: async () => sent++, fetcher: async () => sent++});
  assert.equal((await handleStudentTools(req(), env, {...options, authorize: async () => ({error: new Response('', {status: 403})})})).status, 403);
  assert.equal((await handleStudentTools(req(), env, {...options, authorize: async () => ({})})).status, 401);
  assert.equal((await handleStudentTools(req(data, {Origin: 'https://other.test'}), env, options)).status, 403);
  assert.equal(sent, 0);
});
test('status contains configuration booleans and no credentials', async () => {
  const r = await handleStudentTools(new Request('https://arbor.test/api/student-tools/status'), env, deps());
  const text = await r.text(); assert.equal(r.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(JSON.parse(text).providers.deepl.configured, true); assert.ok(!text.includes('fixture-secret')); assert.ok(!text.includes('fixture@example'));
});
test('configuration, consent, limits and unsupported fields fail before billing', async () => {
  let sent = 0; const options = deps({reserve: async () => sent++, fetcher: async () => sent++});
  for (const body of [{...data, consent: false}, {...data, text: 'x'.repeat(5001)}, {...data, target_language: 'invalid'}, {...data, api_key: 'client-key'}, {...data, user_id: owner}, {...data, provider: 'arbitrary'}]) {
    assert.ok((await handleStudentTools(req(body), env, options)).status >= 400);
  }
  assert.equal((await handleStudentTools(req(), {}, options)).status, 503); assert.equal(sent, 0);
});
test('DeepL request uses fixed endpoint and server key, no duplicate retry', async () => {
  let count = 0; const response = await handleStudentTools(req(), env, deps({fetcher: async (url, options) => {
    count++; assert.equal(url, 'https://api-free.deepl.com/v2/translate'); assert.equal(options.headers.Authorization, 'DeepL-Auth-Key ' + env.DEEPL_API_KEY);
    assert.equal(options.redirect, 'error'); assert.deepEqual(JSON.parse(options.body), {text: [data.text], target_lang: 'ID'});
    return Response.json({translations: [{text: '<script>safe as text</script>', detected_source_language: 'EN'}]});
  }}));
  assert.equal(count, 1); assert.equal((await response.json()).text, '<script>safe as text</script>');
});
test('LanguageTool sanitizes output and keeps UTF-16 offsets for Unicode text', async () => {
  const response = await handleStudentTools(req({provider: 'languagetool', language: 'en-US', text: '😀 an test', consent: true}), env, deps({fetcher: async (url, options) => {
    assert.equal(url, 'https://api.languagetoolplus.com/v2/check'); const form = new URLSearchParams(options.body); assert.equal(form.get('apiKey'), env.LANGUAGETOOL_API_KEY); assert.equal(form.get('text'), '😀 an test');
    return Response.json({matches: [{offset: 3, length: 2, message: 'Use a', replacements: [{value: 'a'}], private: 'discard'}, {offset: -1, length: 20, message: 'bad'}]});
  }}));
  assert.deepEqual((await response.json()).matches, [{offset: 3, length: 2, message: 'Use a', replacements: ['a']}]);
});
test('quota/auth/upstream errors redact provider response and never retry', async () => {
  for (const [upstream, expected] of [[429, 429], [456, 429], [403, 503], [500, 502]]) {
    let calls = 0; const r = await handleStudentTools(req(), env, deps({fetcher: async () => {calls++; return new Response('SECRET PRIVATE UPSTREAM TEXT', {status: upstream});}}));
    assert.equal(r.status, expected); assert.equal(calls, 1); assert.ok(!(await r.text()).includes('PRIVATE'));
  }
});
test('malformed and oversize responses fail closed', async () => {
  for (const response of [Response.json({translations: []}), Response.json({translations: [{text: 42}]}), new Response('x'.repeat(1000001))]) {
    assert.equal((await handleStudentTools(req(), env, deps({fetcher: async () => response}))).status, 502);
  }
});
test('network failure and quota reservation stop processing without leaking errors', async () => {
  let calls = 0;
  const r = await handleStudentTools(req(), env, deps({reserve: async () => {throw Object.assign(Error('Wait'), {code: 'RATE_LIMIT', status: 429});}, fetcher: async () => calls++}));
  assert.equal(r.status, 429); assert.equal(calls, 0);
  const n = await handleStudentTools(req(), env, deps({fetcher: async () => {throw Error('SECRET key');}})); assert.equal(n.status, 502); assert.ok(!(await n.text()).includes('SECRET'));
});
test('R2 rate reservation is account-scoped and optimistic writes reject races', async () => {
  const records = new Map(); let etag = 0, reject = false;
  const e = {ACMS_USER_ASSETS: {get: async key => records.get(key) || null, put: async (key, value, options) => {
    if (reject) return null;
    const before = records.get(key); assert.equal(options.onlyIf.etagMatches || '*', before?.etag || '*');
    const r = {etag: String(++etag), json: async () => JSON.parse(value)}; records.set(key, r); return r;
  }}};
  await reserveStudentTools(e, owner, 3600000); await assert.rejects(reserveStudentTools(e, owner, 3600001), /Beri jeda/);
  await reserveStudentTools(e, '22222222-2222-4222-8222-222222222222', 3600001); assert.equal(records.size, 2);
  reject = true; await assert.rejects(reserveStudentTools(e, owner, 3606000), /Permintaan lain/);
  assert.ok([...records.values()].every(r => typeof r.json === 'function'));
});

test('real demo dispatcher exposes provider status only while the demo token is valid', async () => {
  const rows = new Map([['session', {user_id: owner, expires: Date.now() + 300000, token_hash: await hash('test-token')}]]);
  const state = {storage: {get: async key => rows.get(key), put: async (key, value) => rows.set(key, value)}, blockConcurrencyWhile: fn => fn(), waitUntil: () => {}};
  const session = new ArborExploreSession(state, {});
  const request = token => new Request('https://internal/api/student-tools/status', {headers: {'X-Explore-Token': token}});
  const response = await session.fetch(request('test-token')); assert.equal(response.status, 200); assert.equal((await response.json()).providers.deepl.configured, false);
  assert.equal((await session.fetch(request('wrong-token'))).status, 401);
  rows.get('session').expires = Date.now() - 1; assert.equal((await session.fetch(request('test-token'))).status, 410);
});
