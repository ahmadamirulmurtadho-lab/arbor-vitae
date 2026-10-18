const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const zlib=require("node:zlib");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");

const root=path.resolve(__dirname,"..");
const MIB=1024*1024;
const BOOK_ID="11111111-1111-4111-8111-111111111111";
const FIXTURE_MIB=Number(process.env.PDF_FIXTURE_MIB||20);
if(![20,50,90,100,120].includes(FIXTURE_MIB))throw Error("Unsupported fixture size");
const CANDIDATES=[64*1024,256*1024,512*1024,1024*1024];
const PROFILES={
  fast:{rtt:12,bps:40*MIB},
  balanced:{rtt:35,bps:12*MIB},
  constrained:{rtt:70,bps:5*MIB}
};
const requestLog=new Map();

function streamObject(dict,data){
  return Buffer.concat([
    Buffer.from("<< "+dict+" /Length "+data.length+" >>\nstream\n","binary"),
    data,
    Buffer.from("\nendstream","binary")
  ]);
}

function buildFixture({scan=false,paddingBytes=FIXTURE_MIB*MIB}={}){
  const pages=12;
  const pageIds=[],contentIds=[];
  let next=3;
  for(let i=0;i<pages;i++){pageIds.push(next++);contentIds.push(next++);}
  const fontId=next++,imageId=next++,fillerId=next++,maxId=fillerId;
  const objects=new Array(maxId+1);
  objects[1]=Buffer.from("<< /Type /Catalog /Pages 2 0 R >>","binary");
  objects[2]=Buffer.from("<< /Type /Pages /Kids ["+pageIds.map(id=>id+" 0 R").join(" ")+"] /Count "+pages+" >>","binary");
  objects[fontId]=Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","binary");

  const rawImage=Buffer.alloc(384*512);
  for(let i=0;i<rawImage.length;i++)rawImage[i]=(i*31+i>>>3)%251;
  const compressed=zlib.deflateSync(rawImage,{level:6});
  objects[imageId]=streamObject("/Type /XObject /Subtype /Image /Width 384 /Height 512 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode",compressed);

  for(let i=0;i<pages;i++){
    const resources=scan
      ? "<< /XObject << /Im1 "+imageId+" 0 R >> >>"
      : "<< /Font << /F1 "+fontId+" 0 R >> >>";
    objects[pageIds[i]]=Buffer.from(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources "+resources+" /Contents "+contentIds[i]+" 0 R >>",
      "binary"
    );
    const commands=scan
      ? "q 600 0 0 800 0 0 cm /Im1 Do Q"
      : "BT /F1 18 Tf 54 735 Td (Arbor Vitae PDF first render benchmark page "+(i+1)+") Tj ET";
    const body=Buffer.from(commands,"binary");
    objects[contentIds[i]]=streamObject("",body);
  }
  objects[fillerId]=streamObject("",Buffer.alloc(paddingBytes,0x20));

  const header=Buffer.from("%PDF-1.7\n%ArborVitae\n","binary");
  const parts=[header],offsets=new Array(maxId+1).fill(0);
  let offset=header.length;
  for(let id=1;id<=maxId;id++){
    const start=Buffer.from(id+" 0 obj\n","binary");
    const end=Buffer.from("\nendobj\n","binary");
    offsets[id]=offset;
    parts.push(start,objects[id],end);
    offset+=start.length+objects[id].length+end.length;
  }
  const xrefOffset=offset;
  let xref="xref\n0 "+(maxId+1)+"\n0000000000 65535 f \n";
  for(let id=1;id<=maxId;id++)xref+=String(offsets[id]).padStart(10,"0")+" 00000 n \n";
  xref+="trailer\n<< /Size "+(maxId+1)+" /Root 1 0 R >>\nstartxref\n"+xrefOffset+"\n%%EOF\n";
  parts.push(Buffer.from(xref,"binary"));
  return Buffer.concat(parts);
}


const fixture=buildFixture({paddingBytes:1024});
const shell=fs.readFileSync(path.join(root,'public/index.html'),'utf8').match(/<section class="learning-document-reader hidden"[\s\S]*?<\/section>\s*<\/div>\s*<\/section>/)?.[0];
const raw=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const start=raw.indexOf('<section class="learning-document-reader hidden"');
const end=raw.indexOf('</section>',raw.indexOf('learning-document-text-panel',start));
const readerShell=raw.slice(start,raw.indexOf('</section>',end+10)+10);
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://local');
 if(u.pathname==='/test'){
  res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><meta charset="utf-8"><style>.hidden{display:none!important}body{margin:0}</style><link rel="stylesheet" href="/assets/arbor-document-reader.css">'+readerShell+'<script>window.__offlineStarts=0;window.__defer=true;window.__fail=false;window.ArborLibraryOffline={getStatus:async()=>({supported:true,completed:false,totalBytes:'+fixture.length+'}),start:async()=>{window.__offlineStarts++;return{supported:true,completed:true}}};window.ACMS_APP_BRIDGE={requestLearningLibraryContentInfo:async()=>({totalBytes:'+fixture.length+',fullBufferAllowed:false}),requestLearningLibraryDocument:async(id,load)=>{if(window.__defer)await new Promise(r=>window.__release=r);if(window.__fail)throw Object.assign(Error("denied"),{status:403});return load({url:"/api/learning/library/books/'+BOOK_ID+'/content",httpHeaders:{}})},requestLearningLibraryWarm:async()=>({warm:{eligible:false}})};</script><script src="/assets/arbor-document-reader.js"></script>');
 }
 if(u.pathname.endsWith('/content')){
  let a=0,b=fixture.length-1;const m=String(req.headers.range||'').match(/bytes=(\d+)-(\d*)/);if(m){a=Number(m[1]);b=Math.min(b,m[2]?Number(m[2]):b);res.statusCode=206;res.setHeader('Content-Range','bytes '+a+'-'+b+'/'+fixture.length);}res.setHeader('Accept-Ranges','bytes');res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Length',b-a+1);return res.end(req.method==='HEAD'?undefined:fixture.subarray(a,b+1));
 }
 const file=path.join(root,'public',u.pathname);if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end();}res.setHeader('Content-Type',file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});let count=0;
 const check=(v,msg)=>{assert.ok(v,msg);count++;};
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  await page.goto('http://127.0.0.1:'+server.address().port+'/test');
  await page.evaluate(id=>{void ArborDocumentReader.openLibraryBook(id,{title:'Native text UX test'});},BOOK_ID);
  await page.waitForFunction(()=>typeof window.__release==='function');
  check(await page.locator('#learningDocumentCatLoader').isVisible(),'cat visible before document');
  if(process.env.QA_OUTPUT_DIR){fs.mkdirSync(process.env.QA_OUTPUT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.QA_OUTPUT_DIR,'reader-cat-desktop.png')});}
  check(await page.locator('#learningDocumentDownload').isEnabled(),'offline enabled before document');
  await page.locator('#learningDocumentDownload').click();
  await page.waitForFunction(()=>window.__offlineStarts===1);
  check(await page.evaluate(()=>window.__offlineStarts===1&&!ArborDocumentReader.getState().firstPageVisible),'offline starts while page1 waiting (040 replaces confirmed queued baseline)');
  await page.evaluate(()=>{window.__defer=false;window.__release();});
  await page.waitForFunction(()=>ArborDocumentReader.getState().firstPageVisible&&ArborDocumentReader.getState().nativeTextSpans>0);
  check(await page.evaluate(()=>ArborDocumentReader.getState().zoom===1&&ArborDocumentReader.getState().fitMode==='auto'),'opening zoom/fit preserved');
  check(!(await page.locator('#learningDocumentLoadingState').isVisible()),'loader removed after paint');
  await page.waitForFunction(()=>window.__offlineStarts===1);count++;
  await page.waitForTimeout(300);
  await page.waitForFunction(()=>ArborDocumentReader.getState().nativeTextSpans>0);
  const selection=await page.evaluate(()=>{const span=document.querySelector('#learningDocumentTextLayer span');const r=document.createRange();r.selectNodeContents(span);const s=getSelection();s.removeAllRanges();s.addRange(r);return s.toString();});
  check(selection.includes('Arbor Vitae'),'native selection gives real text');
  await page.evaluate(()=>{const t=document.querySelector('#learningDocumentTextLayer span');t.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',button:0,pointerId:7}));});
  check(await page.evaluate(()=>getSelection().toString().includes('Arbor Vitae')),'pointer handling preserves native selection');
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  const textBounds=await page.locator('#learningDocumentTextLayer span').first().boundingBox();
  await page.mouse.move(textBounds.x+1,textBounds.y+textBounds.height/2);
  await page.mouse.down();await page.mouse.move(textBounds.x+textBounds.width-1,textBounds.y+textBounds.height/2,{steps:12});await page.mouse.up();
  check(await page.evaluate(()=>getSelection().toString().includes('Arbor Vitae')),'mouse drag selects native text');
  await page.keyboard.press('Control+C');
  check((await page.evaluate(()=>navigator.clipboard.readText())).includes('Arbor Vitae'),'Ctrl+C copies native selected text');
  for(const target of [50,40,30,25]){
   while(await page.evaluate(()=>Math.round(ArborDocumentReader.getState().zoom*100))>target)await page.locator('#learningDocumentZoomOut').click();
   check(await page.evaluate(t=>Math.round(ArborDocumentReader.getState().zoom*100)===t,target),'zoom '+target);
  }
  await page.waitForFunction(()=>ArborDocumentReader.getState().nativeTextSpans>0);
  await page.waitForFunction(()=>{const c=document.querySelector('#learningDocumentCanvas').getBoundingClientRect(),t=document.querySelector('#learningDocumentTextLayer').getBoundingClientRect();return Math.abs(c.y-t.y)<2&&Math.abs(c.x-t.x)<2;});
  check(await page.evaluate(()=>{const c=document.querySelector('#learningDocumentCanvas'),t=document.querySelector('#learningDocumentTextLayer');return Math.abs(c.getBoundingClientRect().width-t.getBoundingClientRect().width)<2;}),'text viewport matches canvas after zoom');
  await page.emulateMedia({reducedMotion:'reduce'});
  check(await page.evaluate(()=>getComputedStyle(document.querySelector('.av-pdf-cat-loader__segment'),'::before').animationName==='none'),'reduced motion');
  await page.evaluate(()=>{ArborDocumentReader.close();window.__fail=true;void ArborDocumentReader.openLibraryBook('11111111-1111-4111-8111-111111111111');});
  await page.waitForFunction(()=>!document.querySelector('#learningDocumentLoadingActions').hidden);
  check(!(await page.locator('#learningDocumentCatLoader').isVisible()),'failure stops cat');
  check(await page.locator('#learningDocumentDownload').isEnabled(),'offline survives first-page failure');
  await page.evaluate(()=>window.__fail=false);await page.locator('#learningDocumentRetry').click();
  await page.waitForFunction(()=>ArborDocumentReader.getState().firstPageVisible);count++;
  await page.locator('#learningDocumentLibraryBack').click();
  check(await page.evaluate(()=>ArborDocumentReader.getState().nativeTextSpans===0&&!ArborDocumentReader.getState().pdfLoaded),'close clears text/document');
  await page.waitForTimeout(300);
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{window.__defer=true;void ArborDocumentReader.openLibraryBook('11111111-1111-4111-8111-111111111111');});
  await page.waitForFunction(()=>ArborDocumentReader.getState().libraryOpening);
  check(await page.locator('#learningDocumentCatLoader').isVisible(),'mobile loader visible');
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile shell no horizontal overflow');
  for(const width of [360,390,430,720]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(()=>{document.getElementById('learningDocumentReaderTitle').textContent='(ID) Ganongs Review of Medical Physiology 24th Ed (1).pdf';});
    check(await page.locator('.learning-document-toolbar').evaluate(node=>node.scrollWidth<=node.clientWidth),'mobile toolbar fits '+width);
    check(await page.locator('#learningDocumentReaderTitle').evaluate(node=>node.getBoundingClientRect().height<=42),'title limited to two lines '+width);
    check(await page.locator('.learning-document-toolbar').evaluate(node=>getComputedStyle(node).backgroundColor==='rgb(255, 255, 255)'),'white navigation header '+width);
    const controlSizes=await page.locator('.learning-document-toolbar').evaluate(node=>['SidebarToggle','PrevPage','NextPage','SearchToggle','ZoomOut','ZoomIn','Fullscreen'].map(id=>{const r=document.getElementById('learningDocument'+id).getBoundingClientRect();return{id,width:r.width,height:r.height};}));
    check(await page.locator('.learning-document-toolbar').evaluate(node=>{
      const ids=['SidebarToggle','PrevPage','NextPage','SearchToggle','ZoomOut','ZoomIn','Fullscreen'];
      const sizes=ids.map(id=>document.getElementById('learningDocument'+id).getBoundingClientRect());
      return sizes.every(rect=>rect.height===44)&&Math.max(...sizes.map(rect=>rect.width))-Math.min(...sizes.map(rect=>rect.width))<=1;
    }),'navigation controls equal height and width '+width+' '+JSON.stringify(controlSizes));
  }
  check(await page.locator('#learningDocumentSidebarToggle').textContent()==='Isi','Isi text retained');
  check(await page.locator('#learningDocumentSidebarToggle').evaluate(node=>getComputedStyle(node,'::before').content==='none'),'Isi has no list glyph');
  check(await page.locator('#learningDocumentFullscreen').evaluate(node=>getComputedStyle(node).backgroundColor==='rgba(255, 255, 255, 0.85)'),'white translucent fullscreen button');
  check(await page.locator('#learningDocumentPageCount').textContent()==='/ …','unknown count uses ellipsis');
  check(await page.locator('#learningDocumentFullscreen').evaluate(node=>node.parentElement.classList.contains('learning-document-toolbar')),'mobile fullscreen in toolbar');
  await page.locator('.av-reader-mobile-menu summary').click();
  check(await page.locator('#learningDocumentDownload').isVisible(),'offline reachable in mobile menu during loading');
  await page.locator('.av-reader-mobile-menu summary').press('Escape');
  check(!await page.locator('#learningDocumentDownload').isVisible(),'Escape closes mobile menu');
  await page.setViewportSize({width:1440,height:900});
  await page.waitForFunction(()=>document.getElementById('learningDocumentDownload').parentElement.classList.contains('learning-document-toolbar'));
  check(await page.locator('#learningDocumentDownload').evaluate(node=>node.parentElement.classList.contains('learning-document-toolbar')),'desktop offline placement restored');
  check(await page.locator('#learningDocumentFullscreen').evaluate(node=>node.parentElement.classList.contains('learning-document-toolbar')),'desktop fullscreen shares the single toolbar row');
  await page.setViewportSize({width:390,height:844});
  check(await page.locator('#learningDocumentReader').isVisible(),'reader remains visible after responsive changes');
  await page.waitForFunction(()=>document.getElementById('learningDocumentFullscreen').parentElement.classList.contains('learning-document-toolbar'));
  if(process.env.QA_OUTPUT_DIR)await page.screenshot({path:path.join(process.env.QA_OUTPUT_DIR,'reader-cat-mobile.png')});
  await page.evaluate(()=>{window.__defer=false;window.__release();});
  await page.waitForFunction(()=>ArborDocumentReader.getState().firstPageVisible);
  await page.locator('#learningDocumentFullscreen').click();
  await page.waitForFunction(()=>Boolean(document.fullscreenElement));
  check(await page.locator('#learningDocumentFullscreen').isVisible(),'mobile fullscreen exit remains visible');
  check(await page.locator('#learningDocumentFullscreen').textContent()==='Keluar','fullscreen exit text only');
  check(await page.locator('#learningDocumentFullscreen').evaluate(node=>getComputedStyle(node,'::before').content==='none'&&getComputedStyle(node).backgroundColor==='rgba(255, 255, 255, 0.85)'),'fullscreen exit white without icon');
  check(await page.locator('.learning-document-workspace').evaluate(node=>node.getBoundingClientRect().top<=1),'fullscreen keeps document area to top');
  if(process.env.QA_OUTPUT_DIR)await page.screenshot({path:path.join(process.env.QA_OUTPUT_DIR,'reader-fullscreen-mobile.png')});
  await page.locator('#learningDocumentFullscreen').click();
  await page.waitForFunction(()=>!document.fullscreenElement&&document.getElementById('learningDocumentFullscreen').parentElement.classList.contains('learning-document-toolbar'));
  check(await page.locator('#learningDocumentFullscreen').isVisible(),'mobile fullscreen restores toolbar');
  await page.evaluate(()=>ArborDocumentReader.close());
  await page.evaluate(()=>ArborDocumentReader.open());
  await page.waitForFunction(()=>document.getElementById('learningDocumentDownload').parentElement.classList.contains('learning-document-toolbar'));
  check(await page.locator('#learningDocumentDownload').isVisible(),'generic mobile Reader retains download in toolbar');
  await page.evaluate(()=>ArborDocumentReader.close());
  console.log('READER_UX_033_browser PASS '+count+' assertions');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
