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

const nativeFixture=buildFixture({scan:false});
const scanFixture=buildFixture({scan:true});

function typeFor(name){
  if(name.endsWith(".js")||name.endsWith(".cjs"))return "text/javascript";
  if(name.endsWith(".mjs"))return "text/javascript";
  if(name.endsWith(".css"))return "text/css";
  if(name.endsWith(".html"))return "text/html";
  return "application/octet-stream";
}

function parseRange(value,total){
  const match=String(value||"").match(/^bytes=(\d*)-(\d*)$/i);
  if(!match||(!match[1]&&!match[2]))return null;
  if(!match[1]){
    const length=Math.min(total,Number(match[2])||0);
    return {start:total-length,end:total-1};
  }
  const start=Number(match[1]);
  const end=match[2]?Math.min(total-1,Number(match[2])):total-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=total)return null;
  return {start,end};
}

function profileFor(url){
  return PROFILES[url.searchParams.get("profile")]||{rtt:0,bps:Infinity};
}

function logRequest(url,range){
  const run=url.searchParams.get("run");
  if(!run)return;
  const list=requestLog.get(run)||[];
  list.push({range:range?{...range}:null,at:Date.now()});
  requestLog.set(run,list);
}

function sendPdf(req,res,buffer,url){
  const profile=profileFor(url),range=parseRange(req.headers.range,buffer.length);
  if(req.method==="HEAD"){
    res.writeHead(200,{
      "Content-Type":"application/pdf","Content-Length":String(buffer.length),
      "Accept-Ranges":"bytes","Cache-Control":"no-store"
    });
    return res.end();
  }
  if(req.headers.range&&!range){
    res.writeHead(416,{"Content-Range":"bytes */"+buffer.length});
    return res.end();
  }
  logRequest(url,range);
  if(range){
    const body=buffer.subarray(range.start,range.end+1);
    const transfer=Number.isFinite(profile.bps)?Math.ceil(body.length/profile.bps*1000):0;
    return setTimeout(()=>{
      if(res.destroyed)return;
      res.writeHead(206,{
        "Content-Type":"application/pdf","Content-Length":String(body.length),
        "Content-Range":"bytes "+range.start+"-"+range.end+"/"+buffer.length,
        "Accept-Ranges":"bytes","Cache-Control":"no-store"
      });
      res.end(body);
    },profile.rtt+transfer);
  }

  setTimeout(()=>{
    if(res.destroyed)return;
    res.writeHead(200,{
      "Content-Type":"application/pdf","Content-Length":String(buffer.length),
      "Accept-Ranges":"bytes","Cache-Control":"no-store"
    });
    const chunkSize=64*1024;
    let offset=0,closed=false;
    req.on("close",()=>{closed=true;});
    const pump=()=>{
      if(closed||res.destroyed||offset>=buffer.length){if(!closed&&!res.destroyed)res.end();return;}
      const end=Math.min(buffer.length,offset+chunkSize);
      res.write(buffer.subarray(offset,end));
      const bytes=end-offset;offset=end;
      const wait=Number.isFinite(profile.bps)?Math.max(1,Math.ceil(bytes/profile.bps*1000)):0;
      setTimeout(pump,wait);
    };
    pump();
  },profile.rtt);
}

function readerHtml(){
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/assets/arbor-document-reader.css"><style>
  body{margin:0}.hidden{display:none!important}#learningDocumentReader{display:block}
  #learningDocumentReader.library-reading-view #learningDocumentStage{width:720px;height:820px;overflow:auto;padding:8px;box-sizing:border-box}
  #learningDocumentCanvas{display:block}.learning-document-page-thumb{display:block}
  </style></head><body>
  <div id="learningDocumentReader" class="hidden" aria-hidden="true">
    <h1 id="learningDocumentReaderTitle"></h1><div id="learningDocumentReaderSubtitle"></div>
    <button id="learningDocumentLibraryBack"></button><button id="learningDocumentSearchToggle"></button>
    <button id="learningDocumentReaderClose"></button>
    <button id="learningDocumentPrevPage"></button><button id="learningDocumentNextPage"></button>
    <button id="learningDocumentZoomIn"></button><button id="learningDocumentZoomOut"></button>
    <button id="learningDocumentFullscreen"></button><button id="learningDocumentSidebarToggle"></button>
    <button id="learningDocumentSidebarClose"></button><button id="learningDocumentOutlineTab"></button>
    <button id="learningDocumentPagesTab"></button><button id="learningDocumentExtractText"></button>
    <button id="learningDocumentOcrPage"></button><button id="learningDocumentDownload"></button>
    <button id="learningDocumentOfflineCancel"></button><button id="learningDocumentCopyText"></button>
    <input id="learningDocumentFileInput" type="file"><input id="learningDocumentUrlInput">
    <button id="learningDocumentOpenUrlButton"></button>
    <input id="learningDocumentPageInput" value="1"><span id="learningDocumentPageCount"></span>
    <span id="learningDocumentZoomValue"></span>
    <select id="learningDocumentFitMode"><option value="auto">auto</option></select>
    <select id="learningDocumentFlowMode"><option value="vertical">vertical</option></select>
    <form id="learningDocumentSearchForm" class="hidden"><input id="learningDocumentSearchInput"></form>
    <div id="learningDocumentSearchResult"></div>
    <aside id="learningDocumentSidebar" class="hidden"><div id="learningDocumentOutlineList"></div><div id="learningDocumentPageList"></div></aside>
    <div id="learningDocumentOutlinePanel"></div><div id="learningDocumentPagesPanel"></div>
    <div id="learningDocumentStage" class="learning-document-stage"><canvas id="learningDocumentCanvas" hidden></canvas><iframe id="learningDocumentFrame" hidden></iframe><div id="learningDocumentPlaceholder"></div></div>
    <div id="learningDocumentStatus"></div><div id="learningDocumentOfflineProgress"></div>
    <div id="learningDocumentTextPanel" class="hidden"><pre id="learningDocumentTextOutput"></pre></div>
  </div>
  <script>
  window.ArborLibraryOffline={getStatus:async()=>({completed:false}),get supported(){return true;}};
  const id="11111111-1111-4111-8111-111111111111";
  window.__readerEvents=[];
  addEventListener("arbor-document-first-page-visible",event=>window.__readerEvents.push({type:"first",detail:event.detail,wall:Date.now()}));
  window.ACMS_APP_BRIDGE={
    requestLearningLibraryDocument:async(_id,load)=>load({url:"/api/learning/library/books/"+id+"/content",httpHeaders:{}}),
    requestLearningLibraryContentInfo:async()=>{
      const response=await fetch("/api/learning/library/books/"+id+"/content",{method:"HEAD",cache:"no-store"});
      return {totalBytes:Number(response.headers.get("content-length")||0),fullBufferAllowed:Number(response.headers.get("content-length")||0)<=100*1024*1024};
    },
    requestLearningLibraryPdfBytes:async()=>{
      const response=await fetch("/api/learning/library/books/"+id+"/content",{cache:"no-store"});
      return response.arrayBuffer();
    },
    requestLearningLibraryWarm:async()=>({ok:true,warm:{eligible:false}})
  };
  </script>
  <script src="/assets/arbor-document-reader.js"></script>
  </body></html>`;
}

const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname==="/reader-test"){res.setHeader("Content-Type","text/html");return res.end(readerHtml());}
  if(url.pathname==="/bench"){res.setHeader("Content-Type","text/html");return res.end("<!doctype html><html><body></body></html>");}
  if(url.pathname===`/api/learning/library/books/${BOOK_ID}/content`)return sendPdf(req,res,nativeFixture,url);
  if(url.pathname==="/bench/native.pdf")return sendPdf(req,res,nativeFixture,url);
  if(url.pathname==="/bench/scan.pdf")return sendPdf(req,res,scanFixture,url);
  const file=path.join(root,"public",url.pathname);
  if(!file.startsWith(path.join(root,"public")+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader("Content-Type",typeFor(file));
  res.setHeader("Cache-Control","no-store");
  res.end(fs.readFileSync(file));
});

function median(values){
  const sorted=[...values].sort((a,b)=>a-b);
  const mid=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
}

(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const report={fixture_bytes:{native:nativeFixture.length,scan:scanFixture.length},benchmark:[],reader:{},limitations:[
    "Benchmark uses generated native-text and scan-like PDFs with unused padding to exercise file-size/range handling; this does not represent complex real scans.",
    "Drive and R2 authenticated production paths are not exercised by this local CI benchmark.",
    "Real 20/50/90/100 MiB and >100 MiB book corpus remains a separate runtime benchmark requirement."
  ]};
  try{
    const page=await browser.newPage();
    await page.goto(base+"/bench");
    for(const kind of ["native","scan"]){
      for(const profile of Object.keys(PROFILES)){
        for(const chunk of CANDIDATES){
          const run=kind+"-"+profile+"-"+chunk+"-"+Date.now();
          requestLog.set(run,[]);
          const result=await page.evaluate(async({url,chunk})=>{
            const pdfjs=await import("/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003");
            pdfjs.GlobalWorkerOptions.workerSrc="/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003";
            const started=performance.now();
            const task=pdfjs.getDocument({url,disableRange:false,disableStream:true,disableAutoFetch:true,rangeChunkSize:chunk,isEvalSupported:false});
            const doc=await task.promise;
            const p=await doc.getPage(1);
            const viewport=p.getViewport({scale:1});
            const canvas=document.createElement("canvas");
            canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
            await p.render({canvasContext:canvas.getContext("2d",{alpha:false}),viewport}).promise;
            const milliseconds=performance.now()-started;
            const pageCount=doc.numPages;
            await doc.destroy();
            return {milliseconds,pageCount,width:canvas.width,height:canvas.height};
          },{url:base+"/bench/"+kind+".pdf?profile="+profile+"&run="+encodeURIComponent(run),chunk});
          const requests=requestLog.get(run)||[];
          const ranges=requests.filter(item=>item.range);
          const rangeBytes=ranges.reduce((sum,item)=>sum+item.range.end-item.range.start+1,0);
          report.benchmark.push({kind,profile,chunk_bytes:chunk,milliseconds:Math.round(result.milliseconds),range_requests:ranges.length,range_bytes:rangeBytes,page_count:result.pageCount});
        }
      }
    }

    const readerPage=await browser.newPage();
    await readerPage.goto(base+"/reader-test");
    await readerPage.waitForFunction(()=>window.ArborDocumentReader?.version==="arbor-document-reader-033");
    await readerPage.evaluate(id=>{window.__readerClickAt=performance.now();window.__openPromise=window.ArborDocumentReader.openLibraryBook(id,{id,title:"Fixture",author_text:"QA"});},BOOK_ID);
    await readerPage.waitForFunction(()=>window.ArborDocumentReader.getState().firstPageVisible===true,{timeout:30000});
    report.reader.first_visible_state=await readerPage.evaluate(()=>window.ArborDocumentReader.getState());
    report.reader.click_to_first_page_ms=await readerPage.evaluate(()=>Math.round(ArborDocumentReader.getState().firstPageVisibleAt-window.__readerClickAt));
    assert.equal(report.reader.first_visible_state.pageNumber,1);
    assert.equal(report.reader.first_visible_state.firstPageVisible,true);
    await readerPage.waitForTimeout(150);
    await readerPage.click("#learningDocumentNextPage");
    await readerPage.waitForFunction(()=>window.ArborDocumentReader.getState().pageNumber===2,{timeout:10000});
    report.reader.navigation_state=await readerPage.evaluate(()=>window.ArborDocumentReader.getState());
    await readerPage.waitForFunction(()=>{
      const state=window.ArborDocumentReader.getState();
      return [1,2,3].every(page=>state.renderCachePages.includes(page))&&state.viewportPagesWanted.every(page=>state.renderCachePages.includes(page));
    },null,{timeout:30000}).catch(async error=>{
      console.error('PDF_FIRST_RENDER_VIEWPORT_TRACE',await readerPage.evaluate(()=>{const s=ArborDocumentReader.getState();return {page:s.pageNumber,cachePages:s.renderCachePages,wanted:s.viewportPagesWanted,canvases:s.activeCanvasCount};}));
      throw error;
    });
    report.reader.prefetch_state=await readerPage.evaluate(()=>window.ArborDocumentReader.getState());
    report.reader.click_to_viewport_neighbors_ready_ms=await readerPage.evaluate(()=>Math.round(performance.now()-window.__readerClickAt));
    // 040 replaces eager pages 1-10 with intersecting shells and bounded neighbors.
    // A partially intersecting third page also requires its next neighbor.
    assert.equal(report.reader.prefetch_state.pageNumber,2);
    assert.ok(report.reader.prefetch_state.renderCachePages.every(page=>report.reader.prefetch_state.viewportPagesWanted.includes(page)));
    assert.ok(report.reader.prefetch_state.renderCacheEntries<=7);
    assert.ok(report.reader.prefetch_state.activeCanvasCount<=report.reader.prefetch_state.viewportPagesWanted.length);
    assert.ok(report.reader.prefetch_state.rasterBytes<=report.reader.prefetch_state.renderCacheByteLimit);
    await readerPage.evaluate(()=>window.ArborDocumentReader.close());
    await readerPage.waitForFunction(()=>window.ArborDocumentReader.getState().renderCacheEntries===0);
    report.reader.closed_state=await readerPage.evaluate(()=>window.ArborDocumentReader.getState());

    const readerSource=fs.readFileSync(path.join(root,"public/assets/arbor-document-reader.js"),"utf8");
    const selected=Number(readerSource.match(/LIBRARY_RANGE_CHUNK_BYTES=(\d+)\*1024/)?.[1]||0)*1024;
    report.selected_chunk_bytes=selected;
    const scores=CANDIDATES.map(chunk=>{
      const values=report.benchmark.filter(row=>row.chunk_bytes===chunk).map(row=>row.milliseconds);
      return {chunk_bytes:chunk,median_ms:median(values),samples:values.length};
    }).sort((a,b)=>a.median_ms-b.median_ms);
    report.synthetic_scores=scores;
    report.synthetic_winner_bytes=scores[0].chunk_bytes;
    report.selection_matches_synthetic_winner=report.synthetic_winner_bytes===selected;
    report.status="PASS";
    fs.mkdirSync(path.join(root,"qa-local"),{recursive:true});
    fs.writeFileSync(path.join(root,`qa-local/PDF_FIRST_RENDER_032_${FIXTURE_MIB}.json`),JSON.stringify(report,null,2));
    console.log("PDF_FIRST_RENDER_032_REPORT "+JSON.stringify(report));
  }finally{
    await browser.close();
    server.close();
  }
})().catch(error=>{
  console.error("PDF_FIRST_RENDER_032_FAIL",error);
  server.close();
  process.exitCode=1;
});
