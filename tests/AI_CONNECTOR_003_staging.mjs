import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStagingAssets } from '../worker/connector/staging-assets.js';
test('Staging connector assets are embedded and private paths never reach production', async () => {
  let called = false;
  const assets = createStagingAssets({ '/ai-connector.html': { body: btoa('consent'), type: 'text/html' } }, async () => { called = true; throw Error(); });
  assert.equal(await (await assets.fetch(new Request('https://staging.test/ai-connector.html'))).text(), 'consent');
  assert.equal(await (await assets.fetch(new Request('https://staging.test/ai-connector.html', { method: 'HEAD' }))).text(), '');
  for (const path of ['/api/payments', '/oauth/token', '/config.js', '/assets/%2fsecret', '/unknown']) assert.equal((await assets.fetch(new Request('https://staging.test' + path))).status, 404);
  assert.equal((await assets.fetch(new Request('https://staging.test/assets/app.js', { method: 'POST' }))).status, 405);
  assert.equal(called, false);
});
test('Public asset fetch strips user credentials and query and never proxies dynamic routes', async () => {
  const assets = createStagingAssets({}, async request => {
    assert.equal(request.url, 'https://mahasiswa.arborvitae.workers.dev/assets/app.js');
    assert.equal(request.headers.has('Authorization'), false); assert.equal(request.headers.has('Cookie'), false);
    assert.equal(request.redirect, 'manual');
    return new Response('public script', { headers: { 'Content-Type': 'text/javascript', 'Set-Cookie': 'unexpected=value' } });
  });
  const response = await assets.fetch(new Request('https://staging.test/assets/app.js?token=private', { headers: { Authorization: 'Bearer private', Cookie: 'private=value' } }));
  assert.equal(await response.text(), 'public script'); assert.equal(response.headers.has('Set-Cookie'), false);
});
test('Staging assets reject external or API redirects and handle source outages', async () => {
  for (const target of ['https://external.test/', '/api/account']) {
    const assets = createStagingAssets({}, async () => new Response(null, { status: 302, headers: { Location: target } }));
    assert.equal((await assets.fetch(new Request('https://staging.test/'))).status, 502);
  }
  const assets = createStagingAssets({}, async () => { throw Error('private detail'); });
  const response = await assets.fetch(new Request('https://staging.test/'));
  assert.equal(response.status, 503); assert.equal(await response.text(), '{"error":"staging_public_assets_unavailable"}');
});
test('Staging document CSP permits its isolated Neon host and removes the production Data API destination', async () => {
  const assets = createStagingAssets({}, async () => new Response('html', { headers: { 'Content-Security-Policy': "default-src 'self'; connect-src 'self' https://*.supabase.co https://ep-green-term-azp31bhm.apirest.c-3.ap-southeast-1.aws.neon.tech; object-src 'none'" } }));
  const response = await assets.fetch(new Request('https://staging.test/'));
  const policy = response.headers.get('Content-Security-Policy');
  assert.match(policy, /ep-late-silence-azd8vt48/); assert.doesNotMatch(policy, /ep-green-term-azp31bhm/);
  assert.ok(policy.includes("object-src 'none'")); assert.ok(policy.includes("default-src 'self'"));
});
