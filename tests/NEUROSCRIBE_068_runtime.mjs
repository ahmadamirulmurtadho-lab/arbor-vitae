import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/neuroscribe-core.js';
const C=globalThis.ArborNeuroScribeCore,pack=notes=>({schema:C.SCHEMA,notes});
test('manual page references accept optional, single and Indonesian range formats',()=>{
  assert.deepEqual(C.parsePages(''),{page:0,pageEnd:0});
  assert.deepEqual(C.parsePages('8'),{page:8,pageEnd:8});
  for(const value of ['1 sd 10','1 s.d. 10','1 sampai 10','1-10','1–10','1 — 10'])assert.deepEqual(C.parsePages(value),{page:1,pageEnd:10});
  for(const value of ['0','10 sd 1','1 sd','1.5','-5','100001','1 sd 100001','<script>','1, 3, 9'])assert.throws(()=>C.parsePages(value));
});
test('legacy single pages survive and ranges retain their endpoints through backup and encryption',async()=>{
  const legacy=C.source({documentId:'book',page:8});assert.equal(legacy.page,8);assert.equal(legacy.pageEnd,8);assert.equal(C.pageLabel(legacy),'8');
  const note=C.create({sources:[{documentId:'book',...C.parsePages('1 sd 10')}],body:'A bounded reference'}),data=pack([note]);
  assert.equal(C.pageLabel(note.sources[0]),'1–10');assert.deepEqual(await C.restore(await C.backup(data)),data);
  assert.deepEqual(await C.decrypt(await C.encrypt(data,'fixture-passphrase-length','owner'),'fixture-passphrase-length','owner'),data);
});
test('concurrent source notes consolidate independently of manual page ranges without dropping endpoints',()=>{
  const original=C.create({id:'source-book',body:'Shared',sources:[{documentId:'book',...C.parsePages('1 sd 5')}]}),a=C.edit(original,{body:'Shared\nFirst',sources:[...original.sources,{documentId:'book',...C.parsePages('6 sd 10')}]}),b=C.edit(original,{body:'Shared\nSecond',sources:[...original.sources,{documentId:'book',...C.parsePages('6 sd 12')}]});
  const merged=C.merge(pack([a]),pack([b])).data;assert.equal(merged.notes.length,1);assert.ok(merged.notes[0].body.includes('First'));assert.ok(merged.notes[0].body.includes('Second'));
  assert.deepEqual(merged.notes[0].sources.map(C.pageLabel).sort(),['1–5','6–10','6–12']);
});
