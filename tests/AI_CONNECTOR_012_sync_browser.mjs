import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium, devices } from 'playwright';
import { decode } from 'fast-png';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { USER_A, jwt } from './AI_CONNECTOR_001_helpers.mjs';
const account = '40000000-0000-4000-8000-000000000004';
const luminance = rgb => rgb.map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4).reduce((total, n, i) => total + n * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
test('Desktop and Android: native login entry, no pairing/PIN, direct durable server writes, no offline queue and fixed Finance header', async () => {
  const built = await build({ stdin: { contents: `export {ArborConnectorStore} from './worker/connector/store.js';import{financeCall,handleFinanceRequest}from './worker/connector/finance.js';export default{async fetch(r,e){if(new URL(r.url).pathname==='/fixture'){const b=await r.json();return Response.json(await financeCall(e,b.owner,b.action,b.body));}return handleFinanceRequest(r,{...e,AV_CONNECTOR_ORIGIN:new URL(r.url).origin,AV_CONNECTOR_DEV:'true'},{authenticate:async()=>({user:{id:'${USER_A}'}}),dispatch:async()=>Response.json({access:{allowed:true}})});}}`, resolveDir: process.cwd() }, bundle: true, format: 'esm', platform: 'browser', write: false });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: built.outputFiles[0].text, compatibilityDate: '2026-08-15', durableObjects: { AV_CONNECTOR_STORE: { className: 'ArborConnectorStore', useSQLite: true } } }));
  const fixture = async (action, body = {}) => (await mf.dispatchFetch('https://fixture.test/fixture', { method: 'POST', body: JSON.stringify({ owner: USER_A, action, body }) })).json();
  await fixture('enable-empty', { legacy_checked_empty: true });
  const period = crypto.randomUUID();
  const spending=crypto.randomUUID();
  await fixture('push', { request_id: 'native_lifestyle_seed_001', digest: 'seed', changes: [
    { table: 'acms_accounts', id: account, expected_revision: 0, record: { id: account, user_id: USER_A, name: 'Budget Kos Fixture', kind: 'cash', planning_mode: 'budget', active: true, opening_balance: 1000000, custom_logo_path: USER_A + '/fixture-logo.png' } },
    {table:'acms_spending_characters',id:spending,expected_revision:0,record:{id:spending,user_id:USER_A,label:'Produktif',color:'green',active:true,sort_order:10}},
    { table: 'acms_periods', id: period, expected_revision: 0, record: { id: period, user_id: USER_A, period_start: '2026-10-01', period_end: '2026-10-31', status: 'draft', is_active: true } }
  ] });
  for(let offset=0;offset<1205;offset+=100){
    const changes=Array.from({length:Math.min(100,1205-offset)},()=>{const id=crypto.randomUUID();return {table:'acms_transactions',id,expected_revision:0,record:{id,user_id:USER_A,transaction_date:'2026-10-17',transaction_type:'expense',amount:100,from_account_id:account,purpose:'Large ledger fixture'}};});
    const result=await fixture('push',{request_id:'native_large_ledger_seed_'+offset,digest:'seed-'+offset,changes});assert.equal(result.state,'complete');
    const classified=await fixture('push',{request_id:'native_large_class_seed_'+offset,digest:'class-'+offset,changes:changes.map(item=>({table:'acms_transaction_classifications',id:item.id,expected_revision:0,record:{transaction_id:item.id,user_id:USER_A,spending_character_id:spending}}))});assert.equal(classified.state,'complete');
  }
  const root = path.resolve('public'),financeFailures=[];
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://' + req.headers.host); res.setHeader('Cache-Control', 'no-store');
      if (url.pathname === '/config.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(`window.ACMS_CONFIG={supabaseUrl:'https://auth-fixture.supabase.co',supabasePublishableKey:'fixture-publishable-key-not-a-real-secret',neonDataApiUrl:'https://neon-fixture.test/rest/v1'};`); return; }
      if (url.pathname.startsWith('/api/finance/')) {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const response = await mf.dispatchFetch(url.href, { method: req.method, headers: req.headers, body: Buffer.concat(chunks) });
        if(!response.ok)financeFailures.push({path:url.pathname,body:await response.clone().json()});
        res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer())); return;
      }
      if (url.pathname.startsWith('/api/')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, access: { allowed: true, status: 'ACTIVE', services: { acms: { allowed: true }, learning: { allowed: true } } } })); return; }
      const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
      const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(await fs.readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    for (const [name, options] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['android', devices['Pixel 7']]]) {
      const context = await browser.newContext(options), user = { id: USER_A, email: 'lifestyle-fixture@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: {} };
      let releaseAsset;const assetGate=new Promise(resolve=>{releaseAsset=resolve;}),assetRequests=[];
      await context.addInitScript(id => localStorage.setItem('acms.finance-style.v1:' + id, 'learning'), USER_A);
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if(url.origin===base&&url.pathname==='/api/assets/object'){
          assetRequests.push(url.pathname);await assetGate;return route.fulfill({status:404,body:'Fixture logo unavailable'});
        }
        if (url.origin === base) return route.continue();
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (url.origin === 'https://auth-fixture.supabase.co') return route.fulfill({ headers, contentType: 'application/json', body: JSON.stringify(url.pathname === '/auth/v1/token' ? { access_token: jwt(USER_A), refresh_token: 'fixture-refresh', expires_in: 3600, user } : user) });
        if (url.origin === 'https://neon-fixture.test') return route.fulfill({ headers, contentType: 'application/json', body: '[]' });
        return route.abort();
      });
      const page = await context.newPage(), errors = [],queryBatches=[];page.on('pageerror', error => errors.push(error.message));page.on('request',request=>{if(request.url().endsWith('/api/finance/native/query-batch'))queryBatches.push(request.postDataJSON());});
      await page.goto(base + '/#ai-device=' + 'x'.repeat(43), { waitUntil: 'domcontentloaded' });
      await page.locator('#loginView').waitFor({ state: 'visible' });
      const link = page.getByRole('link', { name: 'Akses Plugin GPT', exact: true });
      assert.equal(await link.evaluate(el => getComputedStyle(el).textDecorationLine), 'none');
      assert.equal(await page.evaluate(() => location.hash), '');
      assert.equal(await page.locator('[data-vault-unlock-form],.privacy-vault-overlay').count(), 0);
      const registerBox = await page.locator('#openRegistrationButton').boundingBox(), linkBox = await link.boundingBox(); assert.ok(linkBox.y >= registerBox.y + registerBox.height);
      assert.ok(linkBox.height >= 44);
      const png = decode(await page.screenshot()), size = await page.evaluate(() => innerWidth), scale = png.width / size;
      const foreground = (await link.evaluate(el => getComputedStyle(el).color)).match(/[\d.]+/g).slice(0, 3).map(Number);
      const backgrounds = [1, linkBox.width - 2].flatMap(x => [2, linkBox.height / 2, linkBox.height - 2].map(y => { const offset = (Math.floor((linkBox.y + y) * scale) * png.width + Math.floor((linkBox.x + x) * scale)) * png.channels; return [...png.data.slice(offset, offset + 3)]; }));
      const ratio = Math.min(...backgrounds.map(background => contrast(foreground, background)));
      assert.ok(ratio >= 4.5, name + ' plugin login link contrast ' + ratio);
      await fs.writeFile(path.resolve('../lifestyle-contrast-' + name + '.json'), JSON.stringify({ foreground, sampled_backgrounds: backgrounds, minimum_ratio: ratio }, null, 2));
      await page.locator('#loginEmail').fill(user.email); await page.locator('#loginPassword').fill('fixture-password'); await page.locator('#loginButton').click();
      await page.locator('#launcherView').waitFor({ state: 'visible' });
      assert.equal(await page.getByRole('button', { name: 'Finance server', exact: true }).count(), 0);
      if (name === 'android') {
        const before = (await fixture('native/query', { table: 'acms_accounts' })).data[0];
        await page.evaluate(async ({ account, before }) => {
          const db = await new Promise((resolve, reject) => { const request = indexedDB.open('arbor-finance-server-v1-' + account, 1); request.onupgradeneeded = () => { for (const name of ['records', 'outbox', 'meta', 'backups']) request.result.createObjectStore(name); }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
          const operation = { id: 'historical-browser-fixture', state: 'pending', created: Date.now(), body: { request_id: 'historical_browser_patch_001', action: 'native.patch', changes: [{ table: 'acms_accounts', id: before.id, expected_revision: before._av_revision, record: { ...before, name: 'Historical queued edit' } }] } };
          await new Promise((resolve, reject) => { const tx = db.transaction('outbox', 'readwrite'); tx.objectStore('outbox').put(operation, operation.id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); db.close();
        }, { account: USER_A, before });
      }
      await page.locator('#openAcmsWorkspaceButton').click(); await page.locator('#appView').waitFor({ state: 'visible' });
      const start=Date.now();
      try{await page.waitForFunction(() => ACMS_APP_BRIDGE.isFinanceDataReady()&&document.querySelector('#loadingOverlay').classList.contains('hidden'),{},{timeout:10000});}
      finally{releaseAsset();}
      assert.ok(assetRequests.length>0,'slow private logo request exercised');
      assert.equal(await page.evaluate(()=>ACMS_APP_BRIDGE.getSnapshot().transactions.length),1205,'all transaction pages loaded');
      assert.equal(await page.evaluate(()=>ACMS_V13.isAvailable()),true,'classification works above 100 transactions: '+JSON.stringify(financeFailures));
      assert.equal(await page.evaluate(()=>ACMS_V13.classificationCsvFields(ACMS_APP_BRIDGE.getSnapshot().transactions.at(-1)).character),'Produktif','last page retains its classification');
      assert.ok(queryBatches.some(batch=>batch.queries.length===6),'initial six reads use one authorized request');
      process.stdout.write(JSON.stringify({browser:name,large_ledger_rows:1205,ready_ms:Date.now()-start,logo_did_not_block:true})+'\n');
      const header = page.locator('#appView .workspace-header');
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#appView .workspace-header')).position === 'fixed');
      await page.evaluate(() => window.scrollTo(0, 650)); await page.waitForTimeout(150);
      assert.ok(Math.abs((await header.boundingBox()).y) < 1, name + ' fixed header');
      await page.emulateMedia({ media: 'print' }); assert.equal(await header.evaluate(el => getComputedStyle(el).position), 'static'); await page.emulateMedia({ media: 'screen' });
      if (name === 'android') assert.equal((await fixture('native/query', { table: 'acms_accounts' })).data[0].name, 'Historical queued edit');
      await page.screenshot({ path: path.resolve('../lifestyle-' + name + '.png') });
      if (name === 'android') await page.locator('#financeStyleMoreButton').click();
      await page.locator('[data-finance-style-tab="settings"]:visible').first().click();
      await page.locator('#mainBudgetSettingPanel .settings-accordion-toggle').click();
      await page.locator('#mainBudgetTreasury option[value="' + account + '"]').waitFor({ state: 'attached' });
      await page.locator('#mainBudgetTreasury').selectOption(account);
      await page.locator('#mainBudgetForm button').click();
      await page.waitForFunction(() => document.body.textContent.includes('Kantong Budget utama tersimpan.'));
      assert.equal((await fixture('status')).defaults.treasury_id, account);
      const write = await page.evaluate(id => ACMS_FINANCE_SYNC.rest('acms_accounts', { method: 'PATCH', query: { id: 'eq.' + id }, body: { name: 'Saved ' + navigator.userAgent.includes('Android') } }), account);
      assert.equal(write.sync_state, 'complete'); assert.equal((await fixture('native/query', { table: 'acms_accounts' })).data[0].name, write.data[0].name);
      await context.setOffline(true);
      const offline = await page.evaluate(async id => { try { await ACMS_FINANCE_SYNC.rest('acms_accounts', { method: 'PATCH', query: { id: 'eq.' + id }, body: { name: 'Must not be queued' } }); return false; } catch { return true; } }, account);
      assert.equal(offline, true); await context.setOffline(false);
      assert.notEqual((await fixture('native/query', { table: 'acms_accounts' })).data[0].name, 'Must not be queued');
      assert.equal(await page.evaluate(async () => (await indexedDB.databases()).some(db => db.name.startsWith('arbor-finance-server-v1-'))), name === 'android');
      if (name === 'android') assert.deepEqual(await page.evaluate(async id => {
        const db = await new Promise(resolve => { const request = indexedDB.open('arbor-finance-server-v1-' + id); request.onsuccess = () => resolve(request.result); });
        const count = store => new Promise(resolve => { const request = db.transaction(store).objectStore(store).count(); request.onsuccess = () => resolve(request.result); });
        const result = [await count('outbox'), await count('backups')]; db.close(); return result;
      }, USER_A), [0, 1]);
      assert.equal(await page.getByRole('button', { name: /PIN Finance/ }).count(), 0);
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); await mf.dispose(); }
});

test('Initial plugin consent offers direct Finance once, honors declined Finance and removes settings menu', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  await context.addInitScript(user => sessionStorage.setItem('acms_supabase_session_v2', JSON.stringify(user)), { access_token: jwt(USER_A), expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: USER_A } });
  let approved;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'client.test') return route.fulfill({ body: 'Fixture callback' });
    if (url.pathname === '/ai-connector.html') return route.fulfill({ contentType: 'text/html', body: await fs.readFile('public/ai-connector.html', 'utf8') });
    if (url.pathname.startsWith('/assets/') && !url.pathname.includes('logos')) return route.fulfill({ contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', body: await fs.readFile('public' + url.pathname, 'utf8') });
    if (url.pathname === '/oauth/pending') return route.fulfill({ json: { client_name: 'Fixture GPT', redirect_host: 'client.test', scopes: ['arbor:read', 'finance:read', 'finance:write'].map(name => ({ name, description: name })) } });
    if (url.pathname === '/oauth/approve') { approved = route.request().postDataJSON(); return route.fulfill({ json: { redirect: 'https://client.test/callback' } }); }
    return route.fulfill({ status: 204 });
  });
  try {
    const page = await context.newPage(); await page.goto('https://grant.test/ai-connector.html?pending=' + 'p'.repeat(43));
    await page.locator('#consent:not([hidden])').waitFor();
    assert.equal(await page.locator('#server-finance').isChecked(), true); assert.equal(await page.locator('#persistent').isChecked(), true);
    assert.equal(await page.locator('#finance-settings').count(), 0); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('#server-finance').uncheck(); await page.locator('#approve').click(); await page.waitForURL('https://client.test/**');
    assert.equal(approved.server_finance, false); assert.deepEqual(approved.selected_scopes, ['arbor:read']);
  } finally { await browser.close(); }
});
