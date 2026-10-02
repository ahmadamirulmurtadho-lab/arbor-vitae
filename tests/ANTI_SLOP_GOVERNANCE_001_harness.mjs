import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");
const exists=(p)=>fs.existsSync(path.join(root,p));

const expected=[
  [".agents/skills/antislop/SKILL.md","name: antislop"],
  [".agents/skills/antislop-ui/SKILL.md","name: antislop-ui"],
  [".agents/skills/antislop-copywriting/SKILL.md","name: antislop-copywriting"],
  [".agents/skills/antislop-human/SKILL.md","name: antislop-human"],
  [".agents/skills/antislop-layoutmobile/SKILL.md","name: antislop-layoutmobile"],
  [".agents/skills/antislop-code/SKILL.md","name: antislop-code"]
];

let pass=0;
const test=(name,fn)=>{
  fn();
  pass++;
  console.log(`PASS ${pass}: ${name}`);
};

test("root AGENTS.md contains mandatory anti-slop pointer",()=>{
  const agents=read("AGENTS.md");
  assert.match(agents,/<!-- antislop:start -->/);
  assert.match(agents,/mandatory pre-update gate/i);
  assert.match(agents,/v3\.2\.11/);
  assert.match(agents,/eece033d2727b1357a996d02e3633b5f8cdffdf2/);
});

for(const [file,needle] of expected){
  test(`${file} installed`,()=>{
    assert.ok(exists(file),file);
    assert.match(read(file),new RegExp(needle.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&")));
  });
}

test("human contrast helper scripts are present",()=>{
  assert.ok(exists(".agents/skills/antislop-human/contrast-check.py"));
  assert.ok(exists(".agents/skills/antislop-human/contrast-mcp.py"));
});

test("MIT license and upstream provenance are retained",()=>{
  const license=read("third_party/anti-slop-v3.2.11/LICENSE");
  const source=read("third_party/anti-slop-v3.2.11/SOURCE.md");
  assert.match(license,/MIT License/);
  assert.match(license,/Miqdad Badjuber/);
  assert.match(source,/v3\.2\.11/);
  assert.match(source,/eece033d2727b1357a996d02e3633b5f8cdffdf2/);
});

console.log(`\nANTI_SLOP_GOVERNANCE_001_PASS ${pass}/${pass}`);
