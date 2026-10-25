const {chromium} = require(process.env.AV_PLAYWRIGHT_MODULE);
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {PDFDocument} = require('pdf-lib');
const base = process.cwd(), local = process.env.STUDENT_LOCAL === 'true';
const expected = ['PDF24 Tools','iLovePDF','LanguageTool','DeepL','MyBib','diagrams.net','Excalidraw','Photopea','MolView'];
(async () => {
  const browser = await chromium.launch({headless: true});
  const page = await browser.newPage({acceptDownloads: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36'}); page.setDefaultTimeout(45000);
  let popups = 0; page.on('popup', () => popups++);
  const errors = []; page.on('requestfailed',r=>errors.push('NETWORK '+new URL(r.url()).origin+new URL(r.url()).pathname+' '+r.failure()?.errorText));page.on('console', msg => {if (msg.type() === 'error') errors.push(msg.text().slice(0, 350));});
  try {
    if (local) {
      await page.route(/\/assets\/(?:student-tools\/|app\.js|arbor-portal\.js)/, async route => {
        const filename = path.join(base, 'public', new URL(route.request().url()).pathname);
        try {await route.fulfill({path: filename});} catch {await route.continue();}
      });
      await page.route('**/explore', async route => {
        const response = await route.fetch(), html = await response.text();
        const body = html.replace(/\/assets\/student-tools\/student-tools\.js[^"']*/, '/assets/student-tools/integration.js?v=066');
        const headers = response.headers(); headers['content-security-policy'] = (headers['content-security-policy'] || '').replace('https://app.diagrams.net', 'https://app.diagrams.net https://embed.diagrams.net https://embed.molview.org');
        await route.fulfill({response, headers, body});
      });
      await page.route('**/api/student-tools/status', route => route.fulfill({json: {ok: true, providers: {deepl: {configured: false}, languagetool: {configured: false}}}}));
    }
    await page.goto('https://mahasiswa-explore-preview.arborvitae.workers.dev/'); await page.locator('#startExploreButton').click(); await page.waitForURL('**/explore'); await page.locator('#launcherView:not(.hidden)').waitFor();
    await page.getByRole('button', {name: 'Student Tools', exact: true}).click(); await page.locator('.student-tool-card').nth(8).waitFor();
    assert.deepEqual(await page.locator('.student-tool-card strong').allTextContents(), expected);
    await page.evaluate(() => ArborPortal.show()); await page.locator('.student-tool-card').nth(8).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('.student-tool-mark img')].length === 9 && [...document.querySelectorAll('.student-tool-mark img')].every(i => i.complete && i.naturalWidth > 0));
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({width, height: 900});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await page.locator('.student-tools-grid').evaluate(n => getComputedStyle(n).gridTemplateColumns.split(' ').length), width < 768 ? 2 : 3);
    }
    console.log('PASS 9 logos, order, 2/3-column layout, portal refresh race');
    const open = async name => {await page.getByRole('button', {name, exact: true}).click(); await page.locator('.student-browser').waitFor(); assert.ok(!(await page.locator('.student-browser header').innerText()).includes('https://'));};
    const close = async () => page.locator('.student-browser header').getByRole('button', {name: 'Tutup', exact: true}).click();
    for (const name of ['LanguageTool', 'DeepL']) {
      await open(name); await page.locator('.student-browser-body').getByText('API ' + name + ' belum dikonfigurasi oleh administrator.', {exact: true}).waitFor();
      assert.equal(await page.getByRole('button', {name: name === 'DeepL' ? 'Terjemahkan' : 'Periksa tulisan', exact: true}).isDisabled(), true); await close();
    }
    console.log('PASS missing API credential states, no simulated live success');
    await open('diagrams.net'); const draw = page.frameLocator('iframe[title="diagrams.net"]');
    await page.getByRole('button', {name: 'Unduh .drawio', exact: true}).waitFor();
    await page.waitForFunction(() => !document.querySelector('.student-tool-toolbar button').disabled, {timeout: 60000});
    await draw.locator('.geDiagramContainer').waitFor({timeout: 60000});
    const xml = '<mxfile><diagram name="QA"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" value="Arbor QA diagram" vertex="1" parent="1"><mxGeometry x="80" y="80" width="140" height="60" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>';
    await page.getByLabel('Impor diagram .drawio', {exact: true}).setInputFiles({name: 'qa.drawio', mimeType: 'application/xml', buffer: Buffer.from(xml)});
    await draw.getByText('Arbor QA diagram', {exact: true}).first().waitFor({timeout: 30000});
    const d = page.waitForEvent('download'); await page.getByRole('button', {name: 'Unduh .drawio', exact: true}).click(); const file = await d; assert.match(await fs.readFile(await file.path(), 'utf8'), /Arbor QA diagram/);
    await close(); console.log('PASS official diagrams.net init, import, rendered content and .drawio download');
    await open('PDF24 Tools');
    await page.getByRole('status').filter({hasText: 'Pilih berkas untuk diproses oleh PDF24.'}).waitFor({timeout: 45000});
    const pdf = page.frameLocator('iframe[title="PDF24 Tools"]');
    const bytes = []; for (let n = 0; n < 2; n++) {const doc = await PDFDocument.create(); const p = doc.addPage(); p.drawText('Arbor QA page ' + (n + 1)); bytes.push(Buffer.from(await doc.save()));}
    await pdf.locator('input[type=file]').first().setInputFiles(bytes.map((buffer, i) => ({name: 'arbor-qa-' + i + '.pdf', mimeType: 'application/pdf', buffer})));
    console.log('PDF24 upload inputs accepted; checking processing UI');
    console.log((await pdf.locator('body').innerText()).slice(-3500));
    await page.screenshot({path: path.join(base, '../work/student066-pdf24.png')});
    await close();
    await open('MolView'); const mol = page.frameLocator('iframe[title="MolView"]'); await mol.locator('canvas').first().waitFor({state: 'attached', timeout: 60000});
    console.log('MolView canvas attached');
    const frame = page.frames().find(f => f.url().startsWith('https://embed.molview.org/'));
    console.log('MolView runtime', await frame.evaluate(() => ({canvas: document.querySelectorAll('canvas').length, errors: document.getElementById('messages')?.innerText, model: typeof Model !== 'undefined' ? {ready: Model.ready, data: String(Model.data?.mol || '').slice(0, 100)} : null})));
    await page.getByLabel('Contoh molekul', {exact: true}).selectOption('2519'); await page.waitForFunction(() => document.querySelector('iframe[title="MolView"]').src.includes('cid=2519'));
    await close(); assert.equal(popups, 0); console.log('PASS no external popup');
    console.log('CONSOLE_ERRORS', JSON.stringify(errors.slice(-15)));
    await page.evaluate(() => ArborExplore.finish());
  } finally {console.log('FINAL_ERRORS',JSON.stringify(errors.slice(-25)));console.log('FRAMES',page.frames().map(f=>f.url()));await page.screenshot({path:path.join(base,'../work/student066-final.png')}).catch(()=>{});await browser.close();}
})().catch(error => {console.error(error); process.exitCode = 1;});
