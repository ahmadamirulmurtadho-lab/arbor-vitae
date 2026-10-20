const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {readerHtml}=require('./PDF_READER_RELIABILITY_039A_browser.cjs');
const root=path.resolve(__dirname,'..'),out=path.join(root,'qa-local');
fs.mkdirSync(out,{recursive:true});
const id='11111111-1111-4111-8111-111111111111';
const csp="default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'";
function pdfFixture(blank=false,hidden=false){
  const image=Buffer.from(JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/reader-jpx-image.json'))).base64,'base64');
  const content=Buffer.from(blank?'':(hidden?'/OC /Hidden BDC ':'')+'q 180 0 0 180 10 10 cm /Im0 Do Q'+(hidden?' EMC':''));
  const objects=[Buffer.from('<< /Type /Catalog /Pages 2 0 R '+(hidden?'/OCProperties << /OCGs [6 0 R] /D << /OFF [6 0 R] >> >> ':'')+'>>'),Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /XObject << /Im0 5 0 R >> '+(hidden?'/Properties << /Hidden 6 0 R >> ':'')+'>> /Contents 4 0 R >>'),Buffer.concat([Buffer.from('<< /Length '+content.length+' >>\nstream\n'),content,Buffer.from('\nendstream')]),Buffer.concat([Buffer.from('<< /Type /XObject /Subtype /Image /Width 32 /Height 32 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /JPXDecode /Length '+image.length+' >>\nstream\n'),image,Buffer.from('\nendstream')])];
  if(hidden)objects.push(Buffer.from('<< /Type /OCG /Name (Hidden synthetic image) >>'));
  const parts=[Buffer.from('%PDF-1.7\n')],offsets=[0];let length=parts[0].length;
  objects.forEach((object,index)=>{offsets.push(length);const bytes=Buffer.concat([Buffer.from((index+1)+' 0 obj\n'),object,Buffer.from('\nendobj\n')]);parts.push(bytes);length+=bytes.length;});
  parts.push(Buffer.from('xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+length+'\n%%EOF\n'));
  return Buffer.concat(parts);
}
const imagePdf=pdfFixture(),blankPdf=pdfFixture(true),hiddenPdf=pdfFixture(false,true);
const baseHtml=readerHtml();
const inline=baseHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
const html=baseHtml.replace(/<script>[\s\S]*?<\/script>/,'<script src="/fixture-bridge.js"></script>');
let missingDecoder=false;
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  res.setHeader('Content-Security-Policy',csp);
  if(missingDecoder&&url.pathname.endsWith('/wasm/openjpeg_nowasm_fallback.js')){res.writeHead(404);return res.end('Missing synthetic decoder');}
  if(url.pathname==='/test'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
  if(url.pathname==='/fixture-bridge.js'){res.setHeader('Content-Type','text/javascript');return res.end(inline+';window.ACMS_APP_BRIDGE.requestLearningLibraryContentInfo=async()=>({totalBytes:'+imagePdf.length+',fullBufferAllowed:true});');}
  if(url.pathname.endsWith('/content')){
    const bytes=req.headers['x-blank-fixture']==='yes'?blankPdf:req.headers['x-hidden-fixture']==='yes'?hiddenPdf:imagePdf;
    const range=(req.headers.range||'').match(/^bytes=(\d+)-(\d*)$/);
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;
    res.writeHead(range?206:200,{'Content-Type':'application/pdf','Accept-Ranges':'bytes','Content-Length':end-start+1,...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+bytes.length}:{})});
    return res.end(req.method==='HEAD'?undefined:bytes.subarray(start,end+1));
  }
  const file=path.resolve(root,'public','.'+url.pathname);
  if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',file.endsWith('.js')||file.endsWith('.mjs')?'text/javascript; charset=utf-8':file.endsWith('.css')?'text/css':'application/octet-stream');
  res.end(fs.readFileSync(file));
});
async function pixels(page){return page.evaluate(()=>{const c=document.getElementById('learningDocumentCanvas'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let nonWhite=0,red=0,blue=0;for(let i=0;i<p.length;i+=4){if(p[i+3]&&Math.min(p[i],p[i+1],p[i+2])<245)nonWhite++;if(p[i]>180&&p[i+1]<100&&p[i+2]<100)red++;if(p[i+2]>180&&p[i]<100&&p[i+1]<100)blue++;}return {nonWhite,red,blue,width:c.width,height:c.height};});}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const report={status:'PENDING',pin:'5.6.205',csp,cases:{}};
  try{
    const page=await browser.newPage();
    const base='http://127.0.0.1:'+server.address().port;
    const external=[],decoderRequests=[];
    page.on('request',r=>{const u=new URL(r.url());if(u.origin!==base&&u.protocol!=='blob:')external.push(u.origin);if(u.pathname.includes('/wasm/'))decoderRequests.push(u.pathname);});
    await page.goto(base+'/test');
    assert.equal(await page.evaluate(id=>window.ArborDocumentReader.openLibraryBook(id,{title:'synthetic JPX scan'}),id),true);
    const painted=await pixels(page);
    if(process.env.PDF039_EXPECT_MISSING_DECODER==='1'){
      assert.equal(painted.nonWhite,0,'current missing decoder must reproduce blank paint');
      report.status='CONFIRMED';report.cases.before={painted,diagnostic:await page.evaluate(()=>window.ArborDocumentReader.getState().libraryDiagnostic)};
      fs.writeFileSync(path.join(out,'PDF_JPX_DECODER_039_BEFORE.json'),JSON.stringify(report,null,2));
      console.log('PDF_JPX_DECODER_039 BEFORE CONFIRMED');return;
    }
    assert.ok(painted.nonWhite>1000,'JPX image pixels must actually paint under strict CSP');
    assert.ok(painted.red>1000&&painted.blue>1000,'decoded synthetic colors must be preserved');
    assert.ok(decoderRequests.some(p=>p.endsWith('/openjpeg_nowasm_fallback.js')));
    assert.equal(external.length,0);
    assert.equal(decoderRequests.some(p=>p.endsWith('.wasm')),false,'strict CSP path must use the JS decoder');
    report.cases.jpx_strict_csp={status:'PASS',painted,decoderRequests:[...decoderRequests]};

    await page.goto(base+'/test');
    await page.evaluate(()=>{window.ACMS_APP_BRIDGE.requestLearningLibraryDocument=async(_id,load)=>load({url:'/api/learning/library/books/11111111-1111-4111-8111-111111111111/content',httpHeaders:{'X-Blank-Fixture':'yes'}});});
    assert.equal(await page.evaluate(id=>window.ArborDocumentReader.openLibraryBook(id,{title:'valid empty page'}),id),true);
    assert.equal((await pixels(page)).nonWhite,0);
    report.cases.valid_blank_page='PASS';

    missingDecoder=true;
    await page.evaluate(async()=>{for(const name of ['arbor-pdf-runtime-5.6.205-054','arbor-pdf-runtime-5.6.205-056'])await (await caches.open(name)).delete('/assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js');});
    await page.goto(base+'/test');
    const failed=await page.evaluate(id=>window.ArborDocumentReader.openLibraryBook(id,{title:'missing synthetic decoder'}),id);
    assert.equal(failed,false,'unresolved image must not become success');
    const state=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assert.equal(state.firstPageVisible,false);
    assert.equal(state.libraryDiagnostic.stage,'page_render');
    assert.equal(state.libraryDiagnostic.result,'error');
    assert.equal(state.libraryDiagnostic.errorCode,'LIBRARY_IMAGE_DECODE_FAILED');
    assert.equal(state.libraryFailureMatrix.failureClass,'PAGE_RENDER_FAILURE');
    report.cases.missing_decoder_error={status:'PASS',diagnostic:state.libraryDiagnostic};

    await page.goto(base+'/test');
    await page.evaluate(()=>{window.ACMS_APP_BRIDGE.requestLearningLibraryDocument=async(_id,load)=>load({url:'/api/learning/library/books/11111111-1111-4111-8111-111111111111/content',httpHeaders:{'X-Hidden-Fixture':'yes'}});});
    assert.equal(await page.evaluate(id=>window.ArborDocumentReader.openLibraryBook(id,{title:'hidden optional image'}),id),true,'intentionally hidden image must not be classified as a failed visible paint');
    assert.equal((await pixels(page)).nonWhite,0);
    report.cases.hidden_optional_image='PASS';
    report.status='PASS';
    fs.writeFileSync(path.join(out,'PDF_JPX_DECODER_039.json'),JSON.stringify(report,null,2));
    console.log('PDF_JPX_DECODER_039_PASS '+JSON.stringify(report));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
