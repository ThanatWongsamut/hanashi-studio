import {
  libraryEntry,
  librarySummary,
  savedLookSchema,
  type LibraryContent,
  type LibrarySummary,
  type LookAdapter,
  type SavedLook,
  type SaveLibraryEntry,
} from '@hanashi/contracts';
import { activeLook, guideFor, selectedInputs } from '@hanashi/domain';
import { api } from '../../lib/api.ts';
import { useSettings } from '../story/settings.ts';
import { currentAdapters } from './adapter-state.ts';
import { asPNG, load } from './images.ts';
import { activeMaster, usePortrait } from './portrait.ts';

export function assetSnapshot(node: LookAdapter): LibraryContent {
  return { type: 'asset', adapter: selectedInputs({ ...node, enabled: true }) };
}

export function lookSnapshot(): SavedLook {
  const state = usePortrait.getState();
  const { portrait, draftIdentity, linked, guide, draft } = state;
  if (!portrait) throw Error('Choose a portrait first.');
  const base = draftIdentity?.original ?? portrait.base;
  const { brightness, warmth } = draftIdentity ?? portrait.adjustments;
  // Keep the original source intact so the browser finds the same reference sheet.
  const original = base.src === new URL('/yui.png', location.href).href ? '/yui.png' : base.src;
  return savedLookSchema.parse({
    type: 'look',
    character: draftIdentity?.character ?? useSettings.getState().name,
    original,
    master: activeMaster(state)?.src,
    brightness,
    warmth,
    ...activeLook(draft ?? portrait.look, currentAdapters(state), linked ? guide : undefined),
  });
}

export function cover(content: LibraryContent) {
  return content.type === 'asset' ? content.adapter.image : (content.master ?? content.original);
}

export async function saveItem(name: string, content: LibraryContent, previous?: LibrarySummary) {
  const photo = cover(content);
  const input: SaveLibraryEntry = {
    name,
    content,
    thumbnail: photo ? asPNG(await load(photo), 96) : null,
    replace: previous && { id: previous.id, updated: previous.updated },
  };
  return api('library', librarySummary, input);
}

export async function readItem(item: LibrarySummary) {
  const entry = await api('library/' + item.id, libraryEntry);
  if (entry.updated !== item.updated) throw Error('This item has changed. Choose it again.');
  const { content } = entry;
  const photos =
    content.type === 'asset'
      ? [content.adapter.image]
      : [content.guide?.src, ...content.adapters.map((node) => node.image)];
  for (const photo of photos) if (photo) await load(photo);
  return content;
}

// Load the complete snapshot before changing any draft state. The current
// episode, approved look, master slot and character name stay untouched.
export async function openSavedLook(look: SavedLook, keepIdentity: boolean) {
  const { original, master, character, brightness, warmth, guide, fields, adapters } = look;
  const identity = keepIdentity
    ? {}
    : {
        draftIdentity: {
          original: await load(original),
          master: master ? await load(master) : undefined,
          character,
          brightness,
          warmth,
        },
      };
  usePortrait.setState({
    ...identity,
    guide: guide && guideFor(guide.index, guide.src),
    linked: !!guide,
    draft: fields,
    adapterDraft: adapters,
  });
}
