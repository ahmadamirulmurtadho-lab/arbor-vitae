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
    for (const file of ['ai-connector-device.js', 'ai-connector-finance-contract.js']) {
      const response = await page.evaluate(async url => { const result = await fetch(url); return { status: result.status, text: await result.text() }; }, base + '/assets/' + file);
      assert.equal(response.status, 200);
      assert.equal(response.text.replace(/\r\n/g, '\n'), (await fs.readFile('public/assets/' + file, 'utf8')).replace(/\r\n/g, '\n'));
    }
    assert.deepEqual(connectorErrors, []);
  } finally { await browser.close(); }
});
