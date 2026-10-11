const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'public/index.html'),'utf8');
const styles=[...html.matchAll(/<link\b[^>]*>/g)].map(match=>match[0]).filter(tag=>tag.includes('rel="stylesheet"')&&!tag.includes('data-acms-deferred-style')&&!tag.includes('media="print"')).map(tag=>tag.match(/href="([^"]+)"/)[1].split('?')[0]);

(async()=>{
 const {learningConsentDocument}=await import('../worker/learning-consent.js');
 const documentData=await learningConsentDocument();
 const browser=await chromium.launch({headless:true});
 const measurements=[];
 try{
  const page=await browser.newPage();
  await page.setContent('<html><body><button>Encephalon</button></body></html>');
  for(const file of styles)await page.addStyleTag({content:fs.readFileSync(path.join(root,'public',file),'utf8')});
  await page.evaluate(documentData=>{
   window.ACMS_APP_BRIDGE={getCurrentUser:()=>({id:'synthetic-contrast-user'}),requestLearningConsent:async()=>({accepted:false,document:documentData})};
  },documentData);
  await page.addScriptTag({path:path.join(root,'public/assets/learning-consent.js')});
  await page.evaluate(()=>void window.ArborLearningConsent.ensure('encephalon'));
  await page.locator('#learningConsentDialog[open]').waitFor();
  for(const checkbox of await page.locator('#learningConsentDialog input').all())await checkbox.check();
  assert.equal(await page.locator('#learningConsentAgree').isEnabled(),true);
  for(const colorScheme of ['light','dark'])for(const theme of ['neon','senja','feminina'])for(const width of [320,390,1440]){
   await page.emulateMedia({colorScheme});await page.setViewportSize({width,height:800});
   await page.evaluate(theme=>document.body.dataset.acmsTheme=theme,theme);
   const result=await page.locator('#learningConsentDialog').evaluate(dialog=>{
    const rgb=value=>value.match(/[\d.]+/g).map(Number);
    const lum=values=>values.slice(0,3).map(value=>{const v=value/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    const background=element=>{const layers=[];for(let current=element;current;current=current.parentElement){const values=rgb(getComputedStyle(current).backgroundColor);layers.push(values);if(values.length===3||values[3]===1)break;}return layers.reverse().reduce((base,values)=>values.slice(0,3).map((value,i)=>value*(values[3]??1)+base[i]*(1-(values[3]??1))),[255,255,255]);};
    const entries=[...dialog.querySelectorAll('h2,h3,p,legend,label span,a,button:not(:disabled)')].filter(element=>element.textContent.trim()).map(element=>{
     const text=lum(rgb(getComputedStyle(element).color)),bg=lum(background(element));return {tag:element.tagName,ratio:(Math.max(text,bg)+.05)/(Math.min(text,bg)+.05)};
    });
    return {minimum:Math.min(...entries.map(entry=>entry.ratio)),entries,overflow:dialog.scrollWidth>dialog.clientWidth,background:getComputedStyle(dialog).backgroundColor,color:getComputedStyle(dialog).color};
   });
   assert.ok(result.minimum>=4.5,`${theme}/${colorScheme}/${width}: text contrast ${result.minimum.toFixed(2)} < 4.5`);
   assert.equal(result.overflow,false);
   measurements.push({theme,colorScheme,width,minimumContrast:Number(result.minimum.toFixed(2)),background:result.background,color:result.color});
  }
  await page.setViewportSize({width:390,height:800});await page.emulateMedia({colorScheme:'light'});
  await page.evaluate(()=>{document.body.dataset.acmsTheme='senja';document.documentElement.style.fontSize='200%';});
  assert.equal(await page.locator('#learningConsentDialog').evaluate(dialog=>dialog.scrollWidth>dialog.clientWidth),false);
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.locator('#learningConsentDialog').evaluate(dialog=>dialog.scrollTop=0);
  if(process.env.CONSENT_SCREENSHOT)await page.screenshot({path:process.env.CONSENT_SCREENSHOT});
  console.log(JSON.stringify({result:'PASS',cases:measurements.length,measurements,zoom200:'PASS'}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
