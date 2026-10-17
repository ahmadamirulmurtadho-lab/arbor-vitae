import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { fixture, USER_A, jwt } from './AI_CONNECTOR_001_helpers.mjs';
import { handleConnector } from '../worker/connector/index.js';
import { store } from '../worker/connector/store.js';
import { hash } from '../worker/connector/security.js';

const files = new Map([
  ['/ai-connector.html', ['public/ai-connector.html', 'text/html']],
  ['/assets/ai-connector.js', ['public/assets/ai-connector.js', 'text/javascript']],
  ['/assets/ai-connector.css', ['public/assets/ai-connector.css', 'text/css']],
  ['/assets/logos/arbor-vitae-founder-20260917-640.webp', ['public/assets/logos/arbor-vitae-founder-20260917-640.webp', 'image/webp']],
  ['/config.js', ['public/config.js', 'text/javascript']]
]);
test('Consent and connection UI handles approval, rejection, expiry, revocation, keyboard, mobile and both themes', async () => {
  const f = fixture(); f.env.AV_CONNECTOR_DEV = 'true';
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, f.env.AV_CONNECTOR_ORIGIN);
      if (files.has(url.pathname)) { const [file, type] = files.get(url.pathname); res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(await fs.readFile(file)); return; }
      if (url.pathname === '/') { res.end('Arbor Vitae fixture login destination'); return; }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const request = new Request(url, { method: req.method, headers: req.headers, ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}) });
      const response = await handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async () => Response.json({ ok: true }) });
      if (!response) { res.writeHead(404); res.end(); return; }
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(500); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = f.env.AV_CONNECTOR_ORIGIN = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : chromium.executablePath()), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const client = await store(f.env, '/client/create', { client_name: '<img src=x onerror=alert(1)> Fixture', redirect_uris: ['https://client.test/callback'] });
    const query = new URLSearchParams({ client_id: client.client_id, redirect_uri: client.redirect_uris[0], response_type: 'code', resource: base + '/mcp', scope: 'arbor:read learning:read learning:write', state: 'browser-state-123456789', code_challenge: await hash('a'.repeat(50)), code_challenge_method: 'S256' });
    const context = await browser.newContext();
    await context.addInitScript(value => sessionStorage.setItem('acms_supabase_session_v2', JSON.stringify(value)), { access_token: jwt(USER_A), expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: USER_A, email: 'fixture@example.test' } });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    let holdNavigation = true;
    await page.route('https://client.test/callback**', route => holdNavigation ? route.fulfill({ status: 204 }) : route.fulfill({ contentType: 'text/plain', body: 'OAuth client fixture callback' }));
    await page.goto(base + '/oauth/authorize?' + query);
    await page.locator('#consent:not([hidden])').waitFor();
    assert.ok((await page.locator('#client').textContent()).includes('<img'));
    assert.equal(await page.locator('#client img').count(), 0);
    assert.equal(await page.locator('#scopes li').count(), 3);
    for (const width of [320, 600, 900, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        for (const id of ['approve', 'deny', 'reload', 'login']) assert.ok((await page.locator('#' + id).boundingBox()).height >= 44);
      }
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.route('**/oauth/approve', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'AUTH_REQUIRED', message: 'Invalid session' } }) }));
    await page.locator('#approve').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Sesi login tidak valid'));
    assert.equal(await page.locator('#approve').isDisabled(), false);
    assert.ok(await page.locator('#status').evaluate(el => el.getBoundingClientRect().top < innerHeight));
    assert.ok(!(await page.locator('#status').textContent()).includes('[object Object]'));
    await page.unroute('**/oauth/approve');
    let stalledApprovals = 0;
    await page.route('**/oauth/approve', () => { stalledApprovals++; });
    await page.clock.install();
    await page.locator('#approve').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Menghubungkan'));
    await page.clock.fastForward(20001);
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Mencoba kembali'));
    await page.clock.fastForward(20001);
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Hasil belum terkonfirmasi'));
    assert.equal(await page.locator('#approve').isDisabled(), false);
    assert.equal(await page.locator('#deny').isDisabled(), false);
    await page.clock.fastForward(60000);
    assert.equal(stalledApprovals, 2);
    await page.unroute('**/oauth/approve');
    await page.goto(base + '/oauth/authorize?' + query);
    await page.locator('#consent:not([hidden])').waitFor();
    assert.equal(await page.locator('#persistent').count(),0);
    await page.keyboard.press('Tab');
    await page.locator('#approve').focus();
    assert.notEqual(await page.locator('#approve').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#return-client').hidden);
    const handoff = await page.evaluate(() => ({
      status: document.querySelector('#status').textContent,
      approveDisabled: document.querySelector('#approve').disabled,
      denyDisabled: document.querySelector('#deny').disabled,
      linkText: document.querySelector('#return-client').textContent,
      statusVisible: document.querySelector('#status').getBoundingClientRect().top >= 0 && document.querySelector('#status').getBoundingClientRect().bottom <= innerHeight
    }));
    assert.match(handoff.status, /Persetujuan tersimpan/);
    assert.equal(handoff.approveDisabled, true);
    assert.equal(handoff.denyDisabled, true);
    assert.equal(handoff.linkText, 'Lanjutkan ke client.test');
    assert.ok(handoff.statusVisible);
    holdNavigation = false;
    await page.evaluate(() => document.querySelector('#return-client').focus());
    await page.keyboard.press('Enter');
    await page.waitForURL('https://client.test/callback**');
    assert.ok(new URL(page.url()).searchParams.get('code'));
    const code = new URL(page.url()).searchParams.get('code');
    await store(f.env, '/exchange', { code, client_id: client.client_id, redirect_uri: client.redirect_uris[0], code_verifier: 'a'.repeat(50), resource: base + '/mcp' });
    await page.goto(base + '/ai-connector.html');
    await page.getByRole('button', { name: 'Cabut koneksi' }).waitFor();
    await page.getByRole('button', { name: 'Cabut koneksi' }).click();
    await page.waitForFunction(() => document.querySelector('#connections').textContent.includes('Belum ada koneksi'));
    await page.locator('#reload').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('diperbarui'));
    await page.goto(base + '/oauth/authorize?' + query);
    await page.locator('#deny').waitFor({ state: 'visible' }); await page.locator('#deny').click();
    await page.waitForURL('https://client.test/callback**'); assert.equal(new URL(page.url()).searchParams.get('error'), 'access_denied');
    await page.goto(base + '/ai-connector.html?pending=expired');
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('gagal'));
    await page.goto(base + '/oauth/authorize?' + query);
    await page.locator('#consent:not([hidden])').waitFor();
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); window.dispatchEvent(new Event('focus')); });
    assert.equal(await page.locator('#approve').isDisabled(), true);
    assert.equal(await page.locator('#approve').evaluate(el => getComputedStyle(el).cursor), 'default');
    await page.evaluate(value => {
      sessionStorage.setItem('acms_supabase_session_v2', JSON.stringify(value));
      window.dispatchEvent(new Event('pageshow'));
    }, { access_token: jwt(USER_A), expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: USER_A, email: 'resumed-fixture@example.test' } });
    assert.equal(await page.locator('#approve').isEnabled(), true);
    assert.match(await page.locator('#account').textContent(), /resumed-fixture/);
    await page.evaluate(() => { sessionStorage.clear(); window.dispatchEvent(new Event('focus')); });
    assert.equal(await page.locator('#approve').isDisabled(), true);
    const loginDestination = await page.locator('#login').getAttribute('href');
    assert.match(loginDestination, /^\/#ai-connect=[A-Za-z0-9_-]{43}$/);
    await page.locator('#login').click(); await page.waitForURL(base + loginDestination);
    assert.equal(errors.length, 0);
    await context.close();
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
});
