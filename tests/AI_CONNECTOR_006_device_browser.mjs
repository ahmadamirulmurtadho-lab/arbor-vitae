import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { fixture, jwt, USER_A } from './AI_CONNECTOR_001_helpers.mjs';
import { handleConnector } from '../worker/connector/index.js';
import { store } from '../worker/connector/store.js';

test('Device UI pairs explicitly, confirms once through native Finance and never uploads financial results', async () => {
  const f = fixture(), requests = []; f.env.AV_CONNECTOR_DEV = 'true';
  const server = http.createServer(async (req, res) => {
    try {
      const path = req.url.split('?')[0];
      if (path.startsWith('/assets/ai-connector-') || path === '/assets/companion-finance-query.js') { res.setHeader('Content-Type', path.endsWith('.css') ? 'text/css' : 'text/javascript'); res.end(await fs.readFile('public' + path)); return; }
      if (path === '/') {
        res.setHeader('Content-Type', 'text/html');
        res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/ai-connector-admin.css"><script type="module" src="/assets/ai-connector-device.js"></script></head><body><div id="appView"></div><div id="tab-settings"></div><script>window.calls=0;window.locked=false;window.fixtureFinance={period:{start:"2026-10-01",end:"2026-10-31"},accounts:[],categories:[],transactions:[{transaction_type:"expense",transaction_date:"2026-10-16",amount:25000,notes:"PRIVATE_DEVICE_ONLY_MARKER"}],summary:{metrics:[]}};window.ACMS_PRIVACY={isUnlocked:()=>!window.locked};window.ACMS_APP_BRIDGE={getCompanionFinanceSnapshot:()=>window.fixtureFinance,getCurrentUser:()=>({id:' + JSON.stringify(USER_A) + '}),isDemoMode:()=>false,isFinanceDataReady:()=>true,getSnapshot:()=>({period:{start:"2026-10-01",end:"2026-10-31"},transactions:[{private_note:"PRIVATE_DEVICE_ONLY_MARKER",amount:98765}]}),createTransactionCanonical:async()=>{window.calls++;return{transaction:{private_note:"PRIVATE_RESULT_MARKER",amount:25000}}},requestThalamus:async(path,options)=>{const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+' + JSON.stringify(jwt(USER_A)) + '},body:JSON.stringify(options.body)});const d=await r.json();if(!r.ok)throw Error(d.error);return d;}};</script><script src="/assets/companion-finance-query.js"></script></body></html>'); return;
      }
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      const raw = Buffer.concat(chunks); requests.push(raw.toString());
      const response = await handleConnector(new Request(f.env.AV_CONNECTOR_ORIGIN + req.url, { method: req.method, headers: req.headers, body: raw }), f.env, { authenticate: f.authenticate, dispatch: async () => Response.json({ ok: true, access: { allowed: true } }) });
      res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.message })); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = f.env.AV_CONNECTOR_ORIGIN = 'http://127.0.0.1:' + server.address().port;
  const connection = 'c'.repeat(43);
  await f.object.put('connection:' + connection, { id: connection, user_id: USER_A, audience: base + '/mcp', scopes: ['finance:read', 'finance:write'], revoked: false }, 3600000);
  const pair = await store(f.env, '/device/prepare-pair', { connection, user_id: USER_A, allow_write: true, request_id: 'browser_pair_request01' });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/#ai-device=' + pair.device_id);
    await page.locator('dialog[open]').waitFor();
    await page.locator('#aiDeviceLoad').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceDetails').textContent.includes('perubahan_diminta'));
    await page.locator('#aiDeviceRead').check(); await page.locator('#aiDeviceWrite').check();
    await page.locator('#aiDevicePhrase').fill('SETUJU'); await page.locator('#aiDeviceApprove').focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Pairing aktif'));
    assert.equal(await page.evaluate(() => window.calls), 0);
    const op = await store(f.env, '/device/prepare-operation', { connection, user_id: USER_A, device_id: pair.device_id, capability: 'create_transaction', input: { amount: 25000, transaction_type: 'expense', transaction_date: '2026-10-16' }, request_id: 'browser_finance_request01' });
    await page.goto(base + '/?operation=1#ai-finance=' + op.operation_id);
    await page.locator('dialog[open]').waitFor();
    await page.locator('#aiDeviceLoad').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceDetails').textContent.includes('create_transaction'));
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Periksa permintaan'));
    for (const width of [320, 900, 1440]) for (const colorScheme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ colorScheme });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok((await page.locator('#aiDeviceApprove').boundingBox()).height >= 44);
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    assert.ok(await page.locator('.ai-device-dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.locator('#aiDevicePhrase').fill('SETUJU');
    await page.keyboard.press('Tab'); await page.locator('#aiDeviceApprove').focus(); assert.notEqual(await page.locator('#aiDeviceApprove').evaluate(el => getComputedStyle(el).outlineStyle), 'none');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Operasi selesai'));
    assert.equal(await page.evaluate(() => window.calls), 1);
    assert.match(await page.locator('#aiDeviceDetails').textContent(), /PRIVATE_RESULT_MARKER/);
    await page.locator('#aiDeviceLoad').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('dikirim ulang'));
    assert.equal(await page.evaluate(() => window.calls), 1);
    assert.ok(!requests.join('').includes('PRIVATE_')); assert.ok(!requests.join('').includes('25000'));
    await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog').evaluate(el => el.open), false);
    const queryArgs = { connection, user_id: USER_A, device_id: pair.device_id, capability: 'query', input: { question: 'Berapa pengeluaran bulan ini?' }, request_id: 'browser_query_request001' };
    const query = await store(f.env, '/device/prepare-operation', queryArgs);
    await page.goto(base + '/?query=1#ai-finance=' + query.operation_id);
    await page.locator('dialog[open]').waitFor();
    await page.locator('#aiDeviceLoad').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Periksa permintaan'));
    await page.locator('#aiDevicePhrase').fill('SETUJU'); await page.locator('#aiDeviceApprove').click();
    await page.locator('#aiDeviceShare:not([hidden])').waitFor();
    await page.waitForFunction(() => document.querySelector('#aiDevicePhrase').value === '');
    assert.equal((await store(f.env, '/device/prepare-operation', queryArgs)).summary, undefined);
    assert.ok(!requests.join('').includes('Periode data'));
    page.once('dialog', dialog => dialog.accept());
    await page.locator('#aiDeviceShare').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Ringkasan pilihan'));
    const shared = await store(f.env, '/device/prepare-operation', queryArgs);
    assert.match(shared.summary, /25.000/); assert.match(shared.summary, /2026-10-01/);
    assert.ok(!requests.join('').includes('PRIVATE_'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
});
