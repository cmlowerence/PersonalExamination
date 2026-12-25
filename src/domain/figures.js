import {check, isId, isObject, isText} from './validation.js';

export const FIGURE_TYPES = ['image/png','image/jpeg','image/webp'];
export const FIGURE_MAX_BYTES = 512 * 1024;
export const FIGURE_MAX_SIDE = 2048;
export const FIGURE_MAX_BASE64 = Math.ceil(FIGURE_MAX_BYTES / 3) * 4;

const base64 = /^[A-Za-z0-9+/]+={0,2}$/;
const pngSignature = [137,80,78,71,13,10,26,10];
const matches = (bytes, offset, expected) => expected.every((value,i) => bytes[offset+i] === value);
const hasText = (bytes, offset, text) => matches(bytes,offset,[...text].map(char => char.charCodeAt(0)));

function pngSize(bytes, view) {
  if (!matches(bytes,0,pngSignature) || bytes.length < 45 ||
    !hasText(bytes,12,'IHDR') || view.getUint32(8) !== 13) return;
  let hasPixels = false;
  for (let start = 8; start + 12 <= bytes.length;) {
    const size = view.getUint32(start);
    const next = start + size + 12;
    if (next > bytes.length || hasText(bytes,start+4,'acTL')) return;
    if (hasText(bytes,start+4,'IDAT') && size) hasPixels = true;
    if (hasText(bytes,start+4,'IEND')) {
      if (size === 0 && next === bytes.length && hasPixels) return [view.getUint32(16),view.getUint32(20)];
      return;
    }
    start = next;
  }
}

function jpegSize(bytes, view) {
  if (!matches(bytes,0,[255,216]) || !matches(bytes,bytes.length-2,[255,217])) return;
  let dimensions;
  for (let start = 2; start + 4 <= bytes.length;) {
    if (bytes[start++] !== 255) return;
    while (bytes[start] === 255) start++;
    const marker = bytes[start++];
    if (start + 2 > bytes.length) return;
    const size = view.getUint16(start);
    if (size < 2 || start + size > bytes.length - 2) return;
    if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)) {
      if (size < 8) return;
      dimensions = [view.getUint16(start+5),view.getUint16(start+3)];
    }
    if (marker === 218) return size >= 6 && start + size < bytes.length - 2 ? dimensions : undefined;
    start += size;
  }
}

function webpSize(bytes, view) {
  if (bytes.length < 26 || !hasText(bytes,0,'RIFF') || !hasText(bytes,8,'WEBP') ||
    view.getUint32(4,true) + 8 !== bytes.length) return;
  let dimensions, canvas;
  for (let start = 12; start + 8 <= bytes.length;) {
    const size = view.getUint32(start+4,true);
    const body = start + 8;
    const next = body + size + (size % 2);
    if (next > bytes.length) return;
    if (hasText(bytes,start,'VP8X')) {
      if (size !== 10 || (bytes[body] & 2)) return;
      const dimension = at => 1 + bytes[at] + 256 * bytes[at+1] + 65536 * bytes[at+2];
      canvas = [dimension(body+4),dimension(body+7)];
    } else if (hasText(bytes,start,'VP8L')) {
      if (size <= 5 || bytes[body] !== 47) return;
      const bits = view.getUint32(body+1,true);
      dimensions = [(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1];
    } else if (hasText(bytes,start,'VP8 ')) {
      if (size <= 10 || !matches(bytes,body+3,[157,1,42])) return;
      dimensions = [view.getUint16(body+6,true) & 16383,view.getUint16(body+8,true) & 16383];
    }
    start = next;
    if (start === bytes.length && dimensions &&
      (!canvas || canvas[0] === dimensions[0] && canvas[1] === dimensions[1])) return dimensions;
  }
}

export function rasterInfo(bytes, type) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const dimensions = type === 'image/png' ? pngSize(bytes,view) :
    type === 'image/jpeg' ? jpegSize(bytes,view) :
      type === 'image/webp' ? webpSize(bytes,view) : undefined;
  if (!dimensions?.every(size => size > 0)) return null;
  return {width:dimensions[0],height:dimensions[1]};
}

export function figureBytes(figure) {
  const {base64:data} = figure;
  return 3 * (data.length / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
}

export function validateFigures(question, path) {
  if (question.figures === undefined) return;
  const field = path + '.figures';
  check(Array.isArray(question.figures),field,'expected a list of figures');
  const ids = new Set();
  for (const [index,figure] of question.figures.entries()) {
    const at = `${field}[${index}]`;
    check(isObject(figure) && isId(figure.id) && !ids.has(figure.id),at,'expected a unique figure ID');
    ids.add(figure.id);
    check(['question','passage','option','explanation'].includes(figure.placement),at+'.placement','unknown placement');
    check(figure.placement === 'option'
      ? question.options?.some(option => option.id === figure.optionId)
      : figure.optionId === undefined,at+'.optionId','an option figure must use an existing answer option ID');
    check(isText(figure.alt),at+'.alt','describe what the image shows');
    check(figure.caption === undefined || typeof figure.caption === 'string',at+'.caption','expected text');
    check(FIGURE_TYPES.includes(figure.mimeType),at+'.mimeType','use PNG, JPEG or WebP');
    const data = figure.base64;
    check(typeof data === 'string' && data.length <= FIGURE_MAX_BASE64,at+'.base64','image exceeds 512 KiB or is missing');
    check(data.length % 4 === 0 && base64.test(data) && !/\s/.test(data),at+'.base64','expected base64 image bytes');
    check(figureBytes(figure) <= FIGURE_MAX_BYTES,at+'.base64','image exceeds 512 KiB');
    const dimensions = rasterInfo(Uint8Array.from(atob(data),c => c.charCodeAt(0)),figure.mimeType);
    check(dimensions,at,'invalid or truncated image for this format');
    check(Math.max(dimensions.width,dimensions.height) <= FIGURE_MAX_SIDE,at,'image edges must be at most 2048 pixels');
  }
}

export function validateFigureText(question, text, path) {
  if (text === undefined) return;
  check(isObject(text),path,'expected figure text keyed by figure ID');
  const ids = new Set(question.figures?.map(figure => figure.id));
  for (const [id,item] of Object.entries(text)) {
    check(ids.has(id) && isObject(item),path+'.'+id,'unknown figure or invalid text');
    check(item.alt === undefined || isText(item.alt),path+'.'+id+'.alt','expected a description');
    check(item.caption === undefined || typeof item.caption === 'string',path+'.'+id+'.caption','expected text');
  }
}
