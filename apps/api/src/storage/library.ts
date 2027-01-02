import { createHash } from 'node:crypto';
import {
  adapterKinds,
  type LibraryContent,
  type LookAdapter,
  type SaveLibraryEntry,
} from '@hanashi/contracts';
import {
  activeLook,
  adapterTitle,
  guideFor,
  performanceGroups,
  planLook,
  sectionFor,
  views,
} from '@hanashi/domain';
import { decodePng } from './artifacts.ts';

const prefix = 'data:image/png;base64,';

// Only the designated photo fields can become blob references. User text, even
// if it resembles a file name, hash or URL, is never interpreted as a picture.
function mapPictures(content: LibraryContent, convert: (value: string) => string): LibraryContent {
  const node = (entry: LookAdapter) => (entry.image ? { ...entry, image: convert(entry.image) } : entry);
  if (content.type === 'asset') return { ...content, adapter: node(content.adapter) };
  return {
    ...content,
    original: content.original === '/yui.png' ? content.original : convert(content.original),
    master: content.master && convert(content.master),
    guide: content.guide && { ...content.guide, src: convert(content.guide.src) },
    adapters: content.adapters.map(node),
  };
}

function describe(content: LibraryContent) {
  if (content.type === 'asset') return content.adapter.text || 'Photo reference';
  const { fields, adapters, guide, character } = content;
  const performance: string[] = [];
  for (const key of ['angle', 'expression', 'pose'] as const) {
    const slot = fields[key];
    if (
      slot &&
      (String(Number(slot)) !== slot || slot === '15' || sectionFor(+slot).id !== performanceGroups[key])
    )
      throw Error('Choose a valid character view.');
    if (slot) performance.push(views[+slot][0]);
  }
  if (guide && (guide.index === 15 || !Object.hasOwn(views, guide.index)))
    throw Error('Choose a valid reference for this look.');
  const linked = guide && guideFor(guide.index, guide.src);
  const active = activeLook(fields, adapters, linked);
  if (!!guide !== !!active.guide || Object.keys(active.fields).length !== Object.keys(fields).length)
    throw Error('Remove hidden inputs from this look.');
  const plan = planLook(fields, linked, adapters);
  if (plan.problem || !plan.passes.length) throw Error(plan.problem || 'Choose a change before saving.');
  return [
    character || 'Character',
    fields.framing && { waist: 'Waist-up', chest: 'Chest-up', full: 'Full body' }[fields.framing],
    linked?.label,
    ...performance,
    ...adapterKinds
      .filter((kind) => fields[kind] || adapters.some((node) => node.kind === kind))
      .map(adapterTitle),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function prepareLibraryEntry(input: SaveLibraryEntry) {
  const detail = describe(input.content);
  if (input.thumbnail) {
    const bytes = decodePng(input.thumbnail);
    if (Math.max(bytes.readUInt32BE(16), bytes.readUInt32BE(20)) > 128)
      throw Error('Choose a smaller thumbnail.');
  }
  const photos = new Map<string, Buffer>();
  const content = mapPictures(input.content, (src) => {
    const bytes = decodePng(src);
    const hash = createHash('sha256').update(bytes).digest('hex');
    photos.set(hash, bytes);
    return hash;
  });
  return { input: { ...input, content }, detail, photos };
}

export function restorePictures(content: LibraryContent, photos: Map<string, Buffer>) {
  return mapPictures(content, (key) => {
    const png = photos.get(key);
    if (!png) throw Error('A saved picture is missing. Check the library backup.');
    return prefix + png.toString('base64');
  });
}
