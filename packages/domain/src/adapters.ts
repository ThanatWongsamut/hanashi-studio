import type { AdapterKind, LookAdapter } from '@hanashi/contracts';
import {
  describeLook,
  fields,
  lookInstructions,
  lookKeys,
  portraitPrompt,
  type Look,
} from './look-prompt.ts';
import { guideFor, guideInstruction, sectionFor, views, type Guide } from './references.ts';

export const adapters = {
  clothing: { slot: 9, example: 'Linen shirt with a navy collar', choices: fields.clothing.slice(1) },
  hairstyle: { slot: 10, example: 'Loose low bun with soft bangs', choices: fields.hairstyle.slice(1) },
  background: {
    slot: 11,
    example: 'A quiet café overlooking the river',
    choices: fields.background.slice(1),
  },
  accessories: {
    slot: 38,
    example: 'Small gold earrings',
    choices: ['Pearl studs', 'Round glasses', 'Hair clip'],
  },
  makeup: {
    slot: 39,
    example: 'Natural finish',
    choices: ['Barely there', 'Rose lip tint', 'Peach blush'],
  },
  season: { slot: 40, example: 'Early spring', choices: ['Spring rain', 'Late summer', 'First snow'] },
  lighting: {
    slot: 41,
    example: 'Soft window light',
    choices: ['Golden hour', 'Lampshade glow', 'Overcast'],
  },
} satisfies Record<AdapterKind, { slot: number; example: string; choices: string[] }>;
export const adapterTitle = (kind: AdapterKind) => views[adapters[kind].slot][0];

export function adapterProblem(adapter: LookAdapter) {
  const name = adapterTitle(adapter.kind);
  if (adapter.mode !== 'text' && !adapter.image) return 'Add a reference image to ' + name + '.';
  if (adapter.mode !== 'image' && !adapter.text.trim()) return 'Add a text prompt to ' + name + '.';
  return '';
}

// Preserve in-progress edits when switching modes. Only active inputs leave the editor.
export function selectedInputs(node: LookAdapter): LookAdapter {
  return {
    kind: node.kind,
    mode: node.mode,
    enabled: node.enabled,
    text: node.mode === 'image' ? '' : node.text.trim(),
    ...(node.mode !== 'text' && node.image ? { image: node.image } : {}),
  };
}

export interface LookPass {
  label: string;
  change: string;
  guide?: string;
}
export interface LookPlan {
  passes: LookPass[];
  native?: { change: string; guides: string[] };
  problem: string;
}

// Picture 1 always supplies identity. A pose/angle/expression guide comes next,
// then the style pictures in a stable order, independent of node positions or insertion.
const photoOrder: AdapterKind[] = [
  'hairstyle',
  'clothing',
  'background',
  'accessories',
  'makeup',
  'season',
  'lighting',
];
type Photo = { guide: Guide; detail: Look };
function together(global: Look, photos: Photo[], reference: Guide | undefined) {
  const rank = (photo: Photo) =>
    photoOrder.findIndex((kind) => adapters[kind].slot === photo.guide.index);
  const ordered = [...photos].sort((a, b) => rank(a) - rank(b));
  const performance = ordered.find(({ guide }) => !sectionFor(guide.index).guide)?.guide;
  const changes = { ...global };
  // In the paired editor global text runs with the connected general reference.
  // If it moved, keep its meaning in Other details and text-only nodes too.
  const refIndex = ordered.findIndex((photo) => photo.guide === reference);
  if (refIndex > 0) {
    for (const key of lookKeys) {
      const text = global[key];
      if (text) changes[key] = text.replaceAll('<Picture 2>', '<Picture ' + (refIndex + 2) + '>');
    }
  }
  const roles = ordered.map((photo, i) => {
    const picture = i + 2;
    // In a feature's own text, Picture 2 has always meant its attached photo.
    const kind = photoOrder[rank(photo)];
    if (kind) {
      const text = photo.detail[kind];
      if (text) changes[kind] = text.replaceAll('<Picture 2>', '<Picture ' + picture + '>');
    }
    return guideInstruction(photo.guide.index, picture);
  });
  const change = [
    ...roles,
    performance
      ? 'Ignore the identity of anyone in those reference pictures. Return one photograph.'
      : 'Ignore the identity and pose of anyone in those reference pictures. Return one photograph.',
    describeLook(changes, performance ?? null),
    'Preserve all unspecified details of <Picture 1>. For each feature, follow the written changes where they differ from the reference.',
  ]
    .filter(Boolean)
    .join(' ');
  return { change, guides: ordered.map(({ guide }) => guide.src) };
}

export function planLook(look: Look, guide: Guide | undefined, nodes: readonly LookAdapter[]): LookPlan {
  const global: Look = { ...look };
  const photos: Photo[] = [];
  // A dedicated source owns its field even while bypassed. Never leak a hidden value.
  if (guide && !nodes.some((node) => adapters[node.kind].slot === guide.index))
    photos.push({ guide, detail: {} });
  for (const node of nodes) {
    delete global[node.kind];
    if (!node.enabled) continue;
    const problem = adapterProblem(node);
    if (problem) return { passes: [], problem };
    const { kind, text, image } = selectedInputs(node);
    if (image)
      photos.push({ guide: guideFor(adapters[kind].slot, image), detail: text ? { [kind]: text } : {} });
    else global[kind] = text;
  }

  if (!photos.length) {
    const change = lookInstructions(global, null);
    return { passes: change ? [{ label: 'Text', change }] : [], problem: '' };
  }
  // Preserve the existing ordered edits for renderers without native support.
  const passes = photos.map(({ guide, detail }, index) => {
    const change = lookInstructions(index === 0 ? { ...global, ...detail } : detail, guide);
    const priority = Object.keys(detail).length
      ? ' For that feature, follow the written changes where they differ from the reference.'
      : '';
    return { label: guide.label, guide: guide.src, change: change + priority };
  });
  return {
    passes,
    native: photos.length > 1 ? together(global, photos, guide) : undefined,
    problem: '',
  };
}
export function copyablePlan({ native, passes }: LookPlan) {
  if (native) return portraitPrompt(native.change);
  return passes
    .map((pass, index) => {
      const heading =
        passes.length > 1
          ? pass.label +
            '\nPicture 1 = ' +
            (index ? 'previous result' : 'base portrait') +
            '. Picture 2 = ' +
            pass.label +
            ' reference.\n'
          : '';
      return heading + portraitPrompt(pass.change);
    })
    .join('\n\n');
}
