const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
function pdfFixture(){
  const stream='0.7 0.85 0.9 rg 0 0 400 600 re f BT /F1 24 Tf 40 520 Td (First page cover fixture) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf='%PDF-1.7\n',offsets=[];objects.forEach((obj,index)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${index+1} 0 obj\n${obj}\nendobj\n`;});
  const start=Buffer.byteLength(pdf);pdf+=`xref\n0 6\n0000000000 65535 f \n${offsets.map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;return Buffer.from(pdf);
}
const pdf=pdfFixture();let pdfReads=0;
const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  if(name==='/'){res.setHeader('Content-Type','text/html');return res.end('<html><body><script src="/assets/arbor-library-auto-cover.js"></script></body></html>');}
  if(name==='/oversized.pdf'){res.setHeader('Content-Type','application/pdf');return res.end(pdf.toString().replace('/MediaBox [0 0 400 600]','/MediaBox [0 0 400 999999]'));}
  if(name==='/fixture.pdf'){pdfReads++;res.setHeader('Content-Type','application/pdf');res.setHeader('Accept-Ranges','bytes');const range=req.headers.range?.match(/bytes=(\d+)-(\d+)/);if(range){const first=Number(range[1]),last=Math.min(Number(range[2]),pdf.length-1);res.writeHead(206,{'Content-Range':`bytes ${first}-${last}/${pdf.length}`});return res.end(pdf.subarray(first,last+1));}return res.end(pdf);}
  const file=path.join(root,'public',name);if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',name.endsWith('.mjs')||name.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});let passed=0;
  const check=(a,b)=>{assert.deepEqual(a,b);passed++;};
  try{
    const page=await browser.newPage();await page.goto(base);await page.waitForFunction(()=>window.ArborLibraryAutoCover);
    const result=await page.evaluate(async()=>{const value=await ArborLibraryAutoCover.renderFirstPage('fixture',(_id,load)=>load({url:location.origin+'/fixture.pdf',httpHeaders:{}}));return {width:value.width,height:value.height,bytes:value.bytes,milliseconds:value.milliseconds,type:value.blob.type,canvases:document.querySelectorAll('canvas').length,reader:!!window.ArborDocumentReader};});
    check(result.width,600);check(result.height,900);check(result.type,'image/webp');check(result.bytes<100000,true);check(result.canvases,0);check(result.reader,false);
    const huge=await page.evaluate(async()=>{try{await ArborLibraryAutoCover.renderFirstPage('huge',(_id,load)=>load({url:location.origin+'/oversized.pdf',httpHeaders:{}}));return 'unexpected';}catch(error){return error.message;}});check(huge,'COVER_ASPECT_LIMIT');
    await page.evaluate(()=>{window.jobs=[];window.writes=[];window.coverEvents=[];addEventListener('arbor-library-cover-generated',event=>coverEvents.push(event.detail));ArborLibraryAutoCover.update({userId:'fixture-owner',admin:false,books:[{id:'other',needs_auto_cover:true,can_edit:false,updated_at:'1'},{id:'manual',needs_auto_cover:false,can_edit:true,updated_at:'1'},{id:'own',needs_auto_cover:true,can_edit:true,updated_at:'1'}],read:(_id,load)=>load({url:location.origin+'/fixture.pdf',httpHeaders:{}}),request:async(url,options)=>{if(!options){jobs.push(url);return {actionable:true,expected_updated_at:'1',cover_version:0,source_revision:'opaque',page:1};}writes.push({url,metadata:JSON.parse(options.body.get('metadata')),type:options.body.get('cover').type});},reload:async()=>{}});});
    await page.waitForFunction(()=>window.writes.length===1,{timeout:20000});
    const queue=await page.evaluate(()=>({jobs,writes,events:coverEvents,storage:sessionStorage.getItem('arbor-vitae.encephalon-cover-retry.v1')}));check(queue.jobs.length,1);check(queue.jobs[0].includes('/own/'),true);check(queue.writes.length,1);check(queue.writes[0].metadata.expected_cover_version,0);check(queue.writes[0].type,'image/webp');check(queue.events.length,1);check(queue.storage.includes('drive.google'),false);
    await page.evaluate(()=>ArborLibraryAutoCover.update({userId:'',books:[]}));
    await page.evaluate(()=>{window.failures=0;window.newBook={id:'broken',needs_auto_cover:true,can_edit:true,updated_at:'1'};ArborLibraryAutoCover.update({userId:'fixture-failed',books:[newBook],request:async()=>({actionable:true,expected_updated_at:'1',cover_version:0,source_revision:'x'}),read:async()=>{failures++;throw Error('render failed');}});});
    await page.waitForFunction(()=>window.failures===1);check(await page.evaluate(()=>newBook.id),'broken');check(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('arbor-vitae.encephalon-cover-retry.v1')).attempts.broken.count),1);
    await page.waitForFunction(()=>window.failures===3,{timeout:40000});check(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('arbor-vitae.encephalon-cover-retry.v1')).attempts.broken.count),3);
    await page.waitForTimeout(2500);check(await page.evaluate(()=>failures),3);
    await page.evaluate(()=>{window.recovered=0;ArborLibraryAutoCover.update({userId:'fixture-failed',books:[{...newBook,updated_at:'2'}],request:async(_url,options)=>{if(options){recovered++;return {ok:true};}return {actionable:true,expected_updated_at:'2',cover_version:0,source_revision:'new'};},read:(_id,load)=>load({url:location.origin+'/fixture.pdf',httpHeaders:{}})});});await page.waitForFunction(()=>window.recovered===1,{timeout:20000});check(await page.evaluate(()=>recovered),1);
    const report={passed,failed:0,benchmark:result,pdfReads,limitations:'Synthetic local PDF and route mocks; production Drive/R2/real accounts not exercised.'};fs.mkdirSync(path.join(root,'qa-local'),{recursive:true});fs.writeFileSync(path.join(root,'qa-local/ENCEPHALON_AUTO_COVER_023.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
