import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { fixture, ADMIN, jwt } from './AI_CONNECTOR_001_helpers.mjs';
import { store } from '../worker/connector/store.js';
import { handleConnector } from '../worker/connector/index.js';
import { hash, canonical } from '../worker/connector/security.js';

const args = { target_user_id: '30000000-0000-4000-8000-000000000003', policy: { features: { fifi: 'paused', fafa: 'active', dokter_ami: 'active', clinic: 'active', music: 'active' }, clinic_citation_mode: 'generic' }, request_id: 'browser_admin_request_001' };

test('Admin browser preview requires explicit text, supports unlock handoff, cancellation, keyboard and responsive review', async () => {
  const f = fixture(); f.env.AV_CONNECTOR_DEV = 'true';
  let writes = 0;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, f.env.AV_CONNECTOR_ORIGIN);
      if (url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/ai-connector-admin.css"></head><body><button class="tab-button" data-tab="settings" onclick="document.body.dataset.settings=\'open\'">Pengaturan</button><form id="systemMaintainerUnlockPanel"></form><script src="/assets/ai-connector-admin.js" defer></script></body></html>'); return;
      }
      if (['/assets/ai-connector-admin.css', '/assets/ai-connector-admin.js'].includes(url.pathname)) {
        res.writeHead(200, { 'Content-Type': url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript' }); res.end(await fs.readFile('public' + url.pathname)); return;
      }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const response = await handleConnector(new Request(url, { method: req.method, headers: req.headers, body: Buffer.concat(chunks) }), f.env, { authenticate: f.authenticate, dispatch: async r => {
        if (new URL(r.url).pathname === '/api/maintainer-status') return Response.json({ ok: true, unlocked: r.headers.get('X-ACMS-Maintainer-Unlock') === 'fixture-unlock' });
        if (r.method === 'POST') { writes++; return Response.json({ ok: true, audit_logged: true, action: 'APPLY' }); }
        return Response.json({ ok: true, policy: { label: '<img src=x onerror=alert(1)>' }, effective_policy: {}, global_default: {}, policy_source: 'GLOBAL_DEFAULT' });
      } });
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(500); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = f.env.AV_CONNECTOR_ORIGIN = `http://127.0.0.1:${server.address().port}`;
  const prepare = async request_id => {
    await f.object.put('connection:browser-admin', { id: 'browser-admin', user_id: ADMIN, audience: base + '/mcp', scopes: ['system:write'], revoked: false }, 3600000);
    return store(f.env, '/admin/prepare', { connection: 'browser-admin', user_id: ADMIN, request_id, tool: 'arbor_admin_set_account_policy', group: 'account-policy', target: args.target_user_id, digest: await hash(canonical(args)), args });
  };
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : chromium.executablePath()), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const context = await browser.newContext();
    await context.addInitScript(({ token, id }) => {
      window.fixtureUnlocked = false;
      window.ACMS_APP_BRIDGE = { getCurrentUser: () => ({ id }), requestAIMaintainer: (path, options) => fetch(path, { method: options.method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-ACMS-Maintainer-Unlock': window.fixtureUnlocked ? 'fixture-unlock' : '' }, body: JSON.stringify(options.body) }) };
    }, { token: jwt(ADMIN), id: ADMIN });
    const page = await context.newPage(); const errors = []; page.on('pageerror', error => errors.push(error.message));
    const op = await prepare('browser_admin_request_001');
    await page.goto(base + '/#ai-admin=' + op.operation_id);
    await page.locator('.ai-admin-dialog[open]').waitFor();
    assert.equal(await page.locator('#aiAdminConfirm').isDisabled(), true);
    await page.locator('#aiAdminReview').click(); await page.waitForFunction(() => document.querySelector('#aiAdminStatus').textContent.includes('MAINTAINER_UNLOCK_REQUIRED'));
    await page.locator('#aiAdminSettings').click(); assert.equal(await page.getAttribute('body', 'data-settings'), 'open');
    await page.locator('.ai-admin-launcher').click();
    await page.evaluate(() => { window.fixtureUnlocked = true; window.dispatchEvent(new CustomEvent('acms:system-maintainer-unlock-change')); });
    await page.locator('#aiAdminReview').click(); await page.waitForFunction(() => document.querySelector('#aiAdminDetails').textContent.includes('kondisi_sekarang'));
    assert.equal(await page.locator('#aiAdminDetails img').count(), 0);
    for (const width of [320, 600, 1000]) {
      await page.setViewportSize({ width, height: 900 });
      for (const colorScheme of ['dark', 'light']) {
        await page.emulateMedia({ colorScheme });
        assert.ok(await page.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth; }));
      }
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    assert.ok(await page.evaluate(() => { const d = document.querySelector('dialog'); return d.scrollWidth <= d.clientWidth; }));
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.locator('#aiAdminPhrase').fill('YES'); assert.equal(await page.locator('#aiAdminConfirm').isDisabled(), true);
    assert.equal(writes, 0);
    await page.locator('#aiAdminPhrase').fill('SETUJU');
    await page.locator('#aiAdminConfirm').focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#aiAdminStatus').textContent.includes('tercatat berhasil'));
    assert.equal(writes, 1);
    assert.equal(await page.locator('#aiAdminConfirm').isDisabled(), true);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog').getAttribute('open'), null);
    const next = await prepare('browser_admin_request_002');
    await page.goto(base + '/#ai-admin=' + next.operation_id); await page.reload();
    await page.evaluate(() => { window.fixtureUnlocked = true; });
    await page.locator('#aiAdminReview').click(); await page.waitForFunction(() => !document.querySelector('#aiAdminReject').disabled);
    await page.locator('#aiAdminReject').click(); await page.waitForFunction(() => document.querySelector('#aiAdminStatus').textContent.includes('Permintaan ditolak'));
    assert.equal(writes, 1); assert.equal(errors.length, 0);
    await context.close();
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
});
