import {build} from 'esbuild';import {Miniflare,convertV4MiniflareOptions} from 'miniflare';import fs from 'node:fs/promises';import http from 'node:http';import path from 'node:path';import {spawn} from 'node:child_process';
const port=8794,origin='http://127.0.0.1:'+port;
const entry=`import {handleExplore,ArborExploreSession} from './worker/explore.js';export {ArborExploreSession};
export default {async fetch(r,env,ctx){env.AI={run:async()=>({response:'Jawaban mock untuk pengujian UI'})};env.ASSETS={fetch:r=>fetch('http://127.0.0.1:8794'+new URL(r.url).pathname)};return await handleExplore(r,env,ctx)||Response.json({ok:false,error:{code:'TEST_NO_PRODUCTION_API'}},{status:403});}};`;
const built=await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:built.outputFiles[0].text,compatibilityDate:'2026-08-15',durableObjects:{AV_EXPLORE:{className:'ArborExploreSession',useSQLite:true}},r2Buckets:['ACMS_USER_ASSETS']}));
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json','.wasm':'application/wasm','.html':'text/html','.mp3':'audio/mpeg'};
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,origin);
if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/explore')){
 const chunks=[];for await(const chunk of req)chunks.push(chunk);
 const response=await mf.dispatchFetch(url.href,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
}
const file=path.resolve('public','.'+(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(path.resolve('public')+path.sep)){res.writeHead(403);res.end();return;}const bytes=await fs.readFile(file);res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(bytes);
}catch(e){res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
try{const child=spawn(process.execPath,[process.argv[2]||'tests/EXPLORE_064_browser.cjs'],{stdio:'inherit',windowsHide:true});process.exitCode=await new Promise(resolve=>child.on('exit',resolve));}finally{await new Promise(resolve=>server.close(resolve));await mf.dispose();}
