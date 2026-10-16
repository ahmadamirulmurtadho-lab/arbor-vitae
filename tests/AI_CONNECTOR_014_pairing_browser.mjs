import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, devices } from 'playwright';

const A = 'fixture-account-a', B = 'fixture-account-b', id = 'a'.repeat(43);
const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();

async function fixture() {
  const requests = [], vaults = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/assets/')) {
        res.setHeader('Content-Type', url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript');
        res.end(await fs.readFile('public' + url.pathname)); return;
      }
      if (url.pathname.startsWith('/vault/')) {
        const actor = url.pathname.slice(7), chunks = []; for await (const chunk of req) chunks.push(chunk);
        const body = Buffer.concat(chunks).toString(); requests.push({ path: url.pathname, method: req.method, body });
        if (req.method === 'POST') vaults.set(actor, JSON.parse(body)[0]);
        if (req.method === 'PATCH') vaults.set(actor, { ...vaults.get(actor), ...JSON.parse(body) });
        res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ data: vaults.has(actor) ? [vaults.get(actor)] : [] })); return;
      }
      if (url.pathname.startsWith('/oauth/device/')) {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const body = JSON.parse(Buffer.concat(chunks)); requests.push({ path: url.pathname, body });
        const result = url.pathname.endsWith('pair-load') ? { state: 'prepared', user_id: A, device_id: id, connection_id: 'fixture-connection', requested_write: true }
          : url.pathname.endsWith('pair-approve') ? { state: 'paired', user_id: A, device_id: id, device_token: 'fixture-device-token' } : { state: 'revoked' };
        res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, ...result })); return;
      }
      const vault = url.pathname === '/vault-test';
      const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/ai-connector-admin.css"><link rel="stylesheet" href="/assets/privacy-vault.css"></head><body>
        <form id="loginForm"><input aria-label="Email"><button type="button" id="fixtureLogin">Masuk uji</button></form><main id="appView" class="hidden"><div id="tab-settings"></div></main>
        <section id="trustedDeviceSetting"><div class="trusted-device-actions"><button id="trustedDeviceActionButton">Simpan login</button></div><input type="checkbox" id="trustedDeviceLoginToggle"><button id="forgetTrustedDeviceButton">Lupakan</button><p id="trustedDeviceStatus"></p><span id="trustedDeviceBadge"></span></section>
        <style>.hidden{display:none}.button{min-height:44px}</style>
        <script>
          window.actor=${vault ? JSON.stringify(A) : 'null'};window.ready=false;window.vaultOpen=false;window.openCalls=0;window.notifications=[];
          window.client={rawRestRequest:async(_path,options={})=>{const r=await fetch('/vault/'+actor,{method:options.method||'GET',headers:{'Content-Type':'application/json'},body:options.body?JSON.stringify(options.body):undefined});return r.json();}};
          window.ACMS_APP_BRIDGE={getCurrentUser:()=>actor?{id:actor}:null,isDemoMode:()=>false,isFinanceDataReady:()=>ready,getSnapshot:()=>({accounts:[],transactions:[],period:{start:'2026-10-01'}}),notify:t=>notifications.push(t),
            openFinanceWorkspace:async()=>{openCalls++;if(document.querySelector('.ai-device-dialog[open]'))throw Error('Pairing masih menutupi vault');document.getElementById('appView').classList.remove('hidden');vaultOpen=true;ready=true;window.dispatchEvent(new CustomEvent('acms:app-render'));},
            requestThalamus:async(path,options)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(options.body)});return r.json();}};
          document.getElementById('fixtureLogin').onclick=()=>{actor=${JSON.stringify(A)};window.dispatchEvent(new CustomEvent('acms:session-change'));};
          ${vault ? '' : "window.ACMS_PRIVACY={isUnlocked:()=>vaultOpen};window.ACMS_FINANCE_SYNC={isEnabledForUser:u=>new URLSearchParams(location.search).has('server')&&u===actor};"}
        </script>
        ${vault ? '<script src="/assets/privacy-vault.js"></script><script src="/assets/trusted-device-login.js"></script>' : '<script type="module" src="/assets/ai-connector-device.js"></script>'}
        </body></html>`;
      res.setHeader('Content-Type', 'text/html'); res.end(html);
    } catch (error) { res.writeHead(500); res.end(JSON.stringify({ error: error.message })); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { base: 'http://127.0.0.1:' + server.address().port, requests, vaults, close: () => new Promise(resolve => server.close(resolve)) };
}

for (const [name, options] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['Android emulation', devices['Pixel 7']]]) {
  test(`${name}: login handoff resumes review; read consent and SETUJU remain mandatory in legacy and server mode`, async () => {
    const f = await fixture(), browser = await chromium.launch({ executablePath, headless: true });
    try {
      for (const mode of ['', '?server=1']) {
        const context = await browser.newContext(options), page = await context.newPage(), errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.goto(f.base + '/' + mode + '#ai-device=' + id);
        await page.locator('dialog[open]').waitFor();
        assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), false);
        assert.match(await page.locator('#aiDeviceStatus').innerText(), /Masuk ke Arbor Vitae/);
        await page.locator('#aiDeviceOpenFinance').click();
        assert.equal(await page.locator('dialog').evaluate(el => el.open), false);
        await page.locator('#fixtureLogin').click();
        await page.waitForFunction(() => document.querySelector('#aiDeviceDetails').textContent.includes('perubahan_diminta'));
        assert.equal(await page.evaluate(() => openCalls), 1);
        if (mode) await page.evaluate(() => { vaultOpen = false; });
        await page.locator('#aiDevicePhrase').fill('SETUJU');
        assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), false);
        assert.match(await page.locator('#aiDeviceHint').innerText(), /Centang izin pembacaan/);
        await page.locator('#aiDeviceRead').check();
        assert.equal(await page.locator('#aiDeviceWrite').isChecked(), false);
        assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), true);
        for (const colorScheme of ['light', 'dark']) {
          await page.emulateMedia({ colorScheme });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          for (const control of ['Approve', 'Load', 'Close', 'Revoke']) assert.ok((await page.locator('#aiDevice' + control).boundingBox()).height >= 44);
        }
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        assert.ok(await page.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
        await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
        if (!mode && process.env.PAIRING_QA_OUTPUT) { await fs.mkdir(process.env.PAIRING_QA_OUTPUT, { recursive: true }); await page.locator('#aiDeviceApprove').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(process.env.PAIRING_QA_OUTPUT, name === 'desktop' ? 'pairing-desktop.png' : 'pairing-android-emulation.png') }); }
        await page.locator('#aiDeviceApprove').press('Enter');
        await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Pairing aktif'));
        const approved = f.requests.filter(x => x.path.endsWith('pair-approve')).at(-1);
        assert.deepEqual(approved.body, { id, read: true, write: false });
        await page.locator('#aiDeviceRevoke').click();
        await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Pairing dicabut'));
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('dialog').evaluate(el => el.open), false);
        assert.equal(await page.locator('.ai-device-launcher').isVisible(), true);
        assert.equal(await page.locator('.ai-device-launcher').evaluate(el => el.parentElement === document.body), true);
        await page.locator('.ai-device-launcher').click();
        await page.locator('dialog[open]').waitFor();
        await context.setOffline(true);
        await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('offline'));
        assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), false);
        assert.deepEqual(errors, []);
        await context.close();
      }
    } finally { await browser.close(); await f.close(); }
  });
}

test('Expired pairing and an account switch during loading cannot enable approval or reveal the old review', async () => {
  const f = await fixture(), browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(f.base + '/#ai-device=' + id);
    await page.locator('#aiDeviceOpenFinance').click();
    await page.route('**/oauth/device/pair-load', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'expired', device_id: id, user_id: A }) }));
    await page.locator('#fixtureLogin').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('kedaluwarsa'));
    await page.locator('#aiDevicePhrase').fill('SETUJU');
    assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), false);
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.unroute('**/oauth/device/pair-load');
    await page.route('**/oauth/device/pair-load', async route => { await held; await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'prepared', device_id: id, user_id: A, requested_write: true }) }); });
    await page.locator('#aiDeviceLoad').click();
    await page.evaluate(actorB => { actor = actorB; window.dispatchEvent(new CustomEvent('acms:session-change')); }, B);
    release();
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('#aiDeviceDetails').textContent(), '');
    assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), false);
    assert.equal(f.requests.filter(x => x.path.endsWith('pair-approve')).length, 0);
  } finally { await browser.close(); await f.close(); }
});

for (const [name, options] of [['desktop', {}], ['Android emulation', devices['Pixel 7']]]) {
  test(`${name}: no-PIN opt-in preserves ciphertext, original PIN/recovery and account isolation across reload`, async () => {
    const f = await fixture(), browser = await chromium.launch({ executablePath, headless: true });
    try {
      const context = await browser.newContext(options), page = await context.newPage();
      await page.goto(f.base + '/vault-test');
      await page.evaluate(() => { window.unlocking = ACMS_PRIVACY.unlock(client, { id: actor }); });
      await page.locator('[data-vault-pin]').fill('fixture-pin-123');
      await page.locator('[data-vault-pin-confirm]').fill('fixture-pin-123');
      await page.locator('[data-vault-setup-form] button').click();
      await page.locator('[data-recovery-code]').waitFor();
      const recovery = await page.locator('[data-recovery-code]').textContent();
      await page.locator('[data-recovery-confirm]').check(); await page.locator('[data-recovery-finish]').click();
      const before = structuredClone(f.vaults.get(A));
      const encrypted = await page.evaluate(() => ACMS_PRIVACY.prepareRequest('acms_accounts', { method: 'POST', body: { name: 'PRIVATE_FIXTURE_TREASURY', opening_balance: 26000 } }));
      page.once('dialog', dialog => dialog.dismiss());
      await page.locator('#trustedDeviceNoPinButton').click();
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.getTrustedDeviceMeta()), null);
      page.once('dialog', dialog => dialog.accept());
      await page.locator('#trustedDeviceNoPinButton').click();
      await page.waitForFunction(() => ACMS_PRIVACY.getTrustedDeviceMeta()?.enabled === true);
      assert.equal(await page.evaluate(() => localStorage.getItem('acms_supabase_session_v2')), null);
      assert.deepEqual(f.vaults.get(A), before);
      const extractable = await page.evaluate(() => new Promise((resolve, reject) => { const r = indexedDB.open('ACMS_TRUSTED_DEVICE_V1'); r.onsuccess = () => { const db = r.result, get = db.transaction('vault_keys').objectStore('vault_keys').get(actor); get.onsuccess = () => { resolve(get.result.wrappingKey.extractable); db.close(); }; get.onerror = () => reject(get.error); }; }));
      assert.equal(extractable, false);
      await page.evaluate(() => ACMS_PRIVACY.lock());
      await page.reload();
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.unlock(client, { id: actor }, { trustedOnly: true })), true);
      assert.equal((await page.evaluate(row => ACMS_PRIVACY.processResponse('acms_accounts', row), encrypted.body)).name, 'PRIVATE_FIXTURE_TREASURY');
      await page.evaluate(() => { ACMS_PRIVACY.lock(); actor = 'fixture-account-b'; });
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.unlock(client, { id: actor }, { trustedOnly: true })), false);
      await page.evaluate(() => { actor = 'fixture-account-a'; });
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.unlock(client, { id: actor }, { trustedOnly: true })), true);
      await page.locator('#trustedDeviceNoPinButton').click();
      await page.waitForFunction(() => ACMS_PRIVACY.getTrustedDeviceMeta() === null);
      await page.evaluate(() => ACMS_PRIVACY.lock());
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.unlock(client, { id: actor }, { trustedOnly: true })), false);
      await page.evaluate(() => { window.unlocking = ACMS_PRIVACY.unlock(client, { id: actor }); });
      await page.locator('[data-vault-pin]').fill('wrong-fixture-pin'); await page.locator('[data-vault-unlock-form] button[type=submit]').click();
      await page.getByText('PIN privasi salah atau data vault tidak valid.').waitFor();
      await page.locator('[data-vault-pin]').fill('fixture-pin-123'); await page.locator('[data-vault-unlock-form] button[type=submit]').click();
      await page.waitForFunction(() => ACMS_PRIVACY.isUnlocked());
      assert.equal((await page.evaluate(row => ACMS_PRIVACY.processResponse('acms_accounts', row), encrypted.body)).opening_balance, 26000);
      assert.deepEqual(f.vaults.get(A), before);
      assert.equal(f.requests.filter(x => x.method === 'PATCH').length, 0);
      assert.ok(recovery.length > 60);
      await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function(...args) { const r = put.apply(this, args); if (this.name === 'vault_keys') this.transaction.abort(); return r; };
      });
      const failed = await page.evaluate(() => ACMS_PRIVACY.enableTrustedDevice().then(() => false, () => true));
      assert.equal(failed, true);
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.getTrustedDeviceMeta()), null);
      assert.deepEqual(f.vaults.get(A), before);
      await page.evaluate(() => ACMS_PRIVACY.lock());
      await page.reload();
      await page.evaluate(() => { window.unlocking = ACMS_PRIVACY.unlock(client, { id: actor }); });
      await page.locator('[data-use-recovery]').click();
      await page.locator('[data-vault-recovery]').fill(recovery);
      await page.locator('[data-vault-new-pin]').fill('fixture-new-pin-456');
      await page.locator('[data-vault-new-pin-confirm]').fill('fixture-new-pin-456');
      await page.locator('[data-vault-recovery-form] button[type=submit]').click();
      await page.waitForFunction(() => ACMS_PRIVACY.isUnlocked());
      assert.equal((await page.evaluate(row => ACMS_PRIVACY.processResponse('acms_accounts', row), encrypted.body)).name, 'PRIVATE_FIXTURE_TREASURY');
      assert.equal(f.vaults.get(A).wrapped_dek_recovery, before.wrapped_dek_recovery);
      assert.equal(f.requests.filter(x => x.method === 'PATCH').length, 1);
      await page.evaluate(() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) { if (key === 'acms.trusted-device.meta.v1') throw Error('Fixture metadata storage denied'); return set.call(this, key, value); };
      });
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.enableTrustedDevice().then(() => false, () => true)), true);
      assert.equal(await page.evaluate(() => ACMS_PRIVACY.getTrustedDeviceMeta()), null);
      await context.close();
    } finally { await browser.close(); await f.close(); }
  });
}
