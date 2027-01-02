import { z } from 'zod';
import { optionsSchema, idSchema } from './episode.ts';

export const accountSchema = z.enum([
  'connected',
  'pending',
  'other',
  'missing',
  'signed-out',
  'offline',
]);
export const rendererSchema = z.enum(['ready', 'offline', 'invalid', 'missing']);
export type Account = z.infer<typeof accountSchema>;
export type RendererState = z.infer<typeof rendererSchema>;
export const statusResponse = z.object({ account: accountSchema });
export const rendererResponse = z.object({
  state: rendererSchema,
  multiReference: z.boolean().optional(),
});
export const jobCreated = z.object({ id: idSchema });
export const pngSchema = z.string().startsWith('data:image/png;base64,');
export const scriptRequest = optionsSchema.extend({ action: z.literal('script'), image: pngSchema });
const editLimit = 2600;
const editPrompt = z.string().max(editLimit).regex(/\S/);
// Seven styling nodes and one optional sheet reference. The base is separate.
export const maxGuides = 8;
export const editRequest = z
  .object({
    action: z.literal('edit'),
    image: pngSchema,
    guide: pngSchema.optional(),
    guides: z.array(pngSchema).min(2).max(maxGuides).optional(),
    vary: z.boolean().optional(),
    change: z.string().max(4096).regex(/\S/),
    extraPasses: z
      .array(z.object({ change: editPrompt, guide: pngSchema }))
      .min(1)
      .max(maxGuides - 1)
      .optional(),
  })
  .refine((data) => !data.extraPasses || !!data.guide, {
    path: ['guide'],
    message: 'Each edit needs a reference image.',
  })
  .refine((data) => !data.guides || (!data.guide && !data.extraPasses && !data.vary), {
    path: ['guides'],
    message: 'Use a single fixed edit for multiple references.',
  })
  .refine((data) => !!data.guides || data.change.length <= editLimit, {
    path: ['change'],
    message: 'Shorten the instructions for this edit.',
  });
export const sheetKeySchema = z.string().regex(/^sheet-v1-(?:\d{1,3}-){31}\d{1,3}$/);
const slot = z.number().int().nonnegative();
export const batchRequest = z.object({
  action: z.literal('references'),
  key: sheetKeySchema,
  image: pngSchema,
  slots: z
    .array(slot)
    .min(1)
    .max(32)
    .refine((ids) => new Set(ids).size === ids.length, 'Repeated slot'),
});
export const batchProgress = z.object({
  key: sheetKeySchema,
  slots: z.array(slot),
  completed: z.array(slot),
  failed: z.array(z.object({ slot, message: z.string() })),
  current: slot.optional(),
  pausing: z.boolean().optional(),
});
export const jobStatus = z.looseObject({
  state: z.enum(['working', 'paused', 'done', 'error']),
  message: z.string(),
  renderRejected: z.boolean().optional(),
  preview: pngSchema.optional(),
  batch: batchProgress.optional(),
});
export const batchSummary = z.object({ id: idSchema, status: jobStatus }).nullable();
export const controlSchema = z.enum(['pause', 'resume', 'retry']);
export type BatchControl = z.infer<typeof controlSchema>;
export type BatchProgress = z.infer<typeof batchProgress>;
export type JobStatus = z.infer<typeof jobStatus>;
export type JobInput =
  z.infer<typeof scriptRequest> | z.infer<typeof editRequest> | z.infer<typeof batchRequest>;
export type BatchRequest = z.infer<typeof batchRequest>;
export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
