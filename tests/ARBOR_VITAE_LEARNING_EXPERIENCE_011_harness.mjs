import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/assets/arbor-learning-dashboard.css',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const maintainer=fs.readFileSync(new URL('../public/assets/system-maintainer-learning.js',import.meta.url),'utf8');
function extract(name){
  const start=source.indexOf('  function '+name+'(');
  assert.ok(start>=0,name);
  const tail=source.slice(start+3);
  const next=tail.search(/\n  (?:async )?function /);
  return source.slice(start,start+3+next);
}
function fixture(allowed=false){
  const nodes=new Map();
  const node=id=>{
    if(!nodes.has(id)){
      const flags=new Set();
      nodes.set(id,{dataset:{},classList:{toggle(k,on){on?flags.add(k):flags.delete(k);},contains:k=>flags.has(k)},querySelector:()=>null,textContent:''});
    }
    return nodes.get(id);
  };
  const state={access:{services:{learning:{allowed}}},learningSection:'home'};
  const key='__arborVitaeNavigation';
  const entries=[{[key]:{screen:'login',depth:0}},{[key]:{screen:'learning',depth:2,section:'home',learningLevel:0}}];
  let position=1;
  const history={
    get state(){return entries[position];},
    pushState(value){entries.splice(position+1);entries.push(value);position++;},
    replaceState(value){entries[position]=value;},
    go(delta){position+=delta;assert.ok(position>=0&&position<entries.length);if(this.state[key].screen==='learning')context.setLearningSection(this.state[key].section,{historyMode:'none'});},
    back(){this.go(-1);}
  };
  const context=vm.createContext({state,history,el:node,all:()=>[],document:{},window:{scrollTo(){}},reportError(){},syncLearningSinapsState(){},learningPanelIds:()=>[]});
  vm.runInContext('const ARBOR_HISTORY_KEY="'+key+'";const ARBOR_HISTORY_DEPTH={login:0,launcher:1,acms:2,learning:2,learningActivation:3};\n'+['readArborNavigation','writeLearningSectionHistory','setLearningSection'].map(extract).join('\n'),context);
  return {context,state,history,entries,node};
}
let count=0;
function test(name,run){run();console.log('PASS '+(++count)+': '+name);}

test('Learning Experience 011 resources remain preserved in approved successor candidates',()=>{
  assert.match(html,/(?:ARBOR-VITAE-BETA-LEARNING-EXPERIENCE-011-20260917|ARBOR-VITAE-FINANCE-PLANNING-001-20260921)/);
  assert.match(html,/arbor=011/);
  assert.match(html,/arbor-vitae-learning-experience-011/);
});
test('Learning 017 keeps an opaque product surface independent of launcher wallpaper',()=>{
  assert.match(css,/background:var\(--learning-page\)!important/);
  assert.match(css,/#learningWorkspaceView\[data-login-background\],[\s\S]*?#learningActivationView\[data-login-background\]\{background-image:none!important\}/);
});
test('Home to library pushes one section; browser Back restores Home',()=>{
  const f=fixture();f.context.setLearningSection('encephalon');assert.equal(f.entries.length,3);
  f.history.back();assert.equal(f.state.learningSection,'home');
});
test('Library to video replaces sibling; Back still reaches Home',()=>{
  const f=fixture();f.context.setLearningSection('encephalon');f.context.setLearningSection('area17');
  assert.equal(f.entries.length,3);f.history.back();assert.equal(f.state.learningSection,'home');
});
test('Explicit Home button unwinds rather than duplicating history',()=>{
  const f=fixture();f.context.setLearningSection('area17');f.context.setLearningSection('home');
  assert.equal(f.state.learningSection,'home');assert.equal(f.history.state.__arborVitaeNavigation.learningLevel,0);
});
test('Guest cannot open NeuroMetric or Area Bimbel',()=>{
  for(const section of ['neurometric','bimbel']){
    const f=fixture();f.context.setLearningSection(section);assert.equal(f.state.learningSection,'sinaps');
  }
});
test('Granted Sinaps to NeuroMetric pushes nested level and Back restores Sinaps',()=>{
  const f=fixture(true);f.context.setLearningSection('sinaps');f.context.setLearningSection('neurometric');
  assert.equal(f.history.state.__arborVitaeNavigation.learningLevel,2);
  f.history.back();assert.equal(f.state.learningSection,'sinaps');
  f.history.back();assert.equal(f.state.learningSection,'home');
});
test('Nested Home action unwinds exactly to Learning home',()=>{
  const f=fixture(true);f.context.setLearningSection('sinaps');f.context.setLearningSection('bimbel');
  f.context.setLearningSection('home');assert.equal(f.state.learningSection,'home');
});
test('Repeated selection does not grow history',()=>{
  const f=fixture();f.context.setLearningSection('area17');f.context.setLearningSection('area17');assert.equal(f.entries.length,3);
});
test('Popstate restoration does not create a new entry',()=>{
  const f=fixture();f.context.setLearningSection('encephalon',{historyMode:'none'});assert.equal(f.entries.length,2);
  assert.match(source,/state\.learningReturnSection\|\|target\.section\|\|(?:learningCompanionReturnSection\|\|)?"home"/);
});
test('Revoked access redirects nested UI to Sinaps',()=>{
  const f=fixture(true);f.context.setLearningSection('sinaps');f.context.setLearningSection('neurometric');
  f.state.access.services.learning.allowed=false;
  f.context.setLearningSection('neurometric',{historyMode:'replace'});assert.equal(f.state.learningSection,'sinaps');
});
test('Founder Learning home preserves core modules and adds Companion prominence',()=>{
  const navStart=html.indexOf('<nav aria-label="Menu Arbor Vitae Learning"');
  const navEnd=html.indexOf('</nav>',navStart);
  const nav=html.slice(navStart,navEnd);
  for(const name of ['Encephalon','Area 17','NeuroScribe','Ruang Sinaps','Companion'])assert.ok(nav.includes(name));
  assert.match(html,/id="learningSinapsUnlockedState"[\s\S]*?id="learningMenuNeurometric"/);
  assert.match(html,/id="learningBottomCompanion"[\s\S]*?>Companion</);
});
test('Medical block selector ships Founder seed blocks without fabricated subjects',()=>{
  for(const name of ['Foundation Medicine I','Foundation Medicine II','Foundation Medicine III','Foundation Medicine IV','Foundation Medicine V','CnD 1','CnD 2','CnD 3','CnD 4'])assert.ok(worker.includes('"'+name+'"'));
  assert.match(html,/id="learningBlockSelect"/);
  assert.match(html,/id="learningSubjectGrid"/);
  assert.match(source,/accessControlRequest\("\/api\/learning\/catalog"\)/);
  assert.match(source,/learningBlockPreferenceKey/);
});
test('Encephalon is a block-independent General Library surface',()=>{
  const idIndex=html.indexOf('id="learningEncephalonPanel"');
  const start=html.lastIndexOf('<section',idIndex);
  const end=html.indexOf('data-learning-panel="area17"',idIndex);
  const panel=html.slice(start,end);
  assert.match(panel,/data-library-scope="global"/);
  assert.match(panel,/data-block-independent="true"/);
  assert.match(panel,/id="learningEncephalonSearchInput"/);
  assert.match(panel,/id="learningEncephalonLabelBar"/);
  assert.match(panel,/Tidak terikat blok/);
  assert.doesNotMatch(panel,/learningOpenDocumentReaderButton|id="learningDocumentUrlInput"|Tautan HTTPS \/ Google Drive/);
  assert.match(panel,/id="learningLibraryBookSource"/);
  assert.match(source,/encephalon\.textContent="General Library · Semua blok"/);
  assert.match(source,/area17\.textContent="Visual Learning · Semua blok"/);
  assert.doesNotMatch(source,/syncLearningContextLabels\(\);setLearningSection\("encephalon"\)/);
  assert.match(source,/Materi kelas "\+subject\.name\+" belum diterbitkan di area pembelajaran berbasis blok/);
  assert.match(css,/#learningEncephalonPanel[\s\S]*?--encephalon-blue:#315f8f/);
});
test('Learning Catalog is server-owned and administrator-editable through existing maintainer',()=>{
  assert.match(worker,/LEARNING_CATALOG_KEY="__learning\/catalog\/catalog\.json"/);
  assert.match(worker,/handleLearningCatalog\(request,env\)/);
  assert.match(worker,/resolveAuthenticatedAccess\(auth\.user,env,\{repairNewAccount:false\}\)/);
  assert.match(worker,/url\.pathname === "\/api\/learning\/catalog"/);
  assert.match(worker,/authorizedMaintainerUser\(request,env,\{permission:"learning\.manage"\}\)/);
  assert.match(worker,/validateMaintainerUnlock\(request,env,auth\)/);
  assert.match(worker,/action==="SAVE_CATALOG"/);
  assert.match(maintainer,/\/api\/maintainer-learning\?scope=catalog/);
  assert.match(maintainer,/action:"SAVE_CATALOG"/);
  assert.match(html,/id="systemMaintainerLearningCatalogSave"/);
});
test('More menu reuses System Maintainer instead of creating a second administrator login',()=>{
  assert.match(html,/id="learningOpenAdministratorButton"[^>]*disabled/);
  assert.match(source,/state\.access\?\.administrator!==true/);
  assert.match(source,/setTab\("settings"\)/);
  assert.match(source,/systemMaintainerUnlockPassword/);
  assert.doesNotMatch(html,/id="learningAdminPassword"/);
});
test('Bottom navigation maps Ruang Sinaps and Companion to Founder positions',()=>{
  const start=html.indexOf('<nav class="learning-bottom-nav"');
  const end=html.indexOf('</nav>',start);
  const nav=html.slice(start,end);
  for(const id of ['learningBottomHome','learningBottomSinaps','learningBottomCompanion','learningBottomActivation','learningBottomMore'])assert.ok(nav.includes(id));
  assert.ok(nav.indexOf('learningBottomSinaps')<nav.indexOf('learningBottomCompanion'));
  assert.ok(nav.indexOf('learningBottomCompanion')<nav.indexOf('learningBottomActivation'));
  assert.match(source,/openLearningCompanion/);
  assert.match(source,/window\.ACMSFocusCompanion/);
});
test('Canonical document reader remains mounted without a normal-user General Library source-entry control',()=>{
  const readerStart=html.indexOf('id="learningDocumentReader"');
  const shell=html.slice(html.indexOf('id="learningWorkspaceView"'),readerStart>0?readerStart:html.indexOf('id="forgotPasswordView"'));
  const adminStart=shell.indexOf('id="learningLibraryAdminPanel"');
  const publicShell=adminStart>0?shell.slice(0,adminStart):shell;
  assert.doesNotMatch(shell,/<iframe|<video|youtube\.com|[0-9]+%|ruangguru|roboguru|brain academy/i);
  assert.doesNotMatch(publicShell,/drive\.google\.com|id="learningOpenDocumentReaderButton"/i);
  if(readerStart>0){
    const reader=html.slice(readerStart,html.indexOf('id="forgotPasswordView"',readerStart));
    assert.match(reader,/id="learningDocumentFrame"/);
    assert.match(reader,/id="learningDocumentReaderTitle"/);
  }
  assert.match(source,/accessControlRequest\("\/api\/learning\/activate"/);
});
test('Accessibility keeps heading focus, aria-current, touch sizing and reduced motion',()=>{
  assert.match(source,/button\.setAttribute\("aria-current","page"\)/);
  assert.match(source,/heading\?\.focus\(\{preventScroll:true\}\)/);
  assert.match(css,/min-height:44px/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
test('Responsive CSS provides compact subject, quick action and bottom navigation grids',()=>{
  assert.match(css,/width:min\(100%,1160px\)/);
  for(const n of [2,3,4,5])assert.ok(css.includes('repeat('+n+',minmax(0,1fr))'));
  assert.match(css,/grid-template-columns:repeat\(8,minmax\(0,1fr\)\)/);
});
test('NeuroScribe uses sibling history and returns to Home',()=>{
  const f=fixture();f.context.setLearningSection('neuroscribe');
  assert.equal(f.state.learningSection,'neuroscribe');f.history.back();assert.equal(f.state.learningSection,'home');
});
test('More is a sibling Learning section and returns to Home',()=>{
  const f=fixture();f.context.setLearningSection('more');assert.equal(f.state.learningSection,'more');
  f.history.back();assert.equal(f.state.learningSection,'home');
});
test('Dashboard NeuroMetric shortcut inserts Sinaps parent before nested entry',()=>{
  const f=fixture(true);f.context.setLearningSection('neurometric');
  f.history.back();assert.equal(f.state.learningSection,'sinaps');
  f.history.back();assert.equal(f.state.learningSection,'home');
});
test('Sibling to nested shortcut replaces sibling with Sinaps parent',()=>{
  const f=fixture(true);f.context.setLearningSection('encephalon');f.context.setLearningSection('neurometric');
  f.context.setLearningSection('sinaps');assert.equal(f.state.learningSection,'sinaps');
  f.context.setLearningSection('home');assert.equal(f.state.learningSection,'home');
});
test('Direct nested shortcut Home action unwinds to Learning home',()=>{
  const f=fixture(true);f.context.setLearningSection('neurometric');f.context.setLearningSection('home');
  assert.equal(f.state.learningSection,'home');
});
console.log(count+'/'+count+' PASS - deterministic/static, not live auth QA');
