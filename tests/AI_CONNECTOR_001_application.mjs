import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker/index.js';
import { registry } from '../worker/connector/registry.js';
import { acceptLearningConsent, learningConsentDocument } from '../worker/learning-consent.js';
import { fixture, grant, ADMIN } from './AI_CONNECTOR_001_helpers.mjs';

test('Original 18 adapters execute against native application handlers with fixture Auth, R2 and Neon', async () => {
  const f = fixture();
  f.env.ACMS_SUPABASE_URL = 'https://auth-fixture.supabase.co';
  f.env.ACMS_SUPABASE_PUBLISHABLE_KEY = 'fixture-public-key';
  f.env.ACMS_NEON_DATA_API_URL = 'https://data.fixture.test/neondb/rest/v1';
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (String(url) === f.env.ACMS_SUPABASE_URL + '/auth/v1/user') {
      const token = (options.headers.Authorization || '').replace('Bearer ', '');
      const { sub, exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      return exp > Date.now() / 1000 ? Response.json({ id: sub, email: 'fixture@example.test', created_at: '2020-01-01T00:00:00Z' }) : new Response('', { status: 401 });
    }
    if (String(url).startsWith(f.env.ACMS_NEON_DATA_API_URL + '/av_library_books?') || String(url).startsWith(f.env.ACMS_NEON_DATA_API_URL + '/av_library_labels?')) return Response.json([]);
    throw Error('Unexpected upstream in adapter integration fixture');
  };
  try {
    const doc = await learningConsentDocument();
    await acceptLearningConsent(f.env.ACMS_USER_ASSETS, ADMIN, { version: doc.version, content_hash: doc.content_hash, entry_point: 'thalamus', affirmations: { C1: true, C2: true, C3: true, C4: true } });
    const handler = request => worker.fetch(request, f.env, { waitUntil() {} });
    const g = await grant(handler, ADMIN, 'arbor:read learning:read learning:write finance:read system:read');
    assert.ok(g.tokens.access_token);
    let count = 0;
    for (const tool of [...registry.values()].filter(tool => ['account', 'learning', 'auditori', 'rewards', 'system'].includes(tool.module)&&tool.handler!=='operation')) {
      const arguments_ = tool.mutation ? { id: 'pubmed', favorite: true, request_id: 'integration_fixture_123' } : {};
      const response = await handler(new Request('https://arbor.test/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + g.tokens.access_token, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++count, method: 'tools/call', params: { name: tool.name, arguments: arguments_ } }) }));
      const data = await response.json();
      assert.equal(response.status, 200, tool.name + ': ' + JSON.stringify(data));
      assert.equal(data.result?.isError, undefined, tool.name + ': ' + JSON.stringify(data));
      assert.equal(data.result.structuredContent.data.ok, true, tool.name);
      assert.equal(tool.outputValidator(data.result.structuredContent.data), true, tool.name);
    }
    assert.equal(count, 18);
  } finally { globalThis.fetch = fetchOriginal; }
});

test('Staging frontend config follows staging bindings and never emits server-only credentials', async () => {
  const f = fixture();
  f.env.AV_CONNECTOR_SERVE_CONFIG = 'true';
  f.env.ACMS_SUPABASE_URL = 'https://staging-fixture.supabase.co';
  f.env.ACMS_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fixture_only';
  f.env.ACMS_NEON_DATA_API_URL = 'https://staging.fixture.test/neondb/rest/v1';
  f.env.GEMINI_API_KEY = 'fixture-server-key-must-not-escape';
  const request = () => worker.fetch(new Request('https://arbor.test/config.js'), f.env, {});
  const response = await request();
  assert.equal(response.status, 200);
  const script = await response.text();
  assert.match(script, /staging-fixture\.supabase\.co/);
  assert.doesNotMatch(script, /fixture-server-key|AV_CONNECTOR_SESSION_KEY/);
  assert.ok(!script.includes(f.env.AV_CONNECTOR_SESSION_KEY));
  f.env.ACMS_SUPABASE_PUBLISHABLE_KEY = 'sb_secret_fixture';
  assert.equal((await request()).status, 503);
  const service = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  f.env.ACMS_SUPABASE_PUBLISHABLE_KEY = 'header.' + service + '.signature';
  assert.equal((await request()).status, 503);
});
