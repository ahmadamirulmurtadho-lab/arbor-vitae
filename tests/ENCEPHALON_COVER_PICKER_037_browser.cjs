const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const fixtureWebp=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/library-cover-images.json'),'utf8')).webp.replace(/\s/g,'');
const fixturePng='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const server=http.createServer((req,res)=>{
  if(req.url==='/'){
    res.setHeader('Content-Type','text/html');res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/arbor-library-cover-picker.css"><dialog open><form id="edit"><label>Sumber <input name="source"></label><label>Sampul <input name="cover" type="file" accept="image/*"></label><label><input type="checkbox" name="remove_cover">Hapus cover</label><button type="submit">Simpan</button></form></dialog><script>window.requests=[];window.releases=0;window.renders=[];window.fastThumbnail=false;window.ACMS_APP_BRIDGE={requestLearningLibraryCoverPreview:async value=>{requests.push({bookId:value.bookId,source:value.source});return {id:'fixture',info:()=>{},range:()=>{},thumbnail:async()=>window.fastThumbnail?new Blob([Uint8Array.from(atob('${fixturePng}'),c=>c.charCodeAt(0))],{type:'image/png'}):null,release:async()=>{releases++;}};}};window.ArborLibraryAutoCover={previewPage:async(_id,_info,_range,{pageNumber,signal})=>{renders.push(pageNumber);if(window.hold)return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));if(pageNumber>2)throw {code:'COVER_PAGE_INVALID'};return {blob:new Blob([Uint8Array.from(atob('${fixtureWebp}'),c=>c.charCodeAt(0))],{type:'image/webp'}),pageCount:2};}};</script><script src="/assets/arbor-library-cover-picker.js"></script><script>window.picker=ArborLibraryCoverPicker.attach(document.querySelector('form'),()=>({bookId:'owner-book',source:document.querySelector('[name=source]').value}));</script>`);return;
  }
  const file=path.join(root,'public',req.url);if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',file.endsWith('.css')?'text/css':'text/javascript');res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true});let passed=0;
  const check=(a,b)=>{assert.deepEqual(a,b);passed++;};
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});await page.goto('http://127.0.0.1:'+server.address().port);
    await page.waitForFunction(()=>window.picker);
    const selected=page.locator('.library-cover-picker input[type=checkbox]'),number=page.locator('.library-cover-picker input[type=number]'),preview=page.getByRole('button',{name:'Tampilkan preview'}),status=page.locator('.library-cover-picker [role=status]');
    check(await page.evaluate(()=>picker.getCover()),null);await selected.check();check(await number.inputValue(),'1');check(await page.locator('[name=cover]').isDisabled(),true);check(await page.locator('[name=remove_cover]').isDisabled(),true);
    check(await page.evaluate(()=>{try{picker.getCover();return 'unexpected';}catch(e){return e.message;}}),'COVER_PREVIEW_REQUIRED');
    await number.fill('2');await preview.click();await status.filter({hasText:'Halaman 2 dari 2'}).waitFor();
    check(await page.evaluate(()=>({page:renders.at(-1),type:picker.getCover().type,releases,requests:requests.length})),{page:2,type:'image/webp',releases:1,requests:1});
    await page.locator('.library-cover-picker img').evaluate(image=>image.decode());
    check(await page.locator('.library-cover-picker img').isVisible(),true);
    await page.evaluate(()=>{const title=document.createElement('input');title.name='title';document.querySelector('form').append(title);title.value='Updated metadata';title.dispatchEvent(new Event('input',{bubbles:true}));});check(await page.evaluate(()=>picker.getCover().type),'image/webp');
    const bounds=await page.locator('.library-cover-picker').boundingBox();check(bounds.width<=390,true);
    await number.fill('1');check(await page.evaluate(()=>{try{picker.getCover();return 'unexpected';}catch(e){return e.message;}}),'COVER_PREVIEW_REQUIRED');
    await number.fill('3');await preview.click();await status.filter({hasText:'Nomor halaman tidak tersedia'}).waitFor();
    check(await page.locator('.library-cover-picker img').isVisible(),false);
    await number.fill('1');await preview.click();await status.filter({hasText:'Halaman 1 dari 2'}).waitFor();
    await page.locator('[name=source]').fill('replacement-drive');check(await page.locator('.library-cover-picker img').isVisible(),false);
    await selected.uncheck();check(await page.evaluate(()=>picker.getCover()),null);check(await page.locator('[name=cover]').isDisabled(),false);check(await page.locator('[name=remove_cover]').isDisabled(),false);
    await selected.check();await page.evaluate(()=>window.hold=true);await preview.click();await page.waitForFunction(()=>renders.length===4);await page.evaluate(()=>dispatchEvent(new CustomEvent('arbor-library-cover-picker-session',{detail:{userId:'new-session'}})));
    check(await selected.isChecked(),false);check(await page.locator('.library-cover-picker img').isVisible(),false);await page.waitForFunction(()=>releases===4);
    await page.setViewportSize({width:1440,height:900});await selected.check();await page.evaluate(()=>window.hold=false);await preview.click();await status.filter({hasText:'Halaman 1 dari 2'}).waitFor();
    check(await page.evaluate(()=>picker.getCover().type),'image/webp');const beforeFast=await page.evaluate(()=>renders.length);await page.evaluate(()=>window.fastThumbnail=true);await preview.click();await status.filter({hasText:'Halaman 1 siap'}).waitFor();check(await page.evaluate(()=>({renders:renders.length,type:picker.getCover().type})),{renders:beforeFast,type:'image/webp'});await page.evaluate(()=>document.querySelector('form').reset());check(await selected.isChecked(),false);check(await page.evaluate(()=>picker.getCover()),null);
    console.log(JSON.stringify({passed,failed:0,scope:'Picker DOM + mocked renderer/source bridge. Actual selected-page PDF.js rendering separately tested in automatic-cover browser suite.'}));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
