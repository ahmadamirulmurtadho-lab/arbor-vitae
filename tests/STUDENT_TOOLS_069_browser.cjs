const {chromium} = require(process.env.AV_PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

(async () => {
  const {handleStudentTools} = await import('../worker/student-tools.js');
  const owner = '11111111-1111-4111-8111-111111111111', member = '22222222-2222-4222-8222-222222222222';
  const records = new Map(); let serial = 0, favoriteRequests = 0, failFavorites = false;
  const env = {ACMS_USER_ASSETS: {get: async key => {const r = records.get(key); return r ? {etag: r.etag, json: async () => JSON.parse(r.value)} : null;}, put: async (key, value, options) => {
    const old = records.get(key); if (options.onlyIf.etagMatches && old?.etag !== options.onlyIf.etagMatches || options.onlyIf.etagDoesNotMatch === '*' && old) return null;
    const row = {value, etag: String(++serial)}; records.set(key, row); return row;
  }}};
  const browser = await chromium.launch({headless: true, args: ['--disk-cache-size=1048576', '--media-cache-size=1048576']});
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}}), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shell = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font:16px Arial;--bg:#f5f4ec;--panel:#fff;--text:#234b3b;--line:#a39a90;--muted:#665e55}.portal-055{position:relative;width:100vw;height:100dvh}.portal-tools-view{position:absolute;inset:0}</style></head><body><main class="portal-055"><section class="portal-tools-view" id="fixtureTools"></section></main></body></html>';
  const site = '<!doctype html><html><body><button id="start">Mulai audio fixture</button><button id="download">Unduh fixture</button><script>document.getElementById("start").onclick=()=>{window.context=new AudioContext();window.osc=context.createOscillator();const gain=context.createGain();gain.gain.value=0.00001;osc.connect(gain).connect(context.destination);osc.start();context.resume();};document.getElementById("download").onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["fixture download"]));a.download="fixture.txt";a.click();};</script></body></html>';
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== 'https://arbor.test') {await route.fulfill({contentType: 'text/html', body: site}); return;}
    if (url.pathname === '/__fixture__') {await route.fulfill({contentType: 'text/html', body: shell}); return;}
    if (url.pathname.startsWith('/api/student-tools/')) {
      if (url.pathname.endsWith('/favorites')) {favoriteRequests++; if (failFavorites) {await route.fulfill({status: 503, json: {ok: false, error: {message: 'Favorit sementara tidak tersedia.'}}}); return;}}
      const actor = request.headers().authorization?.slice(7), demo = actor === 'demo';
      const response = await handleStudentTools(new Request(request.url(), {method: request.method(), headers: request.headers(), ...(request.method() === 'POST' ? {body: request.postData()} : {})}), env, {authorize: async () => ({user: {id: demo ? member : actor}, temporary: demo, can_manage: actor === owner, can_configure_api: false}), reserve: async () => {}});
      await route.fulfill({status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer())}); return;
    }
    if (url.pathname.startsWith('/assets/student-tools/') && !url.pathname.includes('..')) {try {await route.fulfill({path: path.resolve('public' + url.pathname)}); return;} catch {}}
    await route.abort();
  });
  const mount = async () => {await page.evaluate(() => ArborStudentTools.mount(document.getElementById('fixtureTools'))); await page.waitForFunction(() => {const heart = document.querySelector('.student-tool-favorite'); return heart && !heart.disabled || document.querySelector('.student-tools-page>[role=status]')?.textContent.includes('Favorit sementara tidak tersedia.');});};
  const menu = async name => {await page.getByRole('button', {name: 'Kelola Student Tools', exact: true}).click(); await page.getByRole('button', {name, exact: true}).click();};
  try {
    await page.goto('https://arbor.test/__fixture__');
    await page.addStyleTag({content: await fs.readFile('public/assets/student-tools/student-tools.css', 'utf8')});
    await page.evaluate(id => {
      window.fixtureUser = id; window.fixtureDemo = false;
      window.ACMS_APP_BRIDGE = {getCurrentUser: () => ({id: fixtureUser}), isDemoMode: () => fixtureDemo, requestStudentTools: (url, options = {}) => fetch(url, {method: options.method || 'GET', signal: options.signal, headers: {Authorization: 'Bearer ' + (fixtureDemo ? 'demo' : fixtureUser), 'Content-Type': 'application/json'}, ...(options.body ? {body: JSON.stringify(options.body)} : {})})};
    }, owner);
    await page.addScriptTag({content: await fs.readFile('public/assets/student-tools/admin.js', 'utf8')});
    await page.addScriptTag({content: await fs.readFile('public/assets/student-tools/integration.js', 'utf8')});
    await mount(); await page.getByRole('button', {name: 'Favoritkan PDF24 Tools', exact: true}).waitFor({state: 'visible'});
    await page.getByRole('button', {name: 'Favoritkan PDF24 Tools', exact: true}).click(); await page.getByRole('button', {name: 'Hapus favorit PDF24 Tools', exact: true}).waitFor();
    await page.getByRole('button', {name: 'Favorit', exact: true}).click(); assert.equal(await page.locator('.student-tool-card').count(), 1);
    await mount(); assert.equal(await page.getByRole('button', {name: 'Hapus favorit PDF24 Tools', exact: true}).count(), 1);
    await page.evaluate(id => fixtureUser = id, member); await page.getByText('Akun berubah. Buka kembali Student Tools.', {exact: true}).waitFor(); await mount();
    assert.equal(await page.getByRole('button', {name: 'Hapus favorit PDF24 Tools', exact: true}).count(), 0); assert.equal(await page.getByRole('button', {name: 'Kelola Student Tools', exact: true}).count(), 0);
    console.log('PASS favorite toggles, filter, persistence and account isolation with real worker handlers');

    await page.evaluate(id => fixtureUser = id, owner); await mount();
    await menu('Arsipkan layanan'); let dialog = page.getByRole('dialog', {name: 'Arsipkan layanan', exact: true}); await dialog.getByLabel('Pilih layanan').selectOption('student-1'); await dialog.getByRole('button', {name: 'Arsipkan layanan', exact: true}).click();
    await page.waitForFunction(() => !document.querySelector('dialog')); assert.equal(await page.getByRole('button', {name: 'PDF24 Tools', exact: true}).count(), 0);
    await menu('Pulihkan arsip'); dialog = page.getByRole('dialog', {name: 'Pulihkan arsip', exact: true}); await dialog.getByRole('button', {name: 'Pulihkan layanan', exact: true}).click(); await page.getByRole('button', {name: 'PDF24 Tools', exact: true}).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Hapus favorit PDF24 Tools', exact: true}).count(), 1);
    await menu('Atur urutan'); dialog = page.getByRole('dialog', {name: 'Atur urutan layanan', exact: true}); await dialog.getByRole('button', {name: 'Naik iLovePDF', exact: true}).focus(); await page.keyboard.press('Enter');
    assert.match(await dialog.locator('li').first().innerText(), /^iLovePDF/); await dialog.getByRole('button', {name: 'Simpan urutan', exact: true}).click(); await page.waitForFunction(() => !document.querySelector('dialog'));
    assert.equal(await page.locator('.student-tool-card').first().getAttribute('aria-label'), 'iLovePDF'); await mount(); assert.equal(await page.locator('.student-tool-card').first().getAttribute('aria-label'), 'iLovePDF');
    console.log('PASS archive/restore preserves favorites and keyboard reordering persists');

    for (const width of [320,390,600,768,1024,1440,1920]) {
      await page.setViewportSize({width, height: 1000});
      const layout = await page.evaluate(() => {
        const rect = s => document.querySelector(s).getBoundingClientRect(), a = rect('.student-tools-heading'), b = rect('.student-tools-filters'), c = rect('.student-tools-grid');
        return {overflow: document.documentElement.scrollWidth > innerWidth, left: [a.x,b.x,c.x], hearts: [...document.querySelectorAll('.student-tool-favorite')].every(n => {const r = n.getBoundingClientRect(), p = n.parentElement.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= p.right && r.left >= p.left;}), cards: [...document.querySelectorAll('.student-tool-tile')].slice(0,3).map(n => n.getBoundingClientRect().width)};
      });
      assert.equal(layout.overflow, false); assert.equal(layout.hearts, true); assert.ok(Math.max(...layout.left) - Math.min(...layout.left) < 1.5); assert.ok(Math.max(...layout.cards) - Math.min(...layout.cards) < 1.5);
    }
    await page.evaluate(() => document.documentElement.style.fontSize = '200%'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await page.evaluate(() => document.documentElement.style.fontSize = '');
    await page.setViewportSize({width: 390, height: 844}); await page.screenshot({path: '../work/tools069-mobile.png'}); await page.setViewportSize({width: 1440, height: 1000}); await page.screenshot({path: '../work/tools069-desktop.png'});
    console.log('PASS aligned desktop/mobile, 44px favorite targets and 200% text');

    await page.getByRole('button', {name: 'PDF2Go', exact: true}).click(); const layer = page.locator('.student-browser');
    await layer.getByRole('button', {name: 'Informasi situs', exact: true}).click(); await layer.getByRole('dialog').getByText('https://www.pdf2go.com', {exact: true}).waitFor(); await page.keyboard.press('Escape');
    const provider = page.frames().find(frame => frame.url().startsWith('https://www.pdf2go.com/')); assert.ok(provider);
    const download = page.waitForEvent('download'); await provider.locator('#download').click(); const file = await download; assert.equal(file.suggestedFilename(), 'fixture.txt'); assert.equal(await fs.readFile(await file.path(), 'utf8'), 'fixture download');
    assert.equal(browser.contexts()[0].pages().length, 1); await layer.getByRole('button', {name: 'Tutup', exact: true}).click();
    console.log('PASS internal wrapper, information domain, close and sandboxed download fixture; no external tab');

    await page.getByRole('button', {name: 'A Soft Murmur', exact: true}).click(); await page.waitForFunction(() => document.querySelector('.student-browser iframe')?.contentWindow);
    const audio = () => page.frames().find(frame => frame.url().startsWith('https://asoftmurmur.com/'));
    await page.waitForFunction(() => document.querySelector('.student-browser iframe')?.contentDocument?.readyState === 'complete').catch(() => {});
    const audioFrame = audio(); assert.ok(audioFrame); await audioFrame.locator('#start').click(); await audioFrame.waitForFunction(() => context.state === 'running');
    const time = await audioFrame.evaluate(() => context.currentTime); await page.getByRole('button', {name: 'Kembali ke Student Tools', exact: true}).click();
    await page.evaluate(() => document.getElementById('fixtureTools').remove()); await page.getByRole('button', {name: 'Kembali ke A Soft Murmur', exact: true}).waitFor();
    await audioFrame.waitForFunction(time => context.currentTime > time + .3 && context.state === 'running', time, {timeout: 5000, polling: 100}); assert.ok(audioFrame === audio());
    await page.evaluate(() => {const root = document.createElement('section'); root.id = 'fixtureTools'; root.className = 'portal-tools-view'; document.querySelector('main').append(root);}); await mount();
    await page.getByRole('button', {name: 'A Soft Murmur', exact: true}).click(); assert.ok(audioFrame === audio()); assert.equal(await page.locator('.student-browser').count(), 1);
    await page.getByRole('button', {name: 'Kembali ke Student Tools', exact: true}).click(); await page.getByRole('button', {name: 'Hentikan audio', exact: true}).click(); assert.equal(await page.locator('.student-browser').count(), 0);
    console.log('PASS audio context advances across panel removal; reopening reuses frame and stop destroys session');

    failFavorites = true; await mount(); await page.getByText('Favorit sementara tidak tersedia.', {exact: false}).waitFor(); assert.equal(await page.getByRole('button', {name: 'Favoritkan iLovePDF', exact: true}).isDisabled(), true);
    failFavorites = false; await page.getByRole('button', {name: 'Muat ulang favorit', exact: true}).click(); await page.waitForFunction(() => !document.querySelector('.student-tool-favorite').disabled);
    console.log('PASS favorite loading failure, disabled mutation and retry recovery');

    await page.evaluate(() => fixtureDemo = true); await mount(); const before = favoriteRequests;
    await page.getByRole('button', {name: 'Favoritkan iLovePDF', exact: true}).click(); await page.getByRole('button', {name: 'Hapus favorit iLovePDF', exact: true}).waitFor(); await mount(); assert.equal(await page.getByRole('button', {name: 'Hapus favorit iLovePDF', exact: true}).count(), 1); assert.equal(favoriteRequests, before);
    await page.getByRole('button', {name: 'A Soft Murmur', exact: true}).click(); await page.evaluate(() => dispatchEvent(new Event('arbor:explore-expired'))); assert.equal(await page.locator('.student-browser').count(), 0); assert.equal(await page.evaluate(() => Object.keys(sessionStorage).some(k => k.startsWith('student-tools-demo-favorites:'))), false);
    assert.deepEqual(errors, []); console.log('PASS demo favorites stay local, expiration clears favorites/audio; no uncaught browser errors');
  } finally {await browser.close();}
})().catch(error => {console.error(error); process.exitCode = 1;});
