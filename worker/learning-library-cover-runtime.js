import { PDFiumLibrary, PDFiumModule } from '@hyzyla/pdfium/browser/cdn';
import pdfiumWasm from '@hyzyla/pdfium/pdfium.wasm';
import webpWasm from '@jsquash/webp/codec/dec/webp_dec.wasm';
import decode, { init } from '@jsquash/webp/decode.js';
import { renderFirstPage } from './learning-library-cover-render.js';

let pdfLibrary, webpReady, rendering = false;
export async function decodeCoverWebp(bytes) {
  webpReady ||= init(webpWasm);
  await webpReady;
  return decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}
export async function renderCoverPdf(bytes,options) {
  if (rendering) throw Object.assign(new Error('COVER_RENDER_BUSY'), { code: 'COVER_RENDER_BUSY', status: 429 });
  rendering = true;
  try {
    pdfLibrary ||= PDFiumLibrary.initBase({ vendor: PDFiumModule, instantiateWasm(imports, receive) { const instance = new WebAssembly.Instance(pdfiumWasm, imports); receive(instance, pdfiumWasm); return instance.exports; } }).catch(error => { pdfLibrary = null; throw error; });
    return await renderFirstPage(bytes, await pdfLibrary,options);
  } finally { rendering = false; }
}
