const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const root=path.resolve(__dirname,"..");

(async()=>{
  const {defaultThalamusCatalog,thalamusViewerResponse}=await import("../worker/thalamus.js");
  const html=fs.readFileSync(path.join(root,"public/index.html"),"utf8");
  const panel=html.match(/<section class="arbor-learning-panel thalamus-panel hidden"[\s\S]*?<\/section>\s*<section class="arbor-learning-panel hidden" data-learning-panel="sinaps"/);
  assert.ok(panel,"Thalamus panel exists");
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1280,height:800}});
  const page=await context.newPage();
  const fixture=`<!doctype html><html><body><main id="learningWorkspaceView"><section class="arbor-learning-panel thalamus-panel" ${panel[0].slice(panel[0].indexOf('data-learning-panel="thalamus"'),panel[0].lastIndexOf('<section class="arbor-learning-panel hidden" data-learning-panel="sinaps"'))}</main></body></html>`;
  await context.route("http://thalamus.test/",route=>route.fulfill({status:200,contentType:"text/html",body:fixture}));
  await context.route('http://thalamus.test/api/learning/thalamus/viewer?*',async route=>{const response=thalamusViewerResponse(new Request(route.request().url()));await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});});
  await context.route('http://thalamus.test/assets/thalamus-viewer.css?*',route=>route.fulfill({status:200,contentType:'text/css',body:fs.readFileSync(path.join(root,'public/assets/thalamus-viewer.css'),'utf8')}));
  await context.route(/https:\/\/www\.(escardio|asco|eano|ean)\.(org|eu)\//,route=>route.fulfill({status:200,contentType:"text/html",body:"<title>Official site fixture</title>"}));
  await context.route("http://thalamus.test/assets/thalamus/thalamus-mark.svg",route=>route.fulfill({status:200,contentType:"image/svg+xml",body:fs.readFileSync(path.join(root,"public/assets/thalamus/thalamus-mark.svg"))}));
  await page.goto("http://thalamus.test/");
  await page.addStyleTag({path:path.join(root,"public/assets/arbor-learning-dashboard.css")});
  await page.addStyleTag({path:path.join(root,"public/assets/thalamus.css")});
  const catalog=defaultThalamusCatalog();
  await page.evaluate(catalog=>{
    window.__user="10000000-0000-4000-8000-000000000001";
    window.__catalog=catalog;window.__favorites={};window.__canManage=false;window.__writes=[];
    window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:window.__user}),requestThalamus:async(path,options={})=>{
      if(path.endsWith("/catalog")){
        if(options.method==="POST"){
          if(!window.__canManage)throw Object.assign(new Error("Forbidden"),{status:403});
          window.__catalog={...options.body.catalog,revision:"next"};return {catalog:window.__catalog,ok:true};
        }
        return {catalog:{...window.__catalog,resources:window.__canManage?window.__catalog.resources:window.__catalog.resources.filter(x=>x.published)},can_manage:window.__canManage,ok:true};
      }
      if(options.method==="POST"){
        const ids=new Set(window.__favorites[window.__user]||[]);
        if(options.body.favorite)ids.add(options.body.id);else ids.delete(options.body.id);
        window.__favorites[window.__user]=[...ids];window.__writes.push({user:window.__user,id:options.body.id,favorite:options.body.favorite});
      }
      return {favorites:{ids:window.__favorites[window.__user]||[]},ok:true};
    }};
  },catalog);
  await page.addScriptTag({path:path.join(root,"public/assets/thalamus.js")});
  await page.evaluate(()=>window.ArborThalamus.onSectionChange("thalamus"));
  await page.getByRole("heading",{name:"All Resources"}).waitFor();
  assert.equal(await page.locator(".thalamus-brand img").evaluate(x=>x.complete&&x.naturalWidth>0),true);
  assert.equal(await page.locator(".thalamus-card").count(),catalog.resources.filter(x=>x.published).length);
  assert.equal(await page.getByRole("heading",{name:"Favorites",exact:true}).count(),0);
  assert.equal(await page.locator(".thalamus-card h4").allTextContents().then(x=>x.includes("ASCO Guidelines Assistant")),true);

  await page.locator('#thalamusSearch').fill('Linktree');
  assert.equal(await page.locator('.thalamus-card').count(),25);
  assert.equal(await page.locator('.thalamus-card h4').allTextContents().then(titles=>titles.every(title=>title.startsWith('Linktree - '))),true);
  await page.locator('#thalamusSearch').fill('Google Drive');
  assert.equal(await page.locator('.thalamus-card').count(),2);
  assert.equal(await page.locator('.thalamus-card h4').allTextContents().then(titles=>titles.every(title=>title.startsWith('Google Drive - '))),true);
  await page.getByRole('button',{name:'Detail',exact:true}).first().click();
  await page.getByText('Belum diverifikasi',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Kembali ke daftar'}).click();
  await page.getByRole('button',{name:'Hapus pencarian'}).click();

  await page.getByRole("button",{name:"Oncology",exact:true}).click();
  assert.equal(await page.locator(".thalamus-card").count(),catalog.resources.filter(x=>x.published&&x.specialties.includes("Oncology")).length);
  await page.getByRole("button",{name:"All",exact:true}).click();
  await page.locator("#thalamusSearch").fill("neurology");
  assert.equal(await page.locator(".thalamus-card h4").allTextContents().then(x=>x.includes("EAN")),true);
  await page.getByRole("button",{name:"Hapus pencarian"}).click();
  await page.locator("#thalamusGroup").selectOption("government");
  await page.locator("#thalamusJurisdiction").selectOption("Indonesia");
  assert.equal(await page.locator(".thalamus-card").count(),7);
  await page.locator("#thalamusGroup").selectOption("all");await page.locator("#thalamusJurisdiction").selectOption("all");
  await page.getByRole("button",{name:"Anatomy",exact:true}).click();
  await page.getByRole("button",{name:"Histology",exact:true}).click();
  const anatomyHistology=catalog.resources.filter(x=>x.published&&x.specialties.some(v=>["Anatomy","Histology"].includes(v)));
  assert.equal(await page.locator(".thalamus-card").count(),anatomyHistology.length);
  await page.getByRole("button",{name:"All",exact:true}).click();
  await page.getByRole("button",{name:"Tambahkan ke favorit: EANO"}).click();
  await page.waitForFunction(()=>window.__writes.length===1);
  assert.equal(await page.locator(".thalamus-section").first().locator(".thalamus-card h4").textContent(),"EANO");
  await page.locator(".thalamus-section").first().getByRole("button",{name:"Buka"}).click();
  await page.locator('#thalamusBrowser[open]').waitFor();
  assert.equal(context.pages().length,1,'Smart mode stays internal for a supported destination');
  assert.ok((await page.locator('#thalamusBrowserFrame').getAttribute('src')).includes(encodeURIComponent('https://www.eano.eu/')));
  assert.equal(await page.frameLocator('#thalamusBrowserFrame').frameLocator('iframe').locator('title').textContent(),'Official site fixture');
  for(const width of [360,390,1440]){
    await page.setViewportSize({width,height:800});
    const bounds=await page.locator('#thalamusBrowser').boundingBox();assert.deepEqual(bounds,{x:0,y:0,width,height:800},'internal viewer fills viewport');
    assert.equal(await page.locator('#thalamusBrowser button:visible').count(),1,'normal viewer has only Back');
    assert.equal(await page.locator('#thalamusBrowserTitle').isVisible(),false);
    assert.equal(await page.locator('#thalamusBrowserDomain').isVisible(),false);
    assert.equal(await page.locator('#thalamusBrowserMessage').isVisible(),false);
  }
  await page.locator('#thalamusBrowserBack').click();
  await page.locator('#thalamusBrowser[open]').waitFor({state:'hidden'});
  assert.equal(await page.locator("#thalamusSearch").inputValue(),"");
  await page.locator('.thalamus-section').first().getByRole('button',{name:'Detail',exact:true}).click();
  const popupPromise=context.waitForEvent("page");
  await page.locator('#thalamusDetailContent').getByRole('button',{name:'Buka di Browser Eksternal',exact:true}).click();
  const popup=await popupPromise;
  assert.equal(popup.url(),"https://www.eano.eu/");
  await popup.close();
  await page.keyboard.press('Escape');
  await page.locator('#thalamusSearch').fill('Bantu Maba');
  await page.getByRole('button',{name:'Buka',exact:true}).click();
  assert.equal(await page.locator('#thalamusBrowserFrame').isVisible(),false,'restricted destination is not framed');
  assert.equal(context.pages().length,1,'restricted destination does not launch externally without a click');
  await page.locator('#thalamusBrowserBack').click();
  assert.equal(await page.locator('#thalamusSearch').inputValue(),'Bantu Maba');
  await page.locator('#thalamusSearchClear').click();

  await page.evaluate(()=>{window.__user="20000000-0000-4000-8000-000000000002";window.dispatchEvent(new CustomEvent("acms:session-change",{detail:{authenticated:true,userId:window.__user}}));});
  await page.waitForFunction(()=>document.querySelector(".thalamus-section .thalamus-card")===null||document.querySelector(".thalamus-section .thalamus-card h4")?.textContent!=="EANO");
  assert.equal(await page.getByRole("heading",{name:"Favorites",exact:true}).count(),0);
  await page.evaluate(()=>{window.__user="10000000-0000-4000-8000-000000000001";window.__canManage=true;window.dispatchEvent(new CustomEvent("acms:session-change",{detail:{authenticated:true,userId:window.__user}}));});
  await page.getByRole("button",{name:"Kelola katalog"}).waitFor();
  await page.getByRole("button",{name:"Kelola katalog"}).click();
  assert.equal(await page.locator("#thalamusAdminSelect option").count(),118);
  await page.locator("#thalamusAdminSelect").selectOption("eano-guidelines");
  await page.locator("#thalamusAdminDescription").fill("Verified guideline collection for neuro-oncology.");
  await page.getByRole("button",{name:"Simpan katalog"}).click();
  await page.getByText("Katalog tersimpan.").waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__catalog.resources.find(x=>x.id==="eano-guidelines").candidate_ids),["th-024"]);
  assert.equal(await page.locator("#thalamusAdminDescription").inputValue(),"Verified guideline collection for neuro-oncology.");
  await page.getByRole("button",{name:"Tutup kurasi"}).click();

  await page.reload();
  await page.evaluate(()=>{
    window.__user="10000000-0000-4000-8000-000000000001";
    window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:window.__user}),requestThalamus:async()=>{throw new Error("offline");}};
  });
  await page.addStyleTag({path:path.join(root,"public/assets/arbor-learning-dashboard.css")});
  await page.addStyleTag({path:path.join(root,"public/assets/thalamus.css")});
  await page.addScriptTag({path:path.join(root,"public/assets/thalamus.js")});
  await page.evaluate(()=>window.ArborThalamus.onSectionChange("thalamus"));
  assert.equal(await page.locator(".thalamus-section").first().locator(".thalamus-card h4").textContent(),"EANO");
  await page.getByRole("button",{name:"Detail"}).first().click();
  assert.equal(await page.locator("#thalamusDetailContent dt").count(),6);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#thalamusList").isVisible(),true);
  await page.getByRole("button",{name:"Detail"}).first().click();
  await page.getByRole("button",{name:"Kembali ke daftar"}).click();

  for(const width of [320,360,390,768,1280]){
    await page.setViewportSize({width,height:800});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth);
    assert.equal(overflow,false,`no horizontal overflow at ${width}px`);
    if(width===390&&process.env.THALAMUS_MOBILE_SCREENSHOT_PATH){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:process.env.THALAMUS_MOBILE_SCREENSHOT_PATH,fullPage:false});}
  }
  await page.setViewportSize({width:360,height:800});
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth),false,"no overflow at 200% text scaling");
  assert.ok(await page.locator("#thalamusSearch").evaluate(x=>parseFloat(getComputedStyle(x).fontSize))>=28);
  await page.evaluate(()=>document.documentElement.style.fontSize="");
  await page.locator(".thalamus-settings summary").click();
  await page.locator("#thalamusOpeningPreference").selectOption("prefer_in_app");
  await page.evaluate(()=>{window.__customTab=null;window.ArborAndroid={openCustomTab:url=>{window.__customTab=url;}};});
  await page.locator('#thalamusSearch').fill('ESC Chat');
  await page.getByRole("button",{name:"Buka",exact:true}).first().click();
  assert.equal(await page.evaluate(()=>window.__customTab),"https://www.escardio.org/guidelines/clinical-practice-guidelines/esc-chat/");
  await page.locator("#thalamusSearch").fill("EANO");
  await page.reload();
  await page.evaluate(()=>window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:"10000000-0000-4000-8000-000000000001"}),requestThalamus:async()=>{throw new Error("offline");}});
  await page.addScriptTag({path:path.join(root,"public/assets/thalamus.js")});
  await page.evaluate(()=>window.ArborThalamus.onSectionChange());
  assert.equal(await page.locator("#thalamusSearch").inputValue(),"EANO");
  assert.equal(await page.locator(".thalamus-card").count(),1);
  if(process.env.THALAMUS_SCREENSHOT_PATH)await page.screenshot({path:process.env.THALAMUS_SCREENSHOT_PATH,fullPage:true});
  await browser.close();
  console.log("THALAMUS_043_browser PASS: internal default and explicit external fallback, catalog, search, category, favorite, account isolation, admin, offline cache, detail, 320/360/390/tablet/desktop, multi-tags, group/jurisdiction, 200% scaling, auth Custom Tab bridge, restored query");
})().catch(error=>{console.error(error);process.exitCode=1;});
