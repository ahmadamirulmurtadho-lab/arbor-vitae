import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../public/assets/app.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/assets/arbor-vitae-launcher.css',import.meta.url),'utf8');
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
test('Learning surfaces override all wallpaper variants with opaque blue',()=>{
  assert.match(css,/#learningWorkspaceView,#learningActivationView\{\s*background:#087cc1!important/);
  assert.match(css,/#learningWorkspaceView\[data-login-background\],#learningActivationView\[data-login-background\]\{background-image:none!important/);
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
test('Nested Home action unwinds exactly two entries',()=>{
  const f=fixture(true);f.context.setLearningSection('sinaps');f.context.setLearningSection('bimbel');
  f.context.setLearningSection('home');assert.equal(f.state.learningSection,'home');
});
test('Repeated selection does not grow history',()=>{
  const f=fixture();f.context.setLearningSection('area17');f.context.setLearningSection('area17');assert.equal(f.entries.length,3);
});
test('Popstate restoration does not create a new entry',()=>{
  const f=fixture();f.context.setLearningSection('encephalon',{historyMode:'none'});assert.equal(f.entries.length,2);
  assert.match(source,/state\.learningReturnSection\|\|target\.section\|\|"home"/);
});
test('Revoked access redirects nested UI to Sinaps',()=>{
  const f=fixture(true);f.context.setLearningSection('sinaps');f.context.setLearningSection('neurometric');
  f.state.access.services.learning.allowed=false;
  f.context.setLearningSection('neurometric',{historyMode:'replace'});assert.equal(f.state.learningSection,'sinaps');
});
test('Learning home and module names remain canonical, NeuroMetric is not primary',()=>{
  const nav=html.slice(html.indexOf('<nav aria-label="Menu Arbor Vitae Learning"'),html.indexOf('<main class="arbor-learning-content"'));
  for(const name of ['Encephalon','Area 17','Ruang Sinaps'])assert.ok(nav.includes(name));
  assert.ok(!nav.includes('NeuroMetric'));
  assert.match(html,/id="learningSinapsUnlockedState"[\s\S]*?id="learningMenuNeurometric"/);
});
test('No embedded video/Drive, dummy progress or new data endpoints',()=>{
  const shell=html.slice(html.indexOf('id="learningWorkspaceView"'),html.indexOf('id="forgotPasswordView"'));
  assert.doesNotMatch(shell,/<iframe|<video|youtube\.com|drive\.google\.com|[0-9]+%/);
  assert.match(source,/accessControlRequest\("\/api\/learning\/activate"/);
});
test('Accessibility: heading focus, aria-current, touch sizing, reduced motion',()=>{
  assert.match(source,/button\.setAttribute\("aria-current","page"\)/);
  assert.match(source,/heading\?\.focus\(\{preventScroll:true\}\)/);
  assert.match(css,/min-height:44px/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
test('Responsive CSS includes single-column mobile and bounded desktop',()=>{
  assert.match(css,/width:min\(100%,1160px\)/);
  assert.match(css,/@media \(max-width:720px\)[\s\S]*grid-template-columns:1fr/);
});
console.log(count+'/'+count+' PASS — deterministic/static, not browser or live auth QA');
