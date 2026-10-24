const {chromium}=require(process.env.AV_PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true}),context=await browser.newContext(),page=await context.newPage();
 page.setDefaultTimeout(35000);
 try{
  await page.goto(process.env.AV_TEST_ORIGIN||'http://127.0.0.1:8794/');
  await page.locator('#startExploreButton').click();await page.waitForURL('**/explore');await page.locator('#launcherView:not(.hidden)').waitFor();
  await page.locator('#openAcmsWorkspaceButton').click();await page.locator('#appView:not(.hidden)').waitFor();
  await page.waitForFunction(()=>window.ArborLibraryOffline&&window.ArborDocumentReader);
  const book=await page.evaluate(async()=>{
   const r=await fetch('/api/learning/library/books'),data=await r.json(),book=data.books.find(b=>b.title==='Buku Contoh Arbor Vitae');
   const info=await ACMS_APP_BRIDGE.requestLearningLibraryContentInfo(book.id);
   const saved=await ArborLibraryOffline.start(book.id,{totalBytes:info.totalBytes});if(!saved.completed)throw Error('Not completed');
   await ArborDocumentReader.prepareOfflineRuntime();return book;
  });
  await context.setOffline(true);
  await page.evaluate(async book=>{await ArborDocumentReader.openLibraryBook(book.id,book);},book);
  await page.waitForFunction(()=>ArborDocumentReader.getState().pdfLoaded);
  const state=await page.evaluate(()=>ArborDocumentReader.getState());assert.ok(state.pageCount>0);
  await context.setOffline(false);
  const id=await page.evaluate(()=>ArborExplore.session.id);await page.evaluate(()=>ArborExplore.finish());await page.waitForURL('**/explore-ended?*');
  await page.waitForFunction(async id=>{try{await(await navigator.storage.getDirectory()).getDirectoryHandle('av-explore-'+id);return false;}catch(e){return e.name==='NotFoundError';}},id);
  const height=await page.evaluate(()=>({body:document.body.getBoundingClientRect().height,viewport:innerHeight}));assert.ok(height.body>=height.viewport);
  if(process.env.AV_TEST_OUTPUT)await page.screenshot({path:process.env.AV_TEST_OUTPUT+'/production-explore-end.png'});console.log(JSON.stringify({status:'PASS',nativeOfflineDownload:true,pdfReadWithoutNetwork:true,pages:state.pageCount,sessionFilesDeleted:true,endPageFullHeight:true}));
 }finally{await context.setOffline(false);await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
