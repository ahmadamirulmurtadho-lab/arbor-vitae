import {encode as encodePng} from 'fast-png';
import DOMMatrix from '@thednp/dommatrix';
import { problem } from './security.js';

let runtime;
async function pdfRuntime() {
  globalThis.DOMMatrix ||= DOMMatrix;
  if (!Map.prototype.getOrInsertComputed) Object.defineProperty(Map.prototype, 'getOrInsertComputed', { value(key, callback) { if (this.has(key)) return this.get(key); const value = callback(key); this.set(key, value); return value; }, configurable: true, writable: true });
  if (!Uint8Array.prototype.toHex) Object.defineProperty(Uint8Array.prototype, 'toHex', { value() { return Array.from(this, n => n.toString(16).padStart(2, '0')).join(''); }, configurable: true, writable: true });
  return runtime ||= Promise.all([import('pdfjs-dist/build/pdf.mjs'), import('pdfjs-dist/build/pdf.worker.mjs')]).then(([pdf, worker]) => { globalThis.pdfjsWorker = worker; return pdf; });
}
export async function readPdf({ totalBytes, range, startPage = 1, pageCount = 1, offset = 0, query = null, maxBytes = 16 * 1024 * 1024, maxChars = 40000, includeImages = false, outlineOnly = false, outlineOffset = 0, outlineLimit = 100, scanOnly = false }) {
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 5 || totalBytes > 1024 ** 3) throw problem('PDF_SIZE_UNSUPPORTED', 422);
  const pdf = await pdfRuntime();
  let transferred = 0, loading, rangeFailure;
  const readRange = async (start, end) => {
    if (end < start || end > totalBytes || end - start > maxBytes || transferred + end - start > maxBytes) throw problem('PDF_RANGE_BUDGET_EXCEEDED', 413);
    transferred += end - start;
    const bytes = await range(start, end);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== end - start) throw problem('PDF_RANGE_RESPONSE_INVALID', 502);
    return bytes;
  };
  const initial = await readRange(0, Math.min(totalBytes, 65536));
  if (String.fromCharCode(...initial.slice(0, 5)) !== '%PDF-') throw problem('SOURCE_NOT_PDF', 422);
  const transport = new pdf.PDFDataRangeTransport(totalBytes, initial, true);
  transport.requestDataRange = (begin, end) => { void readRange(begin, end).then(data => transport.onDataRange(begin, data)).catch(error => { rangeFailure = error; void loading?.destroy(); }); };
  loading = pdf.getDocument({ range: transport, length: totalBytes, disableAutoFetch: true, disableStream: true, rangeChunkSize: 65536, isEvalSupported: false, enableScripting: false, useWasm: false, useSystemFonts: false, disableFontFace: true, stopAtErrors: true, verbosity: 0, maxImageSize: 10000000 });
  const timeout = setTimeout(() => { rangeFailure = problem('PDF_EXTRACTION_TIMEOUT', 504); void loading.destroy(); }, 18000);
  try {
    const doc = await loading.promise;
    if (outlineOnly) {
      const roots = await doc.getOutline() || [], stack = roots.slice().reverse().map(item => ({ item, depth: 0, parent_title: null })), outline = [];
      let position = 0, hasMore = false;
      while (stack.length && outline.length <= outlineLimit) {
        const current = stack.pop(), { item } = current;
        const children = Array.isArray(item.items) ? item.items : [];
        for (let index = children.length - 1; index >= 0; index--) stack.push({ item: children[index], depth: current.depth + 1, parent_title: String(item.title || '').slice(0, 500) });
        if (position++ < outlineOffset) continue;
        if (outline.length === outlineLimit) { hasMore = true; break; }
        let page = null;
        try { const destination = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest; if (Array.isArray(destination) && destination[0] !== undefined) page = typeof destination[0] === 'number' ? destination[0] + 1 : await doc.getPageIndex(destination[0]) + 1; } catch {}
        outline.push({ title: String(item.title || '').slice(0, 500), parent_title: current.parent_title, depth: current.depth, pdf_page: page, destination_available: Boolean(item.dest) });
      }
      return { page_count: doc.numPages, outline, outline_offset: outlineOffset, next_outline_offset: hasMore ? outlineOffset + outline.length : null, outline_available: roots.length > 0, bytes_fetched: transferred };
    }
    if (startPage > doc.numPages) throw problem('PDF_PAGE_OUT_OF_RANGE', 400);
    const labels = await doc.getPageLabels(), pages = [], last = Math.min(doc.numPages, startPage + pageCount - 1);
    let usedChars = 0;
    for (let pageNumber = startPage; pageNumber <= last; pageNumber++) {
      const page = await doc.getPage(pageNumber), content = await page.getTextContent({ disableNormalization: false });
      const text = content.items.map(item => item.str === undefined ? '' : item.str + (item.hasEOL ? '\n' : ' ')).join('');
      const normalized = text.normalize('NFKC').toLocaleLowerCase('id-ID'), needle = query?.normalize('NFKC').toLocaleLowerCase('id-ID');
      const hits = [];
      if (needle) for (let at = normalized.indexOf(needle); at !== -1 && hits.length < 10; at = normalized.indexOf(needle, at + Math.max(1, needle.length))) hits.push({ character_offset: at, text: text.slice(Math.max(0, at - 200), at + needle.length + 400) });
      const remaining = Math.max(0, maxChars - usedChars), from = pageNumber === startPage ? offset : 0;
      const excerpt = query ? '' : text.slice(from, from + remaining); usedChars += excerpt.length;
      const images = [];
      let imageStatus = includeImages ? 'no_supported_embedded_image' : 'not_requested';
      if (includeImages) {
        const operators = await page.getOperatorList({ annotationMode: pdf.AnnotationMode.DISABLE });
        for (let i = 0; i < operators.fnArray.length && images.length < 1; i++) {
          const operation = operators.fnArray[i], args = operators.argsArray[i];
          if (![pdf.OPS.paintImageXObject, pdf.OPS.paintInlineImageXObject].includes(operation)) continue;
          const image = operation === pdf.OPS.paintImageXObject ? await new Promise(resolve => page.objs.get(args[0], resolve)) : args[0];
          if (!image?.data || !Number.isSafeInteger(image.width) || !Number.isSafeInteger(image.height) || image.width < 1 || image.height < 1 || image.width * image.height > 10000000) continue;
          const scale = Math.min(1, 1400 / Math.max(image.width, image.height)), width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale)), rgb = new Uint8Array(width * height * 3);
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const sx = Math.min(image.width - 1, Math.floor(x / scale)), sy = Math.min(image.height - 1, Math.floor(y / scale)), target = (y * width + x) * 3;
            if (image.kind === pdf.ImageKind.GRAYSCALE_1BPP) { const source = sy * Math.ceil(image.width / 8) + (sx >> 3), value = image.data[source] & (128 >> (sx & 7)) ? 255 : 0; rgb.fill(value, target, target + 3); }
            else { const channels = image.kind === pdf.ImageKind.RGBA_32BPP ? 4 : 3, at = (sy * image.width + sx) * channels, alpha = channels === 4 ? image.data[at + 3] / 255 : 1; for (let c = 0; c < 3; c++) rgb[target + c] = Math.round(image.data[at + c] * alpha + 255 * (1 - alpha)); }
          }
          const png = encodePng({ width, height, data: rgb, channels: 3, depth: 8 });
          if (png.length > 700000) { imageStatus = 'embedded_image_exceeds_response_limit'; continue; }
          let binary = ''; for (let at = 0; at < png.length; at += 8192) binary += String.fromCharCode(...png.slice(at, at + 8192));
          images.push({ image_index: images.length + 1, mimeType: 'image/png', data: btoa(binary), width, height, original_width: image.width, original_height: image.height, kind: 'embedded_image', downsampled: scale < 1 }); imageStatus = 'embedded_images_only_not_full_page_render';
        }
      }
      pages.push({ ...(includeImages ? { images, image_status: imageStatus } : {}), pdf_page: pageNumber, printed_page: labels?.[pageNumber - 1] || null, extraction: text.trim() ? 'text' : 'ocr_required', text: excerpt, character_offset: from, next_offset: from + excerpt.length < text.length ? from + excerpt.length : null, ...(query ? { matches: hits } : {}), complete_page: !query && from === 0 && excerpt.length === text.length });
      page.cleanup();
      if (usedChars >= maxChars) break;
    }
    const outline = [];
    if (!scanOnly) for (const item of (await doc.getOutline() || []).slice(0, 50)) { let page = null; try { const destination = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest; if (Array.isArray(destination) && destination[0] !== undefined) page = typeof destination[0] === 'number' ? destination[0] + 1 : await doc.getPageIndex(destination[0]) + 1; } catch {} outline.push({ title: String(item.title || '').slice(0, 500), pdf_page: page, destination_available: Boolean(item.dest), nested_entries_omitted: item.items?.length || 0 }); }
    return { page_count: doc.numPages, pages, outline, examined_pages: pages.length, next_page: pages.at(-1).pdf_page < doc.numPages ? pages.at(-1).pdf_page + 1 : null, entire_document_read: pages.length === doc.numPages && pages.every(page => page.complete_page), scan_scope: query ? { first_pdf_page: pages[0].pdf_page, last_pdf_page: pages.at(-1).pdf_page, complete_document_scan: startPage === 1 && pages.at(-1).pdf_page === doc.numPages, ocr_required_pages: pages.filter(page => page.extraction === 'ocr_required').map(page => page.pdf_page) } : null, bytes_fetched: transferred, visual_rendering: 'not_available_in_worker', ocr: 'not_run' };
  } catch (error) {
    if (rangeFailure) throw rangeFailure;
    if (error.status) throw error;
    throw problem(error.name === 'PasswordException' ? 'PDF_PASSWORD_PROTECTED' : 'PDF_EXTRACTION_FAILED', 422);
  } finally { clearTimeout(timeout); await loading.destroy().catch(() => {}); }
}
