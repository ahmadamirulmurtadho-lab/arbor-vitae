/* Local UI QA only. Auth/entitlement fixtures are intercepted in the browser;
   never send credentials or fixture requests to a real backend. */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'docs', 'learning011-screenshots');
const base = process.env.LEARNING_QA_URL || 'http://127.0.0.1:8765';
const source = fs.readFileSync(path.join(root, 'public/assets/app.js'), 'utf8');
const fixtureHook = `
  window.__learningQA={
    enter: (allowed=false) => {
      state.user={id:"local-qa-fixture"};
      state.session={access_token:"local-fixture-not-a-credential"};
      state.access={allowed:true,services:{learning:{allowed},acms:{allowed:true}}};
      showLauncher(state.access);recordLauncherNavigation();
    },
    appearance: (background) => {
      state.launcherAppearance={background,anime:background};
      applyLauncherAppearance();renderLearningCharacter();
    }
  };
`;
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const results=[];
  try{
    for(const [width,height] of [[1440,900],[1024,768],[390,844],[360,640]]){
      const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block'});
      let allowed=false;
      const errors=[];
      await context.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin!==base)return route.abort();
        if(url.pathname==='/assets/app.js')return route.fulfill({contentType:'text/javascript',body:source.replace('  init();',fixtureHook+'\n  init();')});
        if(url.pathname.startsWith('/api/')){
          const payload=url.pathname==='/api/access/status'?{access:{allowed:true,services:{learning:{allowed},acms:{allowed:true}}}}:{};
          return route.fulfill({contentType:'application/json',body:JSON.stringify(payload)});
        }
        return route.continue();
      });
      const page=await context.newPage();
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base,{waitUntil:'load'});
      await page.locator('#openPublicLearningButton').click();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      const check=async(name)=>{
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'horizontal overflow: '+name);
        const surface=await page.locator('#learningWorkspaceView').evaluate(node=>({color:getComputedStyle(node).backgroundColor,image:getComputedStyle(node).backgroundImage}));
        assert.equal(surface.image,'none');
        assert.equal(surface.color,'rgb(8, 124, 193)');
        await page.screenshot({path:path.join(output,width+'-'+name+'.png'),fullPage:true});
      };
      await check('home');
      await page.locator('#learningMenuEncephalon').click();
      await page.locator('#learningEncephalonPanel').waitFor({state:'visible'});
      await check('encephalon');
      await page.goBack();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      await page.locator('#learningMenuArea17').click();
      await page.locator('#learningArea17Panel').waitFor({state:'visible'});
      await check('area17');
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      await page.locator('#learningMenuSinaps').click();
      await page.locator('#learningSinapsLockedState').waitFor({state:'visible'});
      assert.equal(await page.locator('#learningMenuNeurometric').isVisible(),false);
      await check('sinaps-guest');
      await page.locator('#openLearningActivationButton').click();
      await page.locator('#loginView').waitFor({state:'visible'});
      await page.goBack();
      await page.locator('#learningSinapsPanel').waitFor({state:'visible'});
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#loginView').waitFor({state:'visible'});
      // Fresh authenticated UI fixture; real auth is not tested.
      await page.evaluate(()=>window.__learningQA.enter(false));
      await page.locator('#openLearningWorkspaceButton').click();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      await page.locator('#learningMenuSinaps').click();
      await page.locator('#openLearningActivationButton').click();
      await page.locator('#learningActivationView').waitFor({state:'visible'});
      assert.equal(await page.locator('#learningActivationView').evaluate(n=>getComputedStyle(n).backgroundImage),'none');
      await page.screenshot({path:path.join(output,width+'-token-fixture.png'),fullPage:true});
      await page.locator('#learningActivationBackButton').click();
      await page.locator('#learningSinapsPanel').waitFor({state:'visible'});
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#launcherView').waitFor({state:'visible'});
      allowed=true;
      await page.evaluate(()=>window.__learningQA.enter(true));
      await page.locator('#openLearningWorkspaceButton').click();
      await page.locator('#learningMenuSinaps').click();
      await page.locator('#learningSinapsUnlockedState').waitFor({state:'visible'});
      await check('sinaps-unlocked-fixture');
      await page.locator('#learningMenuNeurometric').click();
      await page.locator('#learningNeurometricPanel').waitFor({state:'visible'});
      await check('neurometric-fixture');
      await page.goBack();
      await page.locator('#learningSinapsPanel').waitFor({state:'visible'});
      await page.locator('#learningMenuBimbel').click();
      await page.locator('#learningBimbelPanel').waitFor({state:'visible'});
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#learningSinapsPanel').waitFor({state:'visible'});
      await page.locator('.arbor-learning-home').click();
      await page.locator('#learningHomePanel').waitFor({state:'visible'});
      await page.evaluate(()=>window.__learningQA.appearance('feminina'));
      await check('home-feminina');
      await page.locator('#learningWorkspaceBackButton').click();
      await page.locator('#launcherView').waitFor({state:'visible'});
      await page.goBack();
      await page.locator('#loginView').waitFor({state:'visible'});
      results.push({width,height,status:'PASS',pageErrors:errors});
      await context.close();
    }
    fs.writeFileSync(path.join(root,'docs/QA_LEARNING_011_BROWSER.json'),JSON.stringify(results,null,2));
    console.log(JSON.stringify(results,null,2));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
