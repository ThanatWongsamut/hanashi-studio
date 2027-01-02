import { create } from 'zustand';
import type { Guide, Look } from '@hanashi/domain';
import { adapterListSchema, type LibrarySummary, type LookAdapter } from '@hanashi/contracts';
import { defaults, load, readPortrait, type Adjustments } from './images.ts';
import { getStored, putStored } from './storage.ts';
import { defaultPortrait } from '../../lib/api.ts';
import { notify, report } from '../../lib/feedback.ts';

export interface Portrait {
  adapters?: LookAdapter[];
  base: HTMLImageElement;
  source: HTMLImageElement;
  adjustments: Adjustments;
  look: Look;
}
interface SavedPortrait {
  adapters?: LookAdapter[];
  base: string;
  source: string | null;
  adjustments: Adjustments;
  look: Look;
}
interface PortraitState {
  adapterDraft?: LookAdapter[];
  sourceLook?: LibrarySummary;
  draftIdentity?: {
    original: HTMLImageElement;
    master?: HTMLImageElement;
    character: string;
    brightness: number;
    warmth: number;
  };
  portrait?: Portrait;
  master?: HTMLImageElement;
  guide?: Guide;
  linked: boolean;
  draft?: Look;
}
export const usePortrait = create<PortraitState>(() => ({ linked: false }));
// An opened look can have a different original and neutral master. Clearing
// the draft must retain the selection for the character on the main screen.
export const activeMaster = (s: PortraitState) => (s.draftIdentity ? s.draftIdentity.master : s.master);
export function selectMaster(master?: HTMLImageElement) {
  usePortrait.setState(({ draftIdentity }) =>
    draftIdentity ? { draftIdentity: { ...draftIdentity, master } } : { master }
  );
}
export const initialCrop = (image: HTMLImageElement) => ({
  ...defaults,
  fit: image.naturalWidth < image.naturalHeight,
});
let revision = 0;
async function startingPortrait() {
  try {
    const image = await defaultPortrait();
    if (image) return await readPortrait(image);
  } catch {
    notify('Could not load the library portrait. Using the sample.');
  }
  return load('/yui.png');
}
export async function restorePortrait() {
  const current = revision;
  try {
    const saved = await getStored<SavedPortrait>('current').catch(() => null);
    const base = saved?.base ? await load(saved.base) : await startingPortrait();
    const source = saved?.source ? await load(saved.source) : base;
    if (current === revision)
      usePortrait.setState({
        portrait: {
          base,
          source,
          adjustments: saved?.adjustments ?? initialCrop(base),
          look: saved?.look ?? {},
          adapters: adapterListSchema.catch([]).parse(saved?.adapters),
        },
      });
  } catch (e) {
    report(e);
  }
}
export async function setPortrait(portrait: Portrait, resetLook = false) {
  revision++;
  if (resetLook) portrait = { ...portrait, adapters: [] };
  usePortrait.setState({
    portrait,
    ...(resetLook
      ? {
          master: undefined,
          guide: undefined,
          linked: false,
          draft: undefined,
          adapterDraft: undefined,
          draftIdentity: undefined,
          sourceLook: undefined,
        }
      : {}),
  });
  const { base, source, adjustments, look } = portrait;
  try {
    await putStored<SavedPortrait>('current', {
      base: base.src,
      source: source === base ? null : source.src,
      adjustments,
      look,
      adapters: portrait.adapters,
    });
    return true;
  } catch {
    return false;
  }
}
export async function uploadPortrait(file?: Blob) {
  if (!file) return;
  const attempt = ++revision;
  try {
    const base = await readPortrait(file);
    if (attempt !== revision) return;
    report('');
    const kept = await setPortrait(
      { base, source: base, adjustments: initialCrop(base), look: {} },
      true
    );
    notify(kept ? 'Reference updated' : 'Reference updated for this session only.');
  } catch (error) {
    report(error);
    if (!usePortrait.getState().portrait) void restorePortrait();
  }
}
