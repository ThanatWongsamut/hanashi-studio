export interface Adjustments {
  zoom: number;
  x: number;
  y: number;
  brightness: number;
  warmth: number;
  fit?: boolean;
}
export const defaults: Adjustments = { zoom: 100, x: 0, y: 0, brightness: 100, warmth: 0 };
export async function load(src: string) {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw Error('This picture could not be read. Try a JPEG, PNG or WebP.');
  }
  return img;
}
export function draw(canvas: HTMLCanvasElement, img: HTMLImageElement, adjustments: Adjustments) {
  const a = { ...adjustments };
  // A fitted portrait retains the source aspect ratio in the saved script image.
  const width = { preview: 1536, editCanvas: 1200, lookCanvas: 1050 }[canvas.id] ?? 1536;
  const ratio = a.fit ? img.naturalWidth / img.naturalHeight : 1.5;
  canvas.width = Math.max(1, Math.round(width * Math.min(1, ratio)));
  canvas.height = Math.max(1, Math.round(width / Math.max(1, ratio)));
  const ctx = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height;
  const scale = (Math.max(w / img.width, h / img.height) * a.zoom) / 100;
  const dw = img.width * scale,
    dh = img.height * scale;
  const clip = (p: number, range: number) => Math.max(-range, Math.min(range, p));
  a.x = clip(a.x, Math.max(0, (dw - w) / w / 2));
  a.y = clip(a.y, Math.max(0, (dh - h) / h / 2));
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, (w - dw) / 2 + a.x * w, (h - dh) / 2 + a.y * h, dw, dh);
  if (a.warmth || a.brightness !== 100) {
    const pixels = ctx.getImageData(0, 0, w, h);
    const factor = a.brightness / 100,
      offset = a.warmth * 0.38;
    for (let i = 0; i < pixels.data.length; i += 4) {
      const d = pixels.data;
      d[i] = d[i] * factor + offset;
      d[i + 1] *= factor;
      d[i + 2] = d[i + 2] * factor - offset;
    }
    ctx.putImageData(pixels, 0, 0);
  }
}
export async function readPortrait(file: Blob) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024)
    throw Error('Use a JPEG, PNG or WebP under 20 MB.');
  const url = URL.createObjectURL(file);
  let img;
  try {
    img = await load(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, 2560 / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return load(canvas.toDataURL());
}
export function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}
export function asPNG(img: HTMLImageElement, limit = 1920) {
  const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
  const c = canvas(
    Math.max(1, Math.round(img.naturalWidth * scale)),
    Math.max(1, Math.round(img.naturalHeight * scale))
  );
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL();
}
export const imageFormats = 'image/jpeg,image/png,image/webp';
