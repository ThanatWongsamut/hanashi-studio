import { sections, views } from '@hanashi/domain';
import { canvas, load } from './images.ts';
export async function downloadSheet(
  name: string,
  base: HTMLImageElement,
  slots: (string | null | undefined)[]
) {
  const groups = sections
    .filter((s) => !s.guide && s.ids.some((i) => slots[i]))
    .map((s) => ({ ...s, h: s.tall ? 430 : 300, rows: Math.ceil(s.ids.length / 4) }));
  const c = canvas(1440, 236 + groups.reduce((sum, g) => sum + 80 + g.rows * (g.h + 60), 0));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#faf9f5';
  ctx.fillRect(0, 0, c.width, c.height);
  function label(text: string, x: number, y: number, font: string, color = '#282622', max = 510) {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(text, x, y, max);
  }
  function picture(img: HTMLImageElement | null, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = '#eeebe4';
    ctx.fillRect(x, y, w, h);
    if (!img) return;
    const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale,
      dh = img.naturalHeight * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  label('HANASHI     /     CHARACTER REFERENCE', 54, 79, '600 24px sans-serif', '#a63c27', 1100);
  label(name, 50, 166, '68px Georgia, serif', '#282622', 1200);
  picture(base, 1140, 36, 246, 164);
  let y = 230;
  for (const [i, g] of groups.entries()) {
    label(
      '0' + (i + 1) + '    /    ' + g.title.toUpperCase(),
      54,
      y + 25,
      '600 24px sans-serif',
      '#766d60'
    );
    y += 55;
    for (const [j, index] of g.ids.entries()) {
      const x = 54 + (j % 4) * 337,
        top = y + Math.floor(j / 4) * (g.h + 60);
      picture(slots[index] ? await load(slots[index]!) : null, x, top, 320, g.h);
      label(
        views[index][0] + (slots[index] ? '  ' : ' · Pending'),
        x,
        top + g.h + 33,
        '500 22px sans-serif',
        '#282622',
        320
      );
    }
    y += g.rows * (g.h + 60) + 25;
  }
  const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve));
  if (!blob) throw Error('Cannot export this sheet.');
  saveFile(blob, name + '-reference.png');
}
export function saveFile(data: Blob | string, name: string) {
  const link = document.createElement('a');
  link.href = typeof data === 'string' ? data : URL.createObjectURL(data);
  link.download = name.replace(/[^\p{L}\p{N}.-]+/gu, '-');
  link.click();
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
