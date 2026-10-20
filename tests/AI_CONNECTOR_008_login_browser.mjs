import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { fixture, USER_A, jwt } from './AI_CONNECTOR_001_helpers.mjs';
import { handleConnector } from '../worker/connector/index.js';
import { store } from '../worker/connector/store.js';
import { hash } from '../worker/connector/security.js';

test('Native Back logs out; connector login returns directly with the verified session and requires a separate OAuth consent', async t => {
  const f = fixture(); f.env.AV_CONNECTOR_DEV = 'true';
  const root = path.resolve('public');
  const config = { supabaseUrl: 'https://auth-fixture.supabase.co', supabasePublishableKey: 'fixture-publishable-key-not-a-real-secret', neonDataApiUrl: 'https://neon-fixture.test/rest/v1' };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, f.env.AV_CONNECTOR_ORIGIN);
      res.setHeader('Cache-Control', 'no-store');
      if (url.pathname === '/config.js') { res.setHeader('Content-Type', 'text/javascript'); res.end('window.ACMS_CONFIG=Object.freeze(' + JSON.stringify(config) + ');'); return; }
      if(url.pathname==='/api/auth/recovery-key'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,required:false,issued:false,acknowledged:false,state:'MISSING'}));return;}
      if(url.pathname==='/api/learning/catalog'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,catalog:{version:'arbor-vitae.learning-catalog.v1',blocks:[{id:'foundation-medicine-1',name:'Foundation Medicine I',subjects:[{id:'bismillah',name:'Bismillah'}]}]}}));return;}
      if(url.pathname.startsWith('/api/learning/lessons/')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(url.pathname.endsWith('/consent')?{accepted:true,document:{content_hash:'fixture',text:'Fixture consent'}}:{ok:true,materials:[],can_manage:false}));return;}
      if (url.pathname.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, access: { allowed: true, status: 'ACTIVE', services: { acms: { allowed: true }, learning: { allowed: true } } } })); return;
      }
      if (url.pathname.startsWith('/oauth/') || url.pathname === '/mcp') {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const request = new Request(url, { method: req.method, headers: req.headers, ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}) });
        const response = await handleConnector(request, f.env, { authenticate: f.authenticate, dispatch: async () => Response.json({ ok: true }) });
        res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer())); return;
      }
      const name = url.pathname === '/' ? '/index.html' : url.pathname === '/ai-connector' ? '/ai-connector.html' : url.pathname;
      const file = path.resolve(root, '.' + decodeURIComponent(name));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
      const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = f.env.AV_CONNECTOR_ORIGIN = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  let logouts = 0, signins = 0, verifications = 0;
  try {
    const context = await browser.newContext();
    const user = { id: USER_A, email: 'native-login-fixture@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: {} };
    const routeHandler=async route => {
      const url = new URL(route.request().url());
      if (url.origin === base) return route.continue();
      if (url.origin === config.supabaseUrl) {
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey,authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        let body;
        if (url.pathname === '/auth/v1/token') { signins++; body = { access_token: jwt(USER_A), refresh_token: 'native-fixture-refresh', expires_in: 3600, user }; }
        else if (url.pathname === '/auth/v1/user') { verifications++; body = user; }
        else if (url.pathname === '/auth/v1/logout') { logouts++; body = {}; }
        else throw Error('Unexpected Auth fixture route');
        return route.fulfill({ contentType: 'application/json', headers, body: JSON.stringify(body) });
      }
      if (url.origin === 'https://client.test') return route.fulfill({ contentType: 'text/plain', body: 'OAuth fixture callback' });
      return route.abort();
    };
    await context.route('**/*',routeHandler);
    await t.test('mobile login keeps its approved anchor and supports native touch drag for both characters without blocking the form',async()=>{
      const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await mobile.route('**/*',routeHandler);
      try{
        const tab=await mobile.newPage(),errors=[];tab.on('pageerror',error=>errors.push(error.message));
        const session=await mobile.newCDPSession(tab);
        for(const width of [320,390,768]){
        await tab.setViewportSize({width,height:844});await tab.goto(base+'/',{waitUntil:'domcontentloaded'});
        await tab.waitForFunction(()=>window.ACMSLoginCharacterHotfix7E&&document.documentElement.dataset.animeRuntimeLoaded==='true');
        for(const anime of ['masculina','feminina']){
          await tab.evaluate(anime=>ACMSLoginAppearance.setAnime(anime),anime);
          const image=tab.locator('#loginAnimeStage [data-anime="'+anime+'"] .auth-anime-character-image');await image.waitFor({state:'visible'});
          await tab.waitForFunction(()=>!document.querySelector('#loginAnimeStage .anime-privacy-transition'));
          const wrapper=image.locator('..'),initial=await wrapper.boundingBox();
          assert.equal(await wrapper.evaluate(node=>getComputedStyle(node).top),'48px');assert.equal(await wrapper.evaluate(node=>getComputedStyle(node).right),'0px');
          assert.equal(Math.round(initial.width),134);assert.equal(Math.round(initial.height),200);
          const bounds=await image.boundingBox(),start={x:bounds.x+bounds.width*.5,y:bounds.y+bounds.height*.5};
          await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});
          await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x-75,y:start.y+70,id:1}]});
          await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          const moved=await wrapper.boundingBox();assert.ok(moved.x<initial.x-60);assert.ok(moved.y>initial.y+60);
          assert.ok(moved.x>=0&&moved.x+moved.width<=width&&moved.y>=0&&moved.y+moved.height<=844);
          await tab.setViewportSize({width,height:844});
          const after=await wrapper.boundingBox();assert.ok(Math.abs(after.x-moved.x)<1&&Math.abs(after.y-moved.y)<1);
          const dragged=await image.boundingBox(),back={x:dragged.x+dragged.width*.5,y:dragged.y+dragged.height*.5};
          await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...back,id:2}]});
          await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:back.x+75,y:back.y-70,id:2}]});
          await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          const restored=await wrapper.boundingBox();assert.ok(Math.abs(restored.x-initial.x)<=4&&Math.abs(restored.y-initial.y)<1);
        }
        await tab.locator('#loginEmail').click();await tab.locator('#loginEmail').fill('touch-login-fixture@example.test');assert.equal(await tab.locator('#loginEmail').inputValue(),'touch-login-fixture@example.test');
        assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        }
        assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
      }finally{await mobile.close();}
    });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const login = async () => {
      await page.locator('#loginEmail').fill(user.email);
      await page.locator('#loginPassword').fill('fixture-only-password');
      await page.locator('#loginButton').click();
    };
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await login(); await page.locator('#launcherView').waitFor({ state: 'visible' });
    assert.equal(await page.evaluate(() => !!sessionStorage.getItem('acms_supabase_session_v2')), true);
    assert.equal(await page.locator('#personalThemeKey option[value=neon]').count(),0);
    assert.equal(await page.locator('#useMuseumBackgroundButton').count(),0);
    const portalBackground=await page.locator('#launcherView').evaluate(el=>getComputedStyle(el).backgroundImage);
    await page.evaluate(()=>{document.body.dataset.acmsTheme='feminina';});
    assert.equal(await page.locator('#launcherView').evaluate(el=>getComputedStyle(el).backgroundImage),portalBackground);
    assert.equal(await page.locator('.portal-scene').evaluate(el=>Math.round(el.getBoundingClientRect().width)),page.viewportSize().width);
    await page.locator('#openLearningWorkspaceButton').click();await page.locator('#learningWorkspaceView').waitFor({state:'visible'});
    assert.equal(await page.locator('.learning-rg-hero').isVisible(),true);
    await page.getByRole('button',{name:'Bismillah',exact:true}).click();await page.locator('#learningLessonTitle').filter({hasText:'Bismillah'}).waitFor();assert.equal(await page.locator('.learning-rg-hero').isVisible(),false);
    await page.locator('#learningBottomHome').click();await page.locator('.learning-rg-hero').waitFor({state:'visible'});
    await page.locator('#learningMenuArea17').click();assert.equal(await page.locator('.learning-rg-hero').isVisible(),false);
    await page.locator('#learningBottomHome').click();await page.locator('.learning-rg-hero').waitFor({state:'visible'});
    await page.goBack();await page.locator('#launcherView').waitFor({state:'visible'});
    await page.goBack();
    await page.locator('#loginView').waitFor({ state: 'visible' });
    await page.waitForFunction(() => !sessionStorage.getItem('acms_supabase_session_v2'));
    assert.equal(logouts, 1);
    const client = await store(f.env, '/client/create', { client_name: 'Native login return fixture', redirect_uris: ['https://client.test/callback'] });
    const verifier = 'v'.repeat(50);
    const query = new URLSearchParams({ client_id: client.client_id, redirect_uri: client.redirect_uris[0], response_type: 'code', resource: base + '/mcp', scope: 'arbor:read', state: 'native-login-return-fixture-12345', code_challenge: await hash(verifier), code_challenge_method: 'S256' });
    await page.goto(base + '/oauth/authorize?' + query);
    await page.locator('#consent:not([hidden])').waitFor();
    assert.equal(await page.locator('#approve').isDisabled(), true);
    const id = new URL(page.url()).searchParams.get('pending');
    await page.locator('#login').click();
    await page.waitForURL(base + '/#ai-connect=' + id);
    await page.locator('#loginEmail').waitFor({ state: 'visible' });
    assert.match(await page.locator('#loginNotice').textContent(), /halaman izin akan terbuka otomatis/);
    for (const width of [320, 900, 1440]) for (const colorScheme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ colorScheme });
      assert.ok(await page.locator('#loginNotice').evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    assert.ok(await page.locator('#loginNotice').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await login();
    await page.waitForURL(base + '/ai-connector?pending=' + id);
    await page.locator('#consent:not([hidden])').waitFor();
    assert.equal(logouts, 1, 'return must not invoke native logout');
    assert.equal(signins, 2); assert.ok(verifications >= 2);
    assert.equal(await page.locator('#approve').isEnabled(), true);
    assert.match(await page.locator('#account').textContent(), /native-login-fixture/);
    assert.equal((await store(f.env, '/connections', { user_id: USER_A })).connections.length, 0);
    await page.locator('#approve').click();
    await page.waitForURL('https://client.test/callback**');
    const code = new URL(page.url()).searchParams.get('code');
    const tokens = await store(f.env, '/exchange', { code, client_id: client.client_id, redirect_uri: client.redirect_uris[0], code_verifier: verifier, resource: base + '/mcp' });
    assert.ok(tokens.access_token);
    assert.equal((await store(f.env, '/connections', { user_id: USER_A })).connections.length, 1);
    assert.equal(logouts, 1);
    assert.deepEqual(errors, []);
    await context.close();
  } finally { await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
