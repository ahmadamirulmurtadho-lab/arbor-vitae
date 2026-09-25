const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const out = process.env.FINANCE_STYLE_QA_OUTPUT || path.join(root, 'qa-finance-style');
const appSource = fs.readFileSync(path.join(root, 'public/assets/app.js'), 'utf8');
const hook = `
  loadAllData=async()=>{};
  window.__financeStyleQA={
    mockVault:()=>{window.ACMS_PRIVACY={...(window.ACMS_PRIVACY||{}),unlock:async()=>true,lock:()=>{}};}
  };
`;
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.mp3':'audio/mpeg','.webm':'video/webm'};

const server = http.createServer((req,res)=>{
  const pathname = new URL(req.url,'http://localhost').pathname;
  const file = path.join(root,'public',pathname==='/'?'index.html':pathname);
  if(!file.startsWith(path.join(root,'public')+path.sep)){res.writeHead(403);return res.end();}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  res.end(pathname==='/assets/app.js'?appSource.replace('  init();',hook+'\n  init();'):fs.readFileSync(file));
});

const user = {id:'00000000-0000-4000-8000-000000000021',email:'finance-style-qa@example.test',user_metadata:{}};
const session = ()=>({access_token:'fixture-access',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user});

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--use-gl=angle','--use-angle=swiftshader']});
  let checks=0;
  const pass=(condition,message)=>{assert.ok(condition,message);checks++;};

  try{
    for(const width of [360,390,768,1024,1440]){
      const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
      await context.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url());
        const reply=(body,code=200)=>route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(body)});
        if(u.pathname.startsWith('/auth/v1/')){
          if(u.pathname==='/auth/v1/token')return reply(session());
          if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204});
          return reply(user);
        }
        if(u.origin!==base)return route.abort();
        if(u.pathname==='/api/access/status')return reply({ok:true,access:{allowed:true,status:'ACTIVE',administrator:false,display_name:'Finance Style QA',services:{acms:{allowed:true},learning:{allowed:true}}}});
        if(u.pathname==='/api/payment/config')return reply({ok:true,access:{allowed:true,status:'ACTIVE',administrator:false,services:{acms:{allowed:true},learning:{allowed:true}}},config:{},policy:{}});
        if(u.pathname.startsWith('/api/'))return reply({ok:true,items:[],tracks:[]});
        return route.continue();
      });

      const page=await context.newPage();
      page.setDefaultTimeout(30000);
      await page.goto(base,{waitUntil:'load'});
      await page.locator('#loginEmail').fill(user.email);
      await page.locator('#loginPassword').fill('Fixture-password!');
      await page.locator('#loginButton').click();
      await page.locator('#launcherView').waitFor({state:'visible'});
      await page.evaluate(()=>window.__financeStyleQA.mockVault());
      await page.locator('#openAcmsWorkspaceButton').click();
      await page.locator('#appView').waitFor({state:'visible'});
      await page.waitForFunction(()=>Boolean(window.ACMSFinanceStyle));

      pass(await page.evaluate(()=>window.ACMSFinanceStyle.getStyle()==='classic'),`${width}: Classic is default`);

      await page.evaluate(()=>window.ACMSFinanceStyle.setStyle('learning',{persist:true,reason:'qa'}));
      await page.waitForFunction(()=>document.body.dataset.financeStyle==='learning');
      pass(await page.evaluate(()=>document.documentElement.dataset.financeStyle==='learning'),`${width}: root style state`);
      pass(await page.locator('#financeStyleLearning').isChecked(),`${width}: Learning choice synced`);
      pass(await page.evaluate(()=>localStorage.getItem(window.ACMSFinanceStyle.getState().storageKey)==='learning'),`${width}: per-user preference persisted`);

      const financeSurface=await page.evaluate(()=>{
        const values={
          html:getComputedStyle(document.documentElement).backgroundColor,
          body:getComputedStyle(document.body).backgroundColor,
          main:getComputedStyle(document.querySelector('#appView .main')).backgroundColor
        };
        const isLight=(bg)=>{
          const nums=(String(bg).match(/[\d.]+/g)||[]).map(Number);
          if(nums.length<3)return false;
          if(nums.length>=4&&nums[3]===0)return false;
          return nums.slice(0,3).every(value=>value>=225);
        };
        return {...values,light:Object.values(values).some(isLight)};
      });
      console.log(`FINANCE_STYLE_SURFACE_${width}: html=${financeSurface.html}; body=${financeSurface.body}; main=${financeSurface.main}`);
      await page.screenshot({path:path.join(out,`finance-style-surface-${width}.png`),fullPage:true});
      pass(financeSurface.light,`${width}: visible Finance presentation remains light/neutral instead of Senja/Feminina`);

      const residue=await page.evaluate(()=>({
        theme:document.body.dataset.animeThemeActive||'',
        bg:document.body.dataset.animeBackgroundActive||'',
        style:document.body.dataset.financeStyle||''
      }));
      pass(residue.style==='learning',`${width}: style owns Finance presentation`);
      pass(!residue.theme && !residue.bg,`${width}: Anime theme/background takeover suppressed`);

      if(width<900){
        pass(await page.locator('#financeStyleMobileNav').isVisible(),`${width}: mobile bottom nav visible`);
        pass(!(await page.locator('.tabs').isVisible()),`${width}: legacy mobile tab strip hidden in Learning style`);
        const navIds=await page.locator('#financeStyleMobileNav>button').evaluateAll(nodes=>nodes.map(n=>n.id));
        pass(navIds[2]==='financeStyleMobileCompanion',`${width}: Companion is center/third mobile action`);
        const sizes=await page.locator('#financeStyleMobileNav>button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
        pass(sizes.every(v=>v>=44),`${width}: mobile navigation touch targets >=44px`);

        await page.locator('#financeStyleMobileMore').click();
        pass(await page.locator('#financeStyleMoreSheet').isVisible(),`${width}: More sheet opens`);
        await page.locator('#financeStyleMoreSheet [data-finance-style-tab="balances"]').click();
        await page.locator('#tab-balances').waitFor({state:'visible'});
        pass(!(await page.locator('#financeStyleMoreSheet').isVisible()),`${width}: More sheet closes after navigation`);

        await page.locator('#financeStyleMobileCompanion').click();
        await page.waitForFunction(()=>window.ACMSFocusCompanion?.getState?.().currentView==='home' && window.ACMSFocusCompanion?.getState?.().deviceState==='awake');
        pass(await page.evaluate(()=>window.ACMSFocusCompanion.getState().currentView==='home'),`${width}: Companion opens Home`);
        await page.evaluate(()=>window.ACMSFocusCompanion.emergencyDismiss());
      } else {
        pass(await page.locator('#desktopSidebar').isVisible(),`${width}: desktop rail visible`);
        pass(await page.locator('#financeStyleDesktopCompanion').isVisible(),`${width}: desktop Companion visible`);
        pass(!(await page.locator('#financeStyleMobileNav').isVisible()),`${width}: mobile nav hidden on desktop`);
        const order=await page.locator('#financeStyleDesktopCompanion').evaluate(n=>getComputedStyle(n).order);
        pass(order==='3',`${width}: desktop Companion occupies third slot`);

        await page.locator('#financeStyleDesktopCompanion').click();
        await page.waitForFunction(()=>window.ACMSFocusCompanion?.getState?.().currentView==='home' && window.ACMSFocusCompanion?.getState?.().deviceState==='awake');
        pass(await page.evaluate(()=>window.ACMSFocusCompanion.getState().currentView==='home'),`${width}: desktop Companion opens Home`);
        await page.evaluate(()=>window.ACMSFocusCompanion.emergencyDismiss());
      }

      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
      pass(!overflow,`${width}: no page horizontal overflow`);
      await page.screenshot({path:path.join(out,`finance-style-learning-${width}.png`),fullPage:true});

      await page.evaluate(()=>window.ACMSFinanceStyle.setStyle('classic',{persist:false,reason:'qa-rollback'}));
      await page.waitForFunction(()=>document.body.dataset.financeStyle==='classic');
      pass(await page.evaluate(()=>window.ACMSFinanceStyle.getStyle()==='classic'),`${width}: Classic rollback works`);
      if(width<900) pass(!(await page.locator('#financeStyleMobileNav').isVisible()),`${width}: style nav disappears on Classic`);
      await context.close();
    }
    console.log(`FINANCE_STYLE_021_BROWSER: ${checks} checks PASS`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error=>{console.error(error);server.close();process.exit(1);});
