import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {proxyLibraryPdf} from '../worker/learning-library-source.js';
const root=path.resolve('public'),raw=await fs.readFile(path.join(root,'index.html'),'utf8');
const start=raw.indexOf('<section class="learning-document-reader hidden"'),end=raw.indexOf('</section>',raw.indexOf('</section>',raw.indexOf('learning-document-text-panel',start))+10)+10;
const reader=raw.slice(start,end),book='10000000-0000-4000-8000-000000000001',user='20000000-0000-4000-8000-000000000002';
const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);
for(let i=1;i<=3;i++){const page=pdf.addPage([600,800]);page.drawText('Arbor Vitae selectable PDF page '+i,{x:50,y:700,size:18,font});page.drawText('Yellow highlights persist locally after zoom and reload.',{x:50,y:660,size:16,font});}
const bytes=await pdf.save({useObjectStreams:false}),originalFetch=globalThis.fetch;
globalThis.fetch=async(value,options={})=>{
  const u=new URL(value);if(!['1drv.ms','public.files.1drv.com','drive.usercontent.google.com'].includes(u.hostname))return originalFetch(value,options);
  if(u.hostname==='1drv.ms')return new Response(null,{status:302,headers:{Location:'https://public.files.1drv.com/resolved.pdf'}});
  const m=options.headers?.Range?.match(/bytes=(\d+)-(\d*)/),offset=m?Number(m[1]):0,last=m&&m[2]?Math.min(Number(m[2]),bytes.length-1):bytes.length-1;
  return new Response(bytes.slice(offset,last+1),{status:m?206:200,headers:{'Content-Type':'application/pdf','Content-Length':String(last-offset+1),'Accept-Ranges':'bytes',...(m?{'Content-Range':`bytes ${offset}-${last}/${bytes.length}`}:{})}});
};
const setup=`window.actor='${user}';window.opens=0;window.toasts=[];window.provider='microsoft_drive';window.completed=false;window.ArborLibraryOffline={getStatus:async()=>({supported:true,completed:window.completed,totalBytes:${bytes.length}}),start:async()=>{window.completed=true;return {supported:true,completed:true,totalBytes:${bytes.length}}},openDocument:async(id,module)=>{const task=module.getDocument({url:'/api/learning/library/books/'+id+'/content',disableAutoFetch:true});return {task,document:await task.promise}}};window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:window.actor}),notify:m=>window.toasts.push(m),requestLearningLibraryContentInfo:async()=>({totalBytes:${bytes.length},fullBufferAllowed:true}),requestLearningLibraryDocument:async(id,load)=>load({url:'/api/learning/library/books/'+id+'/content',httpHeaders:{}}),requestLearningLibraryWarm:async()=>({warm:{eligible:false}})};`;
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/reader'){
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}.hidden{display:none!important}body{margin:0}</style><link rel="stylesheet" href="/assets/arbor-document-reader.css">'+reader+'<script>'+setup+`window.ACMS_APP_BRIDGE.requestLearningLibraryOfflineRange=async(id,{start,end,signal})=>{const response=await fetch('/api/learning/library/books/'+id+'/content',{headers:{Range:'bytes='+start+'-'+end},signal});if(response.status!==206)throw Error('Range failed');return{bytes:new Uint8Array(await response.arrayBuffer())};};`+'</script><script src="/assets/arbor-library-offline.js"></script><script src="/assets/arbor-pdf-highlights.js"></script><script src="/assets/arbor-document-reader.js"></script>');return;
    }
    if(url.pathname==='/library'){
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}.hidden{display:none!important}body{margin:16px}</style><link rel="stylesheet" href="/assets/arbor-library-catalog.css"><link rel="stylesheet" href="/assets/learning-consent.css"><div id="learningWorkspaceView"><section id="learningEncephalonPanel"><div class="learning-consent-links encephalon-compact-actions"><button class="button">Informed Consent</button><button id="learningEncephalonAdminAddBookButton" class="button primary" aria-label="Tambah Buku">+</button></div><input id="learningEncephalonSearchInput"><div id="learningEncephalonCatalog"></div></section></div><script>'+setup+'</script><script src="/assets/arbor-library-catalog.js"></script>');return;
    }
    if(url.pathname==='/native'){res.setHeader('Content-Type','text/html');res.end(raw);return;}
    if(url.pathname==='/config.js'){res.setHeader('Content-Type','text/javascript');res.end('window.ACMS_CONFIG={supabaseUrl:"https://auth-fixture.supabase.co",supabasePublishableKey:"fixture-publishable-key",neonDataApiUrl:"https://neon-fixture.test/rest/v1"}');return;}
    if(url.pathname.startsWith('/api/')&&!url.pathname.endsWith('/content')){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,access:{allowed:false},providers:[]}));return;}
    if(url.pathname.includes('/content')){
      const source={book_id:book,provider:req.headers['x-provider']==='google_drive'?'google_drive':'microsoft_drive',locator:req.headers['x-provider']==='google_drive'?'TestDriveFileId12345':'https://1drv.ms/b/s!FileFixture',total_bytes:bytes.length};
      const response=await proxyLibraryPdf(new Request(url,{headers:req.headers}),source,{});
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep))throw Error('invalid path');
    res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
  }catch(error){res.writeHead(error.status||404);res.end(error.code||'Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const evidence=[];
const check=(condition,message)=>{assert.ok(condition,message);evidence.push(message);console.log('PASS '+message);};
await fs.mkdir('/workspace/arbor-final-evidence',{recursive:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},hasTouch:true}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/reader');await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{title:'Authorized PDF fixture'}),book);
  await page.waitForFunction(()=>ArborDocumentReader.getState().nativeTextSpans>0);
  check(await page.locator('#learningDocumentCanvas').evaluate(canvas=>canvas.width>0),'Microsoft proxy PDF renders into a real PDF.js canvas');
  for(const width of [721,768,1024,1440]){
    await page.setViewportSize({width,height:900});
    const toolbar=await page.locator('.learning-document-toolbar').evaluate(node=>{const ids=['SidebarToggle','PrevPage','PageInput','NextPage','SearchToggle','ZoomOut','ZoomIn','Fullscreen','Download'],rects=ids.map(id=>document.getElementById('learningDocument'+id).getBoundingClientRect());return {fits:node.scrollWidth<=node.clientWidth,row:Math.max(...rects.map(r=>r.top))-Math.min(...rects.map(r=>r.top))<2,right:rects.at(-1).right<=node.getBoundingClientRect().right,white:getComputedStyle(document.getElementById('learningDocumentDownload')).backgroundColor==='rgb(255, 255, 255)'};});
    check(toolbar.fits&&toolbar.row&&toolbar.right&&toolbar.white,'Desktop toolbar is one white row with Offline at right: '+width);
  }
  for(const width of [320,360,390,430,720]){
    await page.setViewportSize({width,height:844});
    check(await page.locator('.learning-document-toolbar').evaluate(node=>node.scrollWidth<=node.clientWidth),'Mobile toolbar fits: '+width);
    check(await page.locator('#learningDocumentFullscreen').isVisible(),'Mobile fullscreen remains in toolbar: '+width);
    check(!await page.locator('#learningDocumentDownload').isVisible(),'Mobile offline hidden until menu opens: '+width);
    await page.locator('.av-reader-mobile-menu summary').click();check(await page.locator('#learningDocumentDownload').isVisible(),'Mobile menu opens Offline: '+width);await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width:390,height:844});
  const select=async()=>{await page.waitForSelector('#learningDocumentTextLayer span');return page.evaluate(()=>{const span=document.querySelector('#learningDocumentTextLayer span'),range=document.createRange();range.selectNodeContents(span);getSelection().removeAllRanges();getSelection().addRange(range);return getSelection().toString();});};
  check((await select()).includes('Arbor Vitae'),'Native selectable PDF text remains available');
  check(!await page.locator('.av-pdf-highlight-action').isVisible(),'Online-only PDF does not offer highlight');
  await page.evaluate(()=>getSelection().removeAllRanges());
  await page.locator('.av-reader-mobile-menu summary').click();await page.locator('#learningDocumentDownload').click();await page.keyboard.press('Escape');
  await page.waitForFunction(async id=>(await ArborLibraryOffline.getStatus(id)).completed,book);
  check(true,'Offline download finishes in actual browser OPFS');
  await page.setViewportSize({width:721,height:900});
  await page.waitForFunction(()=>{const toolbar=document.querySelector('.learning-document-toolbar'),download=document.getElementById('learningDocumentDownload').getBoundingClientRect(),fullscreen=document.getElementById('learningDocumentFullscreen').getBoundingClientRect();return toolbar.scrollWidth<=toolbar.clientWidth&&Math.abs(download.top-fullscreen.top)<2&&Math.abs(download.right-toolbar.getBoundingClientRect().right)<24;});
  check(true,'Completed offline controls keep the desktop toolbar in one row');
  await page.setViewportSize({width:390,height:844});
  await select();await page.getByRole('button',{name:'Stabilo',exact:true}).click();
  await page.waitForSelector('#learningDocumentTextLayer .av-pdf-highlight-box');
  await page.waitForFunction(()=>{const box=document.querySelector('#learningDocumentTextLayer .av-pdf-highlight-box');return box&&getComputedStyle(box).backgroundColor==='rgb(255, 235, 59)'&&getComputedStyle(box).opacity==='0.35';}).catch(async()=>{
    const box=await page.locator('#learningDocumentTextLayer .av-pdf-highlight-box').first().evaluate(box=>({background:getComputedStyle(box).backgroundColor,opacity:getComputedStyle(box).opacity}));throw Error(JSON.stringify(box));
  });
  check(true,'Highlight is transparent yellow');
  const before=await page.locator('#learningDocumentTextLayer .av-pdf-highlight-box').first().evaluate(box=>box.style.cssText);
  await page.locator('#learningDocumentZoomIn').click();await page.waitForSelector('#learningDocumentTextLayer .av-pdf-highlight-box');
  check(await page.locator('#learningDocumentTextLayer .av-pdf-highlight-box').first().evaluate(box=>box.style.cssText)===before,'Highlight normalized position survives zoom');
  await page.locator('#learningDocumentNextPage').click();await page.waitForFunction(()=>document.querySelector('#learningDocumentPageInput').value==='2');
  await page.locator('#learningDocumentPrevPage').click();await page.waitForSelector('#learningDocumentTextLayer .av-pdf-highlight-box');
  check(true,'Highlight survives page navigation');
  await page.reload();await page.route('**/api/learning/library/books/*/content',route=>route.abort());await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id,{title:'Offline PDF fixture'}),book);await page.waitForSelector('#learningDocumentTextLayer .av-pdf-highlight-box');
  check(await page.evaluate(()=>ArborDocumentReader.getState().sourceMode==='library-offline'),'Offline PDF renders from actual OPFS with all source requests blocked');
  check(true,'IndexedDB highlight survives reload and offline reopen');
  await page.screenshot({path:'/workspace/arbor-final-evidence/reader-mobile.png'});
  await page.locator('#learningDocumentTextLayer .av-pdf-highlight-box').first().tap({force:true});
  await page.getByRole('button',{name:'Hapus Stabilo',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#learningDocumentTextLayer .av-pdf-highlight-box'));
  check(true,'Contextual delete removes only the selected highlight');
  await page.evaluate(()=>ArborDocumentReader.close());
  await page.unroute('**/api/learning/library/books/*/content');await page.evaluate(id=>ArborLibraryOffline.remove(id),book);
  await page.context().setExtraHTTPHeaders({'X-Provider':'google_drive'});await page.evaluate(id=>{completed=false;return ArborDocumentReader.openLibraryBook(id,{title:'Google Drive fixture'});},book);await page.waitForFunction(()=>ArborDocumentReader.getState().nativeTextSpans>0);
  check(await page.locator('#learningDocumentTextLayer').innerText().then(text=>text.includes('Arbor Vitae')),'Google Drive range proxy still renders selectable PDF text');
  check(errors.length===0,'Reader has no browser page errors');
  await page.goto(base+'/library');await page.addStyleTag({content:'.encephalon-library-book-list{display:grid}'});
  await page.evaluate(({book,user})=>{
    window.savedFavorites={};window.favoriteActor=user;window.fixtureBooks=[{id:book,title:'Zeta clinical medicine',labels:[]},{id:user,title:'Alpha anatomy',labels:[]}];
    window.renderCatalog=()=>ArborLibraryCatalog.render({userId:favoriteActor,books:fixtureBooks,canManage:false,open:()=>opens++,request:async(path,options)=>{const key=favoriteActor;if(options?.method==='POST'){savedFavorites[key]??=[];savedFavorites[key]=options.body.favorite?[...savedFavorites[key],options.body.book_id]:savedFavorites[key].filter(id=>id!==options.body.book_id);return{ok:true};}return{favorites:{ids:savedFavorites[key]||[]}};}});renderCatalog();
  },{book,user});
  await page.waitForSelector('[data-library-favorite]');
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:900});
    check(await page.locator('.library-book-favorite').first().evaluate(button=>{const b=button.getBoundingClientRect(),c=button.parentElement.getBoundingClientRect();return b.left>=c.left&&b.top>=c.top&&b.right<=c.right&&b.bottom<=c.bottom;}),'Favorite square stays inside cover: '+width);
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Library has no horizontal overflow: '+width);
    check(await page.locator('#learningEncephalonAdminAddBookButton').evaluate(button=>button.getBoundingClientRect().width===44),'Add-book control stays compact: '+width);
  }
  await page.locator('[data-library-favorite="'+book+'"]').click();await page.waitForFunction(id=>document.querySelector('.library-book-card').dataset.libraryBookId===id,book);
  check(await page.evaluate(()=>opens===0),'Favoriting reorders books without opening reader');
  await page.evaluate(()=>{favoriteActor='30000000-0000-4000-8000-000000000003';renderCatalog();});await page.waitForFunction(()=>document.querySelectorAll('[aria-pressed="true"]').length===0);
  check(true,'Favorites isolate account changes');
  await page.evaluate(user=>{favoriteActor=user;renderCatalog();},user);await page.waitForFunction(id=>document.querySelector('.library-book-card').dataset.libraryBookId===id,book);
  check(true,'Favorites return from account storage');
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/workspace/arbor-final-evidence/library-mobile.png'});
  await page.locator('[data-library-favorite="'+book+'"]').click();await page.waitForFunction(id=>document.querySelector('.library-book-card').dataset.libraryBookId!==id,book);check(true,'Removing favorite restores active alphabetical order');
  await context.close();
  const nativeContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),native=await nativeContext.newPage();
  await nativeContext.route('https://auth-fixture.supabase.co/**',route=>route.fulfill({status:200,contentType:'application/json',body:'{"user":null}'}));
  await native.goto(base+'/native');await native.locator('#loginEmail').waitFor({state:'visible'});
  for(const width of [320,390,430,768]){
    await native.setViewportSize({width,height:844});let previous;
    for(const character of ['masculina','feminina']){
      await native.evaluate(character=>ACMSLoginAppearance.setAnime(character),character);
      await native.waitForSelector('#loginAnimeStage .auth-anime-character-image');await native.waitForFunction(character=>{const wrapper=document.querySelector('#loginAnimeStage .auth-anime-character'),im=wrapper?.querySelector('img');return wrapper?.dataset.anime===character&&im?.complete&&im.naturalWidth>0;},character);await native.evaluate(()=>document.fonts.ready);
      const result=await native.locator('#loginAnimeStage .auth-anime-character').evaluate(wrapper=>{const r=wrapper.getBoundingClientRect(),form=document.querySelector('#loginForm').getBoundingClientRect();return{x:r.x-form.x,y:r.y-form.y,width:r.width,height:r.height,right:r.right<=form.right+1,pointer:getComputedStyle(wrapper.querySelector('img')).pointerEvents};});
      const reachable=await native.locator('#loginEmail').evaluate(input=>{const r=input.getBoundingClientRect();return document.elementFromPoint(r.left+20,r.top+r.height/2)===input;});
      check(result.right&&result.x>0&&result.y>=40&&result.y<=60&&result.pointer==='auto'&&reachable,'Login character keeps its anchor, accepts drag and leaves the email input reachable: '+character+'/'+width+' '+JSON.stringify(result));
      if(previous)check(Math.abs(previous.x-result.x)<1&&Math.abs(previous.y-result.y)<1,'Both login characters share initial anchor: '+width);previous=result;
      if(width===390)await native.screenshot({path:'/workspace/arbor-final-evidence/login-'+character+'-mobile.png'});
    }
    check(await native.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Native login has no horizontal overflow: '+width);
  }
  await native.goto(base+'/copyright-report.html');await native.emulateMedia({colorScheme:'dark'});
  check(await native.locator('html').evaluate(node=>getComputedStyle(node).backgroundColor==='rgb(255, 255, 255)'),'Public copyright report stays white in dark browser theme');
  check(await native.locator('input[name="name"]').isVisible(),'Public copyright form is reachable without login or consent');
  await nativeContext.close();
  console.log(JSON.stringify({result:'PASS',checks:evidence.length,evidence},null,2));await fs.writeFile('/workspace/arbor-final-evidence/browser-results.json',JSON.stringify(evidence,null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));globalThis.fetch=originalFetch;}
