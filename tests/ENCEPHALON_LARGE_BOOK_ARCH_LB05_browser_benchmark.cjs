/* ARCH-LB05 — Encephalon real browser large-book benchmark.
   Uses sparse virtual PDF fixtures served through HTTP Range.
   No copyrighted book and no 100 MiB–1 GiB binary is stored in the repository. */
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");

const root=path.resolve(__dirname,"..");
const out=process.env.ARCH_LB05_OUTPUT||path.join(root,"qa-local","arch-lb05");
const appSource=fs.readFileSync(path.join(root,"public/assets/app.js"),"utf8");
const hook=`
  loadAllData=async()=>{};
  window.__archLB05={learning:()=>openLearningWorkspace()};
`;
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".json":"application/json"};
const MIB=1024*1024;
const GIB=1024*MIB;
const CHUNK=64*1024;
const MAX_BENCH_RANGE=16*MIB;
const BOOKS=[
  {name:"100 MiB",id:"11111111-1111-4111-8111-111111110100",bytes:100*MIB},
  {name:"350 MiB",id:"11111111-1111-4111-8111-111111110350",bytes:350*MIB},
  {name:"700 MiB",id:"11111111-1111-4111-8111-111111110700",bytes:700*MIB},
  {name:"1 GiB",id:"11111111-1111-4111-8111-111111111024",bytes:GIB}
];
const FAILURE={name:"700 MiB forced upstream failure",id:"11111111-1111-4111-8111-111111119700",bytes:700*MIB,fail:true};

function align(value){return Math.floor(value/CHUNK)*CHUNK;}
function makeObject(id,body){
  return Buffer.from(`${id} 0 obj\n${body}\nendobj\n`,"ascii");
}
function pageObject(contentsId){
  return `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentsId} 0 R >>`;
}
function streamObject(text){
  const stream=Buffer.from(`q\n0.90 g\n72 72 468 648 re\nf\nQ\n% ${text}\n`,"ascii");
  return Buffer.concat([
    Buffer.from(`<< /Length ${stream.length} >>\nstream\n`,"ascii"),
    stream,
    Buffer.from("endstream","ascii")
  ]).toString("ascii");
}
function sparsePdf(totalBytes){
  assert.ok(totalBytes>=100*MIB);
  const offsets={};
  const segments=[];
  let prefix=Buffer.from("%PDF-1.7\n% Arbor Vitae ARCH-LB05 sparse fixture\n","ascii");
  const appendObject=(id,body)=>{
    offsets[id]=prefix.length;
    prefix=Buffer.concat([prefix,makeObject(id,body)]);
  };

  // Keep the complete 3-page document payload compact at the beginning.
  // The large logical address space is intentional whitespace before the
  // canonical xref/trailer at EOF. This isolates the question ARCH-LB05 needs
  // to answer first: whether PDF.js can open a 100 MiB–1 GiB logical source
  // via Range without downloading the logical file body.
  appendObject(1,"<< /Type /Catalog /Pages 2 0 R >>");
  appendObject(2,"<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>");
  appendObject(3,pageObject(6));
  appendObject(4,pageObject(7));
  appendObject(5,pageObject(8));
  appendObject(6,streamObject("ARCH-LB05 PAGE ONE"));
  appendObject(7,streamObject("ARCH-LB05 PAGE TWO"));
  appendObject(8,streamObject("ARCH-LB05 PAGE THREE"));
  segments.push({start:0,buffer:prefix});

  const buildTail=xrefOffset=>Buffer.from([
    "xref",
    "0 9",
    "0000000000 65535 f ",
    ...Array.from({length:8},(_,index)=>String(offsets[index+1]).padStart(10,"0")+" 00000 n "),
    "trailer",
    "<< /Size 9 /Root 1 0 R >>",
    "startxref",
    String(xrefOffset),
    "%%EOF",
    ""
  ].join("\n"),"ascii");
  let xrefOffset=totalBytes-1024,tail=buildTail(totalBytes-1024);
  for(let attempt=0;attempt<8;attempt++){
    const nextOffset=totalBytes-tail.length;
    if(nextOffset===xrefOffset)break;
    xrefOffset=nextOffset;
    tail=buildTail(xrefOffset);
  }
  assert.equal(xrefOffset+tail.length,totalBytes,"xref/EOF tail must terminate at logical EOF");
  assert.ok(xrefOffset>prefix.length+CHUNK,"logical sparse region must remain large");
  assert.ok(tail.length<1024,"xref tail must remain inside the final 1 KiB");
  segments.push({start:xrefOffset,buffer:tail});
  segments.sort((a,b)=>a.start-b.start);

  function slice(start,end){
    const length=end-start+1;
    if(length<1||length>MAX_BENCH_RANGE)throw Object.assign(Error("BENCH_RANGE_TOO_LARGE"),{length});
    const output=Buffer.alloc(length,0x20);
    for(const segment of segments){
      const segStart=segment.start,segEnd=segment.start+segment.buffer.length-1;
      const from=Math.max(start,segStart),to=Math.min(end,segEnd);
      if(from>to)continue;
      segment.buffer.copy(output,from-start,from-segStart,to-segStart+1);
    }
    return output;
  }
  return {totalBytes,segments,slice};
}

const fixtures=new Map();
for(const book of [...BOOKS,FAILURE]){
  fixtures.set(book.id,{...book,pdf:book.fail?null:sparsePdf(book.bytes),stats:{
    requests:0,rangeRequests:0,rangeBytes:0,fullRequests:0,fullBytes:0,
    authMissing:0,oversizedRangeRequests:0,ranges:[]
  }});
}
function fixtureStats(id){return fixtures.get(id)?.stats;}

function parseRange(value,total){
  const match=String(value||"").match(/^bytes=(\d+)-(\d*)$/i);
  if(!match)return null;
  const start=Number(match[1]);
  let end=match[2]?Number(match[2]):Math.min(total-1,start+CHUNK-1);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=total)return null;
  end=Math.min(end,total-1);
  return {start,end,length:end-start+1};
}

const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");
  const contentMatch=url.pathname.match(/^\/api\/learning\/library\/books\/([0-9a-f-]{36})\/content$/i);
  if(contentMatch){
    const fixture=fixtures.get(contentMatch[1].toLowerCase());
    if(!fixture){res.writeHead(404);return res.end("missing");}
    const stats=fixture.stats;
    stats.requests++;
    if(String(req.headers.authorization||"")!=="Bearer arch-lb05-benchmark")stats.authMissing++;
    if(fixture.fail){
      res.writeHead(503,{"Content-Type":"application/json","Cache-Control":"no-store"});
      return res.end(JSON.stringify({error:{code:"LIBRARY_SOURCE_UPSTREAM_FAILED"}}));
    }
    const total=fixture.bytes;
    const common={
      "Content-Type":"application/pdf",
      "Accept-Ranges":"bytes",
      "Cache-Control":"private, no-store, max-age=0",
      "ETag":`"arch-lb05-${fixture.id}"`,
      "X-Content-Type-Options":"nosniff",
      "Content-Encoding":"identity"
    };
    if(req.method==="HEAD"){
      res.writeHead(200,{...common,"Content-Length":String(total)});
      return res.end();
    }
    const rangeHeader=String(req.headers.range||"");
    if(rangeHeader){
      const range=parseRange(rangeHeader,total);
      if(!range){
        res.writeHead(416,{...common,"Content-Range":`bytes */${total}`});
        return res.end();
      }
      if(range.length>MAX_BENCH_RANGE){
        stats.oversizedRangeRequests++;
        res.writeHead(416,{...common,"Content-Range":`bytes */${total}`});
        return res.end();
      }
      const body=fixture.pdf.slice(range.start,range.end);
      stats.rangeRequests++;
      stats.rangeBytes+=body.length;
      if(stats.ranges.length<80)stats.ranges.push([range.start,range.end]);
      res.writeHead(206,{...common,
        "Content-Length":String(body.length),
        "Content-Range":`bytes ${range.start}-${range.end}/${total}`
      });
      return res.end(body);
    }

    // Mirror the production origin contract: initial request may be 200 with
    // Accept-Ranges and the logical full Content-Length. Only one chunk is
    // emitted; PDF.js should cancel it after discovering Range support.
    stats.fullRequests++;
    res.writeHead(200,{...common,"Content-Length":String(total)});
    res.flushHeaders?.();
    const first=fixture.pdf.slice(0,Math.min(CHUNK,total)-1);
    stats.fullBytes+=first.length;
    res.write(first);
    const safety=setTimeout(()=>{if(!res.destroyed)res.destroy();},10000);
    const clear=()=>clearTimeout(safety);
    req.once("close",clear);
    res.once("close",clear);
    return;
  }

  const pathname=url.pathname;
  const file=path.join(root,"public",pathname==="/"?"index.html":pathname);
  if(!file.startsWith(path.join(root,"public")+path.sep)){res.writeHead(403);return res.end();}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader("Content-Type",mime[path.extname(file)]||"application/octet-stream");
  const body=pathname==="/assets/app.js"
    ? appSource.replace("  init();",hook+"\n  init();")
    : fs.readFileSync(file);
  res.end(body);
});

const user={id:"00000000-0000-4000-8000-000000000505",email:"arch-lb05@example.test",user_metadata:{}};
const session=()=>({access_token:"fixture-access",refresh_token:"fixture-refresh",expires_at:Math.floor(Date.now()/1000)+3600,user});

async function heapSnapshot(cdp){
  const heap=await cdp.send("Runtime.getHeapUsage");
  return {
    used_js_heap_bytes:Math.round(heap.usedSize||0),
    total_js_heap_bytes:Math.round(heap.totalSize||0),
    embedder_heap_bytes:Math.round(heap.embedderHeapUsedSize||0),
    backing_storage_bytes:Math.round(heap.backingStorageSize||0)
  };
}
function delta(after,before){return Math.round((after||0)-(before||0));}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const launchOptions={headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-zygote"]};
  if(process.env.ARCH_LB05_CHROME_BIN)launchOptions.executablePath=process.env.ARCH_LB05_CHROME_BIN;
  const browser=await chromium.launch(launchOptions);
  const result={
    work_package:"ARCH-LB05",
    fixture_kind:"sparse-virtual-pdf-over-real-http-range",
    note:"Logical large PDFs are synthesized on demand; repository and runner never store a 100 MiB–1 GiB fixture file.",
    reader_version:null,
    cases:[],
    failure_case:null,
    thresholds:{
      max_logical_book_bytes:GIB,
      full_buffer_ceiling_bytes:100*MIB,
      max_benchmark_range_bytes:MAX_BENCH_RANGE
    }
  };
  try{
    const context=await browser.newContext({viewport:{width:1100,height:900},serviceWorkers:"block"});
    await context.route("**/*",async route=>{
      const req=route.request(),u=new URL(req.url());
      const reply=(body,code=200)=>route.fulfill({status:code,contentType:"application/json",body:JSON.stringify(body)});
      if(u.pathname.startsWith("/auth/v1/")){
        if(u.pathname==="/auth/v1/token")return reply(session());
        if(u.pathname==="/auth/v1/logout")return route.fulfill({status:204});
        return reply(user);
      }
      if(u.origin!==base)return route.continue();
      if(/^\/api\/learning\/library\/books\/[0-9a-f-]{36}\/content$/i.test(u.pathname))return route.continue();
      if(u.pathname==="/api/access/status")return reply({ok:true,access:{allowed:true,status:"ACTIVE",administrator:false,display_name:"ARCH-LB05",services:{acms:{allowed:true},learning:{allowed:true}}}});
      if(u.pathname==="/api/payment/config")return reply({ok:true,access:{allowed:true,status:"ACTIVE",services:{acms:{allowed:true},learning:{allowed:true}}},config:{title:"Fixture"},policy:{auto_activation_enabled:false}});
      if(u.pathname==="/api/learning/catalog")return reply({ok:true,version:"arbor-vitae.learning-catalog.v1",catalog:{version:"arbor-vitae.learning-catalog.v1",blocks:[{id:"foundation-medicine-1",name:"Foundation Medicine I",active:true,order:10,subjects:[]}]}});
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
    result.reader_version=await page.evaluate(()=>window.ArborDocumentReader?.version||"");
    assert.equal(result.reader_version,"arbor-document-reader-033");

    const sizes=Object.fromEntries([...BOOKS,FAILURE].map(book=>[book.id,book.bytes]));
    await page.evaluate(({sizes})=>{
      const original=window.ACMS_APP_BRIDGE||{};
      window.__archLB05FullBufferCalls=0;
      window.__archLB05Sizes=sizes;
      window.ACMS_APP_BRIDGE=Object.freeze({
        ...original,
        requestLearningLibraryDocument:async(bookId,load)=>load({
          url:`/api/learning/library/books/${String(bookId).toLowerCase()}/content`,
          httpHeaders:{Authorization:"Bearer arch-lb05-benchmark"},
          withCredentials:true
        }),
        requestLearningLibraryContentInfo:async bookId=>{
          const totalBytes=Number(window.__archLB05Sizes[String(bookId).toLowerCase()]||0);
          return Object.freeze({totalBytes,fullBufferAllowed:totalBytes>0&&totalBytes<=100*1024*1024});
        },
        requestLearningLibraryPdfBytes:async()=>{
          window.__archLB05FullBufferCalls++;
          throw Object.assign(new Error("ARCH_LB05_FULL_BUFFER_FORBIDDEN"),{code:"LIBRARY_FULL_BUFFER_FORBIDDEN"});
        }
      });
    },{sizes});

    const cdp=await context.newCDPSession(page);
    await cdp.send("Runtime.enable");

    for(const book of BOOKS){
      await page.evaluate(()=>window.ArborDocumentReader.close());
      const before=await heapSnapshot(cdp);
      const openedAt=Date.now();
      const opened=await page.evaluate(id=>window.ArborDocumentReader.openLibraryBook(id),book.id);
      const ttFirstPageMs=Date.now()-openedAt;
      if(!opened){
        const failureStatus=await page.locator("#learningDocumentStatus").textContent().catch(()=>"");
        console.error("ARCH_LB05_OPEN_FAILURE",JSON.stringify({
          book:book.name,
          logical_bytes:book.bytes,
          elapsed_ms:ttFirstPageMs,
          reader_status:String(failureStatus||"").trim(),
          server_stats:fixtureStats(book.id)
        }));
      }
      assert.equal(opened,true,`${book.name} must open through canonical Reader`);
      await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pdfLoaded===true&&window.ArborDocumentReader?.getState?.().pageNumber===1);
      const afterFirst=await heapSnapshot(cdp);
      const beforeJumpStats={...fixtureStats(book.id)};
      const jumpAt=Date.now();
      await page.locator("#learningDocumentPageInput").fill("3");
      await page.locator("#learningDocumentPageInput").press("Enter");
      await page.waitForFunction(()=>window.ArborDocumentReader?.getState?.().pageNumber===3,{timeout:30000});
      const pageJumpMs=Date.now()-jumpAt;
      const afterJump=await heapSnapshot(cdp);
      const stats=fixtureStats(book.id);
      const fullBufferCalls=await page.evaluate(()=>window.__archLB05FullBufferCalls||0);

      assert.ok(stats.requests>0,`${book.name} must request protected content`);
      assert.ok(stats.rangeRequests>0,`${book.name} must use HTTP Range`);
      assert.equal(stats.authMissing,0,`${book.name} content requests must retain Authorization`);
      assert.equal(stats.oversizedRangeRequests,0,`${book.name} must not request an oversized benchmark range`);
      assert.equal(fullBufferCalls,0,`${book.name} must not enter browser full-buffer recovery`);
      assert.ok(stats.rangeBytes<32*MIB,`${book.name} should not transfer tens of MiB for first-page + page-3 benchmark`);

      result.cases.push({
        name:book.name,
        logical_bytes:book.bytes,
        tt_first_page_ms:ttFirstPageMs,
        page_3_jump_ms:pageJumpMs,
        requests:stats.requests,
        range_requests:stats.rangeRequests,
        range_bytes:stats.rangeBytes,
        initial_full_requests:stats.fullRequests,
        initial_full_bytes_emitted:stats.fullBytes,
        page_jump_new_range_requests:stats.rangeRequests-(beforeJumpStats.rangeRequests||0),
        page_jump_new_range_bytes:stats.rangeBytes-(beforeJumpStats.rangeBytes||0),
        js_heap_before_bytes:before.used_js_heap_bytes,
        js_heap_after_first_page_bytes:afterFirst.used_js_heap_bytes,
        js_heap_after_page_3_bytes:afterJump.used_js_heap_bytes,
        js_heap_first_page_delta_bytes:delta(afterFirst.used_js_heap_bytes,before.used_js_heap_bytes),
        js_heap_page_3_delta_bytes:delta(afterJump.used_js_heap_bytes,afterFirst.used_js_heap_bytes),
        ranges:stats.ranges
      });
    }

    await page.evaluate(()=>window.ArborDocumentReader.close());
    const failAt=Date.now();
    await page.evaluate(id=>{
      window.__archLB05FailureResult={settled:false};
      window.ArborDocumentReader.openLibraryBook(id).then(opened=>{
        window.__archLB05FailureResult={settled:true,opened};
      });
    },FAILURE.id);
    await page.locator("#learningDocumentRecoveryConsent").waitFor({state:"visible",timeout:15000});
    assert.equal(await page.evaluate(()=>window.__archLB05FailureResult.settled),false,"oversized recovery must await a user decision");
    assert.equal(await page.locator("#learningDocumentRecoveryFull").isVisible(),false,"700 MiB failure must not offer forced full recovery");
    const failureMessage=await page.locator("#learningDocumentRecoveryMessage").textContent();
    assert.match(String(failureMessage||""),/Streaming belum berhasil/i);
    assert.match(String(failureMessage||""),/melewati batas aman/i);
    assert.match(String(failureMessage||""),/tidak akan memaksa seluruh file masuk ke memori/i);
    assert.equal(await page.evaluate(()=>window.__archLB05FullBufferCalls||0),0,"decision UI must not fetch the whole file");
    await page.locator("#learningDocumentRecoveryBack").click();
    await page.waitForFunction(()=>window.__archLB05FailureResult.settled,{},{timeout:5000});
    const failureOpened=await page.evaluate(()=>window.__archLB05FailureResult.opened);
    const failureMs=Date.now()-failAt;
    const failureStats=fixtureStats(FAILURE.id);
    const failureFullBufferCalls=await page.evaluate(()=>window.__archLB05FullBufferCalls||0);
    assert.equal(failureOpened,false,"forced upstream failure must fail closed");
    assert.equal(failureFullBufferCalls,0,"large failure must never enter full-file recovery");
    assert.equal(failureStats.authMissing,0,"failure path must retain Authorization");
    result.failure_case={
      name:FAILURE.name,
      logical_bytes:FAILURE.bytes,
      elapsed_ms:failureMs,
      requests:failureStats.requests,
      range_requests:failureStats.rangeRequests,
      full_buffer_calls:failureFullBufferCalls,
      recovery_action:"back",
      final_message:String(failureMessage||"").trim()
    };

    result.status="PASS";
    fs.writeFileSync(path.join(out,"arch-lb05-large-book-benchmark.json"),JSON.stringify(result,null,2));
    const summary={
      status:result.status,
      reader_version:result.reader_version,
      cases:result.cases.map(item=>({
        name:item.name,
        tt_first_page_ms:item.tt_first_page_ms,
        page_3_jump_ms:item.page_3_jump_ms,
        range_requests:item.range_requests,
        range_bytes:item.range_bytes,
        js_heap_first_page_delta_bytes:item.js_heap_first_page_delta_bytes,
        js_heap_page_3_delta_bytes:item.js_heap_page_3_delta_bytes
      })),
      failure_case:result.failure_case
    };
    fs.writeFileSync(path.join(out,"arch-lb05-summary.json"),JSON.stringify(summary,null,2));
    console.log("ARCH_LB05_LARGE_BOOK_BENCHMARK_PASS",JSON.stringify(summary));
    await cdp.detach();
    await context.close();
  } finally {
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{
  console.error(error);
  try{fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,"arch-lb05-error.txt"),String(error?.stack||error));}catch{}
  server.close();
  process.exitCode=1;
});
