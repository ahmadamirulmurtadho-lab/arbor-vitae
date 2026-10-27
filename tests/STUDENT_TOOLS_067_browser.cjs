const {chromium}=require(process.env.AV_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disk-cache-size=10485760','--media-cache-size=1048576']});
  const page=await browser.newPage();
  try{
    const catalog=JSON.parse(await fs.readFile('public/assets/student-tools/catalog.json','utf8'));
    const html='<!doctype html><html><head><style>body{margin:0;font:16px Arial;--bg:#f5f4ec;--panel:#fff;--text:#234b3b;--line:#a39a90;--muted:#665e55}.portal-055{position:relative;width:100vw;height:100vh}.portal-tools-view{position:absolute;inset:0}</style></head><body><main class="portal-055"><section class="portal-tools-view" id="fixtureTools"></section></main></body></html>';
    await page.route('https://arbor.test/**',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname==='/__fixture__'){await route.fulfill({contentType:'text/html',body:html});return;}
      if(url.pathname.startsWith('/assets/student-tools/')&&!url.pathname.includes('..')){
        try{await route.fulfill({path:path.resolve('public'+url.pathname)});return;}catch{}
      }
      await route.abort();
    });
    await page.goto('https://arbor.test/__fixture__');
    await page.addStyleTag({content:await fs.readFile('public/assets/student-tools/student-tools.css','utf8')});
    await page.evaluate(items=>{
      window.fixtureCatalog={items,revision:'r1',can_manage:true,can_configure_api:true,available_defaults:[]};
      window.fixtureCredentials={ok:true,vault_ready:true,providers:{deepl:{configured:false,revision:'initial',source:'not_configured',plan:'free'},languagetool:{configured:false,revision:'initial',source:'not_configured'}}};
      window.ACMS_APP_BRIDGE={
        getCurrentUser:()=>({id:'11111111-1111-4111-8111-111111111111'}),
        isSystemMaintainerUnlocked:()=>true,
        requestStudentTools:async(path,options={})=>{
          const b=options.body;
          if(path.endsWith('/favorites'))return Response.json({ok:true,revision:'initial',ids:[]});
          if(path.endsWith('/catalog')){
            if(b){
              if(b.expected_revision!==fixtureCatalog.revision)return Response.json({ok:false,error:{message:'Stale catalog'}},{status:409});
              if(b.action==='add')fixtureCatalog.items.push({...b.service,id:'custom-'+crypto.randomUUID(),integration:'website',integrationLabel:'Browser internal',enabled:true,sortOrder:100,logo:''});
              if(b.action==='delete')fixtureCatalog.items=fixtureCatalog.items.filter(i=>i.id!==b.id);
              fixtureCatalog.revision=crypto.randomUUID();
            }
            return Response.json({ok:true,...fixtureCatalog});
          }
          if(path.endsWith('/admin/credentials')){
            if(b){
              if(b.action==='save'){if(b.api_key!=='fixture-only-secret')return Response.json({ok:false,error:{message:'Fixture key required'}},{status:400});fixtureCredentials.providers[b.provider]={configured:true,revision:crypto.randomUUID(),source:'vault',plan:b.plan||'free'};}
              if(b.action==='disable')fixtureCredentials.providers[b.provider]={configured:false,revision:crypto.randomUUID(),source:'disabled'};
            }
            return Response.json({...fixtureCredentials,tested:true});
          }
          if(path.endsWith('/status'))return Response.json({ok:true,providers:fixtureCredentials.providers});
          return Response.json({ok:false,error:{message:'Unexpected fixture request'}},{status:404});
        }
      };
    },catalog);
    await page.addScriptTag({content:await fs.readFile('public/assets/student-tools/admin.js','utf8')});
    await page.addScriptTag({content:await fs.readFile('public/assets/student-tools/integration.js','utf8')});
    await page.evaluate(()=>ArborStudentTools.mount(document.getElementById('fixtureTools')));
    for(const width of [320,390,768,1280,1920]){
      await page.setViewportSize({width,height:1000});
      const geometry=await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect(),h=rect('.student-tools-heading h1'),search=rect('.student-tools-filters input'),grid=rect('.student-tools-grid'),cards=[...document.querySelectorAll('.student-tool-card')].slice(0,3).map(n=>n.getBoundingClientRect().width);
        return {left:[h.x,search.x,grid.x],cards,cols:getComputedStyle(document.querySelector('.student-tools-grid')).gridTemplateColumns.split(' ').length,overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.equal(geometry.overflow,false);assert.equal(geometry.cols,width<768?2:3);
      assert.ok(Math.max(...geometry.left)-Math.min(...geometry.left)<1.5);
      if(width>=768)assert.ok(Math.max(...geometry.cards)-Math.min(...geometry.cards)<1.5);
    }
    console.log('PASS fixture desktop/mobile alignment and equal columns');
    await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).click();await page.getByRole('button',{name:'Tambah layanan',exact:true}).click();
    const add=page.getByRole('dialog',{name:'Tambah layanan',exact:true});
    await add.getByLabel('Nama layanan',{exact:true}).fill('Example Service');await add.getByLabel('Alamat situs HTTPS',{exact:true}).fill('https://example.org/');await add.getByLabel('Kategori',{exact:true}).fill('Reference');
    await add.getByRole('button',{name:'Tambahkan',exact:true}).click();await page.getByRole('button',{name:'Example Service',exact:true}).waitFor();assert.equal(await page.locator('.student-tool-card').count(),catalog.length+1);
    await page.waitForFunction(()=>document.activeElement?.classList.contains('student-admin-trigger'));
    await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).click();await page.getByRole('button',{name:'Konfigurasi API',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'Konfigurasi API Student Tools',exact:true});
    await settings.getByText('Key tidak ditampilkan kembali setelah disimpan.',{exact:true}).waitFor();
    await settings.getByLabel('API key',{exact:true}).fill('fixture-only-secret');await settings.getByRole('button',{name:'Simpan',exact:true}).click();
    await settings.getByText('API aktif dan tersimpan di server.',{exact:true}).waitFor();assert.equal(await settings.getByLabel('API key',{exact:true}).inputValue(),'');
    await settings.getByRole('button',{name:'Tutup',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).evaluate(n=>document.activeElement===n),true);
    console.log('PASS fixture admin add, key save status/clearing, and focus restoration');
    await page.setViewportSize({width:320,height:640});
    await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).focus();await page.keyboard.press('Enter');await page.keyboard.press('Escape');
    assert.equal(await page.locator('.student-admin-menu').isVisible(),false);
    await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).click();await page.getByRole('button',{name:'Konfigurasi API',exact:true}).click();
    await settings.getByText('Key tidak ditampilkan kembali setelah disimpan.',{exact:true}).waitFor();
    assert.equal(await settings.evaluate(n=>n.getBoundingClientRect().right<=innerWidth&&n.scrollWidth<=n.clientWidth+1),true);
    await page.keyboard.press('Escape');assert.equal(await settings.count(),0);
    await page.evaluate(()=>{
      window.fixtureUnlockStarted=false;
      ACMS_APP_BRIDGE.isSystemMaintainerUnlocked=()=>false;
      ACMS_APP_BRIDGE.unlockSystemMaintainer=()=>new Promise(resolve=>{window.fixtureUnlockStarted=true;window.fixtureFinishUnlock=resolve;});
    });
    const revision=await page.evaluate(()=>fixtureCredentials.providers.deepl.revision);
    await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).click();await page.getByRole('button',{name:'Konfigurasi API',exact:true}).click();
    await settings.getByText('Key tidak ditampilkan kembali setelah disimpan.',{exact:true}).waitFor();
    await settings.getByLabel('API key',{exact:true}).fill('fixture-only-secret');await settings.getByLabel('Sandi administrator utama',{exact:true}).fill('fixture-only-password');
    await settings.getByRole('button',{name:'Simpan',exact:true}).click();await page.waitForFunction(()=>window.fixtureUnlockStarted);
    await settings.getByRole('button',{name:'Tutup',exact:true}).click();
    await page.evaluate(async()=>{fixtureFinishUnlock();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
    assert.equal(await page.evaluate(()=>fixtureCredentials.providers.deepl.revision),revision);
    console.log('PASS fixture keyboard Escape, mobile settings fit, and closing during unlock cancels save');
    await page.evaluate(async()=>{fixtureCatalog.can_manage=false;fixtureCatalog.can_configure_api=false;await ArborStudentTools.mount(document.getElementById('fixtureTools'));});
    assert.equal(await page.getByRole('button',{name:'Kelola Student Tools',exact:true}).count(),0);
    console.log('PASS fixture non-admin menu hidden; real authorization is covered separately in worker tests');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

