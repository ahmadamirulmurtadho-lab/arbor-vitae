import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {chromium} from 'playwright';
const A='11111111-1111-4111-8111-111111111111';
test('061 Learning shell is stable across short/loading/full panels; mobile navigation stays at viewport bottom and Companion cannot escape services',async()=>{
  let html=(await readFile('public/index.html','utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
  html=html.replace('</body>',`<script>
    window.owner=${JSON.stringify(A)};window.ACMS_APP_BRIDGE={getCurrentUser:()=>owner?{id:owner}:null,isDemoMode:()=>false};
    window.showSurface=id=>{for(const view of document.querySelectorAll('.center-screen,#appView,#launcherView,#learningWorkspaceView,#learningActivationView'))view.classList.add('hidden');document.getElementById(id).classList.remove('hidden');};
    window.showLearningPanel=id=>{for(const panel of document.querySelectorAll('#learningWorkspaceView .arbor-learning-panel'))panel.classList.toggle('hidden',panel.id!==id);document.querySelector('.learning-rg-hero').hidden=id!=='learningHomePanel';document.querySelector('#learningWorkspaceView').dataset.learningSection=({learningHomePanel:'home',learningLessonPanel:'lesson',learningEncephalonPanel:'encephalon',learningThalamusPanel:'thalamus'})[id]||'more';};
    showSurface('learningWorkspaceView');showLearningPanel('learningHomePanel');
    </script><script src="/assets/arbor-surface.js"></script><script src="/assets/focus-companion-phone.js"></script><script src="/assets/companion-premium-presence-r8.js"></script></body>`);
  const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}const file=path.resolve('public','.'+url.pathname);if(!file.startsWith(path.resolve('public')+'/'))throw Error();res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'text/javascript':file.endsWith('.svg')?'image/svg+xml':'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  try{
    const page=await browser.newPage();await page.route('https://**/*',route=>route.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>ArborSurface.getCompanionContext().allowed);
    for(const width of [360,768,1366,1920]){
      await page.setViewportSize({width,height:900});
      let reference;
      for(const id of ['learningHomePanel','learningLessonPanel','learningEncephalonPanel','learningArea17Panel','learningNeuroScribePanel','learningThalamusPanel','learningSinapsPanel','learningBimbelPanel','learningNeurometricPanel','learningMorePanel']){
        if(!await page.locator('#'+id).count())continue;
        await page.evaluate(id=>showLearningPanel(id),id);
        await page.waitForTimeout(80);
        const value=await page.evaluate(()=>{const nav=document.querySelector('.learning-bottom-nav').getBoundingClientRect(),content=document.querySelector('.arbor-learning-content').getBoundingClientRect();return {nav:{x:nav.x,y:nav.y,width:nav.width,bottom:nav.bottom},content:{x:content.x,width:content.width},overflow:document.documentElement.scrollWidth>innerWidth};});
        assert.equal(value.overflow,false,`${width} ${id} overflow`);
        if(width<1024)assert.ok(Math.abs(value.nav.bottom-900)<2,JSON.stringify(value));
        else{reference||=value;assert.ok(Math.abs(reference.nav.x-value.nav.x)<1&&Math.abs(reference.nav.width-value.nav.width)<1,JSON.stringify({id,reference,value}));assert.ok(Math.abs(reference.content.width-value.content.width)<1);}
      }
      await page.evaluate(()=>showLearningPanel('learningLessonPanel'));
      for(const filled of [false,true]){
        await page.evaluate(filled=>{const host=document.querySelector('#learningLessonMaterials');host.textContent=filled?'Materi belajar '.repeat(3000):'Memuat materi…';window.scrollTo(0,filled?500:0);},filled);
        const rect=await page.locator('.learning-bottom-nav').boundingBox();
        if(width<1024)assert.ok(Math.abs(rect.y+rect.height-900)<2,'navigation remains fixed with long content');
        else assert.ok(Math.abs(rect.x-reference.nav.x)<1,'sidebar remains aligned with long content');
      }
      await page.evaluate(()=>{document.querySelector('#learningLessonMaterials').textContent='';window.scrollTo(0,0);});
    }
    await page.evaluate(()=>showLearningPanel('learningHomePanel'));
    assert.equal(await page.evaluate(()=>ACMSFocusCompanion.summonDirect('fifi')),true);
    await page.evaluate(()=>ACMSCompanionPresence.collapse());await page.waitForFunction(()=>ACMSCompanionPresence.getState().orbVisible);
    await page.evaluate(()=>showSurface('launcherView'));await page.waitForFunction(()=>!ACMSCompanionPresence.getState().orbVisible&&document.querySelector('#focusCompanionPanel').hidden);
    assert.equal(await page.evaluate(()=>ACMSFocusCompanion.summonDirect('fafa')),false);
    await page.evaluate(()=>{showSurface('learningWorkspaceView');ArborSurface.sync();void ACMSFocusCompanion.summon();showSurface('loginView');ArborSurface.sync();});await page.waitForTimeout(1600);
    assert.equal(await page.locator('#focusCompanionPanel').isVisible(),false);assert.equal(await page.locator('#acmsCompanionOrb').isVisible(),false);
    await page.evaluate(()=>{showSurface('learningWorkspaceView');ArborSurface.sync();});await page.evaluate(()=>ACMSFocusCompanion.summonDirect('fifi'));
    await page.evaluate(()=>ArborSurface.suspendCompanion());assert.equal(await page.locator('#focusCompanionPanel').isVisible(),false);assert.equal(await page.evaluate(()=>ACMSFocusCompanion.summonDirect('fifi')),false);
    for(const theme of ['senja','feminina']){
      await page.evaluate(theme=>{showSurface('loginView');ArborSurface.sync();document.body.dataset.acmsTheme=theme;},theme);
      const color=await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue('--primary').trim());assert.ok(!['#168cff','#0870dd'].includes(color));
    }
    await page.evaluate(()=>{showSurface('learningWorkspaceView');ArborSurface.sync();});
    const artifacts=process.env.ARBOR_TEST_ARTIFACT_DIR||path.join(os.tmpdir(),'arbor-marathon-061');await mkdir(artifacts,{recursive:true});await page.screenshot({path:path.join(artifacts,'learning-desktop.png'),fullPage:true});
    assert.deepEqual(errors,[]);
  }finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
