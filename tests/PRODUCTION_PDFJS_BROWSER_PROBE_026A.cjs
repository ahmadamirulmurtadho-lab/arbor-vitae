const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");

const live=process.env.LIVE_URL||"https://acms-companion-neon-preview.acmsreports.workers.dev/";
const out=path.resolve("qa-local");
fs.mkdirSync(out,{recursive:true});

(async()=>{
  const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--no-zygote"]});
  const result={live_url:live,reader:{},module:{},worker:{}};
  try{
    const context=await browser.newContext({serviceWorkers:"block"});
    const page=await context.newPage();
    page.setDefaultTimeout(90000);
    const response=await page.goto(live,{waitUntil:"domcontentloaded"});
    result.page_status=response?.status()||0;
    await page.waitForFunction(()=>window.ArborDocumentReader?.version,{timeout:90000});
    result.reader.version=await page.evaluate(()=>window.ArborDocumentReader?.version||"");
    assert.match(result.reader.version,/^arbor-document-reader-\d+[a-z]*$/);

    result.module=await page.evaluate(async()=>{
      const url=new URL("/assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205",location.href).href;
      const fetchResponse=await fetch(url,{cache:"no-store"});
      const headers={
        content_type:fetchResponse.headers.get("content-type")||"",
        cache_control:fetchResponse.headers.get("cache-control")||"",
        content_length:fetchResponse.headers.get("content-length")||""
      };
      let imported={ok:false};
      try{
        const module=await import(url);
        imported={ok:Boolean(module?.getDocument),version:String(module?.version||"")};
      }catch(error){
        imported={ok:false,name:String(error?.name||""),message:String(error?.message||error),stack:String(error?.stack||"").slice(0,1200)};
      }
      return {url,status:fetchResponse.status,headers,imported};
    });
    assert.equal(result.module.status,200);
    assert.match(result.module.headers.content_type,/javascript|ecmascript/i);
    assert.equal(result.module.imported.ok,true);
    assert.equal(result.module.imported.version,"5.6.205");

    result.worker=await page.evaluate(async()=>{
      const url=new URL("/assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205",location.href).href;
      const r=await fetch(url,{cache:"no-store"});
      return {url,status:r.status,content_type:r.headers.get("content-type")||"",size:Number(r.headers.get("content-length")||0)};
    });
    assert.equal(result.worker.status,200);
    assert.match(result.worker.content_type,/javascript|ecmascript/i);

    result.status="PASS";
    fs.writeFileSync(path.join(out,"production-pdfjs-browser-probe-026a.json"),JSON.stringify(result,null,2));
    console.log("PRODUCTION_PDFJS_BROWSER_PROBE_026A_PASS",JSON.stringify(result));
    await context.close();
  }finally{
    await browser.close();
  }
})().catch(error=>{
  const failure={status:"FAIL",message:String(error?.message||error),stack:String(error?.stack||"")};
  fs.writeFileSync(path.join(out,"production-pdfjs-browser-probe-026a-failure.json"),JSON.stringify(failure,null,2));
  console.error("PRODUCTION_PDFJS_BROWSER_PROBE_026A_FAIL",failure);
  process.exitCode=1;
});