import fs from "node:fs/promises";
import path from "node:path";
import {VERSION,BASE,TARGET,FILES,sha256,verifyRuntime} from "./pdfjs-runtime-config.mjs";

async function fetchWithRetry(url){
  let lastError;
  for(let attempt=1;attempt<=3;attempt++){
    try{
      const response=await fetch(url,{redirect:"follow",signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw Error("PDFJS_DOWNLOAD_HTTP_"+response.status);
      return new Uint8Array(await response.arrayBuffer());
    }catch(error){
      lastError=error;
      if(attempt<3)await new Promise(resolve=>setTimeout(resolve,attempt*1000));
    }
  }
  throw lastError;
}

try{
  await verifyRuntime();
  console.log("Verified cached PDF.js runtime:",VERSION);
}catch{
  await fs.mkdir(TARGET,{recursive:true});
  const staging=await fs.mkdtemp(path.join(TARGET,".prepare-"));
  try{
    for(const [remote,local,hash] of FILES){
      let bytes;
      try{
        bytes=await fs.readFile(path.join(TARGET,local));
        if(sha256(bytes)!==hash)bytes=null;
      }catch{}
      bytes=bytes||await fetchWithRetry(BASE+"/"+remote);
      if(sha256(bytes)!==hash)throw Error("PDFJS_DOWNLOAD_INTEGRITY: "+local);
      await fs.mkdir(path.dirname(path.join(staging,local)),{recursive:true});
      await fs.writeFile(path.join(staging,local),bytes);
    }
    await verifyRuntime(staging,{manifest:false});
    const manifest={package:"pdfjs-dist",version:VERSION,source:BASE,files:Object.fromEntries(FILES.map(([,local,hash])=>[local,hash]))};
    for(const [,local] of FILES){
      await fs.mkdir(path.dirname(path.join(TARGET,local)),{recursive:true});
      await fs.rename(path.join(staging,local),path.join(TARGET,local));
    }
    await fs.writeFile(path.join(staging,"version.json"),JSON.stringify(manifest,null,2)+"\n");
    await fs.rename(path.join(staging,"version.json"),path.join(TARGET,"version.json"));
    await verifyRuntime();
    console.log("Prepared and verified PDF.js runtime:",VERSION);
  }finally{await fs.rm(staging,{recursive:true,force:true});}
}
