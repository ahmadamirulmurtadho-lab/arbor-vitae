/* Local-only fixtures intercept every auth/API request; no customer account is used. */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const out = process.env.LEARNING_QA_OUTPUT || path.join(root, 'qa-local');
const source = fs.readFileSync(path.join(root, 'public/assets/app.js'), 'utf8');
const hook = `
  let qaDataCalls=0,qaVaultCalls=0;
  loadAllData=async()=>{qaDataCalls++;};
  window.__learningQA={
    learning:()=>openLearningWorkspace(),
    section:(name)=>setLearningSection(name),
    sectionWithoutHistory:(name)=>setLearningSection(name,{historyMode:"none"}),
    counters:()=>({data:qaDataCalls,vault:qaVaultCalls}),
    resetCounters:()=>{qaDataCalls=0;qaVaultCalls=0;},
    mockVault:()=>{state.settings={period_start_day:1,base_date:localTodayISO(),report_note:"",...(state.settings||{})};window.ACMS_PRIVACY={...window.ACMS_PRIVACY,unlock:async()=>{qaVaultCalls++;},lock:()=>{}};},
    appearance:(name)=>{state.launcherAppearance={background:name,anime:'off'};applyLauncherAppearance();}
  };
`;
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server = http.createServer((req,res)=>{
  const pathname = new URL(req.url,'http://localhost').pathname;
  const file = path.join(root,'public',pathname==='/'?'index.html':pathname);
  if(!file.startsWith(path.join(root,'public')+path.sep)){res.writeHead(403);return res.end();}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  res.end(pathname==='/assets/app.js'?source.replace('  init();',hook+'\n  init();'):fs.readFileSync(file));
});
const user = {id:'00000000-0000-4000-8000-000000000016',email:'learning-qa@example.test',user_metadata:{}};
const session = ()=>({access_token:'fixture-access',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user});
const records=[];
(async()=>{
  const {defaultThalamusCatalog}=await import('../worker/thalamus.js');
  const thalamusCatalog=defaultThalamusCatalog();
  fs.mkdirSync(out,{recursive:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--use-gl=angle','--use-angle=swiftshader']});
  try{
    for(const width of (process.env.LEARNING_QA_WIDTHS?process.env.LEARNING_QA_WIDTHS.split(",").map(Number):[360,390,430,768,1024,1440])){
      const context=await browser.newContext({viewport:{width,height:width===360?640:width===390?844:width===1024?768:900},serviceWorkers:'block',reducedMotion:'reduce'});
      let allowed=true,sinaps=false,administrator=false,statusFailure=false;
      const errors=[],requests=[],missing=[];
      const access=()=>({allowed,status:allowed?'ACTIVE':'PAYMENT_REQUIRED',administrator,display_name:administrator?'Administrator QA':'Mahasiswa QA',services:{acms:{allowed},learning:{allowed:sinaps}}});
      const catalog={version:'arbor-vitae.learning-catalog.v1',updated_at:'2026-09-21T00:00:00.000Z',blocks:[
        {id:'foundation-medicine-1',name:'Foundation Medicine I',active:true,order:10,subjects:[{id:'fixture-anatomi',name:'Fixture Anatomi',active:true,order:10},{id:'fixture-fisiologi',name:'Fixture Fisiologi',active:true,order:20}]},
        {id:'foundation-medicine-2',name:'Foundation Medicine II',active:true,order:20,subjects:[]},
        {id:'foundation-medicine-3',name:'Foundation Medicine III',active:true,order:30,subjects:[]},
        {id:'foundation-medicine-4',name:'Foundation Medicine IV',active:true,order:40,subjects:[]},
        {id:'foundation-medicine-5',name:'Foundation Medicine V',active:true,order:50,subjects:[]},
        {id:'cnd-1',name:'CnD 1',active:true,order:60,subjects:[{id:'fixture-infeksi',name:'Fixture Infeksi',active:true,order:10}]},
        {id:'cnd-2',name:'CnD 2',active:true,order:70,subjects:[]},
        {id:'cnd-3',name:'CnD 3',active:true,order:80,subjects:[]},
        {id:'cnd-4',name:'CnD 4',active:true,order:90,subjects:[]}
      ]};
      await context.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url());
        const reply=(body,code=200)=>route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(body)});
        if(u.pathname.startsWith('/auth/v1/')){
          if(u.pathname==='/auth/v1/token')return req.postDataJSON()?.password==='wrong-password'?reply({error_code:'invalid_credentials',message:'Invalid login credentials'},400):reply(session());
          if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204});
          return reply(user);
        }
        if(u.origin!==base)return route.abort();
        if(u.pathname.startsWith('/api/')){
          requests.push(u.pathname);
          if(u.pathname==='/api/access/status')return statusFailure?reply({error:'unavailable'},503):reply({ok:true,access:access()});
          if(u.pathname==='/api/payment/config')return reply({ok:true,access:access(),config:{title:'Aktivasi Arbor Vitae',instructions:'Fixture'},policy:{auto_activation_enabled:false}});
          if(u.pathname==='/api/learning/catalog')return reply({ok:true,version:'arbor-vitae.learning-catalog.v1',catalog});
          if(u.pathname==='/api/learning/thalamus/catalog')return reply({ok:true,version:'thalamus-042',catalog:thalamusCatalog,can_manage:false});
          if(u.pathname==='/api/learning/thalamus/favorites')return reply({ok:true,version:'thalamus-042',favorites:{ids:[]}});
          if(u.pathname==='/api/learning/activate'){
            if(req.postDataJSON()?.token!=='AVL-TEST-TEST-TEST')return reply({ok:false,message:'Token tidak valid'},400);
            sinaps=true;return reply({ok:true,access:access()},201);
          }
          return reply({ok:true,access:access(),items:[],tracks:[]});
        }
        return route.continue();
      });
      const page=await context.newPage();
      page.setDefaultTimeout(30000);
      page.on('pageerror',e=>{errors.push(e.message);console.error('BROWSER_PAGEERROR',e.stack||e.message);});
      page.on('response',r=>{if(r.status()===404)missing.push(new URL(r.url()).pathname);});
      const visible=(id,timeout=30000)=>page.locator('#'+id).waitFor({state:'visible',timeout});
      const record=name=>records.push({width,height:width===360?640:width===390?844:width===1024?768:900,name,status:'PASS'});
      const login=async(password='Local-fixture-password!')=>{
        await visible('loginView');await page.locator('#loginEmail').fill(user.email);await page.locator('#loginPassword').fill(password);await page.locator('#loginButton').click();
      };
      const bounds=async(name)=>{
        const problems=await page.locator('#learningWorkspaceView').evaluate(node=>{
          const bad=[];
          if(document.documentElement.scrollWidth>innerWidth)bad.push('page overflow');
          for(const e of node.querySelectorAll('button,strong,small,h1,h2,h3,p')){
            if(!e.getClientRects().length)continue;
            const r=e.getBoundingClientRect();
            const scroller=e.closest('.thalamus-filters');
            const containedChip=scroller&&getComputedStyle(scroller).overflowX==='auto'&&scroller.getBoundingClientRect().left>=0&&scroller.getBoundingClientRect().right<=innerWidth+1;
            if((!containedChip&&(r.left<0||r.right>innerWidth+1))||e.scrollWidth>e.clientWidth+1)bad.push({id:e.id||e.textContent.slice(0,40),left:r.left,right:r.right,scroll:e.scrollWidth,client:e.clientWidth,children:[...e.children].map(c=>({text:c.textContent,width:c.getBoundingClientRect().width,whiteSpace:getComputedStyle(c).whiteSpace}))});
            if(e.tagName==='BUTTON'&&(r.width<44||r.height<44))bad.push('small target '+(e.id||e.className)+' '+r.width+'x'+r.height);
          }
          return bad;
        });
        if(problems.length)await page.screenshot({path:path.join(out,`failure-${width}.png`),fullPage:true});
        assert.deepEqual(problems,[],name);record(name+' layout and touch targets');
      };
      const home=async()=>{await page.locator('#learningBottomHome').click();await visible('learningHomePanel');};
      await page.goto(base,{waitUntil:'load'});await visible('loginView');
      assert.equal(await page.locator('#paymentGateView #launcherView,#paymentGateView #learningWorkspaceView,#launcherView #learningWorkspaceView').count(),0);
      assert.equal(await page.locator('#learningWorkspaceView').evaluate(n=>n.parentElement.id),'acmsMainLandmark');
      if(width<=430){
        const loginBrand=await page.evaluate(()=>{
          const logo=document.getElementById('arborAuthBrandLogo')?.getBoundingClientRect();
          const title=document.getElementById('loginAppName')?.getBoundingClientRect();
          return logo&&title?{logo:{left:logo.left,right:logo.right,width:logo.width,height:logo.height},title:{left:title.left,right:title.right}}:null;
        });
        assert.ok(loginBrand,'mobile login brand geometry available');
        assert.ok(loginBrand.logo.width<=54&&loginBrand.logo.height<=54,'mobile login logo remains bounded');
        assert.ok(loginBrand.logo.right+4<=loginBrand.title.left,'mobile login logo does not overlap Arbor Vitae title');
        record('mobile login logo is contained beside title');
      }
      const ids=await page.evaluate(()=>Array.from(document.querySelectorAll('[id]'),n=>n.id));assert.equal(new Set(ids).size,ids.length);
      await page.evaluate(()=>window.__learningQA.learning());await visible('loginView');record('anonymous Learning denied; independent DOM surfaces; unique IDs');
      await login('wrong-password');await visible('loginError');record('invalid login remains at login');
      await login();await visible('launcherView');record('active subscriber login renders launcher');
      await page.locator('#openLearningWorkspaceButton').click();await visible('learningHomePanel');
      await page.waitForFunction(()=>{
        const blocks=[...document.querySelectorAll('#learningBlockSelect option')].map(n=>n.textContent);
        const subjects=[...document.querySelectorAll('#learningSubjectGrid .learning-subject-button > span:last-child')].map(n=>n.textContent);
        return blocks.length===9&&subjects.join('|')==='Fixture Anatomi|Fixture Fisiologi';
      });
      assert.deepEqual(await page.locator('#learningBlockSelect option').allTextContents(),['Foundation Medicine I','Foundation Medicine II','Foundation Medicine III','Foundation Medicine IV','Foundation Medicine V','CnD 1','CnD 2','CnD 3','CnD 4']);
      assert.deepEqual(await page.locator('#learningSubjectGrid .learning-subject-button > span:last-child').allTextContents(),['Fixture Anatomi','Fixture Fisiologi']);
      await page.locator('#learningSubjectGrid .learning-subject-button').first().click();
      assert.equal(await page.locator('#learningHomePanel').isVisible(),true);
      assert.equal(await page.locator('#learningEncephalonPanel').isVisible(),false);
      await page.locator('#learningBlockSelect').selectOption('cnd-1');await page.waitForFunction(()=>document.querySelector('#learningCurrentBlockLabel')?.textContent==='CnD 1'&&[...document.querySelectorAll('#learningSubjectGrid .learning-subject-button > span:last-child')].map(n=>n.textContent).join('|')==='Fixture Infeksi');
      assert.deepEqual(await page.locator('#learningSubjectGrid .learning-subject-button > span:last-child').allTextContents(),['Fixture Infeksi']);
      await page.locator('#learningSearchInput').fill('infeksi');assert.equal(await page.locator('#learningSubjectGrid .learning-subject-button').count(),1);
      await page.locator('#learningSearchInput').fill('anatomi');assert.equal(await page.locator('#learningSubjectGrid .learning-subject-button').count(),0);assert.equal(await page.locator('#learningSubjectEmpty').isVisible(),true);
      await page.locator('#learningSearchInput').fill('');await page.locator('#learningBlockSelect').selectOption('foundation-medicine-1');
      assert.equal(await page.locator('.arbor-learning-primary-nav > button').count(),6);
      assert.equal(await page.locator('.arbor-learning-primary-nav > button[data-learning-section="thalamus"]').count(),1);
      assert.equal(await page.locator('.learning-bottom-nav > button').count(),5);
      assert.equal(await page.locator('#learningBottomCompanion .learning-companion-orb').count(),1);
      assert.equal(await page.locator('#learningOpenAdministratorButton').isDisabled(),true);
      const columns=await page.locator('.arbor-learning-primary-nav').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length);
      assert.equal(columns,width>=1400||width>=960&&width<1024?6:3);
      record('medical block selector changes subject data; search filters active block; bottom navigation present');
      const approvedLearningUi=await page.evaluate(async()=>{
        const avatar=document.getElementById('learningCharacterAvatar');
        const thumbnail=document.querySelector('.learning-rg-recommendation-thumbnail');
        const topEncephalon=[...document.querySelectorAll('#learningMenuEncephalon svg path')].map(n=>n.getAttribute('d')).join('|');
        const cardEncephalon=[...document.querySelectorAll('.arbor-learning-nav-card[data-learning-section="encephalon"] svg path')].map(n=>n.getAttribute('d')).join('|');
        const sidebarCompanion=[...document.querySelectorAll('#learningBottomCompanion svg path')].map(n=>n.getAttribute('d')).join('|');
        const cardCompanion=[...document.querySelectorAll('#learningCompanionFeatureButton svg path')].map(n=>n.getAttribute('d')).join('|');
        await Promise.all([avatar,thumbnail].filter(Boolean).map(node=>node.complete&&node.naturalWidth?Promise.resolve():node.decode()));
        return {
          avatarSrc:avatar?.getAttribute('src')||'',
          avatarDecoded:Boolean(avatar?.naturalWidth&&avatar?.naturalHeight),
          thumbnailSrc:thumbnail?.getAttribute('src')||'',
          thumbnailDecoded:Boolean(thumbnail?.naturalWidth&&thumbnail?.naturalHeight),
          topEncephalon,cardEncephalon,sidebarCompanion,cardCompanion,
          heroBackground:getComputedStyle(document.querySelector('.learning-rg-hero')).backgroundImage,
          heroTitleColor:getComputedStyle(document.getElementById('learningWorkspaceTitle')).color,
          companionBackground:getComputedStyle(document.querySelector('#learningBottomCompanion .learning-companion-orb')).backgroundColor
        };
      });
      assert.match(approvedLearningUi.avatarSrc,/learning-character-(male|female-hijab)\.webp/);
      assert.equal(approvedLearningUi.avatarDecoded,true,'approved Learning character WebP must decode');
      assert.match(approvedLearningUi.thumbnailSrc,/learning-video-default-thumbnail\.webp/);
      assert.equal(approvedLearningUi.thumbnailDecoded,true,'permanent recommendation thumbnail WebP must decode');
      assert.equal(approvedLearningUi.topEncephalon,approvedLearningUi.cardEncephalon,'top and card Encephalon icons must match');
      assert.equal(approvedLearningUi.sidebarCompanion,approvedLearningUi.cardCompanion,'sidebar and card Companion icons must match');
      assert.match(approvedLearningUi.heroBackground,/learning-scenic-sakura-dawn\.webp/,'Learning hero must use approved scenic WebP');
      assert.equal(await page.locator('#learningWorkspaceBackButton').count(),0);
      assert.notEqual(approvedLearningUi.heroTitleColor,'rgb(255, 255, 255)','pastel header title should use readable dark ink');
      if(width>=1024)assert.match(approvedLearningUi.companionBackground,/rgba\(/,'desktop Companion sidebar icon should use the lighter translucent treatment');
      await page.locator('#learningCharacterButton').click();
      assert.equal(await page.locator('#learningCharacterMenu').isVisible(),true);
      await page.locator('[data-learning-character="female"]').click();
      assert.match(await page.locator('#learningCharacterAvatar').getAttribute('src'),/learning-character-female-hijab\.webp/);
      assert.equal(await page.evaluate(()=>localStorage.getItem('arbor_vitae_learning_character_v1')),'female');
      await page.locator('#learningCharacterButton').click();
      await page.locator('[data-learning-character="male"]').click();
      assert.match(await page.locator('#learningCharacterAvatar').getAttribute('src'),/learning-character-male\.webp/);
      assert.equal(await page.evaluate(()=>localStorage.getItem('arbor_vitae_learning_character_v1')),'male');
      record('approved pastel header, WebP character picker, permanent thumbnail and icon consistency');
      const homeShell=await page.evaluate(async()=>{
        const nav=document.querySelector('#learningWorkspaceView .learning-bottom-nav');
        const hero=document.querySelector('#learningWorkspaceView .learning-rg-hero');
        const pseudo=nav?getComputedStyle(nav,'::after'):null;
        let animeDecoded=false;
        if(innerWidth>=1024){
          try{
            const probe=new Image();
            probe.src=new URL('./assets/anime/encephalon/library-anime-senja-sidebar.webp',location.href).href;
            await probe.decode();
            animeDecoded=probe.naturalWidth>0&&probe.naturalHeight>0;
          }catch{}
        }
        return {
          navHeight:nav?.getBoundingClientRect().height||0,
          animeBackground:pseudo?.backgroundImage||'none',
          heroDisplay:hero?getComputedStyle(hero).display:'none',
          animeDecoded,
          overflow:document.documentElement.scrollWidth>innerWidth
        };
      });
      assert.equal(homeShell.overflow,false);
      if(width>=1024){
        assert.ok(homeShell.navHeight>700,'desktop Learning sidebar should be near full viewport height');
        assert.match(homeShell.animeBackground,/library-anime-senja-sidebar\.webp/);
        assert.equal(homeShell.animeDecoded,true,'shared Anime Senja asset must decode on desktop Home');
        assert.notEqual(homeShell.heroDisplay,'none','Home must retain the Arbor Vitae Learning hero');
      }else{
        assert.equal(homeShell.animeBackground,'none','mobile/tablet bottom navigation must not receive desktop sidebar artwork');
      }
      record(`shared Learning sidebar shell verified on Home at ${width}px`);
      await bounds('home');await page.screenshot({path:path.join(out,`learning-home-${width}.png`),fullPage:true});
      for(const [button,panel,section] of [['learningMenuEncephalon','learningEncephalonPanel','encephalon'],['learningMenuArea17','learningArea17Panel','area17'],['learningMenuNeuroScribe','learningNeuroScribePanel','neuroscribe']]){
        await page.locator('#'+button).click();await visible(panel);
        assert.equal(await page.locator('#'+button).getAttribute('aria-current'),'page');
        assert.equal(await page.locator('#'+panel+' h2').evaluate(n=>n===document.activeElement),true);
        if(width===1440&&(section==='encephalon'||section==='area17')){
          const sectionShell=await page.evaluate(()=>{
            const nav=document.querySelector('#learningWorkspaceView .learning-bottom-nav');
            const hero=document.querySelector('#learningWorkspaceView .learning-rg-hero');
            const title=document.querySelector('#learningEncephalonPanel .encephalon-library-header h2');
            return {
              animeBackground:nav?getComputedStyle(nav,'::after').backgroundImage:'none',
              heroDisplay:hero?getComputedStyle(hero).display:'none',
              titleVisible:title?title.getBoundingClientRect().width>1&&title.getBoundingClientRect().height>1:false
            };
          });
          assert.match(sectionShell.animeBackground,/library-anime-senja-sidebar\.webp/);
          if(section==='encephalon'){
            assert.equal(sectionShell.heroDisplay,'none','Encephalon keeps the global Learning hero hidden');
            assert.equal(sectionShell.titleVisible,true,'General Library remains visible as Encephalon local title');
          }else{
            assert.notEqual(sectionShell.heroDisplay,'none','non-Encephalon sections retain their existing Learning hero');
          }
          record(section+' uses shared desktop Anime Senja sidebar without changing content hierarchy');
        }
        await bounds(section);await page.goBack();await visible('learningHomePanel');record(section+' opens; heading focus; browser back restores Home');
      }
      const blockBeforeThalamus=await page.locator('#learningBlockSelect').inputValue();
      await page.locator('#learningMenuEncephalon').click();await visible('learningEncephalonPanel');
      const referenceGeometry=await page.evaluate(()=>{const p=document.querySelector('#learningEncephalonPanel').getBoundingClientRect(),n=document.querySelector('#learningWorkspaceView .learning-bottom-nav').getBoundingClientRect();return {x:p.x,width:p.width,navX:n.x,navWidth:n.width,client:document.documentElement.clientWidth,root:document.querySelector('#learningWorkspaceView').getBoundingClientRect().width,shell:document.querySelector('#learningWorkspaceView .arbor-learning-public-shell').getBoundingClientRect().width};});
      if(width>=1024){
        const transientShell=await page.evaluate(async()=>{const panel=document.querySelector('#learningEncephalonPanel');panel.classList.add('hidden');try{await new Promise(requestAnimationFrame);return document.querySelector('#learningWorkspaceView .arbor-learning-public-shell').getBoundingClientRect().width;}finally{panel.classList.remove('hidden');}});
        assert.equal(transientShell,referenceGeometry.shell,'active section controls shell width even while its child panel is hidden');
        record('desktop shell width remains stable during child visibility changes');
      }
      await page.goBack();await visible('learningHomePanel');
      await page.locator('#learningMenuThalamus').click();await visible('learningThalamusPanel');
      await page.locator('#learningThalamusPanel .thalamus-card').first().waitFor();
      assert.equal(await page.locator('#learningThalamusPanel .thalamus-card').count(),thalamusCatalog.resources.filter(x=>x.published).length);
      assert.equal(await page.locator('#thalamusHeading').textContent(),'Thalamus');
      await bounds('thalamus');
      const thalamusGeometry=await page.evaluate(()=>{const p=document.querySelector('#learningThalamusPanel').getBoundingClientRect(),n=document.querySelector('#learningWorkspaceView .learning-bottom-nav').getBoundingClientRect();return {x:p.x,width:p.width,navX:n.x,navWidth:n.width,client:document.documentElement.clientWidth,root:document.querySelector("#learningWorkspaceView").getBoundingClientRect().width,shell:document.querySelector("#learningWorkspaceView .arbor-learning-public-shell").getBoundingClientRect().width,hero:getComputedStyle(document.querySelector('#learningWorkspaceView .learning-rg-hero')).display,font:getComputedStyle(document.querySelector('#thalamusSearch')).fontFamily,logo:document.querySelector('.thalamus-brand img').naturalWidth};});
      assert.ok(thalamusGeometry.logo>0,'Thalamus logo decodes');
      assert.match(thalamusGeometry.font,/sans-serif/i);
      const placeholder=await page.locator('#thalamusSearch').evaluate(n=>getComputedStyle(n,'::placeholder').color);
      const rgb=placeholder.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      const contrast=1.05/(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722+.05);
      assert.ok(contrast>=4.5,'search placeholder AA contrast: '+contrast);
      if(width>=1024){for(const key of ['x','width','navX','navWidth'])assert.ok(Math.abs(referenceGeometry[key]-thalamusGeometry[key])<2,'shared Encephalon desktop geometry: '+key+' '+JSON.stringify({referenceGeometry,thalamusGeometry}));assert.equal(thalamusGeometry.hero,'none');}
      if(width===1440){
        const snapshots=[];
        const measure=()=>page.evaluate(()=>{const p=document.querySelector('#learningWorkspaceView [data-learning-panel]:not(.hidden)').getBoundingClientRect(),n=document.querySelector('#learningWorkspaceView .learning-bottom-nav').getBoundingClientRect();return {x:p.x,width:p.width,navX:n.x,navWidth:n.width,client:document.documentElement.clientWidth};});
        for(let iteration=0;iteration<20;iteration++){
          await page.evaluate(()=>window.__learningQA.sectionWithoutHistory('encephalon'));const reference=await measure();
          await page.evaluate(()=>window.__learningQA.sectionWithoutHistory('thalamus'));const candidate=await measure();
          snapshots.push({iteration,reference,candidate});
          for(const key of ['x','width','navX','navWidth'])assert.ok(Math.abs(reference[key]-candidate[key])<2,'repeated desktop geometry '+JSON.stringify(snapshots.at(-1)));
        }
        fs.writeFileSync(path.join(out,'thalamus-042-geometry.json'),JSON.stringify(snapshots,null,2));record('20 immediate desktop section switches retain identical geometry');
      }
      await page.screenshot({path:path.join(out,`thalamus-042-full-${width}.png`),fullPage:false});
      assert.equal(await page.locator('#learningBlockSelect').inputValue(),blockBeforeThalamus);
      await page.goBack();await visible('learningHomePanel');record('Thalamus opens the curated published catalog without changing the active block, and browser back restores Home');
      await page.locator('#learningMenuEncephalon').click();await visible('learningEncephalonPanel');
      assert.equal(await page.locator('#learningEncephalonPanel').getAttribute('data-library-scope'),'global');
      assert.equal(await page.locator('#learningEncephalonPanel').getAttribute('data-block-independent'),'true');
      assert.equal(await page.locator('#learningEncephalonContext').textContent(),'Encephalon');
      assert.equal(await page.locator('#learningOpenDocumentReaderButton').count(),0);
      assert.equal(await page.locator('#learningEncephalonSearchInput').isVisible(),true);
      const encephalonTheme=await page.evaluate(()=>({
        eyebrow:getComputedStyle(document.getElementById('learningEncephalonContext')).color,
        panelBg:getComputedStyle(document.getElementById('learningEncephalonPanel')).backgroundColor
      }));
      assert.equal(encephalonTheme.eyebrow,'rgb(49, 95, 143)');
      assert.equal(encephalonTheme.panelBg,'rgba(0, 0, 0, 0)');
      await page.evaluate(()=>{const select=document.getElementById('learningBlockSelect');select.value='cnd-1';select.dispatchEvent(new Event('change',{bubbles:true}));});
      assert.equal(await page.locator('#learningEncephalonContext').textContent(),'Encephalon');
      await page.evaluate(()=>window.ArborDocumentReader.open());await visible('learningDocumentReader');
      assert.equal(await page.locator('#learningDocumentCanvas').isHidden(),true);assert.equal(await page.locator('#learningDocumentPlaceholder').isVisible(),true);
      if(width<=430){
        const mobileReader=await page.evaluate(()=>({
          cols:getComputedStyle(document.querySelector('.learning-document-toolbar')).gridTemplateColumns.split(' ').length,
          navBg:getComputedStyle(document.getElementById('learningDocumentSidebarToggle')).backgroundColor,
          actionBg:getComputedStyle(document.getElementById('learningDocumentExtractText')).backgroundColor,
          inputBg:getComputedStyle(document.getElementById('learningDocumentUrlInput')).backgroundColor
        }));
        assert.equal(mobileReader.cols,6);
        assert.equal(mobileReader.navBg,'rgb(238, 244, 247)');
        assert.equal(mobileReader.actionBg,'rgb(49, 95, 143)');
        assert.equal(mobileReader.inputBg,'rgb(255, 255, 255)');
        record('Encephalon mobile Reader uses compact neutral navigation without Senja bleed');
      }
      const readerStage=page.locator('#learningDocumentStage');const stageClosed=await readerStage.boundingBox();assert.ok(stageClosed);assert.equal(await readerStage.evaluate(n=>getComputedStyle(n).placeItems),'center');
      await page.locator('#learningDocumentSidebarToggle').click();await visible('learningDocumentSidebar');const stageOpen=await readerStage.boundingBox();assert.ok(stageOpen);
      for(const key of ['x','y','width','height'])assert.ok(Math.abs(stageClosed[key]-stageOpen[key])<1.5,'Reader stage must not move/resize when navigation opens: '+key);
      await page.locator('#learningDocumentSidebarClose').click();assert.equal(await page.locator('#learningDocumentSidebar').isHidden(),true);const stageReclosed=await readerStage.boundingBox();assert.ok(stageReclosed);
      for(const key of ['x','y','width','height'])assert.ok(Math.abs(stageClosed[key]-stageReclosed[key])<1.5,'Reader stage must remain stable after navigation closes: '+key);
      await page.locator('#learningDocumentReaderClose').click();assert.equal(await page.locator('#learningDocumentReader').isHidden(),true);record('Encephalon stays block-independent; canonical Reader remains stable when invoked internally');await home();
      await page.locator('#learningMenuNeuroScribe').focus();await page.keyboard.press('Enter');await visible('learningNeuroScribePanel');
      await home();await page.locator('#learningMenuEncephalon').focus();
      await page.keyboard.press('Enter');await visible('learningEncephalonPanel');await home();record('keyboard focus and Enter activation');
      await page.locator('#learningDashboardNeurometric').click();await visible('learningSinapsLockedState');
      assert.equal(await page.locator('#learningNeurometricPanel').isVisible(),false);record('NeuroMetric shortcut respects locked Sinaps');
      await page.locator('#openLearningActivationButton').click();await visible('learningActivationView');
      await page.locator('#learningActivationName').fill('Local QA');await page.locator('#learningActivationToken').fill('AVL-FAIL-FAIL-FAIL');
      await page.locator('#learningActivationSubmitButton').click();await page.waitForFunction(()=>!document.getElementById('learningActivationSubmitButton').disabled);
      assert.equal(await page.locator('#learningActivationView').isVisible(),true);record('invalid token stays locked with feedback');
      await page.locator('#learningActivationBackButton').click();await visible('learningSinapsPanel');await home();
      await page.locator('#learningMenuSinaps').click();await visible('learningSinapsLockedState');
      await page.locator('#openLearningActivationButton').click();await visible('learningActivationView');
      await page.locator('#learningActivationToken').fill('AVL-TEST-TEST-TEST');await page.locator('#learningActivationSubmitButton').click();
      await visible('learningSinapsUnlockedState');record('valid fixture token uses existing activation endpoint and returns to Sinaps');
      for(const [button,panel] of [['learningMenuBimbel','learningBimbelPanel'],['learningMenuNeurometric','learningNeurometricPanel']]){
        await page.locator('#'+button).click();await visible(panel);await bounds(panel);
        await page.goBack();await visible('learningSinapsPanel');record(button+' opens and browser back restores Sinaps');
      }
      await home();await page.locator('#learningDashboardNeurometric').click();await visible('learningNeurometricPanel');
      await page.goBack();await visible('learningSinapsPanel');await page.goBack();await visible('learningHomePanel');record('dashboard NeuroMetric preserves nested history');
      await page.locator('#learningMenuEncephalon').click();await visible('learningEncephalonPanel');
      await page.locator('#learningBottomSinaps').click();await visible('learningSinapsPanel');await page.locator('#learningMenuNeurometric').click();await visible('learningNeurometricPanel');
      await home();record('sibling to Ruang Sinaps to NeuroMetric and Home navigation remain coherent');
      for(const appearance of ['feminina','masculina','museum']){
        await page.evaluate(name=>window.__learningQA.appearance(name),appearance);
        assert.equal(await page.locator('#learningWorkspaceView').evaluate(n=>getComputedStyle(n).backgroundImage),'none');
      }
      record('Learning surface remains readable under all launcher appearances');
      await page.locator('#learningMenuNeuroScribe').click();await page.reload({waitUntil:'domcontentloaded',timeout:30000});await visible('launcherView',30000);record('refresh restores session through existing launcher gate');
      await page.locator('#openLearningWorkspaceButton').click();await visible('learningHomePanel');
      await page.goBack();await visible('launcherView');record('Learning browser back opens launcher');
      await page.evaluate(()=>window.__learningQA.mockVault());await page.locator('#openAcmsWorkspaceButton').click();await visible('appView');
      assert.deepEqual(await page.evaluate(()=>window.__learningQA.counters()),{data:1,vault:1});record('Finance opens through existing vault/data calls (fixtures)');
      const financeThemeBefore=await page.locator('#personalThemeKey').inputValue();
      const financeThemeDatasetBefore=await page.evaluate(()=>document.body.dataset.acmsTheme||'');
      assert.equal(await page.locator('#financeStyleSettingsPanel').count(),1);
      await page.evaluate(()=>window.ACMSFinanceStyle.applyStyle('learning',{save:true,reason:'qa-browser'}));
      await page.waitForFunction(()=>document.body.dataset.financeStyle==='learning'&&document.documentElement.dataset.financeStyle==='learning');
      assert.equal(await page.locator('#financeStyleStatusBadge').textContent(),'Arbor Learning');
      assert.equal(await page.locator('#financeStyleBottomNav').evaluate(n=>n.parentElement?.id),'acmsMainLandmark');
      assert.equal(await page.locator('#financeStyleBottomCompanion .finance-style-companion-logo').getAttribute('src'),'./assets/logos/acms-founder-finance-tree-20260917-640.webp');
      assert.equal(await page.locator('#financeStyleDesktopCompanion .finance-style-companion-logo').getAttribute('src'),'./assets/logos/acms-founder-finance-tree-20260917-640.webp');
      if(width<=920){
        assert.equal(await page.locator('#financeStyleBottomNav').evaluate(n=>getComputedStyle(n).display),'grid');
        assert.equal(await page.locator('#financeStyleDesktopNav').evaluate(n=>getComputedStyle(n).display),'none');
        assert.equal(await page.locator('#appView .topbar').evaluate(n=>getComputedStyle(n).display),'none');
        assert.equal(await page.locator('#brandLogoTop').evaluate(n=>getComputedStyle(n).display),'none');
        const dock=await page.locator('#financeStyleBottomNav').evaluate(n=>{
          const r=n.getBoundingClientRect();
          return {bottom:Math.round(r.bottom),top:Math.round(r.top),height:Math.round(r.height),viewport:innerHeight};
        });
        assert.equal(Math.abs(dock.bottom-dock.viewport)<=1,true);
        assert.equal(dock.top>dock.viewport/2,true);
        assert.equal(dock.height>=60,true);
      }else{
        assert.equal(await page.locator('#financeStyleDesktopNav').evaluate(n=>getComputedStyle(n).display),'flex');
        assert.equal(await page.locator('#financeStyleBottomNav').evaluate(n=>getComputedStyle(n).display),'none');
        assert.equal(await page.locator('#appView .topbar').evaluate(n=>getComputedStyle(n).display),'none');
        assert.equal(await page.locator('.sidebar-brand-mark-wrap').evaluate(n=>getComputedStyle(n).display),'none');
      }
      for(const id of ['personalAppName','personalAppShortName','personalAppSubtitle','personalReportTitle']){
        assert.equal(await page.locator('#'+id).getAttribute('required'),null);
      }
      record('Finance navigation is viewport-bottom docked, canonical Companion logo is permanent, top logo is removed, and identity text inputs are optional');
      assert.equal(await page.locator('#personalThemeKey').inputValue(),financeThemeBefore);
      assert.equal(await page.locator('.period-controls').evaluate(n=>getComputedStyle(n).display),'none');
      assert.equal(await page.locator('.workspace-title').evaluate(n=>getComputedStyle(n).display),'none');
      assert.equal(await page.locator('#financeTimeChip').evaluate(n=>getComputedStyle(n).display),'flex');
      assert.equal(await page.locator('.finance-learning-workspace-brand').evaluate(n=>getComputedStyle(n).display),width<=920?'grid':'flex');
      assert.equal((await page.locator('.finance-learning-workspace-brand h1').textContent()).trim(),'Arbor Vitae Finance');
      if(width>920){
        assert.equal(await page.locator('.finance-learning-sidebar-brand').evaluate(n=>getComputedStyle(n).display),'grid');
        assert.equal((await page.locator('.finance-learning-sidebar-brand strong').textContent()).trim(),'Arbor Vitae Finance');
      }
      const clockUi=await page.locator('#financeTimeChip').evaluate(node=>{
        const r=node.getBoundingClientRect();
        return {
          width:Math.round(r.width),
          height:Math.round(r.height),
          date:node.querySelector('#financeTimeDate')?.textContent||'',
          time:node.querySelector('#financeTimeClock')?.textContent||''
        };
      });
      assert.equal(clockUi.width>100,true);
      assert.equal(clockUi.height>=48,true);
      assert.match(clockUi.date,/\d{2}/);
      assert.match(clockUi.time,/^\d{2}:\d{2}$/);
      await page.locator('#financeTimeChip').click();
      await page.waitForFunction(()=>!document.getElementById('financePeriodPicker')?.hidden);
      assert.equal(await page.locator('#financePeriodPicker').getAttribute('aria-hidden'),'false');
      const pickerVisual=await page.locator('#financePeriodPicker').evaluate(node=>{
        const card=node.querySelector('.finance-period-picker-card');
        const input=node.querySelector('#financePeriodMonth');
        const css=(el)=>getComputedStyle(el);
        return {
          cardFont:css(card).fontFamily,
          inputFont:css(input).fontFamily,
          inputBackground:css(input).backgroundColor,
          inputColor:css(input).color
        };
      });
      assert.equal(/Times New Roman|Times/i.test(pickerVisual.cardFont),false);
      assert.equal(/Times New Roman|Times/i.test(pickerVisual.inputFont),false);
      assert.equal(pickerVisual.inputBackground,'rgb(255, 255, 255)');
      assert.notEqual(pickerVisual.inputColor,'rgb(255, 255, 255)');
      const activeMonth=await page.locator('#financePeriodMonth').inputValue();
      assert.match(activeMonth,/^\d{4}-\d{2}$/);
      await page.locator('#financePeriodPrevious').click();
      const previousMonth=await page.locator('#financePeriodMonth').inputValue();
      assert.notEqual(previousMonth,activeMonth);
      await page.locator('#financePeriodPickerCancel').click();
      await page.waitForFunction(()=>document.getElementById('financePeriodPicker')?.hidden===true);
      assert.equal(await page.locator('#financeTimeChip').getAttribute('aria-expanded'),'false');
      assert.equal(await page.evaluate(()=>typeof window.ACMS_APP_BRIDGE?.requestPeriodDate),'function');
      record('Finance default header is a floating live date/time chip; period controls appear only on demand');
      for(const legacyTheme of ['senja','feminina','neon']){
        await page.evaluate(theme=>{document.body.dataset.acmsTheme=theme;document.documentElement.dataset.acmsTheme=theme;},legacyTheme);
        const clean=await page.locator('#appView').evaluate(node=>{
          const panel=node.querySelector('#dashboardPrimaryPanel');
          const input=node.querySelector('#transactionDate');
          const workspace=node.querySelector('.workspace-header');
          const rain=node.querySelector('.rain-polish-layer');
          const css=(el)=>el?getComputedStyle(el):null;
          return {
            appBackground:css(node).backgroundColor,
            panelBackground:css(panel).backgroundColor,
            inputBackground:css(input).backgroundColor,
            panelColor:css(panel).color,
            workspaceImage:css(workspace).backgroundImage,
            rainDisplay:css(rain).display
          };
        });
        assert.equal(clean.appBackground,'rgb(238, 243, 247)');
        assert.equal(clean.panelBackground,'rgb(255, 255, 255)');
        assert.equal(clean.inputBackground,'rgb(255, 255, 255)');
        assert.equal(clean.panelColor,'rgb(36, 52, 60)');
        assert.equal(clean.rainDisplay,'none');
        assert.match(clean.workspaceImage,/linear-gradient/);
      }
      await page.evaluate(theme=>{
        if(theme){document.body.dataset.acmsTheme=theme;document.documentElement.dataset.acmsTheme=theme;}
        else{delete document.body.dataset.acmsTheme;delete document.documentElement.dataset.acmsTheme;}
        document.querySelector('.main > .tabs .tab-button[data-tab="dashboard"]')?.click();
      },financeThemeDatasetBefore);
      await visible('tab-dashboard');
      record('Finance Arbor Learning style stays clean across Senja/Feminina/Neon residue states and preserves conventional theme control');
      await page.screenshot({path:path.join(out,`finance-style-learning-${width}.png`),fullPage:false});
      if(width===390||width===1440){
        for(const [tab,file] of [['transactions','transactions'],['settings','settings'],['focus','focus']]){
          await page.evaluate(tab=>document.querySelector(`.main > .tabs .tab-button[data-tab="${tab}"]`)?.click(),tab);
          await visible(`tab-${tab}`);
          if(tab==='settings'){
            await page.evaluate(()=>{document.body.dataset.acmsTheme='neon';document.documentElement.dataset.acmsTheme='neon';});
            const cleanSettings=await page.locator('#tab-settings').evaluate(node=>{
              const css=(el)=>getComputedStyle(el);
              const panel=node.querySelector('#personalizationPanel');
              const subsection=node.querySelector('.settings-subsection-panel');
              const anime=node.querySelector('#animeSettingsPanel');
              const input=node.querySelector('#personalAppName');
              const dormant=node.querySelector('.classic-theme-only-setting');
              return {
                panelBg:css(panel).backgroundColor,
                subsectionBg:css(subsection).backgroundColor,
                animeBg:css(anime).backgroundColor,
                inputBg:css(input).backgroundColor,
                dormantDisplay:css(dormant).display,
                panelShadow:css(panel).boxShadow
              };
            });
            assert.equal(cleanSettings.panelBg,'rgb(255, 255, 255)');
            assert.equal(cleanSettings.subsectionBg,'rgb(255, 255, 255)');
            assert.equal(cleanSettings.animeBg,'rgb(255, 255, 255)');
            assert.equal(cleanSettings.inputBg,'rgb(255, 255, 255)');
            assert.equal(cleanSettings.dormantDisplay,'none');
            assert.equal(/0px 0px 28px|0px 20px 60px/.test(cleanSettings.panelShadow),false);
            record(`Learning settings remove Neon residue at ${width}px`);
            await page.evaluate(theme=>{
              if(theme){document.body.dataset.acmsTheme=theme;document.documentElement.dataset.acmsTheme=theme;}
              else{delete document.body.dataset.acmsTheme;delete document.documentElement.dataset.acmsTheme;}
            },financeThemeDatasetBefore);
          }
          await page.screenshot({path:path.join(out,`finance-style-learning-${file}-${width}.png`),fullPage:false});
        }
        await page.evaluate(()=>document.querySelector('.main > .tabs .tab-button[data-tab="dashboard"]')?.click());
        await visible('tab-dashboard');
        await page.locator('#financeTimeChip').click();
        await page.waitForFunction(()=>!document.getElementById('financePeriodPicker')?.hidden);
        await page.screenshot({path:path.join(out,`finance-style-learning-period-picker-${width}.png`),fullPage:false});
        await page.evaluate(()=>window.ACMSFinanceStyle.closePeriodPicker());
        await page.waitForFunction(()=>document.getElementById('financePeriodPicker')?.hidden===true);

        const companionButton=width<=920?'#financeStyleBottomCompanion':'#financeStyleDesktopCompanion';
        await page.locator(companionButton).click();
        await page.waitForFunction(()=>document.body.classList.contains('finance-companion-direct-mode')&&window.ACMSFocusCompanion?.getState?.().currentView==='home'&&window.ACMSFocusCompanion?.getState?.().deviceState==='awake');
        assert.equal(await page.locator('#focusCompanionPanel').getAttribute('aria-hidden'),'false');
        assert.equal(await page.locator(companionButton).getAttribute('aria-current'),'page');
        assert.equal(await page.locator('#financeStyleMoreButton').evaluate(n=>n.classList.contains('is-active')),false);
        const focusChrome=await page.locator('#focusBoard > .focus-toolbar').evaluate(n=>getComputedStyle(n).visibility);
        assert.equal(focusChrome,'hidden');
        await page.screenshot({path:path.join(out,`finance-style-learning-companion-direct-${width}.png`),fullPage:false});
        await page.evaluate(()=>window.ACMSFocusCompanion?.emergencyDismiss?.());
        await page.waitForFunction(()=>document.getElementById('focusCompanionPanel')?.hidden===true&&!document.body.classList.contains('finance-companion-direct-mode'));
        await page.waitForFunction(()=>document.getElementById('acmsCompanionOrb')?.hidden!==false);
        await page.evaluate(()=>document.querySelector('.main > .tabs .tab-button[data-tab="dashboard"]')?.click());
        await visible('tab-dashboard');
        record(`Companion opens directly without visible Focus First chrome at ${width}px`);
        record(`Founder visual matrix captured for Finance Learning at ${width}px`);
      }
      await page.evaluate(()=>window.ACMSFinanceStyle.applyStyle('classic',{save:true,reason:'qa-rollback'}));
      await page.waitForFunction(()=>document.body.dataset.financeStyle==='classic');
      assert.equal(await page.locator('#personalThemeKey').inputValue(),financeThemeBefore);
      await page.screenshot({path:path.join(out,`finance-style-classic-${width}.png`),fullPage:true});
      record('Finance style returns to Classic ACMS without changing Finance data or theme preference');
      if(width===390){
        await page.goBack();await visible('launcherView');await page.locator('#openLearningWorkspaceButton').click();await visible('learningHomePanel');
        await page.locator('#learningBottomMore').click();await visible('learningMorePanel');assert.equal(await page.locator('#learningOpenAdministratorButton').isDisabled(),true);await page.locator('#learningBottomHome').click();await visible('learningHomePanel');record('More menu keeps Administrator entry locked for non-admin');
        await page.evaluate(()=>window.__learningQA.resetCounters());await page.locator('#learningBottomCompanion').click();await page.waitForFunction(()=>document.body.classList.contains('learning-companion-direct-mode'));
        assert.equal(await page.locator('#appView').isVisible(),false);assert.equal(await page.locator('#learningWorkspaceView').isVisible(),true);assert.equal(await page.locator('#learningCompanionPortal').getAttribute('aria-hidden'),'false');await page.waitForFunction(()=>window.ACMSFocusCompanion?.getState?.().currentView==='home'&&window.ACMSFocusCompanion?.getState?.().deviceState==='awake');assert.deepEqual(await page.evaluate(()=>window.__learningQA.counters()),{data:0,vault:0});record('Learning Companion opens Home without Finance/Vault hydration');
        await page.goBack();await visible('learningHomePanel');assert.equal(await page.locator('#learningCompanionPortal').getAttribute('aria-hidden'),'true');
      }
      await page.reload();await visible('launcherView');await page.locator('#launcherLogoutButton').click();await visible('loginView');record('logout clears authenticated surface');
      administrator=true;await login();await visible('launcherView');await page.locator('#openLearningWorkspaceButton').click();await visible('learningHomePanel');
      await page.locator('#learningBottomMore').click();await visible('learningMorePanel');assert.equal(await page.locator('#learningOpenAdministratorButton').isEnabled(),true);record('admin login exposes authenticated System Maintainer entry');
      await page.locator('#learningBottomHome').click();await visible('learningHomePanel');
      allowed=false;await page.goBack();await visible('paymentGateView');await page.goForward();await visible('paymentGateView');
      await page.reload();await visible('paymentGateView');record('inactive session: back, forward and refresh stay gated');
      await page.locator('#paymentGateLogoutButton').click();await visible('loginView');
      await login();await visible('paymentGateView');record('inactive login blocks launcher');
      allowed=true;statusFailure=true;await page.reload();await visible('paymentGateView');record('access status failure fails closed');
      assert.deepEqual(errors,[],'uncaught browser exceptions');record('no uncaught browser exceptions');
      fs.writeFileSync(path.join(out,`missing-assets-${width}.json`),JSON.stringify([...new Set(missing)],null,2));
      await context.close();console.log('PASS browser '+width+'px');
    }
  }finally{await browser.close();server.close();fs.writeFileSync(path.join(out,'learning-browser-results.json'),JSON.stringify(records,null,2));}
  console.log('LEARNING_DASHBOARD_016_BROWSER_PASS '+records.length+' checks (auth/access/data fixtures)');
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
