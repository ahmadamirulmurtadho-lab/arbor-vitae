const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {server,readerHtml,fakePdfJs,BOOK_ID}=require('./PDF_READER_RELIABILITY_039A_browser.cjs');

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true});
  const report={fixture:'synthetic 60-page PDF.js contract',profiles:[]};
  try{
    for(const width of process.env.PDF040_WIDTH?[Number(process.env.PDF040_WIDTH)]:[360,390,1280]){
      const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<720});
      await page.route('**/reader-test*',route=>route.fulfill({contentType:'text/html',body:readerHtml().replace('</head>',width<720?'<link rel="stylesheet" href="/assets/arbor-document-reader.css"></head>':'<link rel="stylesheet" href="/assets/arbor-document-reader.css"><style>#learningDocumentReader.library-reading-view{display:block;position:static;inset:auto;height:auto}#learningDocumentReader.library-reading-view #learningDocumentStage{width:100%;height:550px;box-sizing:border-box;padding:6px}.learning-document-page-shell{margin-bottom:16px}</style></head>').replace('id="learningDocumentStage"','id="learningDocumentStage" class="learning-document-stage"')}));
      await page.route('**/assets/vendor/pdfjs/pdf.min.mjs*',route=>route.fulfill({contentType:'text/javascript',body:fakePdfJs.replace('numPages:1','numPages:60').replace('async getPage(){','async getPage(pageNo){').replace('const delay=scenario===','const delay=globalThis.__slowPages&&pageNo>1?700:scenario===')}));
      await page.goto('http://127.0.0.1:'+server.address().port+'/reader-test');
      assert.equal(await page.evaluate(id=>ArborDocumentReader.openLibraryBook(id),BOOK_ID),true);
      await page.waitForTimeout(450);
      assert.equal(await page.locator('.learning-document-page-shell').count(),60);
      const initial=await page.evaluate(()=>{const stage=document.getElementById('learningDocumentStage'),style=getComputedStyle(stage),workspace=document.querySelector('.learning-document-workspace');return {state:ArborDocumentReader.getState(),top:stage.scrollTop,touch:style.touchAction,overflowY:style.overflowY,stageHeight:stage.clientHeight,scrollHeight:stage.scrollHeight,workspaceHeight:workspace?.clientHeight||0};});
      assert.ok(initial.touch==='manipulation'||initial.touch.includes('pan-y'),'CSS must permit native vertical touch scrolling');
      if(width<720){assert.ok(initial.stageHeight>120,'production mobile stage must retain a usable scroll viewport');assert.ok(initial.workspaceHeight>=initial.stageHeight,'mobile workspace must contain the native scroll stage');assert.ok(initial.scrollHeight>initial.stageHeight,'continuous pages must overflow the mobile stage');assert.ok(['auto','scroll'].includes(initial.overflowY),'mobile stage must own vertical scrolling');}
      const prevented=await page.evaluate(()=>{const event=new WheelEvent('wheel',{deltaY:100,cancelable:true});document.getElementById('learningDocumentStage').dispatchEvent(event);return event.defaultPrevented;});
      assert.equal(prevented,false,'continuous mode must not consume vertical wheel');
      const stage=page.locator('#learningDocumentStage');
      await stage.hover();
      const measured=await page.evaluate(()=>{window.__frames=[];window.__running=true;let last=performance.now();const step=now=>{__frames.push(now-last);last=now;if(__running)requestAnimationFrame(step);};requestAnimationFrame(step);return document.querySelector('[data-reader-page="3"]').offsetTop;});
      await page.mouse.wheel(0,measured);
      await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===3);
      const after=await page.evaluate(()=>({state:ArborDocumentReader.getState(),top:document.getElementById('learningDocumentStage').scrollTop}));
      assert.ok(after.top>0);assert.ok(after.state.activeCanvasCount<=7);
      assert.ok(after.state.rasterBytes<=after.state.renderCacheByteLimit);
      assert.equal(await page.locator('#learningDocumentPageInput').inputValue(),'3');
      await page.locator('#learningDocumentPageInput').fill('38');await page.locator('#learningDocumentPageInput').dispatchEvent('change');
      if(process.env.PDF040_TRACE){await page.waitForTimeout(500);console.log(await page.evaluate(()=>({state:ArborDocumentReader.getState(),top:document.getElementById('learningDocumentStage').scrollTop,height:document.getElementById('learningDocumentStage').clientHeight,p38:{top:document.querySelector('[data-reader-page="38"]').offsetTop,height:document.querySelector('[data-reader-page="38"]').offsetHeight,paint:document.querySelector('[data-reader-page="38"]').dataset.painted}})));}
      await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===38&&document.querySelector('[data-reader-page="38"]').dataset.painted);
      await page.waitForTimeout(200);
      const anchorBefore=await page.evaluate(()=>{const s=document.querySelector('[data-reader-page="38"]'),v=document.getElementById('learningDocumentStage');return (v.scrollTop+v.clientHeight/2-s.offsetTop)/s.offsetHeight;});
      await page.locator('#learningDocumentZoomIn').click();await page.waitForTimeout(400);
      const anchorAfter=await page.evaluate(()=>{const s=document.querySelector('[data-reader-page="38"]'),v=document.getElementById('learningDocumentStage');return (v.scrollTop+v.clientHeight/2-s.offsetTop)/s.offsetHeight;});
      assert.ok(Math.abs(anchorBefore-anchorAfter)<.02,'zoom must preserve page-relative reading anchor');
      await page.evaluate(()=>{const v=document.getElementById('learningDocumentStage');v.scrollTop=document.querySelector('[data-reader-page="55"]').offsetTop;});
      await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===55);
      await page.waitForTimeout(450);
      const final=await page.evaluate(()=>{__running=false;const s=ArborDocumentReader.getState();return {activePage:s.pageNumber,activeCanvasCount:s.activeCanvasCount,rasterBytes:s.rasterBytes,limit:s.renderCacheByteLimit,cachePages:s.renderCachePages,wanted:s.viewportPagesWanted,frames:__frames,offscreenCanvas:!!document.querySelector('[data-reader-page="1"] canvas')};});
      assert.equal(final.offscreenCanvas,false);assert.ok(final.activeCanvasCount<=7);assert.ok(final.activeCanvasCount<=final.wanted.length);assert.ok(final.rasterBytes<=final.limit);assert.ok(final.cachePages.length<=7);assert.ok(final.cachePages.every(n=>final.wanted.includes(n)));
      const frames=final.frames.sort((a,b)=>a-b);delete final.frames;
      if(width<720){
        const box=await stage.boundingBox(),session=await page.context().newCDPSession(page),top=await stage.evaluate(n=>n.scrollTop);
        await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height-40}]});
        for(let i=1;i<=12;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height-40-i*30}]});await page.waitForTimeout(16);}
        // Finish the pan with a stationary finger so its compositor fling does
        // not overlap the separate wheel/rapid-scroll cancellation scenario.
        await page.waitForTimeout(250);
        await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForFunction(previous=>document.getElementById('learningDocumentStage').scrollTop>previous+150,top);
        final.nativeTouchScrolled=true;await page.waitForTimeout(700);
      }
      await page.evaluate(()=>{__slowPages=true;document.getElementById('learningDocumentStage').scrollTop=document.querySelector('[data-reader-page="20"]').offsetTop;});
      await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===20);
      await page.waitForTimeout(50);
      const fastStart=Date.now();
      await page.evaluate(()=>{window.__scrollWrites040=[];window.__scrollFrames040=[];const descriptor=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');Object.defineProperty(Element.prototype,'scrollTop',{configurable:true,get:descriptor.get,set:function(value){if(this.id==='learningDocumentStage')__scrollWrites040.push({value,at:performance.now(),caller:new Error().stack});return descriptor.set.call(this,value);}});let count=0;const sample=()=>{__scrollFrames040.push(document.getElementById('learningDocumentStage').scrollTop);if(++count<90)requestAnimationFrame(sample);};requestAnimationFrame(sample);});
      await page.evaluate(()=>{document.getElementById('learningDocumentStage').scrollTop=document.querySelector('[data-reader-page="40"]').offsetTop;});
      await page.waitForFunction(()=>ArborDocumentReader.getState().pageNumber===40);
      const responsiveness=await page.evaluate(()=>({painted:!!document.querySelector('[data-reader-page="40"]').dataset.painted,cancelled:__PDF039CancelCount||0,top:document.getElementById('learningDocumentStage').scrollTop}));
      assert.equal(responsiveness.painted,false,'native viewport and toolbar must move while the slow page render is pending');
      assert.ok(responsiveness.cancelled>0,'rapid scrolling cancels stale render work');
      final.slowVisibleInputMs=Date.now()-fastStart;
      await page.waitForTimeout(100);
      await page.evaluate(()=>{window.__nativeWheel040=[];document.getElementById('learningDocumentStage').addEventListener('wheel',event=>__nativeWheel040.push({delta:event.deltaY,prevented:event.defaultPrevented}),{passive:true});});
      await stage.hover();await page.mouse.wheel(0,65);
      if(process.env.PDF040_TRACE){await page.waitForTimeout(150);console.log('PDF040_NATIVE_PENDING',await page.evaluate(before=>{const v=document.getElementById('learningDocumentStage'),s=ArborDocumentReader.getState(),shell=document.querySelector('[data-reader-page="40"]'),r=v.getBoundingClientRect();return {before,top:v.scrollTop,active:s.pageNumber,shellTop:shell.offsetTop,shellHeight:shell.offsetHeight,painted:!!shell.dataset.painted,touchAction:getComputedStyle(v).touchAction,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.tagName,hitId:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id,rect:{x:r.x,y:r.y,w:r.width,h:r.height},wheels:__nativeWheel040};},responsiveness.top));}
      await page.waitForFunction(before=>document.getElementById('learningDocumentStage').scrollTop>before+40,responsiveness.top).catch(async error=>{
        console.error('PDF040_WHEEL_DELIVERY_TRACE',await page.evaluate(before=>({before,top:document.getElementById('learningDocumentStage').scrollTop,page:ArborDocumentReader.getState().pageNumber,wheels:__nativeWheel040,bodyTop:document.scrollingElement.scrollTop,writes:__scrollWrites040,frames:__scrollFrames040}),responsiveness.top));
        throw error;
      });
      const latestNativeTop=await stage.evaluate(n=>n.scrollTop);
      await page.waitForFunction(()=>!!document.querySelector('[data-reader-page="40"]').dataset.painted);
      await page.waitForTimeout(60);
      const paintedNativeTop=await stage.evaluate(n=>n.scrollTop);
      assert.ok(Math.abs(paintedNativeTop-latestNativeTop)<3,'finishing a render must not rewind native scrolling that happened while it was pending; rewind='+Math.abs(paintedNativeTop-latestNativeTop)+'px');
      final.paintScrollRewindPx=Math.abs(paintedNativeTop-latestNativeTop);
      final.slowVisiblePaintMs=Date.now()-fastStart;final.staleCancelled=responsiveness.cancelled;
      final.placeholderMovedBeforePaint=true;
      report.profiles.push({width,...final,frameSamples:frames.length,frameP95Ms:frames[Math.floor(frames.length*.95)]||0,maxFrameMs:frames.at(-1)||0,zoomAnchorError:Math.abs(anchorBefore-anchorAfter),nativeWheelPrevented:prevented});
      await page.evaluate(()=>ArborDocumentReader.close());assert.equal(await page.locator('.learning-document-page-shell').count(),0);
      await page.close();console.log('PDF_CONTINUOUS_SCROLL_040 '+width+' PASS');
    }
    fs.mkdirSync(path.join(__dirname,'../qa-local'),{recursive:true});
    fs.writeFileSync(path.join(__dirname,'../qa-local/PDF_CONTINUOUS_SCROLL_040.json'),JSON.stringify(report,null,2));
  }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
