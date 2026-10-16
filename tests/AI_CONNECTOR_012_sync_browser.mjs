import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { USER_A, USER_B, jwt } from './AI_CONNECTOR_001_helpers.mjs';

test('Browser Finance outbox persists offline edits, retries a lost acknowledgement once, preserves revision conflicts and isolates account caches', async () => {
  const built = await build({ stdin: { contents: `export {ArborConnectorStore} from './worker/connector/store.js';import {financeCall,handleFinanceRequest} from './worker/connector/finance.js';export default{async fetch(r,e){if(new URL(r.url).pathname==='/fixture'){const b=await r.json();return Response.json(await financeCall(e,b.owner,b.action,b.body));}return await handleFinanceRequest(r,{...e,AV_CONNECTOR_ORIGIN:new URL(r.url).origin,AV_CONNECTOR_DEV:'true'},{authenticate:async request=>{try{const b=JSON.parse(atob(request.headers.get('Authorization').split('.')[1]));if(!['${USER_A}','${USER_B}'].includes(b.sub))throw Error();return{user:{id:b.sub}}}catch{return{error:new Response('{}',{status:401})}}},dispatch:async()=>Response.json({access:{allowed:true}})})||new Response('',{status:404})}}`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'browser', write: false });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: built.outputFiles[0].text, compatibilityDate: '2026-08-15', durableObjects: { AV_CONNECTOR_STORE: { className: 'ArborConnectorStore', useSQLite: true } } }));
  const fixture = async (action, body = {}, owner = USER_A) => { const response = await mf.dispatchFetch('https://fixture.test/fixture', { method: 'POST', body: JSON.stringify({ owner, action, body }) }); return response.json(); };
  const account = '40000000-0000-4000-8000-000000000004';
  await fixture('enable-empty', { legacy_checked_empty: true });
  await fixture('push', { request_id: 'browser_fixture_seed_001', digest: 'seed', changes: [{ table: 'acms_accounts', id: account, expected_revision: 0, record: { id: account, user_id: USER_A, name: 'Kas browser uji', kind: 'cash', active: true, opening_balance: 0 } }] });
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://' + req.headers.host);
      if (url.pathname === '/') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><html><body><main id="acmsMainLandmark"><button id="openAcmsWorkspaceButton">Finance</button></main><script>window.testUser=' + JSON.stringify({ id: USER_A }) + ';window.testToken=' + JSON.stringify(jwt(USER_A)) + ';window.ACMS_APP_BRIDGE={getCurrentUser:()=>window.testUser};window.testClient={withSessionRetry:fn=>fn({access_token:window.testToken,user:window.testUser})};</script><script defer src="/assets/finance-sync.js"></script></body></html>'); return; }
      if (['/assets/finance-sync.js', '/assets/finance-server-domain.js'].includes(url.pathname)) { res.setHeader('Content-Type', 'text/javascript'); res.end(await fs.readFile('public' + url.pathname)); return; }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const response = await mf.dispatchFetch(url.href, { method: req.method, headers: req.headers, ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}) });
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(500); res.end('{}'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext(), base = 'http://127.0.0.1:' + server.address().port;
  try {
    let page = await context.newPage(); await page.goto(base);
    assert.equal(await page.evaluate(() => ACMS_FINANCE_SYNC.activate(testClient, testUser)), true);
    await page.evaluate(() => { window.ACMS_PRIVACY = { unlock: async () => { throw Error('Vault fixture unavailable'); } }; ACMS_FINANCE_SYNC.settings(); });
    await page.getByRole('dialog').waitFor();
    await page.getByRole('button', { name: 'Periksa sinkronisasi', exact: true }).click();
    await page.getByRole('button', { name: 'Pakai versi server untuk konflik lokal' }).click();
    await page.getByRole('button', { name: 'Unduh salinan pemulihan terenkripsi' }).click();
    await page.waitForFunction(() => document.querySelector('#finance-sync-status').textContent.includes('Belum ada salinan'));
    const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Unduh pemulihan Finance server (tanpa enkripsi PIN)' }).click(); assert.equal((await download).suggestedFilename(), 'arbor-finance-server-recovery.json');
    await page.getByRole('button', { name: 'Migrasikan Finance lama' }).click(); await page.waitForFunction(() => document.querySelector('#finance-sync-status').textContent.includes('Vault fixture unavailable'));
    await page.getByRole('button', { name: 'Aktifkan akun Finance kosong' }).click(); await page.waitForFunction(() => document.querySelector('#finance-sync-status').textContent.includes('LEGACY_FINANCE_SOURCE_UNAVAILABLE'));
    await page.getByRole('button', { name: 'Tutup', exact: true }).click();
    let loseAck = true;
    await page.route('**/api/finance/push', async route => { if (loseAck) { await route.fetch(); loseAck = false; await route.abort(); } else await route.continue(); });
    const write = await page.evaluate(async account => ACMS_FINANCE_SYNC.rest('acms_accounts', { method: 'PATCH', query: { id: 'eq.' + account }, body: { name: 'Ack lost, saved once' } }), account);
    assert.equal(write.sync_state, 'pending');
    assert.match(await page.locator('#finance-sync-status').textContent(), /pending/);
    assert.equal((await fixture('native/query', { table: 'acms_accounts' })).data[0].name, 'Ack lost, saved once');
    await page.close(); page = await context.newPage(); await page.goto(base);
    await page.evaluate(() => ACMS_FINANCE_SYNC.activate(testClient, testUser));
    const afterAck = await page.evaluate(() => ACMS_FINANCE_SYNC.rest('acms_accounts', {}));
    assert.equal(afterAck.data[0]._av_revision, 2); assert.equal(afterAck.data[0].name, 'Ack lost, saved once');
    await context.setOffline(true);
    const offline = await page.evaluate(async account => ACMS_FINANCE_SYNC.rest('acms_accounts', { method: 'PATCH', query: { id: 'eq.' + account }, body: { name: 'Offline local version' } }), account);
    assert.equal(offline.sync_state, 'pending');
    await fixture('push', { request_id: 'browser_concurrent_edit_01', digest: 'concurrent', changes: [{ table: 'acms_accounts', id: account, expected_revision: 2, record: { ...afterAck.data[0], name: 'Server concurrent version' } }] });
    await context.setOffline(false);
    await page.waitForFunction(() => document.querySelector('#finance-sync-status').textContent.includes('Konflik'));
    assert.equal((await fixture('native/query', { table: 'acms_accounts' })).data[0].name, 'Server concurrent version');
    assert.equal((await page.evaluate(() => ACMS_FINANCE_SYNC.rest('acms_accounts', {}))).data[0].name, 'Offline local version');
    await page.evaluate(({ id, token }) => { window.testUser = { id }; window.testToken = token; }, { id: USER_B, token: jwt(USER_B) });
    assert.equal(await page.evaluate(() => ACMS_FINANCE_SYNC.rest('acms_accounts', {})), null);
    assert.equal(await page.evaluate(() => ACMS_FINANCE_SYNC.activate(testClient, testUser)), false);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); await mf.dispose(); }
});

test('Persistent consent choices are explicit and Finance settings controls expose working success/error paths at mobile width', async () => {
  let approved;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 320, height: 900 } });
  await context.addInitScript(value => sessionStorage.setItem('acms_supabase_session_v2', JSON.stringify(value)), { access_token: jwt(USER_A), expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: USER_A } });
  const page = await context.newPage(), base = 'https://grant-ui.test';
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    if (url.hostname === 'client.test') return route.fulfill({ contentType: 'text/plain', body: 'Fixture callback' });
    if (path === '/ai-connector.html') return route.fulfill({ contentType: 'text/html', body: await fs.readFile('public/ai-connector.html', 'utf8') });
    if (path.startsWith('/assets/') && !path.includes('logos')) return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: await fs.readFile('public' + path, 'utf8') });
    const json = body => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/oauth/pending') return json({ client_name: 'Fixture client', redirect_host: 'client.test', scopes: ['arbor:read', 'finance:read', 'finance:write', 'system:write'].map(name => ({ name, description: 'Fixture permission' })) });
    if (path === '/oauth/approve') { approved = route.request().postDataJSON(); return json({ redirect: 'https://client.test/callback?code=fixture' }); }
    if (path === '/oauth/connections') return json({ connections: [{ id: 'g'.repeat(43), client_id: 'Fixture connection', scopes: ['arbor:read', 'finance:read'], delegation: { persistent: true, finance: true } }] });
    if (path === '/oauth/activity') return json({ activity: [{ at: '2026-10-16T00:00:00Z', action: 'consent_granted' }] });
    if (path === '/oauth/grants/reduce' || path === '/oauth/disconnect' || path === '/api/finance/defaults') return json({ ok: true });
    if (path === '/api/finance/status') return json({ enabled: true, defaults: { treasury_id: USER_A, category_id: USER_B, time_zone: 'Asia/Jakarta' } });
    if (path === '/api/finance/native/query') return json({ data: [{ id: route.request().postDataJSON().table === 'acms_accounts' ? USER_A : USER_B, name: 'Default fixture' }] });
    if (path === '/api/finance/activity') return json({ activity: [{ at: '2026-10-16', action: 'fixture_transaction', status: 'complete', request_id: 'fixture_id' }] });
    return route.fulfill({ status: 204 });
  });
  try {
    await page.goto(base + '/ai-connector.html?pending=' + 'p'.repeat(43));
    await page.locator('#consent:not([hidden])').waitFor();
    assert.equal(await page.locator('#persistent').isChecked(), false); assert.equal(await page.locator('#server-finance').isDisabled(), true);
    await page.locator('#persistent').check(); await page.locator('#server-finance').check(); await page.locator('#admin-delegation').check();
    await page.locator('#scopes input[value="arbor:read"]').uncheck();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('#approve').click(); await page.waitForURL('https://client.test/**');
    assert.equal(approved.persistent, true); assert.equal(approved.server_finance, true); assert.equal(approved.admin_delegation, true); assert.ok(!approved.selected_scopes.includes('arbor:read'));
    await page.goto(base + '/ai-connector.html'); await page.locator('#finance-defaults:not([hidden])').waitFor();
    await page.locator('#default-zone').fill('Asia/Jakarta'); await page.locator('#finance-defaults button').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Default Finance tersimpan'));
    await page.locator('#finance-activity').click(); await page.locator('#finance-audit li').waitFor();
    await page.locator('#connections fieldset input[value="finance:read"]').uncheck(); await page.getByRole('button', { name: 'Simpan pengurangan izin' }).click();
    await page.locator('#grant-audit li').waitFor();
    page.on('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: 'Cabut koneksi' }).click();
    await page.locator('#reload').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally { await browser.close(); }
});
