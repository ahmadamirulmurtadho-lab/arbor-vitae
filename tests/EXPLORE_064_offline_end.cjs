const {chromium}=require(process.env.AV_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true}),page=await browser.newPage();
 try{
  await page.goto('http://127.0.0.1:8794/');
  await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),file=await root.getFileHandle('customer-sentinel',{create:true}),w=await file.createWritable();await w.write('customer');await w.close();});
  await page.locator('#startExploreButton').click();await page.waitForURL('**/explore');
  await page.locator('#launcherView:not(.hidden)').waitFor();
  const id=await page.evaluate(async()=>{
   const dir=await navigator.storage.getDirectory(),file=await dir.getFileHandle('demo-offline.pdf',{create:true}),w=await file.createWritable();await w.write('%PDF-demo');await w.close();
   const s=getComputedStyle(document.body);window.__bg=s.backgroundColor;
   return ArborExplore.session.id;
  });
  await page.evaluate(()=>ArborExplore.finish());await page.waitForURL('**/explore-ended?*');
  await page.waitForFunction(async id=>{try{await(await navigator.storage.getDirectory()).getDirectoryHandle('av-explore-'+id);return false;}catch(e){return e.name==='NotFoundError';}},id);
  const result=await page.evaluate(async()=>({customer:await(await(await navigator.storage.getDirectory()).getFileHandle('customer-sentinel')).getFile().then(f=>f.text()),bodyHeight:document.body.getBoundingClientRect().height,viewport:innerHeight,background:getComputedStyle(document.querySelector('.explore-ended')).backgroundColor,links:[...document.querySelectorAll('a')].map(a=>a.getAttribute('href'))}));
  console.log(JSON.stringify(result));assert.equal(result.customer,'customer');assert.equal(result.background,'rgba(0, 0, 0, 0)');assert.ok(result.bodyHeight>=result.viewport);assert.deepEqual(result.links,['/?register=1']);
  console.log(JSON.stringify({status:'PASS',offlinePartitionDeleted:true,customerPreserved:true,endPage:result}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
