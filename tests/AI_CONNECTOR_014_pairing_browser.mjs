import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium, devices } from 'playwright';
import { USER_A, USER_B } from './AI_CONNECTOR_001_helpers.mjs';
test('Desktop and Android historical data decodes automatically with an existing session/device key; missing keys never reset data or open a PIN form', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  try {
    for (const options of [{ viewport: { width: 1440, height: 900 } }, devices['Pixel 7']]) {
      const context = await browser.newContext(options);
      await context.route('**/*', async route => route.fulfill({ contentType: route.request().url().includes('/privacy-vault.js') ? 'text/javascript' : 'text/html', body: route.request().url().includes('/privacy-vault.js') ? await fs.readFile('public/assets/privacy-vault.js', 'utf8') : '<!doctype html><html><body><script src="/privacy-vault.js"></script></body></html>' }));
      const page = await context.newPage(); await page.goto('https://legacy-fixture.test/');
      const result = await page.evaluate(async ({ a, b }) => {
        const encode = bytes => btoa(String.fromCharCode(...bytes));
        const raw = crypto.getRandomValues(new Uint8Array(32)), aes = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
        const encrypt = async (text, aad) => { const iv = crypto.getRandomValues(new Uint8Array(12)), encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad), tagLength: 128 }, aes, new TextEncoder().encode(text)); return { iv: encode(iv), cipher: encode(new Uint8Array(encrypted)) }; };
        const verification = await encrypt('ACMS-VAULT-OK:' + a, `ACMS|VAULT-VERIFY|v1|${a}`);
        const field = await encrypt(JSON.stringify('Historical BNI'), `ACMS|OWNER-BLIND|v1|${a}|acms_accounts|name`);
        const record = { verification_iv: verification.iv, verification_ciphertext: verification.cipher };
        const source = { id: a, user_id: a, name: '••••••', name_cipher: 'v1.' + field.iv + '.' + field.cipher };
        window.fixtureRecord = record; window.fixtureSource = source;
        sessionStorage.setItem('acms_owner_blind_dek_v1:' + a, encode(raw));
        const client = { rawRestRequest: async () => ({ data: [record] }) };
        await ACMS_PRIVACY.unlock(client, { id: a });
        const decoded = await ACMS_PRIVACY.processResponse('acms_accounts', source);
        await ACMS_PRIVACY.unlock(client, { id: b });
        let missing = false; try { await ACMS_PRIVACY.processResponse('acms_accounts', source); } catch (error) { missing = error.code === 'LEGACY_KEY_UNAVAILABLE'; }
        return { name: decoded.name, missing, retained: !!sessionStorage.getItem('acms_owner_blind_dek_v1:' + a), unchanged: source.name_cipher === window.fixtureSource.name_cipher, modal: !!document.querySelector('.privacy-vault-overlay') };
      }, { a: USER_A, b: USER_B });
      assert.deepEqual(result, { name: 'Historical BNI', missing: true, retained: true, unchanged: true, modal: false });
      await context.close();
    }
  } finally { await browser.close(); }
});
