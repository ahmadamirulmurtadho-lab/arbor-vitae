import { decode as decodePng,convertIndexedToRgb } from 'fast-png';
import jpeg from 'jpeg-js';

const fail = code => Object.assign(new Error(code), { code, status: 422 });
const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
export function imageDimensions(bytes, type) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (type === 'image/png' && bytes.length >= 33 && ascii(bytes, 1, 3) === 'PNG' && ascii(bytes, 12, 4) === 'IHDR') return { width: view.getUint32(16), height: view.getUint32(20) };
  if (type === 'image/webp' && bytes.length >= 30 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP' && view.getUint32(4, true) + 8 === bytes.length) {
    const kind = ascii(bytes, 12, 4);
    if (kind === 'VP8X') return { width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16), height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16) };
    if (kind === 'VP8 ' && ascii(bytes, 23, 3) === '\x9d\x01\x2a') return { width: view.getUint16(26, true) & 16383, height: view.getUint16(28, true) & 16383 };
    if (kind === 'VP8L' && bytes[20] === 47) return { width: 1 + ((bytes[21] | bytes[22] << 8) & 16383), height: 1 + ((bytes[22] >> 6 | bytes[23] << 2 | bytes[24] << 10) & 16383) };
  }
  if (type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216) {
    for (let at = 2; at + 9 < bytes.length;) {
      if (bytes[at] !== 255) break;
      const marker = bytes[at + 1];
      if ([192, 193, 194].includes(marker)) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
      const length = view.getUint16(at + 2); if (length < 2) break; at += 2 + length;
    }
  }
  throw fail('COVER_IMAGE_HEADER_INVALID');
}
export function validateCoverPixels(image) {
  const { width, height, data } = image, channels = image.channels || 4;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 96 || height < 96 || width > 4096 || height > 4096 || width * height > 4000000 || width / height < .08 || width / height > 12.5 || !data || data.length !== width * height * channels || ![1,2,3,4].includes(channels)) throw fail('COVER_IMAGE_DIMENSIONS_INVALID');
  let min = Infinity, max = -Infinity, visible = 0;
  for (let at = 0; at < data.length; at += channels) {
    const alpha = channels === 2 ? data[at + 1] : channels === 4 ? data[at + 3] : 255;
    if (alpha < 16) continue;
    visible++;
    const value = channels < 3 ? data[at] : data[at] * 3 + data[at + 1] * 5 + data[at + 2] * 2;
    min = Math.min(min, value); max = Math.max(max, value);
  }
  if (visible < width * height * .01 || max - min < 8) throw fail('COVER_IMAGE_BLANK');
  return { width, height };
}
export async function inspectCoverImage(bytes, type, { decodeWebp } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 32 || bytes.length > 2 * 1024 * 1024) throw fail('COVER_IMAGE_SIZE_INVALID');
  if (type === 'image/avif') return { verified: false, reason: 'AVIF_DECODER_NOT_CONFIGURED' };
  const dimensions = imageDimensions(bytes, type);
  if (dimensions.width < 96 || dimensions.height < 96 || dimensions.width > 4096 || dimensions.height > 4096 || dimensions.width * dimensions.height > 4000000) throw fail('COVER_IMAGE_DIMENSIONS_INVALID');
  let image;
  try {
    if(type==='image/png'){image=decodePng(bytes,{checkCrc:true});if(image.palette)image={...image,channels:image.palette[0].length,data:convertIndexedToRgb(image)};else if(image.depth===16)image={...image,data:Uint8Array.from(image.data,value=>value>>8)};}
    else if (type === 'image/jpeg') image = jpeg.decode(bytes, { useTArray: true, tolerantDecoding: false, maxResolutionInMP: 4, maxMemoryUsageInMB: 32 });
    else if (type === 'image/webp' && decodeWebp) image = await decodeWebp(bytes);
    else return { verified: false, reason: 'IMAGE_DECODER_NOT_CONFIGURED' };
  } catch { throw fail('COVER_IMAGE_DECODE_FAILED'); }
  if (image.width !== dimensions.width || image.height !== dimensions.height) throw fail('COVER_IMAGE_DIMENSIONS_INVALID');
  return { verified: true, ...validateCoverPixels(image) };
}
