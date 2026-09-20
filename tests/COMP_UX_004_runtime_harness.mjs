import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source=fs.readFileSync('public/assets/companion-appearance-mode.js','utf8');
const storage=new Map();
const listeners=new Map();
const body={dataset:{}};
const panel={dataset:{}};
const status={textContent:'',dataset:{}};
const appStatus={textContent:''};
const buttons=['classic','paper'].map(mode=>({mode,classes:new Set(),attrs:new Map([['data-companion-appearance-mode',mode]]),classList:{toggle(name,on){on?this.owner.classes.add(name):this.owner.classes.delete(name)}},setAttribute(k,v){this.attrs.set(k,String(v))},getAttribute(k){return this.attrs.get(k)},addEventListener(){}}));
for(const b of buttons)b.classList.owner=b;
const document={
  readyState:'complete',body,
  getElementById(id){if(id==='focusCompanionPanel')return panel;if(id==='companionAppearanceModeStatus')return status;if(id==='companionSettingsAppStatus')return appStatus;return null},
  querySelectorAll(selector){return selector==='[data-companion-appearance-mode]'?buttons:[]},
  addEventListener(){}
};
class CustomEvent{constructor(type,opts={}){this.type=type;this.detail=opts.detail}}
const window={document,CustomEvent,ACMS_APP_BRIDGE:{notify(){}},dispatchEvent(evt){const handlers=listeners.get(evt.type)||[];for(const fn of handlers)fn(evt)},addEventListener(type,fn){const a=listeners.get(type)||[];a.push(fn);listeners.set(type,a)}};
const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
const context=vm.createContext({window,document,localStorage,CustomEvent,console});
vm.runInContext(source,context,{filename:'companion-appearance-mode.js'});
const api=window.ACMSCompanionAppearance;
let n=0;const pass=(label,fn)=>{fn();console.log(`PASS ${++n}: ${label}`)};
pass('startup defaults Classic',()=>assert.equal(api.getMode(),'classic'));
pass('startup applies body dataset',()=>assert.equal(body.dataset.companionAppearance,'classic'));
pass('Paper setMode persists',()=>{api.setMode('paper');assert.equal(api.getMode(),'paper');assert.equal(storage.get('acms_companion_appearance_mode_v1'),'paper')});
pass('Paper chat command is consumed locally',()=>{const r=api.handleChatCommand('aktifkan paper mode',{persona:'fifi'});assert.equal(r.handled,true);assert.equal(r.mode,'paper');assert.match(r.reply,/Paper Mode aktif/)});
pass('Classic Indonesian command is consumed locally',()=>{const r=api.handleChatCommand('kembalikan ke mode klasik',{persona:'ami'});assert.equal(r.handled,true);assert.equal(r.mode,'classic');assert.match(r.reply,/Classic Mode aktif/)});
pass('unrelated chat is not intercepted',()=>assert.equal(api.handleChatCommand('jelaskan patofisiologi demam').handled,false));
pass('simple full-chat request returns deterministic local explanation',()=>{const r=api.handleChatCommand('buat tampilan chat lebih sederhana');assert.equal(r.handled,true);assert.match(r.reply,/otomatis disederhanakan/)});
pass('settings UI reflects current mode',()=>{api.setMode('paper');assert.equal(buttons[1].attrs.get('aria-pressed'),'true');assert.equal(buttons[0].attrs.get('aria-pressed'),'false');assert.match(status.textContent,/Paper Mode/)});
pass('Companion reset returns display to Classic',()=>{window.dispatchEvent(new CustomEvent('acms:companion-reset'));assert.equal(api.getMode(),'classic');assert.equal(storage.get('acms_companion_appearance_mode_v1'),'classic')});
pass('panel dataset follows body display state',()=>assert.equal(panel.dataset.companionAppearance,'classic'));
console.log(`COMP-UX-004 runtime: ${n}/${n} PASS`);
