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
export const rendererResponse = z.object({ state: rendererSchema });
export const jobCreated = z.object({ id: idSchema });
export const pngSchema = z.string().startsWith('data:image/png;base64,');
export const scriptRequest = optionsSchema.extend({ action: z.literal('script'), image: pngSchema });
const editPrompt = z.string().max(2600).regex(/\S/);
export const editRequest = z
  .object({
    action: z.literal('edit'),
    image: pngSchema,
    guide: pngSchema.optional(),
    vary: z.boolean().optional(),
    change: editPrompt,
    extraPasses: z
      .array(z.object({ change: editPrompt, guide: pngSchema }))
      .min(1)
      .max(7)
      .optional(),
  })
  .refine((data) => !data.extraPasses || !!data.guide, {
    path: ['guide'],
    message: 'A multi-pass edit needs a guide for each pass.',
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
