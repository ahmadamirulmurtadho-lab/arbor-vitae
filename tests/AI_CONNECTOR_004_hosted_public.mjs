import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';

test('Hosted staging public pages render through verified TLS and preserve the disabled connector state', async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  assert.ok(proxy, 'The managed environment proxy must be configured');
  const origin = 'https://arbor-vitae-ai-connector-staging.arborvitae.workers.dev';
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'], proxy: { server: proxy } });
  let rendered = 0;
  try {
    for (const colorScheme of ['light', 'dark']) {
      for (const width of [320, 900, 1440]) {
        const context = await browser.newContext({ colorScheme, viewport: { width, height: 900 } });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        for (const name of ['info', 'support', 'privacy', 'terms']) {
          const response = await page.goto(`${origin}/ai-connector-${name}.html`, { waitUntil: 'networkidle' });
          assert.equal(response.status(), 200);
          assert.ok(await page.locator('h1').isVisible());
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${name}/${colorScheme}/${width}`);
          rendered++;
        }
        await page.goto(origin + '/ai-connector-info.html', { waitUntil: 'networkidle' });
        const support = page.getByRole('link', { name: 'Dukungan pengguna', exact: true });
        await support.focus();
        await page.keyboard.press('Enter');
        await page.waitForURL(origin + '/ai-connector-support.html');
        assert.equal(await page.getByRole('link', { name: 'arborvitae.library@gmail.com', exact: true }).getAttribute('href'), 'mailto:arborvitae.library@gmail.com');
        await page.getByRole('link', { name: 'Draf kebijakan privasi', exact: true }).click();
        await page.waitForURL(origin + '/ai-connector-privacy.html');
        await page.getByRole('link', { name: 'Draf ketentuan layanan', exact: true }).click();
        await page.waitForURL(origin + '/ai-connector-terms.html');
        assert.deepEqual(errors, []);
        await context.close();
      }
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    const consent = await page.goto(origin + '/ai-connector.html', { waitUntil: 'networkidle' });
    assert.equal(consent.status(), 200);
    assert.ok(await page.locator('h1').isVisible());
    for (const path of ['/mcp', '/.well-known/oauth-authorization-server', '/.well-known/oauth-protected-resource/mcp']) {
      const response = await context.request.get(origin + path);
      assert.equal(response.status(), 503);
      assert.equal((await response.json()).error, 'connector_not_enabled');
    }
    console.log(`${rendered} hosted document views passed across both themes and three widths; keyboard support navigation and legal-page links worked. No account login or hosted OAuth grant was tested.`);
    await context.close();
  } finally { await browser.close(); }
});
