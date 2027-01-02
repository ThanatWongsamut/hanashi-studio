import { views, sectionFor, type Guide } from './references.ts';
export const fields = {
  background: ['Background', 'Quiet café', 'Summer festival', 'Snowy station'],
  clothing: ['Clothing', 'Linen shirt', 'Indigo yukata', 'Wool coat'],
  hairstyle: ['Hairstyle', 'Loose waves', 'Low bun', 'Ponytail'],
};
const framingText: Record<string, string> = {
  waist:
    'Waist-up medium shot at eye level. Show her whole head, shoulders, elbows and torso down to the waist with natural room for hand gestures.',
  chest: 'Chest-up portrait at eye level. Show the whole head, shoulders and upper chest.',
  full: 'Full-length view from head to shoes, with space above and below.',
};
export const performanceGroups = { angle: 0, expression: 4, pose: 5 };
export const styling = ['accessories', 'makeup', 'season', 'lighting'] as const;
export type LookKey =
  | keyof typeof fields
  | keyof typeof performanceGroups
  | (typeof styling)[number]
  | 'framing'
  | 'details';
export type Look = Partial<Record<LookKey, string>>;
export const lookKeys: LookKey[] = [
  'framing',
  'background',
  'clothing',
  'hairstyle',
  'angle',
  'expression',
  'pose',
  ...styling,
  'details',
];

export function portraitPrompt(change: string) {
  return (
    'Preserve the identity, age and facial features of the woman in <Picture 1>. Photorealistic. ' +
    change
  );
}

export function describeLook(input: Look, guide: Guide | null) {
  return lookKeys
    .map((key) => {
      const value = input[key];
      if (!value) return '';
      if (key === 'framing') return framingText[value];
      if (key === 'angle' || key === 'expression' || key === 'pose') {
        if (guide && performanceGroups[key] === sectionFor(guide.index).id) return '';
        return key + ': ' + views[Number(value)][1];
      }
      const label =
        key === 'background' || key === 'clothing' || key === 'hairstyle'
          ? fields[key][0]
          : key === 'details'
            ? 'Other details'
            : key;
      return label + ': ' + value;
    })
    .filter(Boolean)
    .map((text) => (/[.!?。！？]$/u.test(text) ? text : text + '.'))
    .join(' ');
}

export function lookInstructions(input: Look, guide: Guide | null) {
  const change = describeLook(input, guide);
  if (guide)
    return [guide.direction, change, 'Preserve all unspecified details of <Picture 1>.']
      .filter(Boolean)
      .join(' ');
  return change
    ? change +
        (input.framing
          ? ' Keep all other details unchanged.'
          : ' Keep all other details and the original framing unchanged.')
    : '';
}
