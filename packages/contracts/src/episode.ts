import { z } from 'zod';

export const levelSchema = z.enum(['N5', 'N4']);
export const modeSchema = z.enum(['brief', 'random']);
export const lengthSchema = z.union([z.literal(30), z.literal(60), z.literal(180)]);
export const idSchema = z.string().regex(/^ep-\d{13}-[0-9a-f]{8}$/);
export const optionsSchema = z.object({
  name: z.string().max(40).regex(/\S/),
  level: levelSchema,
  mode: modeSchema,
  seconds: lengthSchema,
  story: z.string().max(1200).regex(/\S/),
  model: z.string().regex(/^(?:[a-zA-Z0-9][a-zA-Z0-9._-]{0,79})?$/),
});

export const summarySchema = optionsSchema.omit({ model: true }).extend({
  id: idSchema,
  created: z.number(),
  title: z.string(),
});

// The JSON schema given to Codex is generated from this shape. Language rules live in domain.
const text = z.string().refine((value) => !!value.trim(), 'Expected non-empty text.');
export const lineSchema = z.strictObject({
  id: text,
  passage: text,
  original: text,
  display: text,
  reading: text,
  romaji: text,
  thai: text,
  visual: z.enum(['host']),
  performance: text,
});
export const episodeSchema = z.strictObject({
  episode_id: text,
  host_id: text,
  identity_version: text,
  voice_preset: text,
  mode: z.enum(['direct_conversation']),
  scene: z.strictObject({
    season: text,
    location: text,
    wardrobe: text,
    reference: text,
    ambience: text,
  }),
  level: levelSchema,
  targets: z.array(text),
  lines: z.array(lineSchema),
  shared_memory: text,
});
// Early saved episodes included this field. Keep it in downloads while the editor
// and new Codex requests use the current, strictly validated format.
export const savedEpisodeSchema = episodeSchema.extend({ relationship: z.string().optional() });
export function episodeJsonSchema() {
  const { $schema: _draft, ...schema } = z.toJSONSchema(episodeSchema, { target: 'draft-7' });
  return schema;
}
export type Level = z.infer<typeof levelSchema>;
export type ScriptOptions = z.infer<typeof optionsSchema>;
export type Episode = z.infer<typeof episodeSchema>;
export type EpisodeSummary = z.infer<typeof summarySchema>;
