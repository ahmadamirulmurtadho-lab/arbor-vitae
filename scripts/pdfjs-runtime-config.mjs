import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";

export const VERSION="5.6.205";
export const BASE="https://cdn.jsdelivr.net/npm/pdfjs-dist@"+VERSION;
export const TARGET=path.resolve("public/assets/vendor/pdfjs");
export const FILES=[
  ["build/pdf.min.mjs","pdf.min.mjs","2221020ea508479dcc1221f36f2731656339230097c69ba1f78802832c0ad685"],
  ["build/pdf.worker.min.mjs","pdf.worker.min.mjs","51a2fd1ea47f1a9b0814e65e0c336c739c54957795ee774e8f93cb81e8028dd1"],
  ["LICENSE","LICENSE","0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594"],
  ["wasm/openjpeg_nowasm_fallback.js","wasm/openjpeg_nowasm_fallback.js","07c3c3361827308741bc31c561b59e705ebb4d1e8efb84e4d24884e230dbb894"],
  ["wasm/LICENSE_OPENJPEG","wasm/LICENSE_OPENJPEG","a6af136f3e15038a666b61f376612a07d9a4e48cb7c01adbf3e33b3f14ab49b6"],
  ["wasm/LICENSE_PDFJS_OPENJPEG","wasm/LICENSE_PDFJS_OPENJPEG","717fc62da03292dbb4dd0c8280bd4ce7bb8550dcf31d772bc93455fb50313425"]
];
export const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");

export async function verifyRuntime(directory=TARGET,{manifest=true,reader=true}={}){
  for(const [,local,hash] of FILES){
    const bytes=await fs.readFile(path.join(directory,local));
    if(sha256(bytes)!==hash)throw Error("PDFJS_ASSET_INTEGRITY: "+local);
  }
  if(manifest){
    const data=JSON.parse(await fs.readFile(path.join(directory,"version.json"),"utf8"));
    if(data.version!==VERSION||data.package!=="pdfjs-dist")throw Error("PDFJS_MANIFEST_VERSION");
    for(const [,local,hash] of FILES)if(data.files?.[local]!==hash)throw Error("PDFJS_MANIFEST_INTEGRITY: "+local);
  }
  if(reader){
    const source=await fs.readFile("public/assets/arbor-document-reader.js","utf8");
    if(!source.includes('const PDFJS_VERSION="'+VERSION+'";'))throw Error("PDFJS_READER_VERSION");
  }
  return {version:VERSION,files:FILES.length};
}
