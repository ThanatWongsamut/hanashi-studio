import { create } from 'zustand';
import { z } from 'zod';
import { levelSchema, modeSchema } from '@hanashi/contracts';
const storageKey = 'hanashi.settings.v1';
const twists = [
  'A stranger returned something she didn’t know she had lost.',
  'A handwritten note was hidden inside a secondhand book.',
  'She waved back at someone who was waving at the person behind her.',
  'She ordered the same thing twice to avoid an awkward conversation.',
  'An unexpected downpour led her to a tiny shop with a familiar name.',
  'She got off one stop early and found a place you used to talk about.',
  'Her bag started making a very strange sound on a quiet train.',
  'She almost gave away the surprise she had been planning for you.',
  'The shop owner remembered your favorite order before she did.',
  'A neighbor’s cat followed her all the way to the station.',
];

function twist(previous?: string) {
  const choices = twists.filter((value) => value !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}
const settingsSchema = z.object({
  name: z.string().max(40).catch('Yui'),
  story: z.string().max(1200).catch(''),
  mode: modeSchema.catch('brief'),
  model: z.string().max(80).catch(''),
  level: levelSchema.catch('N5'),
  length: z.enum(['30', '60', '180']).catch('60'),
  twist: z
    .string()
    .min(1)
    .max(1200)
    .catch(() => twist()),
});
type Settings = z.infer<typeof settingsSchema>;
function readSettings() {
  try {
    return settingsSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? '{}'));
  } catch {
    return settingsSchema.parse({});
  }
}
export const useSettings = create<Settings>(() => readSettings());
export const updateSettings = (values: Partial<Settings>) => useSettings.setState(values);
export function shuffle() {
  updateSettings({ twist: twist(useSettings.getState().twist) });
}
useSettings.subscribe((value) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    /* Keep settings for this session. */
  }
});
