import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const worker=fs.readFileSync(path.join(root,'worker','index.js'),'utf8');
const amiChat=fs.readFileSync(path.join(root,'public','assets','companion-ami-chat.js'),'utf8');
const index=fs.readFileSync(path.join(root,'public','index.html'),'utf8');
let pass=0;
function ok(name,fn){try{fn();console.log(`PASS ${name}`);pass++;}catch(e){console.error(`FAIL ${name}: ${e.message}`);process.exitCode=1;}}

ok('generic citation is deterministic prefix, not footer',()=>{
  assert.match(worker,/Berdasarkan bahan rujukan Ami, \$\{lowerFirstForAmiPrefix\(body\)\}/);
  assert.doesNotMatch(worker,/function amiSourceFooter/);
});
ok('model is forbidden to emit generic citation itself',()=>assert.match(worker,/JANGAN menulis frasa “Berdasarkan bahan rujukan Ami” sendiri/));
ok('natural Ami style explicitly preserved',()=>assert.match(worker,/natural, hangat, sederhana, tidak kaku/));
ok('duplicate model generic citation is stripped',()=>assert.match(worker,/function stripAmiModelCitation/));
ok('generic prefix still evidence-gated',()=>assert.match(worker,/hasGeneric=evidence\.some\(\(item\)=>item\.public_citation_style === "generic_ami_reference"\)/));
ok('explicit sources remain deterministic',()=>assert.match(worker,/Sumber: \$\{explicit\.join\("; "\)\}\./));
ok('no-source guard remains',()=>assert.match(worker,/fixedAmiNoSourceResponse/));
ok('source-first hard rule remains',()=>assert.match(worker,/SOURCE-FIRST HARD RULE/));
ok('definitive diagnosis guard remains',()=>assert.match(worker,/Jangan mengklaim diagnosis definitif/));
ok('individual dose guard remains',()=>assert.match(worker,/Jangan memberi resep atau dosis individual/));
ok('short referential follow-up gets prior user context for retrieval',()=>{assert.match(amiChat,/retrievalQueryForFollowUp/);assert.match(amiChat,/Pertanyaan lanjutan:/);});
ok('Ami chat cache-bust updated',()=>assert.match(index,/ami-chat-003-clinic-kb-001-r1/));
console.log(`RESULT ${pass}/12 PASS`);
if(process.exitCode)process.exit(process.exitCode);
