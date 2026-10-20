import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { encode } from 'fast-png';
import { inspectCoverImage } from '../worker/learning-library-cover-image.js';

const require=createRequire(import.meta.url);
test('actual workerd PDFium renders page one, decodes persisted PNG and rejects unsafe or blank inputs',async()=>{
  const wasm=new Map();
  const built=await build({stdin:{contents:`import {renderCoverPdf,decodeCoverWebp} from './worker/learning-library-cover-runtime.js';export default{async fetch(r){try{const url=new URL(r.url),bytes=new Uint8Array(await r.arrayBuffer());if(url.pathname==='/webp'){const img=await decodeCoverWebp(bytes);return Response.json({width:img.width,height:img.height})}const out=await renderCoverPdf(bytes,url.searchParams.has('page')?{page:Number(url.searchParams.get('page'))}:{});return new Response(out.bytes,{headers:{'Content-Type':out.contentType,'X-Width':String(out.width),'X-Height':String(out.height),'X-Page':String(out.page)}})}catch(e){return Response.json({code:e.code||e.message},{status:e.status||500})}}}`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',plugins:[{name:'wasm-fixture',setup(b){b.onResolve({filter:/\.wasm$/},args=>{const path=require.resolve(args.path),name=path.includes('pdfium')?'pdfium.wasm':'webp.wasm';wasm.set(name,path);return {path:'./'+name,external:true}})}}]});
  const modules=[{type:'ESModule',path:'index.js',contents:built.outputFiles[0].text}];
  for(const [name,path]of wasm)modules.push({type:'CompiledWasm',path:name,contents:await readFile(path)});
  const mf=new Miniflare(convertV4MiniflareOptions({modules,compatibilityDate:'2026-08-15'}));
  try{
    const fixture=JSON.parse(await readFile(new URL('./fixtures/library-cover-images.json',import.meta.url),'utf8'));
    const webp=await mf.dispatchFetch('https://fixture.test/webp',{method:'POST',body:Buffer.from(fixture.webp,'base64')});
    assert.equal(webp.status,200,await webp.clone().text());assert.ok((await webp.json()).width>0);
    for(const kind of ['text','scan','wide','complex']){
      const pdf=await PDFDocument.create(),page=pdf.addPage(kind==='wide'?[1400,300]:[600,850]);
      if(kind==='scan'){
        const image=await pdf.embedPng(encode({width:200,height:300,channels:3,depth:8,data:Uint8Array.from({length:180000},(_,i)=>(i*17)%255)}));
        page.drawImage(image,{x:0,y:0,width:600,height:850});
      }else{
        page.drawRectangle({x:0,y:0,width:page.getWidth(),height:page.getHeight(),color:rgb(.2,.4,.8)});
        page.drawText('AUTHORIZED FIXTURE '+kind,{font:await pdf.embedFont(StandardFonts.Helvetica),x:20,y:150,size:24,color:rgb(1,1,1)});
        if(kind==='complex')for(let i=0;i<2000;i++)page.drawCircle({x:i%600,y:i%850,size:1+i%8,color:rgb((i%10)/10,.3,.6)});
      }
      pdf.addPage().drawText('SECOND PAGE MUST NOT BE COVER');
      const response=await mf.dispatchFetch('https://fixture.test/',{method:'POST',body:await pdf.save()});
      assert.equal(response.status,200,await response.clone().text());
      const result=await inspectCoverImage(new Uint8Array(await response.arrayBuffer()),response.headers.get('Content-Type'));
      assert.equal(result.verified,true);assert.ok(result.width>=96&&result.height>=96);
      assert.ok(Math.abs(result.width/result.height-page.getWidth()/page.getHeight())<.01);
    }
    const seventh=await PDFDocument.create();for(let i=0;i<6;i++)seventh.addPage();seventh.addPage().drawText('REAL PAGE SEVEN FIXTURE',{x:40,y:450,size:24});const original=await seventh.save();
    for(const route of ['https://fixture.test/','https://fixture.test/?page=7']){const rendered=await mf.dispatchFetch(route,{method:'POST',body:original});assert.equal(rendered.status,200,await rendered.clone().text());assert.equal(rendered.headers.get('X-Page'),'7');assert.equal((await inspectCoverImage(new Uint8Array(await rendered.arrayBuffer()),'image/png')).verified,true);}
    assert.equal((await (await mf.dispatchFetch('https://fixture.test/?page=8',{method:'POST',body:original})).json()).code,'COVER_PAGE_INVALID');
    const blank=await PDFDocument.create();blank.addPage();
    let response=await mf.dispatchFetch('https://fixture.test/',{method:'POST',body:await blank.save()});
    assert.equal((await response.json()).code,'COVER_IMAGE_BLANK');
    response=await mf.dispatchFetch('https://fixture.test/',{method:'POST',body:'%PDF-corrupted'});
    assert.equal((await response.json()).code,'COVER_PDF_RENDER_FAILED');
    response=await mf.dispatchFetch('https://fixture.test/',{method:'POST',body:new Uint8Array(12*1024*1024+1)});
    assert.equal((await response.json()).code,'COVER_PDF_SIZE_OR_FORMAT_INVALID');
  }finally{await mf.dispose();}
});
