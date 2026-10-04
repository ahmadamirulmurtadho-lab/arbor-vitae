const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const {readerHtml,fakePdfJs,BOOK_ID}=require("./PDF_READER_RELIABILITY_039A_browser.cjs");
const root=path.resolve(__dirname,"..");
const out=path.join(root,"qa-local");
fs.mkdirSync(out,{recursive:true});
let source=fs.readFileSync(path.join(root,"public/assets/arbor-document-reader.js"),"utf8");
const inject=(needle,addition)=>{
  assert.ok(source.includes(needle),"trace anchor missing: "+needle);
  source=source.replace(needle,needle+addition);
};
const trace=(event,extra="")=>`window.__raceTrace.push({event:${JSON.stringify(event)},at:performance.now(),renderSerial,sourceMode,libraryOpening,firstPageVisible:libraryFirstPageVisible${extra}});`;
inject('async function render(next=pageNumber,{preserveScroll=false,edge="start",stageAnchor=null}={}){',trace("render-enter",",next"));
if(source.includes('const entry=await buildPageRenderEntry(targetPage,{background:false});')){
  inject('const entry=await buildPageRenderEntry(targetPage,{background:false});',trace("entry-return",",serial,entry:!!entry"));
}else{
  inject('try{entry=await buildPageRenderEntry(targetPage,{background:false,serial});',trace("entry-return",",serial,entry:!!entry"));
}
inject('if(error?.name==="RenderingCancelledException")',"");
source=source.replace('if(error?.name==="RenderingCancelledException")return null;',`if(error?.name==="RenderingCancelledException"){${trace("render-cancelled")}return null;}`);
inject('function markLibraryFirstPageVisible(){',trace("visible-call"));
inject('resizeObserver=new ResizeObserver(()=>{',trace("resize-callback"));
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  res.setHeader("Cache-Control","no-store");
  if(url.pathname==="/reader-test"){res.setHeader("Content-Type","text/html");return res.end(readerHtml());}
  res.setHeader("Content-Type","text/javascript");
  if(url.pathname==="/assets/vendor/pdfjs/pdf.min.mjs")return res.end(fakePdfJs);
  if(url.pathname==="/assets/arbor-document-reader.js")return res.end(source);
  res.writeHead(404);res.end();
});
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch({headless:true});
  const report={classification:"INCONCLUSIVE",iterations:[]};
  try{
    for(let i=0;i<Number(process.env.PDF039_ITERATIONS||1);i++){
      const page=await browser.newPage();
      await page.addInitScript(()=>{
        window.__raceTrace=[];
        window.ResizeObserver=class{
          constructor(callback){window.__forceResize=()=>callback([]);}
          observe(){} disconnect(){} unobserve(){}
        };
      });
      await page.goto("http://127.0.0.1:"+server.address().port+"/reader-test?scenario=slow");
      await page.evaluate(id=>{
        window.__openResult={settled:false};
        const started=performance.now();
        window.ArborDocumentReader.openLibraryBook(id,{id,title:"Slow forced resize fixture"}).then(value=>{
          window.__openResult={settled:true,value,wallMs:performance.now()-started};
        });
      },BOOK_ID);
      await page.waitForFunction(()=>window.__PDF039RenderCount===1);
      await page.evaluate(()=>window.__forceResize());
      await page.waitForFunction(()=>window.__PDF039RenderCount===2);
      await page.waitForTimeout(250);
      const premature=await page.evaluate(()=>({result:window.__openResult,state:window.ArborDocumentReader.getState(),trace:window.__raceTrace,renderCount:window.__PDF039RenderCount,cancelCount:window.__PDF039CancelCount}));
      report.iterations.push(premature);
      if(premature.result.settled&&premature.result.value===true&&!premature.state.firstPageVisible){
        report.classification="CONFIRMED";
        fs.writeFileSync(path.join(out,"PDF_RENDER_RACE_039.json"),JSON.stringify(report,null,2));
      }
      assert.equal(premature.result.settled,false,"cancelled first render must not settle opening before replacement paint");
      await page.waitForFunction(()=>window.__openResult.settled,{},{timeout:35000});
      const final=await page.evaluate(()=>({result:window.__openResult,state:window.ArborDocumentReader.getState(),trace:window.__raceTrace}));
      report.iterations[i].final=final;
      assert.equal(final.result.value,true);
      assert.equal(final.state.libraryDiagnostic.result,"success");
      assert.equal(final.state.libraryDiagnostic.errorCode,"");
      assert.ok(final.result.wallMs>=31500&&final.result.wallMs<38000);
      assert.equal(final.state.firstPageVisible,true);
      await page.close();
      console.log("PDF_RENDER_RACE_039 iteration "+(i+1)+" PASS");
    }
    report.classification="REGRESSION_PASS";
    fs.writeFileSync(path.join(out,"PDF_RENDER_RACE_039.json"),JSON.stringify(report,null,2));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
