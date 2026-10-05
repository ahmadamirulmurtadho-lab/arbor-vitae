/* Synthetic runtime benchmark for COMPANION-AMI-DOCUMENT-018.
   It uses only generated fixtures: no customer account, no medical-book copyright material. */
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");

const root=path.resolve(__dirname,"..");
const out=process.env.DOCUMENT_QA_OUTPUT||path.join(root,"qa-local");
const source=fs.readFileSync(path.join(root,"public/assets/app.js"),"utf8");
const hook=`
  loadAllData=async()=>{};
  window.__documentQA={learning:()=>openLearningWorkspace()};
`;
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".json":"application/json"};

const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,"http://localhost").pathname;
  const file=path.join(root,"public",pathname==="/"?"index.html":pathname);
  if(!file.startsWith(path.join(root,"public")+path.sep)){res.writeHead(403);return res.end();}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader("Content-Type",mime[path.extname(file)]||"application/octet-stream");
  res.end(pathname==="/assets/app.js"?source.replace("  init();",hook+"\n  init();"):fs.readFileSync(file));
});

const user={id:"00000000-0000-4000-8000-000000000018",email:"document-qa@example.test",user_metadata:{}};
const session=()=>({access_token:"fixture-access",refresh_token:"fixture-refresh",expires_at:Math.floor(Date.now()/1000)+3600,user});

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-zygote"]});
  const result={work_package:"COMPANION-AMI-DOCUMENT-018",fixture_kind:"synthetic",text_pdf:{},drive_pdf:{},scan_pdf:{},external_runtime_requests:[]};
  try{
    const generator=await browser.newPage({viewport:{width:1200,height:1600}});
    const textPdf=path.join(out,"document-reader-018-text-fixture.pdf");
    await generator.setContent("<!doctype html><html><head><style>body{margin:0;font-family:Arial,sans-serif}.page{box-sizing:border-box;min-height:1080px;padding:64px;page-break-after:always}.page:last-child{page-break-after:auto}</style></head><body><section class='page'><h1>Nephrotic syndrome benchmark</h1><p>Proteinuria edema hypoalbuminemia hyperlipidemia.</p><p>Pediatri onkologi feminina neurologi.</p><p><span>acro</span><span>mion</span> process landmark.</p><p>Arbor Vitae native text extraction fixture.</p></section><section class='page'><h1>Reader interaction page two</h1><p>Vertical wheel navigation fixture.</p></section><section class='page'><h1>Reader interaction page three</h1><p>Page jump and flow mode fixture.</p></section></body></html>");
    await generator.pdf({path:textPdf,format:"A4",printBackground:true});

    const scanPdf=path.join(out,"document-reader-018-scan-fixture.pdf");
    await generator.setContent("<!doctype html><html><body style='margin:0'><canvas id='c' width='1200' height='1600'></canvas><script>const c=document.getElementById('c'),x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='bold 58px Arial';x.fillText('NEPHROTIC SYNDROME',90,220);x.font='46px Arial';x.fillText('PROTEINURIA EDEMA',90,330);x.fillText('HYPOALBUMINEMIA',90,420);x.fillText('ARBOR VITAE OCR FIXTURE',90,520);</script></body></html>");
    await generator.pdf({path:scanPdf,width:"1200px",height:"1600px",printBackground:true});
    await generator.close();

    const context=await browser.newContext({viewport:{width:1024,height:900},serviceWorkers:"block"});
    await context.route("**/*",async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.hostname.includes("jsdelivr.net")||u.hostname.includes("projectnaptha.com")||u.hostname.includes("tessdata")){
        result.external_runtime_requests.push(u.origin+u.pathname);
        return route.continue();
      }
      const reply=(body,code=200)=>route.fulfill({status:code,contentType:"application/json",body:JSON.stringify(body)});
      if(u.pathname.startsWith("/auth/v1/")){
        if(u.pathname==="/auth/v1/token")return reply(session());
        if(u.pathname==="/auth/v1/logout")return route.fulfill({status:204});
        return reply(user);
      }
      if(u.origin!==base)return route.continue();
      if(u.pathname==="/api/access/status")return reply({ok:true,access:{allowed:true,status:"ACTIVE",administrator:false,display_name:"Document QA",services:{acms:{allowed:true},learning:{allowed:true}}}});
      if(u.pathname==="/api/payment/config")return reply({ok:true,access:{allowed:true,status:"ACTIVE",services:{acms:{allowed:true},learning:{allowed:true}}},config:{title:"Fixture"},policy:{auto_activation_enabled:false}});
      if(u.pathname==="/api/learning/catalog")return reply({ok:true,version:"arbor-vitae.learning-catalog.v1",catalog:{version:"arbor-vitae.learning-catalog.v1",blocks:[{id:"foundation-medicine-1",name:"Foundation Medicine I",active:true,order:10,subjects:[]}]}});
      if(u.pathname==="/api/learning/document/drive")return route.fulfill({status:200,contentType:"application/pdf",headers:{"Content-Length":String(fs.statSync(textPdf).size)},body:fs.readFileSync(textPdf)});
      if(u.pathname.startsWith("/api/"))return reply({ok:true,items:[]});
      return route.continue();
    });

    const page=await context.newPage();
    page.setDefaultTimeout(120000);
    await page.goto(base,{waitUntil:"load"});
    await page.locator("#loginEmail").fill(user.email);
    await page.locator("#loginPassword").fill("Local-fixture-password!");
    await page.locator("#loginButton").click();
    await page.locator("#launcherView").waitFor({state:"visible"});
    await page.locator("#openLearningWorkspaceButton").click();
    await page.locator("#learningHomePanel").waitFor({state:"visible"});
    await page.locator("#learningMenuEncephalon").click();
    await page.locator("#learningEncephalonPanel").waitFor({state:"visible"});
    assert.equal(await page.locator("#learningOpenDocumentReaderButton").count(),0);
    await page.evaluate(()=>window.ArborDocumentReader.open());
    await page.locator("#learningDocumentReader").waitFor({state:"visible"});

    let started=Date.now();
    await page.locator("#learningDocumentFileInput").setInputFiles(textPdf);
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pdfLoaded===true,{timeout:120000});
    result.text_pdf.open_ms=Date.now()-started;
    started=Date.now();
    await page.locator("#learningDocumentExtractText").click();
    await page.waitForFunction(()=>/Nephrotic syndrome benchmark/i.test(document.getElementById("learningDocumentTextOutput")?.textContent||""),{timeout:60000});
    result.text_pdf.extract_ms=Date.now()-started;
    result.text_pdf.native_text=await page.locator("#learningDocumentTextOutput").textContent();
    assert.match(result.text_pdf.native_text,/Proteinuria edema hypoalbuminemia hyperlipidemia/i);

    result.text_pdf.page_count=await page.evaluate(()=>window.ArborDocumentReader?.getState?.().pageCount||0);
    assert.ok(result.text_pdf.page_count>=3);
    await page.waitForFunction(()=>{
      const state=window.ArborDocumentReader?.getState?.();
      return Number(state?.renderCacheEntries||0)>=2&&Array.isArray(state?.renderCachePages)&&state.renderCachePages.includes(1)&&state.renderCachePages.includes(2);
    },{timeout:15000});
    result.text_pdf.render_cache=await page.evaluate(()=>({
      entries:window.ArborDocumentReader.getState().renderCacheEntries,
      pages:window.ArborDocumentReader.getState().renderCachePages,
      pixels:window.ArborDocumentReader.getState().renderCachePixels
    }));
    assert.ok(result.text_pdf.render_cache.entries<=3,"online render cache must remain bounded");
    assert.ok(result.text_pdf.render_cache.pixels<=20_000_000,"render cache pixel budget must remain bounded");

    const searchCase=async(query,expected)=>{
      await page.evaluate(({query})=>{
        const form=document.getElementById("learningDocumentSearchForm"),input=document.getElementById("learningDocumentSearchInput");
        form?.classList.remove("hidden");
        if(input){
          input.value=query;
          input.dispatchEvent(new Event("input",{bubbles:true}));
        }
        form?.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
      },{query});
      await page.waitForFunction(({expected})=>{
        const state=window.ArborDocumentReader?.getState?.();
        return state?.searchMatchType==="fuzzy"
          &&Number(state?.searchHighlightRects||0)>0
          &&String(state?.searchMatchedText||"").toLocaleLowerCase("id")===expected.toLocaleLowerCase("id");
      },{expected},{timeout:30000});
      return page.evaluate(()=>({
        page:window.ArborDocumentReader.getState().searchHighlightPage,
        rects:window.ArborDocumentReader.getState().searchHighlightRects,
        evidence:window.ArborDocumentReader.getState().searchEvidence,
        matchedText:window.ArborDocumentReader.getState().searchMatchedText,
        matchType:window.ArborDocumentReader.getState().searchMatchType,
        editDistance:window.ArborDocumentReader.getState().searchEditDistance,
        status:document.getElementById("learningDocumentSearchResult")?.textContent||""
      }));
    };
    await page.locator("#learningDocumentPageInput").fill("1");
    await page.locator("#learningDocumentPageInput").press("Enter");
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pageNumber===1);

    result.text_pdf.typo_search=[];
    for(const [query,expected] of [
      ["acromionama","acromion"],
      ["Proteinuroa","Proteinuria"],
      ["pediatro","Pediatri"],
      ["onkologia","onkologi"],
      ["feminini","feminina"],
      ["neuorlogi","neurologi"]
    ]){
      const found=await searchCase(query,expected);
      result.text_pdf.typo_search.push({query,expected,...found});
      assert.equal(found.matchType,"fuzzy","typo search must use fuzzy fallback");
      assert.equal(found.matchedText.toLocaleLowerCase("id"),expected.toLocaleLowerCase("id"),"typo search must resolve to the original PDF word");
      assert.equal(found.rects,1,"single-word typo search must highlight only the identified word");
      assert.ok(found.editDistance>=1,"typo match must record a non-zero edit distance");
      assert.match(found.status,/typo dinormalisasi · kata disorot/i);
      const overlay=await page.evaluate(()=>({
        hidden:document.getElementById("learningDocumentSearchHighlightLayer")?.hidden??true,
        marks:document.querySelectorAll("#learningDocumentSearchHighlightLayer .learning-document-search-highlight-mark").length,
        cachePages:window.ArborDocumentReader.getState().searchTextCachePages,
        scanCount:window.ArborDocumentReader.getState().searchScanCount,
        decisive:window.ArborDocumentReader.getState().searchDecisive
      }));
      assert.equal(overlay.hidden,false,"word highlight overlay must be visible");
      assert.ok(overlay.marks>=1,"word highlight overlay must render at least one visible mark");
      if(query==="acromionama"){
        assert.equal(overlay.decisive,true,"acromionama -> acromion must be classified as a decisive typo");
        assert.ok(overlay.scanCount<=4,"decisive typo must resolve within the first bounded search batch: "+JSON.stringify({found,overlay}));
      }
    }
    result.text_pdf.search_highlight=result.text_pdf.typo_search.find(item=>item.query==="Proteinuroa");
    assert.match(result.text_pdf.search_highlight.evidence,/Proteinuria edema hypoalbuminemia hyperlipidemia/i);

    const zoomSnapshot=async()=>page.evaluate(()=>{
      const stage=document.getElementById("learningDocumentStage"),canvas=document.getElementById("learningDocumentCanvas");
      const sr=stage.getBoundingClientRect(),cr=canvas.getBoundingClientRect();
      return {
        page:window.ArborDocumentReader.getState().pageNumber,
        zoom:window.ArborDocumentReader.getState().zoom,
        stage:{x:sr.x,y:sr.y,width:sr.width,height:sr.height},
        anchor:{x:(sr.left+sr.width/2-cr.left)/Math.max(1,cr.width),y:(sr.top+sr.height/2-cr.top)/Math.max(1,cr.height)}
      };
    });
    const zoomBefore=await zoomSnapshot();
    await page.locator("#learningDocumentZoomIn").click();
    await page.locator("#learningDocumentZoomIn").click();
    await page.locator("#learningDocumentZoomIn").click();
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().zoom>=1.29);
    await page.waitForTimeout(450);
    const zoomAfter=await zoomSnapshot();
    assert.equal(zoomAfter.page,zoomBefore.page);
    for(const key of ["x","y","width","height"])assert.ok(Math.abs(zoomAfter.stage[key]-zoomBefore.stage[key])<1.5,"manual zoom must not move Reader stage: "+key);
    assert.ok(Math.abs(zoomAfter.anchor.x-zoomBefore.anchor.x)<.12,"manual zoom keeps horizontal reading anchor stable");
    assert.ok(Math.abs(zoomAfter.anchor.y-zoomBefore.anchor.y)<.12,"manual zoom keeps vertical reading anchor stable");
    await page.locator("#learningDocumentZoomOut").click();
    await page.locator("#learningDocumentZoomOut").click();
    await page.locator("#learningDocumentZoomOut").click();
    await page.waitForFunction(()=>Math.abs(window.ArborDocumentReader?.getState?.().zoom-1)<.02);
    result.text_pdf.manual_zoom_stable=true;

    await page.locator("#learningDocumentSidebarToggle").click();
    await page.locator("#learningDocumentSidebar").waitFor({state:"visible"});
    result.text_pdf.sidebar_pages=await page.locator("#learningDocumentPageList [data-document-page]").count();
    assert.equal(result.text_pdf.sidebar_pages,result.text_pdf.page_count);

    await page.locator("#learningDocumentFitMode").selectOption("width");
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().fitMode==="width");
    assert.equal(await page.evaluate(()=>window.ArborDocumentReader.getState().effectiveFitMode),"width");

    await page.locator("#learningDocumentFlowMode").selectOption("horizontal");
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().flowMode==="horizontal");

    await page.locator("#learningDocumentPageInput").fill("3");
    await page.locator("#learningDocumentPageInput").press("Enter");
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pageNumber===3);

    await page.locator("#learningDocumentFlowMode").selectOption("vertical");
    await page.locator("#learningDocumentFitMode").selectOption("page");
    await page.locator("#learningDocumentPageInput").fill("1");
    await page.locator("#learningDocumentPageInput").press("Enter");
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pageNumber===1);
    await page.waitForTimeout(450);
    const nativeDelta=await page.locator('[data-reader-page="2"]').evaluate(node=>node.offsetTop);
    await page.locator("#learningDocumentStage").hover();
    await page.mouse.wheel(0,nativeDelta);
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pageNumber===2,{timeout:15000});
    result.text_pdf.interaction_state=await page.evaluate(()=>window.ArborDocumentReader.getState());
    assert.equal(result.text_pdf.interaction_state.flowMode,"vertical");
    assert.equal(result.text_pdf.interaction_state.fitMode,"page");
    assert.ok(result.text_pdf.interaction_state.activeCanvasCount<=3);
    assert.ok(result.text_pdf.interaction_state.rasterBytes<=result.text_pdf.interaction_state.renderCacheByteLimit);
    await page.waitForTimeout(350);
    const pageTextLayers=await page.evaluate(()=>[1,2,3].map(number=>{
      const shell=document.querySelector('[data-reader-page="'+number+'"]');
      const spans=[...shell.querySelectorAll('.av-pdf-text-layer span')];
      return {page:number,spans:spans.length,uniqueBoxes:new Set(spans.map(node=>[node.textContent,node.style.left,node.style.top].join(':'))).size};
    }));
    for(const layer of pageTextLayers){
      assert.ok(layer.spans>0,'rendered neighboring page retains its native text layer: page '+layer.page);
      assert.equal(layer.spans,layer.uniqueBoxes,'activating a cached neighbor must not duplicate text spans: page '+layer.page);
    }
    result.text_pdf.continuous_text_layers=pageTextLayers;

    started=Date.now();
    await page.locator("#learningDocumentUrlInput").fill("https://drive.google.com/file/d/1ArborVitaeDriveFixture00018/view?usp=sharing");
    await page.locator("#learningDocumentOpenUrlButton").click();
    await page.waitForFunction(()=>{
      const state=window.ArborDocumentReader?.getState?.();
      return state?.pdfLoaded===true&&state?.sourceMode==="drive-pdfjs";
    },{timeout:120000});
    result.drive_pdf.open_ms=Date.now()-started;
    started=Date.now();
    await page.locator("#learningDocumentExtractText").click();
    await page.waitForFunction(()=>/Nephrotic syndrome benchmark/i.test(document.getElementById("learningDocumentTextOutput")?.textContent||""),{timeout:60000});
    result.drive_pdf.extract_ms=Date.now()-started;
    result.drive_pdf.native_text=await page.locator("#learningDocumentTextOutput").textContent();
    assert.match(result.drive_pdf.native_text,/Arbor Vitae native text extraction fixture/i);

    started=Date.now();
    await page.locator("#learningDocumentFileInput").setInputFiles(scanPdf);
    await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pdfLoaded===true,{timeout:120000});
    result.scan_pdf.open_ms=Date.now()-started;
    await page.locator("#learningDocumentExtractText").click();
    await page.waitForTimeout(600);
    result.scan_pdf.native_text=(await page.locator("#learningDocumentTextOutput").textContent())||"";
    assert.ok(!/NEPHROTIC SYNDROME PROTEINURIA EDEMA/i.test(result.scan_pdf.native_text.replace(/\s+/g," ")));

    started=Date.now();
    await page.locator("#learningDocumentOcrPage").click();
    await page.waitForFunction(()=>{
      const t=(document.getElementById("learningDocumentTextOutput")?.textContent||"").toUpperCase();
      return t.includes("NEPHROTIC")&&t.includes("PROTEINURIA");
    },{timeout:180000});
    result.scan_pdf.ocr_ms=Date.now()-started;
    result.scan_pdf.ocr_text=await page.locator("#learningDocumentTextOutput").textContent();
    assert.match(result.scan_pdf.ocr_text,/EDEMA/i);
    assert.match(result.scan_pdf.ocr_text,/HYPOALBUMINEMIA/i);

    result.external_runtime_requests=[...new Set(result.external_runtime_requests)].sort();
    result.status="PASS";
    fs.writeFileSync(path.join(out,"document-reader-018-benchmark.json"),JSON.stringify(result,null,2));
    console.log("DOCUMENT_READER_018_BROWSER_BENCHMARK_PASS",JSON.stringify({text_pdf:result.text_pdf,drive_pdf:result.drive_pdf,scan_pdf:result.scan_pdf,external_runtime_requests:result.external_runtime_requests.length}));
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
