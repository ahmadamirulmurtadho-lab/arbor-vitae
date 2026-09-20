import fs from "node:fs";
import assert from "node:assert/strict";

const registry=fs.readFileSync(new URL("../public/assets/companion-capability-registry.js",import.meta.url),"utf8");
const worker=fs.readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
const maintainer=fs.readFileSync(new URL("../public/assets/ai-maintainer-companion-map.js",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../public/assets/app.js",import.meta.url),"utf8");
const index=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");

const defs=[];
for(const line of registry.split(/\r?\n/)){
  const s=line.trim().replace(/,$/,"");
  if(!s.startsWith('["'))continue;
  try{const row=JSON.parse(s);if(row.length===10)defs.push(row);}catch{}
}
assert.equal(defs.length,69);
assert.equal(defs.filter(x=>x[8]==="active").length,62);
assert.match(maintainer,/runFunctionCheck/);
assert.match(maintainer,/executeControlledAction/);
assert.match(maintainer,/active_probe_required_for_runtime_verified:true/);
assert.match(maintainer,/CONTROLLED_MUTATIONS/);
assert.match(app,/stepUpSystemMaintainer/);
assert.match(app,/state\.api\.signIn\(state\.user\.email,secret\)/);
assert.match(worker,/MAINTAINER_STEP_UP_MAX_AGE_SECONDS = 600/);
assert.match(worker,/MAINTAINER_ACC_PHRASE = "ACC MAINTENANCE"/);
assert.match(worker,/crypto\.randomUUID\(\)/);
assert.match(worker,/__system_maintainer\/permits/);
assert.match(worker,/handleMaintainerActionAuthorize/);
assert.match(worker,/handleMaintainerActionConsume/);
assert.match(worker,/risk_d_execution_forbidden_in_maintainer_v2:true/);
assert.doesNotMatch(worker,/MAINTAINER_CONTROLLED_TOOLS[\s\S]*"transaction\.delete"/);
assert.doesNotMatch(worker,/MAINTAINER_CONTROLLED_TOOLS[\s\S]*"period\.finalize"/);
assert.match(index,/>System Maintainer</);
assert.match(index,/ONLY FOR ADMINISTRATOR\./);
assert.match(index,/Periksa fungsi aktif/);
assert.match(index,/ACC MAINTENANCE/);
assert.doesNotMatch(index.slice(index.indexOf('id="aiMaintainerPanel"'),index.indexOf('id="privacyStatusPanel"')),/>AI Maintainer</);
console.log(JSON.stringify({ok:true,registry_records:69,active_capabilities:62,active_probe:true,step_up:true,one_time_permit:true,risk_d_blocked:true,controlled_maintenance:true},null,2));
