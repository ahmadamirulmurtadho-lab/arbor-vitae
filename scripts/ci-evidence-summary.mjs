import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const label=String(process.argv[2]||"");
const folder=path.resolve(process.argv[3]||"");
const root=path.resolve("qa-local");
if(!/^[a-z0-9-]{1,60}$/.test(label)||!(folder===root||folder.startsWith(root+path.sep)))throw new Error("INVALID_EVIDENCE_TARGET");
if(!fs.existsSync(folder))throw new Error("EVIDENCE_MISSING");
const files=[];
function walk(directory){
  for(const item of fs.readdirSync(directory,{withFileTypes:true})){
    const full=path.join(directory,item.name);
    if(item.isSymbolicLink())throw new Error("EVIDENCE_SYMLINK_FORBIDDEN");
    if(item.isDirectory())walk(full);
    else if(item.isFile())files.push(full);
  }
}
walk(folder);
if(!files.length)throw new Error("EVIDENCE_MISSING");
files.sort();
const manifest=crypto.createHash("sha256");
let bytes=0;
for(const file of files){
  const size=fs.statSync(file).size;
  if(size>100*1024*1024)throw new Error("EVIDENCE_FILE_TOO_LARGE");
  const digest=crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  bytes+=size;
  manifest.update(path.relative(folder,file).replaceAll(path.sep,"/")+"\0"+size+"\0"+digest+"\n");
}
const hash=manifest.digest("hex");
const line=`${label}: ${files.length} file(s), ${bytes} bytes, manifest SHA-256 ${hash}`;
console.log(line);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,`### ${label} evidence\n\n${line}\n\nThe complete test results are retained in this workflow run's logs.\n\n`);
