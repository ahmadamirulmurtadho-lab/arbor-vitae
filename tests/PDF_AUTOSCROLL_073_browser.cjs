const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const raw = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const start = raw.indexOf('<section class="learning-document-reader hidden"');
const end = raw.indexOf('</section>', raw.indexOf('learning-document-text-panel', start));
const shell = raw.slice(start, raw.indexOf('</section>', end + 10) + 10);
const id = '11111111-1111-4111-8111-111111111111';
function makePdf() {
  const objects = [null, '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R 10 0 R] /Count 4 >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (let page = 1; page <= 4; page++) {
    const number = objects.length;
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (number + 1) + ' 0 R >>');
    const text = Array.from({length: 22}, (_, i) => `BT /F1 16 Tf 40 ${750 - i * 30} Td (Auto-scroll test page ${page} line ${i + 1}) Tj ET`).join('\n');
    objects.push('<< /Length ' + Buffer.byteLength(text) + ' >>\nstream\n' + text + '\nendstream');
  }
  let pdf = '%PDF-1.7\n', offsets = [0];
  for (let i = 1; i < objects.length; i++) {offsets[i] = Buffer.byteLength(pdf); pdf += i + ' 0 obj\n' + objects[i] + '\nendobj\n';}
  const xref = Buffer.byteLength(pdf);
  pdf += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n' + offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.from(pdf + 'trailer\n<< /Root 1 0 R /Size ' + objects.length + ' >>\nstartxref\n' + xref + '\n%%EOF\n');
}
const pdf = makePdf();
const fixture = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/arbor-document-reader.css"><style>.hidden{display:none!important}body{margin:0;font-family:system-ui,sans-serif}</style></head><body>${shell}<script>
window.ArborLibraryOffline={getStatus:async()=>({supported:true,completed:false,totalBytes:${pdf.length}})};
window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:'${id}'}),requestLearningLibraryContentInfo:async()=>({totalBytes:${pdf.length},fullBufferAllowed:false}),requestLearningLibraryDocument:async(id,load)=>load({url:'/api/learning/library/books/${id}/content',httpHeaders:{}}),requestLearningLibraryWarm:async()=>({warm:{eligible:false}})};
</script><script src="/assets/arbor-document-reader.js"></script></body></html>`;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/test') {res.setHeader('Content-Type', 'text/html'); return res.end(fixture);}
  if (url.pathname === '/api/learning/library/books/' + id + '/content') {
    let first = 0, last = pdf.length - 1;
    const range = String(req.headers.range || '').match(/bytes=(\d+)-(\d*)/);
    if (range) {first = Number(range[1]); last = Math.min(last, Number(range[2]) || last); res.statusCode = 206; res.setHeader('Content-Range', `bytes ${first}-${last}/${pdf.length}`);}
    res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Content-Length', last - first + 1);
    return res.end(req.method === 'HEAD' ? undefined : pdf.subarray(first, last + 1));
  }
  const file = path.join(root, 'public', url.pathname);
  if (!file.startsWith(path.join(root, 'public') + path.sep) || !fs.existsSync(file)) {res.statusCode = 404; return res.end();}
  res.setHeader('Content-Type', /\.m?js$/.test(file) ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
  res.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless: true});
  try {
    for (const width of [320, 390, 768, 1440]) {
      const context = await browser.newContext({viewport: {width, height: 900},hasTouch: width < 720});
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://127.0.0.1:' + server.address().port + '/test');
      await page.evaluate(id => ArborDocumentReader.openLibraryBook(id, {title: 'Auto-scroll test PDF'}), id);
      try {await page.waitForFunction(() => ArborDocumentReader.getState().firstPageVisible && ArborDocumentReader.getState().nativeTextSpans > 0);} catch (error) {console.error(await page.evaluate(() => ({state:window.ArborDocumentReader?.getState(),status:document.getElementById('learningDocumentStatus')?.textContent})), errors);throw error;}
      assert.equal(await page.locator('#learningDocumentAutoScroll').isVisible(), false);
      await page.locator('#learningDocumentFullscreen').click();
      await page.waitForFunction(() => ArborDocumentReader.getState().fullscreen);
      const button = page.locator('#learningDocumentAutoScrollToggle'), stage = page.locator('#learningDocumentStage');
      assert.equal(await button.isEnabled(), true);
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      await page.locator('#learningDocumentAutoScroll summary').click();
      await page.locator('#learningDocumentAutoScrollSpeed').fill('120');
      await page.waitForFunction(() => ArborDocumentReader.getState().autoScroll.speed === 120);
      assert.equal(await page.locator('#learningDocumentAutoScrollValue').innerText(), '120 px/detik');
      const settings = await page.locator('.av-reader-autoscroll-settings').boundingBox();
      assert.ok(settings.x >= 0 && settings.x + settings.width <= width + 1);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#learningDocumentAutoScroll details').evaluate(n => n.open), false);
      await page.evaluate(() => {const s = document.getElementById('learningDocumentStage'), a = document.querySelector('[data-reader-page="2"]'), b = document.querySelector('[data-reader-page="3"]');s.scrollTop = (a.offsetTop + a.offsetHeight / 2 + b.offsetTop + b.offsetHeight / 2) / 2 - s.clientHeight / 2 - 65;});
      await page.waitForFunction(() => ArborDocumentReader.getState().pageNumber === 2);
      const before = await stage.evaluate(n => n.scrollTop);
      await button.click();
      await page.locator('#learningDocumentAutoScroll summary').click();
      await page.locator('#learningDocumentAutoScrollSpeed').focus();await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.speed), 115);
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), true);
      await page.keyboard.press('End');await page.keyboard.press('Escape');
      await page.waitForFunction(top => document.getElementById('learningDocumentStage').scrollTop > top + 110, before);
      await page.waitForFunction(() => ArborDocumentReader.getState().pageNumber === 3);
      await button.click();
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      const stopped = await stage.evaluate(n => n.scrollTop); await page.waitForTimeout(180);
      assert.ok(Math.abs(await stage.evaluate(n => n.scrollTop) - stopped) < 2);
      await button.click(); await stage.click({position: {x: 30, y: 30}});
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      await button.click(); await stage.hover(); await page.mouse.wheel(0, -30);
      await page.waitForFunction(() => !ArborDocumentReader.getState().autoScroll.running);
      await button.click();
      await page.evaluate(() => {Object.defineProperty(document, 'hidden', {configurable: true, value: true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      await button.click();
      await page.evaluate(() => {const input = document.createElement('textarea');input.id = 'noteFixture';document.getElementById('learningDocumentReader').append(input);input.focus();});
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      await page.evaluate(() => document.getElementById('noteFixture').remove());
      await page.evaluate(() => {const s = document.getElementById('learningDocumentStage');s.scrollTop = s.scrollHeight - s.clientHeight - 8;});
      await button.click(); await page.waitForFunction(() => !ArborDocumentReader.getState().autoScroll.running);
      assert.ok(await stage.evaluate(n => n.scrollHeight - n.clientHeight - n.scrollTop < 2));
      await page.evaluate(() => document.getElementById('learningDocumentStage').scrollTop = 100);
      await button.click(); await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => !ArborDocumentReader.getState().fullscreen && !ArborDocumentReader.getState().autoScroll.running && !ArborDocumentReader.getState().fullscreenRestoring);
      assert.equal(await page.locator('#learningDocumentAutoScroll').isVisible(), false);
      await page.locator('#learningDocumentFullscreen').click();
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
      await page.locator('#learningDocumentAutoScroll summary').click();
      await page.screenshot({path: '../work/reader073-' + width + '.png'});
      await page.evaluate(() => document.documentElement.style.fontSize = '200%');
      const overflow = await page.locator('#learningDocumentAutoScroll').evaluate(n => {const r = n.getBoundingClientRect(), p = n.querySelector('.av-reader-autoscroll-settings').getBoundingClientRect();return r.right > innerWidth || r.left < 0 || p.right > innerWidth || p.left < 0;});
      assert.equal(overflow, false);
      await page.evaluate(() => {document.documentElement.style.fontSize = '';document.getElementById('learningDocumentStage').scrollTop = 100;});
      await button.click();
      await page.evaluate(id => ArborDocumentReader.openLibraryBook(id, {title: 'A new reading session'}), id);
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      await button.click();await page.evaluate(() => ArborDocumentReader.close());
      assert.equal(await page.evaluate(() => ArborDocumentReader.getState().autoScroll.running), false);
      assert.deepEqual(errors, []);
      console.log('PASS ' + width + ': real PDF, native fullscreen, speed, page transition, pause/touch/wheel/edit/end/exit, re-entry off, 200% text');
      await context.close();
    }
  } finally {await browser.close();server.close();}
})().catch(error => {console.error(error);process.exitCode = 1;});
