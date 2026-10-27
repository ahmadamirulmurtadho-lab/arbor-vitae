import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/neuroscribe-core.js';
const C=globalThis.ArborNeuroScribeCore,pack=notes=>({schema:C.SCHEMA,notes});
const session=(book,pages,body)=>C.create({title:'Buku A',body,sourceGroupKey:book,sources:[{documentId:book,title:'Buku A',menu:'Encephalon',...C.parsePages(pages)}]});

test('same book groups independent session identities, bodies and page ranges',()=>{
  const a=session('book-A','1 sd 5','First session'),b=session('book-A','6 sd 10','Second session');assert.notEqual(a.id,b.id);const groups=C.groupNotes([a,b]);assert.equal(groups.length,1);assert.equal(groups[0].notes.length,2);assert.equal(groups[0].title,'Buku A');assert.deepEqual(groups[0].notes.map(n=>C.pageLabel(n.sources[0])),['1–5','6–10']);assert.equal(a.body,'First session');assert.equal(b.body,'Second session');
});
test('equal book titles with different document identities remain separate groups',()=>{
  const groups=C.groupNotes([session('book-A','1','A'),session('book-B','1','B')]);assert.equal(groups.length,2);assert.deepEqual(groups.map(g=>g.key),['book-A','book-B']);
});
test('old combined source notes remain intact as historical sessions and manual notes remain personal',()=>{
  const old=C.create({id:'source-old',title:'Old book',body:'Previously combined text',sources:[{documentId:'old',title:'Old book',menu:'Encephalon',page:8},{documentId:'old',title:'Old book',menu:'Encephalon',page:12}]}),personal=C.create({title:'Personal',sources:[{url:'https://example.org',menu:'Manual'}]});
  const groups=C.groupNotes([old,personal]);assert.equal(groups[0].key,'old');assert.equal(groups[0].notes[0].body,'Previously combined text');assert.equal(groups[0].notes[0].sources.length,2);assert.equal(groups[1].key,'');
});
test('cross-device merge preserves concurrent sessions instead of merging their bodies',()=>{
  const a=session('book-A','1 sd 5','First session'),b=session('book-A','6 sd 10','Second session');const merged=C.merge(pack([a]),pack([b])).data;assert.equal(merged.notes.length,2);assert.equal(C.groupNotes(merged.notes).length,1);assert.deepEqual(new Set(merged.notes.map(n=>n.body)),new Set(['First session','Second session']));
});
test('session grouping and independent Q&A survive backup, encryption, editing and deletion',async()=>{
  const a=session('book-A','1 sd 5','A'),b=C.edit(session('book-A','6 sd 10','B'),{question:'Second-session question',answer:'Second-session answer'}),data=pack([a,b]);
  const restored=await C.restore(await C.backup(data));assert.deepEqual(restored,data);const decoded=await C.decrypt(await C.encrypt(data,'fixture-session-passphrase','owner'),'fixture-session-passphrase','owner');assert.deepEqual(decoded,data);const edited=C.edit(a,{body:'Edited only A'});assert.equal(b.body,'B');assert.equal(b.recallCards[0].answer,'Second-session answer');assert.equal(C.groupNotes([C.edit(edited,{deleted:true}),b])[0].notes.length,1);
});
