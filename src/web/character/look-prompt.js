import { views, sectionFor } from './references.js';
export const fields = {
  background: ['Background', 'Quiet café', 'Summer festival', 'Snowy station'],
  clothing: ['Clothing', 'Linen shirt', 'Indigo yukata', 'Wool coat'],
  hairstyle: ['Hairstyle', 'Loose waves', 'Low bun', 'Ponytail'],
};
const framingText = {
  waist:
    'Waist-up medium shot at eye level. Show her whole head, shoulders, elbows and torso down to the waist with natural room for hand gestures.',
  chest: 'Chest-up portrait at eye level. Show the whole head, shoulders and upper chest.',
  full: 'Full-length view from head to shoes, with space above and below.',
};
export const performanceGroups = { angle: 0, expression: 4, pose: 5 };
export const styling = ['accessories', 'makeup', 'season', 'lighting'];
export const lookKeys = [
  'framing',
  ...Object.keys(fields),
  ...Object.keys(performanceGroups),
  ...styling,
  'details',
];
export function lookInstructions(input, guide) {
  const change = lookKeys
    .filter((k) => input[k] && !(guide && performanceGroups[k] === sectionFor(guide.index).id))
    .map((k) =>
      k === 'framing'
        ? framingText[input[k]]
        : k in performanceGroups
        ? k + ': ' + views[input[k]][1]
        : (fields[k]?.[0] || (k === 'details' ? 'Other details' : k)) + ': ' + input[k]
    )
    .join('. ');
  if (guide)
    return [guide.direction, change, 'Preserve all unspecified details of <Picture 1>.']
      .filter(Boolean)
      .join(' ');
  return change
    ? change +
        (input.framing
          ? ' Keep all other details unchanged.'
          : '. Keep all other details and the original framing unchanged.')
    : '';
}
