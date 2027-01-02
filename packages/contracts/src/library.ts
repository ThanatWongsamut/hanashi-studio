import { z } from 'zod';
import { pngSchema } from './jobs.ts';
import { adapterKinds, lookAdapterSchema } from './looks.ts';

const name = z.string().trim().normalize().min(1).max(50);
const updated = z.int().positive();
export const libraryId = z.uuid();
const activeAdapter = lookAdapterSchema
  .strict()
  .refine(
    (node) =>
      node.enabled &&
      (node.mode === 'text' ? !node.image : !!node.image) &&
      (node.mode === 'image' ? !node.text : !!node.text.trim()),
    'Save only the active inputs of a connected node.'
  );

const text = (limit: number) => z.string().trim().min(1).max(limit).optional();
const slot = z
  .string()
  .regex(/^\d{1,3}$/)
  .optional();
const fields = z.strictObject({
  framing: z.enum(['chest', 'waist', 'full']).optional(),
  angle: slot,
  expression: slot,
  pose: slot,
  background: text(110),
  clothing: text(110),
  hairstyle: text(110),
  accessories: text(75),
  makeup: text(75),
  season: text(75),
  lighting: text(75),
  details: text(100),
});

// A look is a snapshot. It never depends on the lifetime of an individual asset or sheet slot.
export const savedLookSchema = z.strictObject({
  type: z.literal('look'),
  character: z.string().trim().max(40),
  original: z.union([z.literal('/yui.png'), pngSchema]),
  master: pngSchema.optional(),
  guide: z.strictObject({ index: z.int().nonnegative(), src: pngSchema }).optional(),
  fields,
  adapters: z
    .array(activeAdapter)
    .max(adapterKinds.length)
    .refine((nodes) => new Set(nodes.map((node) => node.kind)).size === nodes.length),
  brightness: z.number().min(60).max(140),
  warmth: z.number().min(-60).max(60),
});
export const libraryContent = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('asset'), adapter: activeAdapter }),
  savedLookSchema,
]);
const thumbnail = pngSchema.max(65536).nullable();
export const librarySummary = z.object({
  id: libraryId,
  kind: z.enum([...adapterKinds, 'look']),
  name,
  updated,
  detail: z.string().max(300),
  thumbnail,
});
export const libraryList = z.array(librarySummary);
export const libraryEntry = librarySummary.extend({ content: libraryContent });
export const saveLibraryEntry = z.strictObject({
  name,
  content: libraryContent,
  thumbnail,
  replace: z.strictObject({ id: libraryId, updated }).optional(),
});
export const deleteLibraryEntry = z.strictObject({ updated });
export const renameLibraryEntry = deleteLibraryEntry.extend({ name });
export const deletedEntry = z.object({ id: libraryId });
export type SavedLook = z.infer<typeof savedLookSchema>;
export type LibraryContent = z.infer<typeof libraryContent>;
export type LibrarySummary = z.infer<typeof librarySummary>;
export type LibraryKind = LibrarySummary['kind'];
export type SaveLibraryEntry = z.infer<typeof saveLibraryEntry>;
export const libraryKey = (kind: LibraryKind, title: string) =>
  kind + ':' + title.trim().normalize('NFC').toLowerCase();
