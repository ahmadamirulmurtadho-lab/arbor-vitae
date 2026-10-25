import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
test('all registered schemas execute in workerd without dynamic code generation',async()=>{
 const bundle=await build({stdin:{contents:`import {registry} from './worker/connector/registry.js';export default {fetch(){const runtime=registry.get('arbor_get_runtime');const checks=[...registry.values()].map(t=>({name:t.name,invalidInput:t.inputValidator(null),invalidOutput:t.outputValidator(null)}));return Response.json({checks,validInput:runtime.inputValidator({}),validOutput:runtime.outputValidator({ok:true,build_id:'test'})});}}`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-08-15'}));
 try{const r=await mf.dispatchFetch('http://local/'),data=await r.json();assert.equal(r.status,200);assert.ok(data.checks.length>100);assert.ok(data.checks.every(x=>!x.invalidInput&&!x.invalidOutput));assert.equal(data.validInput,true);assert.equal(data.validOutput,true);}finally{await mf.dispose();}
});
