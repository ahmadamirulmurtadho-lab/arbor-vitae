const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..'),raw=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const card=raw.match(/<section class="system-maintainer-card" id="systemMaintainerCardExplore" hidden>[\s\S]*?<\/section>/)[0].replace(' hidden>','>');
const login=raw.split('\n').find(s=>s.includes('id="startExploreButton"'));
const fixture=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/styles.css"><link rel="stylesheet" href="/assets/explore-login.css"><link rel="stylesheet" href="/assets/system-maintainer-explore.css"><style>body{margin:0;padding:12px}main{padding:12px}</style></head><body>${login}<main class="panel" id="systemMaintainerContent">${card}</main><script>
let current='owner';window.testSession=value=>{current=value;dispatchEvent(new Event('acms:session-change'));};window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:current}),requestAIMaintainer:async(path,options)=>{if(options.expectedUserId!==current)throw Error('Account changed');return fetch(path,{method:options.method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+current,'X-ACMS-Maintainer-Unlock':'valid'},...(options.body?{body:JSON.stringify(options.body)}:{})});}};
</script><script src="/assets/explore-runtime.js"></script><script src="/assets/system-maintainer-explore.js"></script></body></html>`;

(async()=>{
 const {handleMaintainerExploreSettings,readExploreSettings,publicExploreSettings}=await import('../worker/explore-settings.js');
 let object=null,seq=0,posts=0,publicFailure=false,delayGet=0;
 const bucket={get:async()=>object?{etag:object.etag,json:async()=>JSON.parse(object.value)}:null,put:async(key,value,options)=>{if(options.onlyIf.etagMatches&&options.onlyIf.etagMatches!==object?.etag||options.onlyIf.etagDoesNotMatch==='*'&&object)return null;object={value,etag:String(++seq)};return {etag:object.etag};}};
 const env={ACMS_USER_ASSETS:bucket};
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://local');
   if(url.pathname==='/test'){res.setHeader('Content-Type','text/html');return res.end(fixture);}
   if(url.pathname==='/clock'){
    const session={id:'11111111-1111-4111-8111-111111111111',expires_at:Date.now()+7200000,remaining_ms:7200000,access_token:'explore:test'};
    res.setHeader('Content-Type','text/html');return res.end('<html><head><meta charset="utf-8"><script type="application/json" id="exploreBootstrap">'+JSON.stringify(session)+'</script><script src="/assets/explore-isolation.js"></script></head><body></body></html>');
   }
   if(url.pathname==='/api/explore/config'){
    res.setHeader('Content-Type','application/json');if(publicFailure){publicFailure=false;res.statusCode=503;return res.end('{}');}return res.end(JSON.stringify({ok:true,...publicExploreSettings(await readExploreSettings(env))}));
   }
   if(url.pathname==='/api/maintainer-explore'){
    if(req.method==='GET'&&delayGet)await new Promise(r=>setTimeout(r,delayGet));
    const chunks=[];for await(const c of req)chunks.push(c);if(req.method==='POST')posts++;
    const request=new Request('https://test.local'+url.pathname,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
    const response=await handleMaintainerExploreSettings(request,env,{sameOrigin:()=>true,authorize:async r=>r.headers.get('Authorization')==='Bearer owner'?{user:{id:'owner'},maintainer:{is_founder:true}}:{error:Response.json({ok:false,error:{message:'Hanya Administrator Utama.'}},{status:403})},unlock:async()=>({ok:true})});
    res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()));
   }
   const file=path.join(root,'public',url.pathname);if(!file.startsWith(path.join(root,'public')+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
   res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(file));
  }catch(error){res.statusCode=500;res.end(error.message);}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});
 try{
  for(const width of [320,390,768,1440]){
   object=null;const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/test');await page.getByText('5 menit',{exact:true}).waitFor();
   assert.equal(await page.locator('#maintainerExploreSave').isDisabled(),true);
   await page.locator('#maintainerExploreLoad').click();await page.waitForFunction(()=>!document.getElementById('maintainerExploreSave').disabled);
   await page.locator('#maintainerExploreValue').fill('2');await page.locator('#maintainerExploreUnit').focus();await page.keyboard.press('End');await page.locator('#maintainerExploreSave').focus();await page.keyboard.press('Enter');
   await page.getByText('2 jam',{exact:true}).waitFor();await page.getByText('Durasi demo global tersimpan.',{exact:false}).waitFor();
   assert.equal(JSON.parse(object.value).duration_minutes,120);
   await page.reload();await page.locator('#maintainerExploreLoad').click();await page.waitForFunction(()=>!document.getElementById('maintainerExploreSave').disabled);assert.equal(await page.locator('#maintainerExploreValue').inputValue(),'2');assert.equal(await page.locator('#maintainerExploreUnit').inputValue(),'hours');
   const before=posts;await page.locator('#maintainerExploreValue').fill('25');await page.locator('#maintainerExploreSave').click();await page.getByText('Isi durasi 1 menit sampai 24 jam, dalam kelipatan satu menit.').waitFor();assert.equal(posts,before);
   await page.locator('#maintainerExploreValue').fill('1.5');await page.locator('#maintainerExploreSave').click();await page.waitForFunction(()=>document.getElementById('exploreDurationLabel').textContent==='90 menit');assert.equal(JSON.parse(object.value).duration_minutes,90);
   const old=JSON.parse(object.value);old.duration_minutes=30;old.revision=crypto.randomUUID();object={value:JSON.stringify(old),etag:String(++seq)};
   await page.locator('#maintainerExploreValue').fill('2');await page.locator('#maintainerExploreSave').click();await page.getByText('Pengaturan berubah di tab lain.',{exact:false}).waitFor();assert.equal(await page.locator('#maintainerExploreSave').isDisabled(),true);
   await page.locator('#maintainerExploreLoad').click();await page.waitForFunction(()=>!document.getElementById('maintainerExploreSave').disabled);assert.equal(await page.locator('#maintainerExploreValue').inputValue(),'30');
   await page.screenshot({path:'../work/demo074-'+width+'.png'});
   assert.equal(await page.locator('#systemMaintainerCardExplore').evaluate(n=>[...n.querySelectorAll('input,select,button')].every(c=>c.getBoundingClientRect().height>=44)),true);
   await page.evaluate(()=>document.documentElement.style.fontSize='200%');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.evaluate(()=>document.documentElement.style.fontSize='');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.evaluate(()=>testSession('visitor'));await page.locator('#maintainerExploreLoad').click();await page.getByText('Hanya Administrator Utama.',{exact:true}).waitFor();assert.equal(await page.locator('#maintainerExploreSave').isDisabled(),true);
   await page.evaluate(()=>testSession('owner'));delayGet=200;await page.locator('#maintainerExploreLoad').click();await page.evaluate(()=>testSession('visitor'));await page.waitForTimeout(250);delayGet=0;assert.equal(await page.locator('#maintainerExploreSave').isDisabled(),true);assert.equal(await page.locator('#maintainerExploreCurrent').innerText(),'Durasi belum dimuat.');
   publicFailure=true;await page.evaluate(()=>ArborExploreDuration.refresh());await page.getByText('Durasi demo',{exact:true}).waitFor();
   assert.deepEqual(errors,[]);console.log('PASS '+width+': minute/hour save, reload, public label, invalid input, CAS conflict, denied/stale account and 200% layout');await page.close();
  }
  const clock=await browser.newPage();await clock.goto('http://127.0.0.1:'+server.address().port+'/clock');await clock.waitForSelector('#exploreTimer');assert.match(await clock.locator('#exploreTimer').innerText(),/Mode Jelajah · \d:\d{2}:\d{2}/);await clock.close();console.log('PASS hours countdown uses H:MM:SS');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
