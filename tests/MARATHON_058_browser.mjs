import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const root=path.resolve('public'),html=await readFile(path.join(root,'index.html'),'utf8'),app=await readFile(path.join(root,'assets/app.js'),'utf8'),consent=JSON.parse(await readFile(path.join(root,'assets/learning-consent-v1.json'),'utf8'));
const native=name=>{const match=app.match(new RegExp('  (?:async )?function '+name+'\\([^]*?\\n  \\}'));if(!match)throw Error(name);return match[0];};
const contrast=(foreground,background)=>{const luminance=color=>color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0),a=luminance(foreground),b=luminance(background);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
const setup=`
window.owner='fixture-058';localStorage.setItem('acms:music:settings:'+owner,JSON.stringify({repeatMode:'one',autoNext:true,enabled:true,volume:.34}));window.__audio=[];window.Audio=class extends EventTarget{constructor(){super();this.paused=true;this.currentTime=0;__audio.push(this)}pause(){this.paused=true;this.dispatchEvent(new Event('pause'))}async play(){this.paused=false;this.dispatchEvent(new Event('play'))}load(){}removeAttribute(){}};
const el=id=>document.getElementById(id);const clearPaymentAccessRefreshTimer=()=>{};const schedulePaymentAccessRefresh=()=>{};const setPaymentProofFormEnabled=()=>{};
${native('renderPaymentSubmission')}
${native('setButtonBusy')}
window.portalBusyFixture=setButtonBusy;
window.renderPaymentFixture=renderPaymentSubmission;
window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:owner}),requestAIMaintainer:async path=>path==='/api/shared-music'?Response.json({items:[{music_id:'one',title:'Lagu Uji Satu'},{music_id:'two',title:'Lagu Uji Dua'}],global_default:{kind:'shared',music_id:'one'}}):new Response(new Blob(['fixture audio'],{type:'audio/mpeg'})),requestLearningConsent:async()=>({ok:true,document:${JSON.stringify(consent)},accepted:true,acceptance:{accepted_at:'2030-10-21T00:00:00Z'}})};
window.setView=id=>{for(const name of ['launcherView','learningWorkspaceView','appView','paymentGateView','loginView','registrationView']){const node=el(name);node.hidden=name!==id;node.classList.toggle('hidden',name!==id);}};
window.sectionFixture=name=>{setView('learningWorkspaceView');el('learningWorkspaceView').dataset.learningSection=name;for(const panel of document.querySelectorAll('[data-learning-panel]'))panel.classList.toggle('hidden',panel.dataset.learningPanel!==name);};
el('learningBlockSelect').append(new Option('Foundation Medicine I','one'));
setView('launcherView');
`;

async function fixture(run){
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://'+req.headers.host);
  if(url.pathname==='/'){
   res.setHeader('Content-Type','text/html');
   const clean=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/data-href=/g,'href=').replace('</body>','<script src="/setup058.js"></script><script src="/assets/arbor-surface.js"></script><script src="/assets/settings-music.js"></script><script src="/assets/learning-consent.js"></script><script src="/assets/arbor-portal.js"></script></body>');return res.end(clean);
  }
  if(url.pathname==='/setup058.js'){res.setHeader('Content-Type','text/javascript');return res.end(setup);}
  const file=path.resolve(root,'.'+url.pathname);if(!file.startsWith(root+path.sep))throw Error();
  const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'};res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');return res.end(await readFile(file));
 }catch{res.writeHead(404);res.end();}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{const tab=await browser.newPage();await tab.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());await run(tab,'http://127.0.0.1:'+server.address().port);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}

test('058 complete styles: desktop/mobile artwork decodes with bounded retry, portal copy stays hidden and music mockup controls the single canonical engine',{timeout:60000},async()=>fixture(async(tab,base)=>{
 const errors=[];tab.on('pageerror',e=>errors.push(e.message));let failedLogo=false;
 await tab.route('**/portal-057/arbor_vitae_logo.png?*',route=>{if(!failedLogo){failedLogo=true;return route.fulfill({status:503,body:'controlled image outage'});}return route.continue();});
 await tab.goto(base);await tab.waitForFunction(()=>ACMS_MUSIC.getState().catalogState==='READY');
 assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().repeatMode),'all','Legacy repeat-one preference migrates to normal playback without changing volume');assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().volume),.34);
 const pictures=path.resolve(process.env.ARBOR_EVIDENCE_DIR||'/workspace/.cache','marathon058-screenshots');await mkdir(pictures,{recursive:true});
 for(const [width,height] of [[320,720],[390,844],[768,1024],[1280,553],[1366,768],[1920,1080]]){
  await tab.setViewportSize({width,height});await tab.evaluate(()=>Promise.all([...document.querySelectorAll('.portal-brand img,.portal-tools-toggle img')].map(img=>img.decode())));
  assert.equal(await tab.locator('.portal-brand img').evaluate(img=>img.naturalWidth),396);assert.equal(await tab.locator('.portal-tools-toggle img').evaluate(img=>img.naturalWidth),372);
  const before=await tab.locator('#openAcmsWorkspaceButton').innerHTML();await tab.evaluate(()=>{const button=document.getElementById('openAcmsWorkspaceButton');portalBusyFixture(button,true,'Memeriksa ACMS…');portalBusyFixture(button,false);});assert.equal(await tab.locator('#openAcmsWorkspaceButton').innerHTML(),before);
  assert.equal(await tab.locator('.portal-hitbox .arbor-service-copy').first().isVisible(),false);assert.equal(await tab.locator('.portal-hint').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
  if(width>=768)assert.ok((await tab.locator('.portal-brand img').boundingBox()).height>=170,'Desktop brand is enlarged');
  await tab.screenshot({path:path.join(pictures,'portal-'+width+'.png')});await tab.getByRole('button',{name:'Musik Universal',exact:true}).first().click();
  assert.equal(await tab.getByRole('group',{name:'Pilihan lagu'}).isVisible(),false);assert.equal(await tab.getByRole('checkbox',{name:'Lanjut otomatis',exact:true}).isVisible(),false);
  const panel=await tab.locator('.portal-music-panel').boundingBox();assert.ok(panel.x>=0&&panel.x+panel.width<=width);assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await tab.screenshot({path:path.join(pictures,'music-'+width+'.png')});await tab.keyboard.press('Escape');assert.equal(await tab.locator('.portal-music-panel').isVisible(),false);
 }
 await tab.setViewportSize({width:390,height:844});await tab.getByRole('button',{name:'Musik Universal',exact:true}).nth(1).click();await tab.getByRole('button',{name:'Pilih musik',exact:true}).click();
 await tab.getByRole('button',{name:'Lagu Uji Dua',exact:true}).click();await tab.waitForFunction(()=>ACMS_MUSIC.getState().selectedTrackId==='shared:two'&&ACMS_MUSIC.getState().playing);
 await tab.getByRole('button',{name:'Jeda',exact:true}).click();assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().enabled),true);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().pausedByUser),true);
 await tab.getByRole('button',{name:'Musik Universal',exact:true}).nth(1).click();await tab.getByRole('button',{name:'Musik Universal',exact:true}).nth(2).click();assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().playing),false,'Opening the panel preserves a manual pause');
 await tab.getByRole('button',{name:'Putar',exact:true}).click();await tab.getByRole('button',{name:'Pengaturan musik',exact:true}).click();await tab.getByRole('checkbox',{name:'Lanjut otomatis',exact:true}).uncheck();await tab.getByRole('checkbox',{name:'Mode acak',exact:true}).check();
 assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().autoNext),false);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().repeatMode),'shuffle');
 await tab.keyboard.press('Escape');assert.equal(await tab.getByRole('checkbox',{name:'Lanjut otomatis',exact:true}).isVisible(),false);assert.equal(await tab.locator('.portal-music-panel').isVisible(),true);
 await tab.getByRole('slider',{name:'Volume',exact:true}).fill('65');assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().volume),.65);
 await tab.getByRole('button',{name:'Berikutnya',exact:true}).click();assert.notEqual(await tab.evaluate(()=>ACMS_MUSIC.getState().selectedTrackId),'shared:two');await tab.getByRole('button',{name:'Sebelumnya',exact:true}).click();assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().selectedTrackId),'shared:two');
 await tab.getByRole('button',{name:'Pilih musik',exact:true}).click();await tab.getByRole('button',{name:'Ikuti default global',exact:true}).click();assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().selectionExplicit),false);assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().selectedTrackId),'shared:one');
 await tab.evaluate(()=>{window.restoreMusicRequest=ACMS_APP_BRIDGE.requestAIMaintainer;ACMS_APP_BRIDGE.requestAIMaintainer=async()=>Response.json({ok:false},{status:503});dispatchEvent(new Event('acms:shared-music-catalog-change'));});await tab.waitForFunction(()=>ACMS_MUSIC.getState().catalogState==='ERROR');await tab.getByRole('status').filter({hasText:'Katalog musik belum tersedia.'}).waitFor();assert.equal(await tab.evaluate(()=>ACMS_MUSIC.getState().playing),false);
 await tab.evaluate(()=>{ACMS_APP_BRIDGE.requestAIMaintainer=restoreMusicRequest;dispatchEvent(new Event('online'));});await tab.waitForFunction(()=>ACMS_MUSIC.getState().catalogState==='READY');
 await tab.locator('html').evaluate(el=>el.style.fontSize='200%');assert.equal(await tab.evaluate(()=>document.querySelector('.portal-music-panel').scrollWidth<=document.querySelector('.portal-music-panel').clientWidth),true);await tab.locator('html').evaluate(el=>el.style.fontSize='');
 await tab.getByRole('button',{name:'Tutup musik',exact:true}).click();assert.equal(await tab.evaluate(()=>__audio.length),1);assert.equal(errors.length,0,errors.join('\n'));
}));

test('058 Finance theme ownership never leaks into Learning modules or body dialogs and restores the latest Finance preference',{timeout:60000},async()=>fixture(async(tab,base)=>{
 await tab.goto(base);await tab.evaluate(()=>{const input=document.createElement('input');input.id='financeThemeProbe';document.getElementById('appView').append(input);localStorage.setItem('arbor-058-preserve','user-data');});
 for(const theme of ['feminina','senja']){
  await tab.evaluate(theme=>{setView('appView');for(const node of [document.documentElement,document.body])node.dataset.acmsTheme=theme;},theme);
  await tab.waitForFunction(theme=>document.body.dataset.acmsTheme===theme,theme);const finance=await tab.locator('#financeThemeProbe').evaluate(el=>getComputedStyle(el).backgroundColor);assert.notEqual(finance,'rgba(0, 0, 0, 0)');
  for(const section of ['home','encephalon','thalamus','lesson','neuroscribe','area17','sinaps','neurometric','bimbel','more']){
   await tab.evaluate(section=>sectionFixture(section),section);await tab.waitForFunction(()=>document.body.dataset.arborSurface==='learning'&&!document.body.hasAttribute('data-acms-theme'));
   const probe=await tab.evaluate(section=>{const panel=document.querySelector('[data-learning-panel="'+section+'"]');const input=document.createElement('input');input.className='themeProbe';panel.append(input);const css=getComputedStyle(input);return {background:css.backgroundColor,color:css.color};},section);
   assert.equal(probe.background,'rgb(255, 255, 255)',section+' must use its own light input surface');assert.ok(contrast(probe.color,probe.background)>=4.5,section+' input text must retain AA contrast');
   await tab.evaluate(()=>{const box=document.createElement('dialog');box.className='lesson-dialog';const input=document.createElement('input');input.id='dialogProbe';box.append(input);document.body.append(box);box.showModal();});
   assert.equal(await tab.locator('#dialogProbe').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');await tab.locator('#dialogProbe').evaluate(el=>el.parentElement.remove());
  }
  await tab.evaluate(()=>setView('appView'));await tab.waitForFunction(theme=>document.body.dataset.acmsTheme===theme,theme);assert.equal(await tab.locator('#financeThemeProbe').evaluate(el=>getComputedStyle(el).backgroundColor),finance);
 }
 await tab.evaluate(()=>sectionFixture('encephalon'));await tab.waitForFunction(()=>!document.body.hasAttribute('data-acms-theme'));await tab.evaluate(()=>{for(const node of [document.documentElement,document.body])node.dataset.acmsTheme='feminina';});await tab.waitForFunction(()=>!document.body.hasAttribute('data-acms-theme'));
 await tab.evaluate(()=>setView('appView'));await tab.waitForFunction(()=>document.body.dataset.acmsTheme==='feminina');assert.equal(await tab.evaluate(()=>localStorage.getItem('arbor-058-preserve')),'user-data');
}));

test('058 consent starts collapsed, opens only on request, and payment receipt describes real policy without claiming AI verification',async()=>fixture(async(tab,base)=>{
 await tab.goto(base);await tab.evaluate(()=>setView('paymentGateView'));assert.equal(await tab.locator('[data-learning-payment-terms]').isVisible(),false);assert.equal(await tab.locator('#learningConsentDialog').count(),0);
 await tab.getByRole('button',{name:'Baca persetujuan lengkap',exact:true}).click();await tab.locator('#learningConsentDialog[open]').waitFor();assert.ok((await tab.locator('.learning-consent-text').textContent()).includes('Pembayaran tersebut bukan pembelian hak cipta'));await tab.getByRole('button',{name:'Tutup',exact:true}).click();
 await tab.evaluate(()=>{document.getElementById('paymentGateStep1').hidden=true;document.getElementById('paymentGateStep2').hidden=false;renderPaymentFixture({status:'PENDING_REVIEW',submitted_at:'2030-10-21T00:00:00Z',auto_activate_at:'2030-10-21T00:01:00Z'});});
 const box=tab.locator('#paymentSubmissionStatus');assert.equal(await box.locator('strong').textContent(),'Bukti Pembayaran Berhasil Dikirim');assert.ok((await box.textContent()).includes('Instagram: @ahmadamirulmurtadho'));assert.ok((await box.textContent()).includes('LINE: 170845dr'));assert.ok(!(await box.textContent()).includes('diperiksa secara otomatis oleh sistem AI'));
 await tab.evaluate(()=>renderPaymentFixture({status:'ON_HOLD'}));assert.ok((await box.textContent()).includes('auto-aktivasi dihentikan'));await tab.evaluate(()=>renderPaymentFixture({status:'APPROVED'}));assert.ok((await box.textContent()).includes('disetujui Administrator'));
}));

test('060 RC3 searches keep pointer focus flat and one keyboard ring across modules, themes and dynamic dialogs',{timeout:60000},async()=>fixture(async(tab,base)=>{
 await tab.goto(base);
 for(const width of [390,1366]){
  await tab.setViewportSize({width,height:900});
  for(const item of [
   ['home','learningSearchInput'],['encephalon','learningEncephalonSearchInput'],['thalamus','thalamusSearch'],
   ['lesson','learningLessonSearch'],['reader','learningDocumentSearchInput'],
   ['finance','transactionSearch','feminina'],['finance','transactionSearch','senja'],['cover','dynamicSearch'],['lesson-cover','dynamicSearch']
  ]){
   await tab.evaluate(([section,id,theme])=>{
    document.querySelector('#searchFocusDialog')?.remove();
    const reader=document.getElementById('learningDocumentReader');reader.classList.add('hidden');
    if(section==='finance'){
     setView('appView');for(const node of [document.documentElement,document.body])node.dataset.acmsTheme=theme;
    }else sectionFixture(section==='reader'?'encephalon':section==='cover'||section==='lesson-cover'?'lesson':section);
    if(section==='reader'){reader.classList.remove('hidden');reader.classList.add('library-reading-view');document.getElementById('learningDocumentSearchForm').classList.remove('hidden');}
    if(section==='cover'||section==='lesson-cover'){
     const dialog=document.createElement('dialog');dialog.id='searchFocusDialog';dialog.className=section==='cover'?'ai-admin-dialog library-cover-manager':'lesson-dialog';
     dialog.innerHTML='<label>Cari judul PDF<input type="search" id="dynamicSearch"></label>';document.body.append(dialog);dialog.showModal();
    }
    const input=document.getElementById(id);
    for(let ancestor=input.parentElement;ancestor&&ancestor!==document.body;ancestor=ancestor.parentElement){ancestor.hidden=false;ancestor.classList.remove('hidden');if(ancestor.classList.contains('tab-panel'))ancestor.classList.add('active');}
    const before=document.createElement('button');before.id='beforeSearchFocus';before.type='button';before.textContent='Before search';before.style.cssText='position:fixed;left:0;top:0;opacity:0;width:1px;height:1px';input.before(before);
   },item);
   const input=tab.locator('#'+item[1]);await input.waitFor({state:'visible'});
   const describe=()=>input.evaluate(input=>{
    const wrapper=input.closest('.encephalon-library-search,.learning-rg-search-wrap,.thalamus-search-label');
    const nodes=wrapper?[input,wrapper]:[input],styles=nodes.map(node=>{const css=getComputedStyle(node);return {outline:css.outlineStyle,width:parseFloat(css.outlineWidth),color:css.outlineColor,background:css.backgroundColor,shadow:css.boxShadow};});
    return {mode:document.documentElement.dataset.arborFocusMode,focused:document.activeElement===input,styles,bounds:input.getBoundingClientRect().toJSON(),transition:getComputedStyle(input).transitionDuration};
   });
   await input.click();await input.pressSequentially('uji');const pointer=await describe();
   assert.equal(pointer.mode,'pointer');assert.equal(pointer.focused,true);assert.equal(pointer.styles.filter(css=>css.outline!=='none'&&css.width>0).length,0,item.join(':')+' pointer must not add another frame');assert.equal(pointer.styles[0].shadow,'none');assert.equal(pointer.transition,'0s');assert.ok((await input.inputValue()).endsWith('uji'));
   await tab.locator('#beforeSearchFocus').evaluate(node=>node.focus());await tab.keyboard.press('Tab');const keyboard=await describe();
   assert.equal(keyboard.mode,'keyboard');assert.equal(keyboard.focused,true);const rings=keyboard.styles.filter(css=>css.outline!=='none'&&css.width>0);assert.equal(rings.length,1,'keyboard must retain exactly one focus ring: '+item.join(':'));
   const background=keyboard.styles.find(css=>css.background!=='rgba(0, 0, 0, 0)')?.background;assert.ok(contrast(rings[0].color,background)>=3,'keyboard focus contrast: '+item.join(':'));
   assert.equal(keyboard.bounds.width,pointer.bounds.width);assert.equal(keyboard.bounds.height,pointer.bounds.height);
   await input.click();assert.equal((await describe()).styles.filter(css=>css.outline!=='none'&&css.width>0).length,0,'clicking a keyboard-focused search removes the extra ring');
   if(width===390){
    await tab.locator('#beforeSearchFocus').evaluate(node=>node.focus());await tab.keyboard.press('Tab');
    const cdp=await tab.context().newCDPSession(tab),box=await input.boundingBox();
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
    const touch=await describe();assert.equal(touch.mode,'pointer');assert.equal(touch.styles.filter(css=>css.outline!=='none'&&css.width>0).length,0,'native touch removes the extra search ring');
   }
   await tab.locator('#beforeSearchFocus').evaluate(node=>node.remove());
  }
 }
 await tab.evaluate(()=>document.querySelector('#searchFocusDialog')?.remove());
 await tab.evaluate(()=>sectionFixture('encephalon'));await tab.locator('#learningEncephalonFilterToggle').focus();await tab.keyboard.press('Tab');await tab.keyboard.press('Shift+Tab');
 assert.equal(await tab.locator('#learningEncephalonFilterToggle').evaluate(node=>getComputedStyle(node).outlineStyle),'solid','non-search controls retain their keyboard focus indicator');
}));
