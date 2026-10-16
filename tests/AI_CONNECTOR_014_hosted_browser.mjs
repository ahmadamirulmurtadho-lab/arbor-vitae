import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium, devices } from 'playwright';

test('Hosted anonymous desktop/Android pairing releases native login and cannot approve without an account', { skip: !process.env.HOSTED_ORIGIN }, async () => {
  const origin = new URL(process.env.HOSTED_ORIGIN).origin;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromium.executablePath(), headless: true });
  try {
    for (const [name, options] of [['desktop', { viewport: { width: 1280, height: 900 } }], ['android-emulation', devices['Pixel 7']]]) {
      const context = await browser.newContext(options), page = await context.newPage(), errors = [], mutations = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('request', r => { if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.method())) mutations.push(new URL(r.url()).pathname); });
      await page.goto(origin + '/?pairing_qa=014#ai-device=' + 'a'.repeat(43), { waitUntil: 'domcontentloaded' });
      await page.locator('.ai-device-dialog[open]').waitFor();
      await page.locator('#aiDeviceLoad').click();
      assert.match(await page.locator('#aiDeviceStatus').innerText(), /Masuk ke Arbor Vitae/);
      await page.locator('#aiDevicePhrase').fill('SETUJU');
      assert.equal(await page.locator('#aiDeviceApprove').isEnabled(), false);
      assert.equal(await page.locator('#aiDeviceRead').isEnabled(), false);
      await page.locator('#aiDeviceOpenFinance').click();
      assert.equal(await page.locator('.ai-device-dialog').evaluate(el => el.open), false);
      assert.equal(await page.locator('#loginEmail').isVisible(), true);
      assert.equal(await page.locator('.ai-device-launcher').isVisible(), true);
      await page.locator('.ai-device-launcher').click();
      await page.locator('.ai-device-dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.ai-device-dialog').evaluate(el => el.open), false);
      await page.locator('.ai-device-launcher').click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (process.env.PAIRING_QA_OUTPUT) { await fs.mkdir(process.env.PAIRING_QA_OUTPUT, { recursive: true }); await page.screenshot({ path: path.join(process.env.PAIRING_QA_OUTPUT, 'production-pairing-' + name + '.png') }); }
      assert.ok(!mutations.some(p => p.startsWith('/oauth/device/') || p.startsWith('/api/finance/')));
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally { await browser.close(); }
});
