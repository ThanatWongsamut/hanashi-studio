import type { AdapterKind, LookAdapter } from '@hanashi/contracts';
import { fields, lookInstructions, type Look } from './look-prompt.ts';
import { guideFor, views, type Guide } from './references.ts';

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
  problem: string;
}

export function planLook(look: Look, guide: Guide | undefined, nodes: readonly LookAdapter[]): LookPlan {
  const global: Look = { ...look };
  const photos: { guide: Guide; detail: Look }[] = [];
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
  // One guide per paired H3 call. A later pass changes only its own feature
  // on the preceding result. Global settings and text-only nodes run once.
  const passes = photos.map(({ guide, detail }, index) => {
    const change = lookInstructions(index === 0 ? { ...global, ...detail } : detail, guide);
    const priority = Object.keys(detail).length
      ? ' For that feature, follow the written changes where they differ from the reference.'
      : '';
    return { label: guide.label, guide: guide.src, change: change + priority };
  });
  return { passes, problem: '' };
}
export function copyablePlan(passes: readonly LookPass[]) {
  return passes
    .map((pass, index) => {
      const intro =
        'Preserve the facial features, identity and age of the woman in <Picture 1>. Photorealistic. ';
      const heading =
        passes.length > 1
          ? 'Pass ' +
            (index + 1) +
            ' of ' +
            passes.length +
            ' · ' +
            pass.label +
            '\nPicture 1 = ' +
            (index ? 'previous result' : 'base portrait') +
            '. Picture 2 = ' +
            pass.label +
            ' reference.\n'
          : '';
      return heading + intro + pass.change;
    })
    .join('\n\n');
}
