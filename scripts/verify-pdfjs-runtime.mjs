import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export const PDFJS_RUNTIME_HASHES=Object.freeze({
  'pdf.min.mjs':'IiECDqUIR53MEiHzbycxZWM5IwCXxpuh94gCgywK1oU=',
  'pdf.worker.min.mjs':'UaL9HqR/GpsIFOZeDDNsc5xUlXeV7ndOj5PLgegCjdE=',
  'wasm/openjpeg_nowasm_fallback.js':'B8PDNhgnMIdBvDHFYbWecF67TR6O+4Tk0kiE4jDbuJQ=',
  'wasm/openjpeg.wasm':'Z7jisWLaRy6Yy0jT0y4+OP/0gbmzL/SBjni7JIr4irI='
});
export async function verifyPdfjsRuntime(root=path.resolve('public/assets/vendor/pdfjs')){
  for(const [file,expected] of Object.entries(PDFJS_RUNTIME_HASHES)){
    const bytes=await fs.readFile(path.join(root,file));
    if(createHash('sha256').update(bytes).digest('base64')!==expected)throw Error('Pinned PDF.js 5.6.205 runtime checksum mismatch: '+file);
    console.log('Verified pinned PDF.js runtime:',file);
  }
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
  try{await verifyPdfjsRuntime();}catch(error){console.error(error.message);process.exitCode=1;}
}
