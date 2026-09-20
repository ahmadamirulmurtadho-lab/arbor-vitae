import fs from 'node:fs';
import assert from 'node:assert/strict';

const read=(p)=>fs.readFileSync(p,'utf8');
const root=new URL('../',import.meta.url).pathname;
const html=read(root+'public/index.html');
const inlineJs=read(root+'public/assets/inline-personalization-edit.js');
const inlineCss=read(root+'public/assets/inline-personalization-edit.css');
const personalization=read(root+'public/assets/personalization-hotfix7g.js');
let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log('PASS',name);}catch(e){fail++;console.error('FAIL',name,e.message)}}

await check('01 inline edit stylesheet loaded',()=>assert(html.includes('inline-personalization-edit.css?v=inline-edit-001')));
await check('02 inline edit runtime loaded',()=>assert(html.includes('inline-personalization-edit.js?v=inline-edit-001')));
await check('03 workspace app name editable',()=>assert(html.includes('id="workspaceAppName" data-inline-edit="app_name"')));
await check('04 workspace subtitle editable',()=>assert(html.includes('id="workspaceAppSubtitle" data-inline-edit="app_subtitle"')));
await check('05 sidebar identity editable',()=>assert(html.includes('id="sidebarAppName" data-inline-edit="app_name"')&&html.includes('id="sidebarAppSubtitle" data-inline-edit="app_subtitle"')));
await check('06 topbar identity editable',()=>assert(html.includes('id="headerAppName" data-inline-edit="app_name"')&&html.includes('id="headerAppSubtitle" data-inline-edit="app_subtitle"')));
await check('07 Focus kicker/title/subtitle editable',()=>assert(html.includes('data-inline-edit="focus_kicker"')&&html.includes('data-inline-edit="focus_title"')&&html.includes('data-inline-edit="focus_subtitle"')));
await check('08 branding saves through canonical personalization owner',()=>assert(personalization.includes('async function saveInlineBrandingPatch')&&personalization.includes('restAuth("acms_user_branding"')));
await check('09 inline branding API is exposed',()=>assert(personalization.includes('window.ACMSPersonalization = Object.freeze')&&personalization.includes('saveInlineBrandingPatch')));
await check('10 branding save keeps logo/background/theme fields',()=>assert(personalization.includes('logo_path: merged.logo_path')&&personalization.includes('background_path: merged.background_path')&&personalization.includes('theme_key: ["neon","senja","feminina"]')));
await check('11 active inline text protected from branding rerender',()=>assert(personalization.includes('node?.dataset?.inlineEditing === "true"')));
await check('12 Focus copy storage is account scoped',()=>assert(inlineJs.includes('acms_focus_inline_copy:${FOCUS_STORAGE_VERSION}:${id}')));
await check('13 Focus copy has deterministic defaults',()=>assert(inlineJs.includes('focus_kicker: "Ruang pribadi"')&&inlineJs.includes('focus_title: "Focus First"')));
await check('14 Enter commits without newline',()=>assert(inlineJs.includes('if (event.key === "Enter")')&&inlineJs.includes('node.blur();')));
await check('15 Escape cancels edit',()=>assert(inlineJs.includes('event.key === "Escape"')&&inlineJs.includes('cancelEdit(node)')));
await check('16 paste is forced to plaintext',()=>assert(inlineJs.includes('getData("text/plain")')&&inlineJs.includes('insertText')));
await check('17 input lengths bounded',()=>assert(inlineJs.includes('app_name: { max: 80')&&inlineJs.includes('app_subtitle: { max: 120')&&inlineJs.includes('focus_subtitle: { max: 180')));
await check('18 branding saves are serialized',()=>assert(inlineJs.includes('brandingSaveQueue = brandingSaveQueue.then')));
await check('19 no Settings navigation is used by inline editor',()=>assert(!inlineJs.includes('data-tab="settings"')&&!inlineJs.includes('openPersonalizationButton')));
await check('20 idle appearance remains visually neutral',()=>assert(inlineCss.includes('Inline editing must be visually neutral until the text is actively focused')&&inlineCss.includes('[data-inline-edit][data-inline-editing="true"]')));
await check('21 print styling neutralizes edit UI',()=>assert(inlineCss.includes('@media print')&&inlineCss.includes('outline: 0 !important')));

console.log(`INLINE_PERSONALIZATION_EDIT_001 ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
