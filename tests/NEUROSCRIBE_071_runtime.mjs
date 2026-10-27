import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/assets/neuroscribe-core.js';
const C=globalThis.ArborNeuroScribeCore,pack=notes=>({schema:C.SCHEMA,notes});
const card=(question,answer)=>({id:crypto.randomUUID(),question,answer,review:{due:0,interval:0}});

test('old single Q&A becomes one stable card without losing its review schedule',()=>{
  const old={id:'legacy-note',version:'old-version',title:'Old',body:'Body',question:'Old question',answer:'Old answer',review:{due:1234,interval:8}};
  const first=C.note(old),second=C.note(old);assert.equal(first.recallCards.length,1);assert.equal(first.recallCards[0].id,second.recallCards[0].id);assert.deepEqual(first.recallCards[0].review,old.review);assert.equal(first.question,old.question);
});
test('hundreds of pairs survive backup and owner-bound encrypted sync intact',async()=>{
  const recallCards=Array.from({length:250},(_,i)=>card('Question '+i,'Answer '+i)),data=pack([C.create({recallCards})]);
  assert.deepEqual((await C.restore(await C.backup(data))).notes[0].recallCards,recallCards);
  const envelope=await C.encrypt(data,'fixture-passphrase-for-many-questions','owner-one');assert.deepEqual((await C.decrypt(envelope,'fixture-passphrase-for-many-questions','owner-one')).notes[0].recallCards,recallCards);
  await assert.rejects(C.decrypt(envelope,'fixture-passphrase-for-many-questions','owner-two'));
});
test('editing or deleting one pair preserves other answers and schedules',()=>{
  const a=card('First','One'),b={...card('Second','Two'),review:{due:9876,interval:4}},n=C.create({recallCards:[a,b]});
  const edited=C.edit(n,{recallCards:[{...a,answer:'Updated'},b]});assert.deepEqual(edited.recallCards[1],b);assert.equal(edited.question,'First');
  const deleted=C.edit(edited,{recallCards:edited.recallCards.filter(c=>c.id!==a.id)});assert.deepEqual(deleted.recallCards,[b]);assert.equal(deleted.question,'Second');
  assert.deepEqual(C.edit(deleted,{recallCards:[]}).recallCards,[]);
});
test('legacy edit callers update only the first card, retaining all additional pairs',()=>{
  const n=C.create({recallCards:[card('A','one'),card('B','two')]});const edited=C.edit(n,{question:'Changed',answer:'New',review:{due:99,interval:2}});
  assert.equal(edited.recallCards[0].question,'Changed');assert.equal(edited.recallCards[0].answer,'New');assert.deepEqual(edited.recallCards[1],n.recallCards[1]);assert.equal(edited.review.due,99);
});
test('same-source concurrent additions and conflicting answers retain both versions',()=>{
  const original=C.create({id:'source-shared',sources:[{documentId:'same-book'}],recallCards:[card('Shared','Original')]}),extraA=card('New A','Answer A'),extraB=card('New B','Answer B');
  const a=C.edit(original,{recallCards:[{...original.recallCards[0],answer:'Edited A'},extraA]}),b=C.edit(original,{recallCards:[{...original.recallCards[0],answer:'Edited B'},extraB]});
  const merged=C.merge(pack([a]),pack([b])).data.notes;assert.equal(merged.length,1);assert.equal(merged[0].recallCards.length,4);assert.deepEqual(new Set(merged[0].recallCards.map(c=>c.answer)),new Set(['Edited A','Edited B','Answer A','Answer B']));
  assert.equal(new Set(merged[0].recallCards.map(c=>c.id)).size,4);
});
test('malformed, duplicate and overlong question cards are rejected instead of truncated',()=>{
  const n=C.create(),a=card('A','B');for(const recallCards of [null,{},[a,a],[{...a,question:'x'.repeat(2001)}],[{...a,answer:'x'.repeat(10001)}],[{...a,id:'<script>'}],[{...a,question:12}]])assert.throws(()=>C.note({...n,recallCards}));
});
