import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';

const candidate=process.argv[2];
if(!/^[0-9a-f]{40}$/.test(candidate||''))throw Error('Provide the exact approved 40-character Git SHA');
const base='https://acms-companion-neon-preview.acmsreports.workers.dev/';
const hash=bytes=>createHash('sha256').update(bytes).digest('base64');
const report={candidate,checkedAt:new Date().toISOString(),status:'PENDING',checks:[]};
const publicFiles=['public/index.html','public/assets/arbor-document-reader.js','public/assets/arbor-document-reader.css','public/assets/arbor-library-offline.js','public/assets/app.js'];
for(const file of publicFiles){
  const expected=execFileSync('git',['-c','safe.directory='+process.cwd().replaceAll('\\','/'),'show',candidate+':'+file]);
  const route=file==='public/index.html'?'':file.slice('public/'.length);
  const response=await fetch(base+route+'?reader_release='+candidate,{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(30000)});
  const bytes=Buffer.from(await response.arrayBuffer());
  report.checks.push({name:file.slice('public/'.length),status:response.status,bytes:bytes.length,expectedHash:hash(expected),observedHash:hash(bytes),pass:response.ok&&hash(bytes)===hash(expected)});
  if(!route){
    const csp=response.headers.get('content-security-policy')||'';
    report.checks.push({name:'strict_csp',pass:/script-src 'self'/.test(csp)&&/object-src 'none'/.test(csp)&&!csp.includes('unsafe-eval')&&!csp.includes('wasm-unsafe-eval')});
  }
}
const decoder=await fetch(base+'assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js?reader_release='+candidate,{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(30000)});
const bytes=Buffer.from(await decoder.arrayBuffer());
report.checks.push({name:'pinned_openjpeg_js',status:decoder.status,bytes:bytes.length,observedHash:hash(bytes),pass:decoder.status===200&&bytes.length===451777&&hash(bytes)==='B8PDNhgnMIdBvDHFYbWecF67TR6O+4Tk0kiE4jDbuJQ='});
report.status=report.checks.every(check=>check.pass)?'PASS':'FAIL';
await fs.mkdir('qa-local',{recursive:true});
await fs.writeFile('qa-local/READER_PUBLIC_RELEASE.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
if(report.status!=='PASS')process.exitCode=1;
