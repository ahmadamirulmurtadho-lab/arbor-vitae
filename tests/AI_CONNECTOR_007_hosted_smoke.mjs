import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import fs from 'node:fs/promises';

test('Production login and scoped device review load with verified HTTPS and refuse execution without a signed-in unlocked account', async () => {
  const base = 'https://mahasiswa.arborvitae.workers.dev';
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const context = await browser.newContext(), page = await context.newPage();
    const connectorErrors = []; page.on('pageerror', error => { if (/ai-connector/i.test(error.stack || '')) connectorErrors.push(error.message); });
    await page.goto(base + '/#ai-device=' + 'x'.repeat(43), { waitUntil: 'domcontentloaded' });
    await page.locator('dialog[open]').waitFor();
    await page.locator('#aiDeviceLoad').click();
    await page.waitForFunction(() => document.querySelector('#aiDeviceStatus').textContent.includes('Masuk'));
    assert.equal(await page.locator('#aiDeviceApprove').isDisabled(), true);
    for (const width of [320, 900, 1440]) for (const colorScheme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ colorScheme });
      assert.ok(await page.locator('dialog[open]').evaluate(el => el.scrollWidth <= el.clientWidth));
      assert.ok((await page.locator('#aiDeviceLoad').boundingBox()).height >= 44);
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.ai-device-dialog').evaluate(el => el.open), false);
    await page.locator('#loginEmail').waitFor({ state: 'visible' });
    for (const file of ['ai-connector.js', 'ai-connector-login.js', 'ai-connector-device.js', 'ai-connector-finance-contract.js']) {
      const response = await page.evaluate(async url => { const result = await fetch(url); return { status: result.status, text: await result.text() }; }, base + '/assets/' + file);
      assert.equal(response.status, 200);
      assert.equal(response.text.replace(/\r\n/g, '\n'), (await fs.readFile('public/assets/' + file, 'utf8')).replace(/\r\n/g, '\n'));
    }
    const client = await page.evaluate(async () => {
      const result = await fetch('/oauth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'Arbor public consent UI verification', redirect_uris: [location.origin + '/ai-connector.html'], token_endpoint_auth_method: 'none' }) });
      if (result.status !== 201) throw Error('Public-client registration failed');
      return result.json();
    });
    const query = new URLSearchParams({ client_id: client.client_id, redirect_uri: client.redirect_uris[0], resource: base + '/mcp', response_type: 'code', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', state: 'anonymous-consent-ui-smoke-20261016', scope: 'arbor:read' });
    const consentResponse = await page.goto(base + '/oauth/authorize?' + query, { waitUntil: 'domcontentloaded' });
    assert.match(consentResponse.headers()['cache-control'], /no-store/);
    const policyRequest = page.waitForRequest(request => request.url().endsWith('/config.js?consent-policy-check=1'));
    await page.evaluate(() => fetch('/config.js?consent-policy-check=1', { cache: 'no-store' }).then(response => response.text()));
    assert.equal((await (await policyRequest).allHeaders()).referer, undefined);
    await page.locator('#consent:not([hidden])').waitFor();
    assert.equal(await page.locator('#approve').isDisabled(), true);
    assert.equal(await page.locator('#deny').isEnabled(), true);
    assert.match(await page.locator('#status').textContent(), /Sesi login tidak tersedia/);
    assert.equal(await page.locator('#return-client').isVisible(), false);
    assert.equal(await page.locator('#status').evaluate(el => el.nextElementSibling.classList.contains('actions')), true);
    const consentURL = page.url();
    const pending = new URL(consentURL).searchParams.get('pending');
    assert.equal(await page.locator('#login').getAttribute('href'), '/#ai-connect=' + pending);
    await page.locator('#login').click();
    await page.waitForURL(base + '/#ai-connect=' + pending);
    await page.locator('#loginEmail').waitFor({ state: 'visible' });
    assert.match(await page.locator('#loginNotice').textContent(), /halaman izin akan terbuka otomatis/);
    await page.goto(consentURL, { waitUntil: 'domcontentloaded' });
    await page.locator('#consent:not([hidden])').waitFor();
    await page.locator('#deny').click();
    await page.waitForURL(url => url.searchParams.get('error') === 'access_denied');
    assert.equal(new URL(page.url()).searchParams.has('code'), false);
    assert.deepEqual(connectorErrors, []);
  } finally { await browser.close(); }
});
