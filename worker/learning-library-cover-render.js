import { encode } from 'fast-png';
import { validateCoverPixels } from './learning-library-cover-image.js';

export const COVER_PDF_MAX_BYTES = 12 * 1024 * 1024;
export async function renderFirstPage(bytes, library, {page:requestedPage}={}) {
  const failure = code => Object.assign(new Error(code), { code, status: 422 });
  if (!(bytes instanceof Uint8Array) || bytes.length < 8 || bytes.length > COVER_PDF_MAX_BYTES || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw failure('COVER_PDF_SIZE_OR_FORMAT_INVALID');
  let doc, page;
  try {
    doc = await library.loadDocument(bytes);
    if (doc.getPageCount() < 1) throw failure('COVER_PDF_NO_PAGES');
    const count=doc.getPageCount();
    if(requestedPage!==undefined&&(!Number.isSafeInteger(requestedPage)||requestedPage<1||requestedPage>count))throw failure('COVER_PAGE_INVALID');
    const candidates=requestedPage!==undefined?[requestedPage]:Array.from({length:Math.min(count,7)},(_,i)=>i+1);
    for(const pageNumber of candidates){
    page = doc.getPage(pageNumber-1);
    const { originalWidth, originalHeight } = page.getOriginalSize();
    if (!Number.isFinite(originalWidth) || !Number.isFinite(originalHeight) || originalWidth <= 0 || originalHeight <= 0 || originalWidth / originalHeight < .08 || originalWidth / originalHeight > 12.5) throw failure('COVER_PAGE_DIMENSIONS_UNSUPPORTED');
    const scale = Math.min(1200 / Math.max(originalWidth, originalHeight), 800 / Math.min(originalWidth, originalHeight));
    const image = await page.render({ scale, colorSpace: 'RGBA', transparent: false, renderFormFields: false });
    let dimensions;
    try{dimensions=validateCoverPixels(image);}catch(error){if(error.code!=='COVER_IMAGE_BLANK'||requestedPage!==undefined)throw error;page.close();page=null;continue;}
    const png = encode({ ...dimensions, data: image.data, channels: 4, depth: 8 });
    if (png.length > 2 * 1024 * 1024) throw failure('COVER_IMAGE_TOO_LARGE');
    return { bytes: png, contentType: 'image/png', extension: 'png', ...dimensions, page: pageNumber, provider: pageNumber===1?'pdf_page_1':'pdf_page',selection:requestedPage!==undefined?'manual_page':'first_nonblank_of_first_seven' };
    }
    throw failure('COVER_IMAGE_BLANK');
  } catch (error) {
    if (error.code?.startsWith('COVER_')) throw error;
    throw failure(/password/i.test(error.message || '') ? 'COVER_PDF_PASSWORD_REQUIRED' : 'COVER_PDF_RENDER_FAILED');
  } finally { page?.close(); doc?.destroy(); }
}
