import {FIGURE_MAX_BYTES, FIGURE_MAX_SIDE, FIGURE_TYPES, rasterInfo} from '../domain/figures.js';

function asBase64(blob) {
  const reader = new FileReader();
  return new Promise((resolve,reject) => {
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
}

export async function prepareFigureFile(file) {
  if (file.size > 20 * 1024 * 1024) throw Error('Choose a PNG, JPEG or WebP image under 20 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = FIGURE_TYPES.find(type => rasterInfo(bytes,type));
  if (!mimeType) throw Error('Choose a valid PNG, JPEG or still WebP image.');
  const {width,height} = rasterInfo(bytes,mimeType);
  if (width * height > 25_000_000 || Math.max(width,height) > 12_000) {
    throw Error('This image is too large to process. Resize it before uploading.');
  }

  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw Error('The image cannot be decoded. Choose another file.'); }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  const draw = factor => {
    canvas.width = Math.max(1,Math.round(bitmap.width * factor));
    canvas.height = Math.max(1,Math.round(bitmap.height * factor));
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  };
  const encode = (type,quality) => new Promise((resolve,reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Could not compress the image.')),type,quality));
  try {
    let scale = Math.min(1,FIGURE_MAX_SIDE / Math.max(bitmap.width,bitmap.height));
    draw(scale);
    let blob = await encode(mimeType,.92);
    if (blob.size > FIGURE_MAX_BYTES) blob = await encode('image/webp',.89);
    while (blob.size > FIGURE_MAX_BYTES && scale > .05) {
      scale *= .8;
      draw(scale);
      blob = await encode('image/webp',.89);
    }
    if (blob.size > FIGURE_MAX_BYTES) throw Error('Choose a smaller image. Each figure can use up to 512 KiB.');
    return {mimeType:blob.type,base64:await asBase64(blob)};
  } finally { bitmap.close(); }
}
