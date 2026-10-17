import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {test} from "node:test";
import {TARGET,verifyRuntime} from "../scripts/pdfjs-runtime-config.mjs";

test("release guard rejects missing, truncated, mismatched worker and manifest",async()=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),"arbor-pdf-runtime-"));
  try{
    await assert.rejects(verifyRuntime(temp),/ENOENT/);
    await fs.cp(TARGET,temp,{recursive:true});
    await verifyRuntime(temp);
    const worker=path.join(temp,"pdf.worker.min.mjs");
    const original=await fs.readFile(worker);
    await fs.writeFile(worker,original.subarray(0,100));
    await assert.rejects(verifyRuntime(temp),/PDFJS_ASSET_INTEGRITY/);
    await fs.writeFile(worker,Buffer.concat([original,Buffer.from("\n// other build")]));
    await assert.rejects(verifyRuntime(temp),/PDFJS_ASSET_INTEGRITY/);
    await fs.writeFile(worker,original);
    await fs.writeFile(path.join(temp,"version.json"),JSON.stringify({package:"pdfjs-dist",version:"0.0.0"}));
    await assert.rejects(verifyRuntime(temp),/PDFJS_MANIFEST_VERSION/);
    const config=await fs.readFile("wrangler.mahasiswa.jsonc","utf8");
    assert.ok(config.includes('"command": "node scripts/prepare-pdfjs-runtime.mjs && node scripts/check-pdfjs-runtime.mjs"'));
  }finally{await fs.rm(temp,{recursive:true,force:true});}
});
