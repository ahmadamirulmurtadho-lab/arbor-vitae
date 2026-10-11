const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');

(async()=>{
  const {learningConsentDocument}=await import('../worker/learning-consent.js');
  const documentData=await learningConsentDocument();
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext({viewport:{width:390,height:800}}),page=await context.newPage();
    await context.route('http://consent.test/**',route=>route.fulfill({status:200,contentType:route.request().url().includes('.json')?'application/json':'text/html',body:route.request().url().includes('.json')?JSON.stringify(documentData):'<html><body><button id="entry">Encephalon</button><button data-learning-consent-read>Ketentuan</button><p data-learning-payment-terms></p></body></html>'}));
    const boot=async()=>{
      await page.evaluate(documentData=>{
        window.__actor='10000000-0000-4000-8000-000000000001';window.__posts=0;window.__fail=false;window.__stale=false;window.__result=null;window.__toasts=[];
        window.__document=documentData;
        window.__records=JSON.parse(sessionStorage.getItem('fixture.acceptance')||'{}');
        window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:window.__actor}),showToast:text=>window.__toasts.push(text),requestLearningConsent:async(_path,options={})=>{
          const actor=window.__actor;
          if(options.method==='POST'){
            window.__posts++;
            if(window.__fail){window.__fail=false;throw {code:'CONSENT_STORE_UNAVAILABLE'};}
            if(window.__stale){window.__stale=false;window.__document={...window.__document,content_hash:'f'.repeat(64)};throw {code:'CONSENT_VERSION_CHANGED'};}
            if(options.body.content_hash!==window.__document.content_hash)throw {code:'CONSENT_VERSION_CHANGED'};
            window.__records[actor]={version:window.__document.version,content_hash:window.__document.content_hash,accepted_at:'2026-10-11T07:00:00Z'};
            sessionStorage.setItem('fixture.acceptance',JSON.stringify(window.__records));
          }
          return {ok:true,document:window.__document,accepted:Boolean(window.__records[actor]),acceptance:window.__records[actor]||null};
        }};
      },documentData);
      await page.addStyleTag({path:path.join(root,'public/assets/learning-consent.css')});
      await page.addScriptTag({path:path.join(root,'public/assets/learning-consent.js')});
    };
    const open=async entry=>{await page.evaluate(entry=>{window.__result='pending';void window.ArborLearningConsent.ensure(entry).then(value=>{window.__result=value;});},entry);await page.locator('#learningConsentDialog[open]').waitFor();};
    const all=async()=>{for(const input of await page.locator('#learningConsentDialog input[type="checkbox"]').all())await input.check();};
    await page.goto('http://consent.test/');await boot();await open('encephalon');
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent('acms:session-change',{detail:{authenticated:true,userId:window.__actor}})));
    assert.equal(await page.locator('#learningConsentDialog').isVisible(),true,'same-user session refresh must not dismiss first-use consent');
    assert.equal(await page.locator('#learningConsentDialog input:checked').count(),0);
    assert.equal(await page.locator('#learningConsentAgree').isDisabled(),true);
    assert.equal(await page.locator('.learning-consent-text').textContent().then(value=>value.includes('Temuan AI bukan bukti')),true);
    assert.equal(await page.locator('.learning-consent-text h3').count(),6);
    for(const width of [320,360,390,1440]){
      await page.setViewportSize({width,height:800});
      const bounds=await page.locator('#learningConsentDialog').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width);
      assert.equal(await page.locator('#learningConsentDialog').evaluate(dialog=>dialog.scrollWidth>dialog.clientWidth),false);
    }
    await page.setViewportSize({width:320,height:800});
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    assert.equal(await page.locator('#learningConsentDialog').evaluate(dialog=>dialog.scrollWidth>dialog.clientWidth),false);
    await page.evaluate(()=>document.documentElement.style.fontSize='');
    const checks=await page.locator('#learningConsentDialog input[type="checkbox"]').all();for(const check of checks.slice(0,3))await check.check();
    assert.equal(await page.locator('#learningConsentAgree').isDisabled(),true);await checks[3].check();
    assert.equal(await page.locator('#learningConsentAgree').isEnabled(),true);assert.equal(await page.evaluate(()=>window.__posts),0);
    for(let i=0;i<9;i++){await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>Boolean(document.activeElement.closest('#learningConsentDialog'))),true);}
    await page.evaluate(()=>window.__fail=true);await page.locator('#learningConsentAgree').click();
    await page.getByText('Persetujuan belum tersimpan. Periksa koneksi Anda, lalu coba lagi.',{exact:true}).waitFor();
    assert.equal(await page.locator('#learningConsentDialog input:checked').count(),4);assert.equal(await page.evaluate(()=>window.__result),'pending');
    await page.locator('#learningConsentAgree').click();await page.waitForFunction(()=>window.__result===true);
    assert.equal(await page.evaluate(()=>window.ArborLearningConsent.ensure('thalamus')),true);assert.equal(await page.locator('#learningConsentDialog').isVisible(),false);assert.equal(await page.evaluate(()=>window.__posts),2);
    await page.reload();await boot();assert.equal(await page.evaluate(()=>window.ArborLearningConsent.ensure('thalamus')),true);
    assert.equal(await page.locator('#learningConsentDialog').count(),0,'restart does not repeat accepted consent');
    await page.locator('[data-learning-consent-read]').click();await page.locator('#learningConsentDialog[open]').waitFor();
    assert.equal(await page.locator('#learningConsentDialog input[type="checkbox"]').count(),0);assert.equal(await page.locator('#learningConsentAgree').count(),0);assert.equal(await page.evaluate(()=>window.__posts),0);
    await page.locator('#learningConsentDecline').click();
    await page.evaluate(()=>{window.__actor='20000000-0000-4000-8000-000000000002';window.dispatchEvent(new CustomEvent('acms:session-change'));});
    await open('thalamus');await page.locator('#learningConsentDecline').click();await page.waitForFunction(()=>window.__result===false);
    assert.equal(await page.evaluate(()=>window.__posts),0);await page.waitForTimeout(50);assert.equal(await page.locator('#learningConsentDialog').isVisible(),false);
    await open('encephalon');await page.keyboard.press('Escape');await page.waitForFunction(()=>window.__result===false);
    await open('thalamus');await all();await page.evaluate(()=>window.__stale=true);await page.locator('#learningConsentAgree').click();
    await page.getByText('Ketentuan telah diperbarui. Silakan baca versi terbaru dan berikan persetujuan kembali.',{exact:true}).waitFor();assert.equal(await page.locator('#learningConsentDialog input:checked').count(),0);assert.equal(await page.locator('#learningConsentAgree').isDisabled(),true);
    await page.keyboard.press('Escape');await page.waitForFunction(()=>window.__result===false);
    await open('encephalon');await page.evaluate(()=>{window.__actor='30000000-0000-4000-8000-000000000003';window.dispatchEvent(new CustomEvent('acms:session-change'));});
    await page.waitForFunction(()=>window.__result===false);assert.equal(await page.locator('#learningConsentDialog').isVisible(),false);
    await page.evaluate(()=>{window.__actor='10000000-0000-4000-8000-000000000001';window.dispatchEvent(new CustomEvent('acms:session-change'));Object.defineProperty(navigator,'onLine',{configurable:true,value:false});});
    assert.equal(await page.evaluate(()=>window.ArborLearningConsent.ensure('encephalon')),true,'own previously accepted offline UI remains available');
    let reportRequests=0;
    await context.route('http://consent.test/copyright-report.html',route=>route.fulfill({status:200,contentType:'text/html',body:fs.readFileSync(path.join(root,'public/copyright-report.html'),'utf8')}));
    await context.route('http://consent.test/assets/copyright-report.css?*',route=>route.fulfill({status:200,contentType:'text/css',body:fs.readFileSync(path.join(root,'public/assets/copyright-report.css'),'utf8')}));
    await context.route('http://consent.test/assets/copyright-report.js?*',route=>route.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(path.join(root,'public/assets/copyright-report.js'),'utf8')}));
    await context.route('http://consent.test/api/learning/copyright-report',route=>{reportRequests++;assert.equal(route.request().headers().authorization,undefined);return route.fulfill({status:reportRequests===1?503:201,contentType:'application/json',body:JSON.stringify(reportRequests===1?{ok:false,error:{message:'Laporan belum tersimpan. Silakan coba lagi.'}}:{ok:true,reference:'synthetic-receipt'})});});
    const reportPage=await context.newPage();await reportPage.goto('http://consent.test/copyright-report.html');
    for(const field of ['name','contact','authority','document','request'])await reportPage.locator(`[name="${field}"]`).fill('Synthetic rights report');await reportPage.locator('[name="truthful"]').check();
    await reportPage.getByRole('button',{name:'Kirim laporan'}).click();await reportPage.getByText('Laporan belum tersimpan. Silakan coba lagi.',{exact:true}).waitFor();
    await reportPage.getByRole('button',{name:'Kirim laporan'}).click();await reportPage.getByText(/Laporan tersimpan. Referensi: synthetic-receipt/).waitFor();assert.equal(reportRequests,2);
    assert.equal(await reportPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    console.log('LEARNING_CONSENT_044_browser PASS: shared first-use, explicit checks, persistence/restart, account isolation, decline/Escape, stale-version reset, failed save/retry, read-only terms, keyboard trap, 320/360/390/1440 and 200% scaling, own offline cache');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
