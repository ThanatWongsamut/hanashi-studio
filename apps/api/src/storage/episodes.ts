import { readFile, writeFile, mkdir, rename, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  savedEpisodeSchema,
  summarySchema,
  idSchema,
  type Episode,
  type ScriptOptions,
  type EpisodeSummary,
} from '@hanashi/contracts';
import type { StudioDatabase } from '@hanashi/database';

export const isEpisodeId = (value: unknown): value is string => idSchema.safeParse(value).success;
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, 'utf8'));

export function createEpisodeStore(directory: string, db: StudioDatabase) {
  function location(id: string) {
    if (!isEpisodeId(id)) throw Error('Invalid episode ID.');
    return join(directory, id);
  }
  async function save(
    id: string,
    image: Buffer,
    script: Episode,
    options: ScriptOptions,
    signal?: AbortSignal
  ) {
    const destination = location(id);
    const tmp = join(directory, '.studio-' + id);
    await mkdir(directory, { recursive: true });
    await mkdir(tmp);
    try {
      const summary: EpisodeSummary = {
        id,
        name: options.name,
        story: options.story,
        mode: options.mode,
        seconds: options.seconds,
        level: options.level,
        created: Date.now(),
        title: script.lines[0].display,
      };
      await mkdir(join(tmp, 'look'));
      await writeFile(join(tmp, 'look/approved.png'), image);
      await writeFile(join(tmp, 'episode.json'), json(script));
      await writeFile(join(tmp, 'studio.json'), json(summary));
      signal?.throwIfAborted();
      await rename(tmp, destination);
      await db.addEpisode(summary);
    } finally {
      await rm(tmp, { force: true, recursive: true });
    }
  }
  // Import complete v1 folders without writing to them. Broken summaries cannot hide good ones.
  async function reindex() {
    const entries = await readdir(directory, { withFileTypes: true }).catch(
      (err: NodeJS.ErrnoException) => {
        if (err.code === 'ENOENT') return [];
        throw err;
      }
    );
    const records: EpisodeSummary[] = [];
    for (const folder of entries) {
      if (!folder.isDirectory() || !isEpisodeId(folder.name)) continue;
      try {
        const item = summarySchema.safeParse(await readJson(join(location(folder.name), 'studio.json')));
        if (item.success && item.data.id === folder.name) records.push(item.data);
      } catch (error) {
        if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== 'ENOENT')
          throw error;
      }
    }
    await db.indexEpisodes(records);
  }
  return {
    save,
    reindex,
    list: db.summaries,
    script: async (id: string) =>
      savedEpisodeSchema.parse(await readJson(join(location(id), 'episode.json'))),
    image: (id: string) => readFile(join(location(id), 'look/approved.png')),
  };
}
export type EpisodeStore = ReturnType<typeof createEpisodeStore>;
