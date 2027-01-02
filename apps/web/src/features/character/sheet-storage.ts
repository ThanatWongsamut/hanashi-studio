import { views } from '@hanashi/domain';
import { asPNG, canvas, load } from './images.ts';
import { getStored, putStored } from './storage.ts';
import { usePortrait } from './portrait.ts';

type Slot = string | null | undefined;
interface SavedView {
  src: Slot;
  previous: Slot;
  batchId?: string;
}
export interface Sheet {
  key: string;
  slots: Slot[];
  previous: boolean[];
  imported: (string | undefined)[];
}

export async function loadSheet(base: HTMLImageElement): Promise<Sheet> {
  const sample = base.src === new URL('/yui.png', location.href).href;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(base.src));
  const key = 'sheet-v1-' + Array.from(new Uint8Array(bytes)).join('-');
  const original = await getStored<Slot[]>(key);
  const slots = original ?? [];
  async function fillGrid(path: string, offset: number, rows: number) {
    const grid = await load(path);
    const target = canvas(grid.width / 3, grid.height / rows);
    for (let i = 0; i < 3 * rows; i++) {
      target
        .getContext('2d')!
        .drawImage(grid, -(i % 3) * target.width, -Math.floor(i / 3) * target.height);
      slots[offset + i] = target.toDataURL();
    }
  }
  if (sample) slots[15] = asPNG(await load('/assets/yui-master.png'), 1280);
  if (sample && !original) await fillGrid('/assets/yui-sheet.png', 0, 2);
  if (sample && (!original || original.length < 15)) await fillGrid('/assets/yui-waist.png', 12, 1);

  // Per-view records override v1 arrays and sample defaults, including explicit deletions.
  const previous: boolean[] = [],
    imported: (string | undefined)[] = [];
  await Promise.all(
    Object.keys(views).map(async (id) => {
      const item = await getStored<SavedView>(key + ':' + id);
      if (item) {
        slots[+id] = item.src;
        previous[+id] = !!item.previous;
        imported[+id] = item.batchId;
      }
    })
  );
  return { key, slots, previous, imported };
}
export async function previousView(sheet: Sheet, index: number) {
  return (await getStored<SavedView>(sheet.key + ':' + index))?.previous;
}
export async function saveView(
  sheet: Sheet,
  index: number,
  src: Slot,
  batchId = sheet.imported[index]
): Promise<Sheet> {
  const prior = sheet.slots[index] || null;
  await putStored<SavedView>(sheet.key + ':' + index, { src, previous: prior, batchId });
  const slots = [...sheet.slots],
    previous = [...sheet.previous],
    imported = [...sheet.imported];
  slots[index] = src;
  previous[index] = !!prior;
  imported[index] = batchId;
  const { master, guide, draftIdentity } = usePortrait.getState();
  if (index === 15 && master?.src === prior) usePortrait.setState({ master: undefined });
  if (!draftIdentity && guide?.index === index)
    usePortrait.setState({ guide: undefined, linked: false });
  return { key: sheet.key, slots, previous, imported };
}
