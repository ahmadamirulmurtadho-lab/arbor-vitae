const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'qa-local');
const source=fs.readFileSync(path.join(root,'public/assets/app.js'),'utf8');
const hook=`loadAllData=async()=>{};window.__libraryQA={block:()=>{state.learningBlockId='another-block';syncLearningContextLabels();}};`;
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.join(root,'public',pathname==='/'?'index.html':pathname);
  if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  res.end(pathname==='/assets/app.js'?source.replace('  init();',hook+'\n  init();'):fs.readFileSync(file));
});
function pdfFixture(){
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R /Outlines 10 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 9 0 R >> >> /Contents 4 0 R >>',
    'PAGE_ONE',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 9 0 R >> >> /Contents 6 0 R >>',
    'PAGE_TWO',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 600] /Resources << /Font << /F1 9 0 R >> >> /Contents 8 0 R >>',
    'PAGE_THREE',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Outlines /First 11 0 R /Last 11 0 R /Count 1 >>',
    '<< /Title (QA anatomy chapter) /Parent 10 0 R /Dest [5 0 R /Fit] >>'
  ];
  const texts=['QA anatomy page one','QA clinical target page two','QA page three'];
  for(let i=0;i<3;i++){const text=`BT /F1 16 Tf 30 550 Td (${texts[i]}) Tj ET`;objects[3+i*2]=`<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`;}
  let pdf='%PDF-1.7\n',offsets=[0];
  objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf));pdf+=`${index+1} 0 obj\n${object}\nendobj\n`;});
  const xref=Buffer.byteLength(pdf);pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';
  return Buffer.from(pdf+`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
}
const pdf=pdfFixture(),image=Buffer.from(JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/library-cover-images.json'))).webp,'base64');
const records=[];
(async()=>{
  const {learningConsentDocument}=await import('../worker/learning-consent.js');
  const consentDocument=await learningConsentDocument();
  const {defaultThalamusCatalog,thalamusViewerResponse}=await import('../worker/thalamus.js');
  fs.mkdirSync(out,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  try{
    for(const width of [390,768,1440]){
      let administrator=false,contentRequests=0,coverRequests=0,consentAccepted=false,consentWrites=0;
      const user={id:'00000000-0000-4000-8000-000000000031',email:'library-qa@example.test',user_metadata:{}};
      const access=()=>({allowed:true,administrator,services:{learning:{allowed:true}},display_name:'QA fixture'});
      let books=Array.from({length:30},(_,index)=>({id:`11111111-1111-4111-8111-${String(index+1).padStart(12,'0')}`,title:`Anatomi QA ${String(index).padStart(2,'0')}`,author_text:index===1?'QA special author':'QA medical author',edition:'QA edition',publisher:'QA publisher',description:'QA description',cover_version:index===1?1:index===2?2:0,labels:[{id:'22222222-2222-4222-8222-222222222222',name:'Atlas'}],created_at:`2026-10-${String(30-index).padStart(2,'0')}T00:00:00Z`,updated_at:'2026-10-02T00:00:00Z'}));
      const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
      const errors=[];
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),reply=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
        if(url.pathname.startsWith('/auth/v1/'))return reply(url.pathname==='/auth/v1/token'?{access_token:'qa-token',refresh_token:'qa-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user}:user);
        if(url.origin==='https://www.eano.eu'){assert.equal(req.headers().authorization,undefined);return route.fulfill({status:200,contentType:'text/html',body:'<h1>Synthetic external website</h1>'});}
        if(url.origin!==base)return route.abort();
        if(url.pathname==='/api/access/status')return reply({ok:true,access:access()});
        if(url.pathname==='/api/learning/general-consent'){
          if(req.method()==='POST'){consentWrites++;const data=req.postDataJSON();assert.equal(data.content_hash,consentDocument.content_hash);assert.equal(Object.values(data.affirmations).every(value=>value===true),true);consentAccepted=true;}
          return reply({ok:true,document:consentDocument,accepted:consentAccepted,acceptance:consentAccepted?{accepted_at:'2026-10-11T07:00:00Z',content_hash:consentDocument.content_hash}:null});
        }
        if(url.pathname==='/api/learning/thalamus/catalog')return reply({ok:true,catalog:defaultThalamusCatalog(),can_manage:administrator});
        if(url.pathname==='/api/learning/thalamus/favorites')return reply({ok:true,favorites:{ids:[]}});
        if(url.pathname==='/api/learning/thalamus/viewer'){const response=thalamusViewerResponse(new Request(req.url()));return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});}
        if(url.pathname==='/api/payment/config')return reply({ok:true,access:access(),config:{},policy:{}});
        if(url.pathname==='/api/learning/catalog')return reply({ok:true,catalog:{version:'arbor-vitae.learning-catalog.v1',blocks:[]}});
        if(url.pathname==='/api/learning/library/books')return reply({ok:true,books:books.map((book,index)=>({...book,can_edit:administrator||index===0,can_delete:administrator||index===0,can_change_source:administrator||index===0})),can_manage:administrator,can_add_drive_book:true,can_upload_pdf:administrator,labels:administrator?[{id:'22222222-2222-4222-8222-222222222222',name:'Atlas'}]:[]});
        if(url.pathname.endsWith('/cover')){coverRequests++;assert.equal(req.headers().authorization,'Bearer qa-token');return route.fulfill({status:url.search||url.pathname.includes(books[2]?.id)?404:200,contentType:'image/webp',body:image});}
        if(url.pathname.endsWith('/content')){
          contentRequests++;assert.equal(req.headers().authorization,'Bearer qa-token');
          const match=(req.headers().range||'').match(/^bytes=(\d+)-(\d*)$/),start=match?Number(match[1]):0,end=match&&match[2]?Math.min(Number(match[2]),pdf.length-1):pdf.length-1;
          return route.fulfill({status:match?206:200,contentType:'application/pdf',headers:{'Accept-Ranges':'bytes','Content-Length':String(end-start+1),...(match?{'Content-Range':`bytes ${start}-${end}/${pdf.length}`}:{})},body:pdf.subarray(start,end+1)});
        }
        if(/^\/api\/learning\/library\/books\/[0-9a-f-]+$/.test(url.pathname)){
          const id=url.pathname.split('/').pop();
          if(!administrator&&id!==books[0]?.id)return reply({ok:false},403);
          let data,cover;
          if(req.headers()['content-type']?.includes('multipart/form-data')){
            const form=await new Response(req.postDataBuffer(),{headers:{'Content-Type':req.headers()['content-type']}}).formData();data=JSON.parse(form.get('metadata'));cover=form.get('cover');assert.equal(cover.type,'image/webp');
          }else data=req.postDataJSON();
          if(!administrator)assert.deepEqual(data.labels,['Atlas'],'owner metadata edit must retain existing book labels absent from truncated taxonomy');
          if(req.method()==='DELETE'){assert.equal(data.confirm_book_id,id);books=books.filter(book=>book.id!==id);return reply({ok:true,book:{id,deleted:true}});}
          const book=books.find(book=>book.id===id);Object.assign(book,data,{updated_at:'2026-10-02T01:00:00Z',labels:data.labels.map((name,index)=>({id:'33333333-3333-4333-8333-'+String(index+1).padStart(12,'0'),name}))});if(cover)book.cover_version++;if(data.remove_cover)book.cover_version=0;
          return reply({ok:true,book});
        }
        if(url.pathname.startsWith('/api/'))return reply({ok:true,items:[],tracks:[]});
        return route.continue();
      });
      const page=await context.newPage();page.setDefaultTimeout(30000);page.on('pageerror',error=>errors.push(error.message));
      const pass=name=>records.push({width,name,status:'PASS'});
      await page.goto(base,{waitUntil:'load'});await page.locator('#loginEmail').fill(user.email);await page.locator('#loginPassword').fill('QA-local-password!');await page.locator('#loginButton').click();
      await page.locator('#openLearningWorkspaceButton').click();await page.locator('[data-learning-section=encephalon]').first().click();
      await page.locator('#learningConsentDialog[open]').waitFor();assert.equal(contentRequests,0);assert.equal(coverRequests,0);
      for(const checkbox of await page.locator('#learningConsentDialog input[type="checkbox"]').all())await checkbox.check();
      await page.locator('#learningConsentAgree').click();pass('first-use general consent before protected library requests');
      await page.waitForFunction(()=>document.querySelectorAll('.library-book-card').length===30);
      assert.equal(await page.locator('#learningEncephalonAdminAddBookButton').isVisible(),true);
      assert.equal(await page.locator('.library-book-menu-actions').getByText('Edit buku',{exact:true}).count(),1);pass('non-admin owns one editable book; other-user actions absent');
      await page.locator('#learningEncephalonAdminAddBookButton').click();assert.equal(await page.locator('#learningEncephalonSourceModeDrive').isChecked(),true);assert.equal(await page.locator('#learningEncephalonSourceModeUpload').isDisabled(),true);assert.equal(await page.locator('#learningEncephalonBookExistingLabels').isVisible(),true);await page.keyboard.press('Escape');pass('contributor Drive-only existing-label form');
      await page.waitForFunction(()=>document.querySelector('.library-book-cover img'));
      assert.ok(coverRequests>0);assert.equal(await page.locator('.library-book-card').first().locator('img').count(),0);pass('protected cover, title, author, placeholder');
      const geometry=await page.locator('#learningEncephalonBookList').evaluate(list=>({columns:getComputedStyle(list).gridTemplateColumns.split(' ').length,overflow:document.documentElement.scrollWidth>innerWidth,covers:[...list.querySelectorAll('.library-book-cover')].slice(0,5).map(cover=>{const r=cover.getBoundingClientRect();return r.width/r.height;})}));
      assert.equal(geometry.columns,width===1440?5:width===768?3:2);assert.equal(geometry.overflow,false);assert.ok(geometry.covers.every(ratio=>Math.abs(ratio-2/3)<.01));pass('responsive cover grid');
      const styling=await page.locator('#learningEncephalonPanel').evaluate(panel=>({background:getComputedStyle(panel).backgroundColor,active:getComputedStyle(panel.querySelector('.encephalon-library-label.is-active')).backgroundColor,font:getComputedStyle(panel.querySelector('input')).fontFamily}));assert.equal(styling.background,'rgba(0, 0, 0, 0)');assert.equal(styling.active,'rgb(8, 121, 101)');assert.match(styling.font,/sans-serif/);pass('theme isolation and category contrast');
      const shellVisual=await page.evaluate(async()=>{
        const hero=document.querySelector('#learningWorkspaceView .learning-rg-hero');
        const nav=document.querySelector('#learningWorkspaceView .learning-bottom-nav');
        const title=document.querySelector('#learningEncephalonPanel .encephalon-library-header h2');
        const pseudo=nav?getComputedStyle(nav,'::after'):null;
        const titleStyle=title?getComputedStyle(title):null;
        let animeLoaded=false,animeWidth=0,animeHeight=0;
        try{
          const probe=new Image();
          probe.src=new URL('./assets/anime/encephalon/library-anime-senja-sidebar.webp',location.href).href;
          await probe.decode();
          animeLoaded=probe.naturalWidth>0&&probe.naturalHeight>0;
          animeWidth=probe.naturalWidth;
          animeHeight=probe.naturalHeight;
        }catch{}
        return {
          heroDisplay:hero?getComputedStyle(hero).display:'',
          titleText:title?.textContent?.trim()||'',
          titleVisible:!!title&&titleStyle?.display!=='none'&&titleStyle?.visibility!=='hidden'&&title.getBoundingClientRect().width>1&&title.getBoundingClientRect().height>1,
          navHeight:nav?.getBoundingClientRect().height||0,
          animeBackground:pseudo?.backgroundImage||'',
          animeLoaded,
          animeWidth,
          animeHeight
        };
      });
      assert.equal(shellVisual.titleText,'General Library');
      assert.equal(shellVisual.titleVisible,true,'General Library must remain a visible local page title');
      if(width===1440){
        assert.equal(shellVisual.heroDisplay,'none');
        assert.ok(shellVisual.navHeight>700,'desktop General Library sidebar should extend toward full viewport height');
        assert.match(shellVisual.animeBackground,/library-anime-senja-sidebar\.webp/);
        assert.equal(shellVisual.animeLoaded,true,'approved Anime Senja sidebar asset must decode in-browser');
        assert.ok(shellVisual.animeWidth>0&&shellVisual.animeHeight>0);
      }else{
        assert.notEqual(shellVisual.heroDisplay,'none');
      }
      pass('local General Library title, hidden desktop Learning hero, and decoded anime senja sidebar');
      const before=await page.locator('.encephalon-library-book strong').allTextContents();await page.evaluate(()=>window.__libraryQA.block());assert.deepEqual(await page.locator('.encephalon-library-book strong').allTextContents(),before);pass('block-independent catalog');
      await page.locator('#learningEncephalonSearchInput').fill('special author');assert.equal(await page.locator('.library-book-card').count(),1);pass('author search');
      await page.locator('#learningEncephalonSearchInput').fill('no QA match');assert.equal(await page.locator('#learningEncephalonEmpty').isVisible(),true);pass('search empty state');
      await page.locator('#learningEncephalonSearchInput').fill('Anatomi');await page.locator('#learningEncephalonSort').selectOption('za');assert.match(await page.locator('.encephalon-library-book strong').first().textContent(),/29/);pass('title search and sorting');
      await page.locator('#learningEncephalonLabelBar').getByRole('button',{name:'Atlas',exact:true}).click();assert.equal(await page.locator('.library-book-card').count(),30);pass('category labels');
      await page.locator('#learningEncephalonFilterToggle').click();await page.locator('#learningEncephalonOfflineOnly').check();await page.waitForFunction(()=>document.querySelectorAll('.library-book-card').length===0);await page.locator('#learningEncephalonResetFilters').click();await page.locator('#learningEncephalonFilterToggle').click();pass('offline filter and reset');
      await page.locator('.encephalon-library-book').nth(8).scrollIntoViewIfNeeded();const scroll=await page.evaluate(()=>scrollY);
      await page.locator('.encephalon-library-book').nth(8).click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().pdfLoaded);
      const shell=await page.locator('#learningDocumentReader').evaluate(reader=>({library:reader.classList.contains('library-reading-view'),rect:{width:reader.getBoundingClientRect().width,height:reader.getBoundingClientRect().height},sourceVisible:reader.querySelector('.learning-document-source-row').getClientRects().length>0}));
      assert.equal(shell.library,true);assert.equal(shell.rect.width,width);assert.equal(shell.rect.height,900);assert.equal(shell.sourceVisible,false);assert.match(await page.locator('#learningDocumentReaderTitle').textContent(),/Anatomi/);assert.match(await page.locator('#learningDocumentReaderSubtitle').textContent(),/QA/);pass('direct immersive canonical Reader and book identity');
      await page.locator('#learningDocumentNextPage').click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().pageNumber===2);await page.locator('#learningDocumentPrevPage').click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().pageNumber===1);
      await page.locator('#learningDocumentZoomIn').click();assert.ok(await page.evaluate(()=>window.ArborDocumentReader.getState().zoom)>1);await page.locator('#learningDocumentZoomOut').click();pass('page navigation and zoom');
      await page.locator('#learningDocumentSidebarToggle').click();await page.locator('.learning-document-outline-item').first().click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().pageNumber===2);await page.locator('#learningDocumentSidebarClose').click();pass('TOC navigation');
      await page.locator('#learningDocumentSearchToggle').click();await page.locator('#learningDocumentSearchInput').fill('page three');await page.locator('#learningDocumentSearchForm button').click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().pageNumber===3);pass('canonical text search');
      await page.waitForFunction(()=>window.ArborDocumentReader.getState().renderCacheEntries>=2);assert.ok(await page.evaluate(()=>window.ArborDocumentReader.getState().renderCachePixels)<=20_000_000);pass('bounded render cache and adjacent pages');
      await page.locator('#learningDocumentFullscreen').click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().fullscreen);await page.locator('#learningDocumentFullscreen').click();await page.waitForFunction(()=>!window.ArborDocumentReader.getState().fullscreen);pass('native fullscreen and return to reading shell');
      await page.locator('#learningDocumentLibraryBack').focus();await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.querySelector('#learningDocumentReader').contains(document.activeElement)),true);pass('Reader keyboard focus remains inside shell');
      await page.screenshot({path:path.join(out,`library-reader-${width}.png`)});
      await page.locator('#learningDocumentLibraryBack').click();await page.waitForFunction(()=>document.querySelector('#learningDocumentReader').classList.contains('hidden'));
      assert.equal(await page.locator('#learningEncephalonSearchInput').inputValue(),'Anatomi');assert.equal(await page.locator('#learningEncephalonSort').inputValue(),'za');assert.ok(Math.abs(await page.evaluate(()=>scrollY)-scroll)<3);pass('back restores query sort and scroll');
      const card=page.locator('.library-book-card').first();await card.locator('summary').click();await card.getByRole('button',{name:'Simpan offline',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.library-offline-status')?.textContent==='✓ Offline');
      const priorRequests=contentRequests;await card.locator('.encephalon-library-book').click();await page.waitForFunction(()=>window.ArborDocumentReader.getState().sourceMode==='library-offline');assert.equal(contentRequests,priorRequests);pass('OPFS local-first opens without a network probe');
      const offlineBytes=await page.evaluate(()=>({diagnostic:window.ArborDocumentReader.getState().libraryDiagnostic.totalBytes,matrix:window.ArborDocumentReader.getFailureMatrixSnapshot().totalBytes}));
      assert.equal(offlineBytes.diagnostic,pdf.length);assert.equal(offlineBytes.matrix,pdf.length);pass('offline diagnostics retain the verified local file size');
      await page.keyboard.press('Escape');await page.waitForFunction(()=>document.querySelector('#learningDocumentReader').classList.contains('hidden'));pass('Escape closes Reader');
      await page.screenshot({path:path.join(out,`library-catalog-${width}.png`),fullPage:true});
      await page.locator('#learningEncephalonSearchInput').fill('');await page.locator('#learningEncephalonSort').selectOption('az');
      const ownCard=page.locator('[data-library-book-id="'+books[0].id+'"]');await ownCard.locator('summary').click();await ownCard.getByRole('button',{name:'Edit buku',exact:true}).click();assert.equal(await page.locator('#learningEncephalonEditForm [name=source]').inputValue(),'');assert.equal(await page.locator('#learningEncephalonEditForm [name=existing_labels]').isVisible(),true);assert.equal(await page.locator('#learningEncephalonEditForm [name=labels]').isVisible(),false);await page.locator('#learningEncephalonEditForm [name=description]').fill('Owner changed description');await page.locator('#learningEncephalonEditForm [name=source]').fill('https://drive.google.com/file/d/fixture-owner-source/view');await page.locator('#learningEncephalonEditForm button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#learningEncephalonEditDialog').open);assert.equal(books[0].description,'Owner changed description');assert.equal(books[0].source,'https://drive.google.com/file/d/fixture-owner-source/view');delete books[0].source;pass('owner edit and source mutation use existing labels without source prefill');
      administrator=true;await page.locator('#learningBottomHome').click();await page.waitForFunction(()=>document.querySelector('#learningWorkspaceView').dataset.learningSection==='home');await page.locator('[data-learning-section=encephalon]').first().click();await page.waitForFunction(()=>!document.querySelector('#learningEncephalonAdminAddBookButton').classList.contains('hidden'));
      await page.locator('#learningEncephalonAdminAddBookButton').click();assert.equal(await page.locator('#learningEncephalonSourceModeUpload').isChecked(),true);await page.keyboard.press('Escape');pass('direct admin add dialog defaults to upload');
      await page.locator('.library-book-card').first().locator('summary').click();await page.locator('.library-book-card').first().getByRole('button',{name:'Edit buku',exact:true}).click();await page.locator('#learningEncephalonEditForm [name=title]').fill('QA edited book');await page.locator('#learningEncephalonEditForm [name=description]').fill('QA updated description');await page.locator('#learningEncephalonEditForm [name=labels]').fill('QA category, QA anatomy');await page.locator('#learningEncephalonEditForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#learningEncephalonEditDialog').open===false);await page.locator('#learningEncephalonSearchInput').fill('QA edited book');await page.waitForFunction(()=>document.querySelectorAll('.library-book-card').length===1);assert.match(await page.locator('.library-book-labels').textContent(),/QA anatomy/);pass('metadata description label edit reflects committed catalog');
      const png=await page.evaluate(async()=>{const canvas=document.createElement('canvas');canvas.width=60;canvas.height=90;const ctx=canvas.getContext('2d');ctx.fillStyle='#087965';ctx.fillRect(0,0,60,90);return Array.from(new Uint8Array(await (await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))).arrayBuffer()));});
      await page.locator('.library-book-card summary').click();await page.getByRole('button',{name:'Ganti sampul',exact:true}).click();await page.locator('#learningEncephalonEditForm [name=cover]').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:Buffer.from(png)});await page.locator('#learningEncephalonEditForm button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#learningEncephalonEditDialog').open===false);await page.waitForFunction(()=>document.querySelector('.library-book-cover img'));pass('PNG conversion and protected cover replacement');
      await page.locator('.library-book-card summary').click();await page.getByRole('button',{name:'Hapus buku',exact:true}).click();await page.locator('#learningEncephalonDeleteConfirm').click();await page.waitForFunction(()=>document.querySelector('#learningEncephalonDeleteDialog').open===false);await page.waitForFunction(()=>document.querySelectorAll('.library-book-card').length===0);pass('confirmed canonical deletion');
      await page.locator('#learningBottomHome').click();await page.locator('#learningHomePanel .arbor-learning-nav-card[data-learning-section=thalamus]').click();await page.locator('#thalamusSearch').fill('EANO');await page.locator('#thalamusList').getByRole('button',{name:'Buka',exact:true}).click();
      await page.locator('#thalamusBrowser[open]').waitFor();assert.deepEqual(await page.locator('#thalamusBrowser').boundingBox(),{x:0,y:0,width,height:900});assert.equal(await page.locator('#thalamusBrowser button:visible').count(),1);assert.equal(context.pages().length,1);
      await page.frameLocator('#thalamusBrowserFrame').frameLocator('iframe').getByText('Synthetic external website').waitFor();await page.locator('#thalamusBrowserBack').click();assert.equal(await page.locator('#thalamusSearch').inputValue(),'EANO');assert.equal(consentWrites,1);pass('real app fullscreen Thalamus viewer and shared one-time consent');
      assert.deepEqual(errors,[]);pass('no browser exceptions');await context.close();console.log(`PASS desktop library browser ${width}px`);
    }
    fs.writeFileSync(path.join(out,'encephalon-desktop-library-browser.json'),JSON.stringify(records,null,2));
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
