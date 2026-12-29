import { z } from 'zod';
import { pngSchema } from './jobs.ts';

export const adapterKinds = [
  'clothing',
  'hairstyle',
  'background',
  'accessories',
  'makeup',
  'season',
  'lighting',
] as const;
export const adapterModes = ['text', 'image', 'both'] as const;
export const lookAdapterSchema = z.object({
  kind: z.enum(adapterKinds),
  mode: z.enum(adapterModes),
  enabled: z.boolean(),
  text: z.string().max(160),
  image: pngSchema.optional(),
});
export const adapterListSchema = z
  .array(lookAdapterSchema)
  .max(adapterKinds.length)
  .refine((items) => new Set(items.map((a) => a.kind)).size === items.length);
export const presetSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(50),
  adapter: lookAdapterSchema,
});
export type LookAdapter = z.infer<typeof lookAdapterSchema>;
export type AdapterKind = LookAdapter['kind'];
export type AdapterMode = LookAdapter['mode'];
export type AdapterPreset = z.infer<typeof presetSchema>;
