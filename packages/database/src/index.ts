import { createClient } from '@libsql/client';
import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { EpisodeSummary } from '@hanashi/contracts';
import { episodes, jobs, type JobRow } from './schema.ts';
import { libraryStore } from './library.ts';
export { LibraryConflict } from './library.ts';
export type { JobRow } from './schema.ts';

const migrationsFolder = fileURLToPath(new URL('../migrations/', import.meta.url));

// Recovery must never pause a second, still-running studio's jobs. A dedicated
// SQLite write lock is local to this library and released by the OS on a crash.
async function lockLibrary(directory: string) {
  const lock = createClient({ url: pathToFileURL(join(directory, 'owner.sqlite')).href });
  try {
    await lock.execute('PRAGMA busy_timeout = 0');
    const tx = await lock.transaction('write');
    return () => {
      tx.close();
      lock.close();
    };
  } catch (error) {
    lock.close();
    if ((error as { code?: string }).code === 'SQLITE_BUSY')
      throw Error(
        'This library is already open. Stop the other studio or choose a separate HANASHI_HOME.'
      );
    throw error;
  }
}

export async function openDatabase(directory: string) {
  await mkdir(directory, { recursive: true });
  const client = createClient({ url: pathToFileURL(join(directory, 'studio.sqlite')).href });
  const db = drizzle(client);
  let release: () => void;
  try {
    release = await lockLibrary(directory);
  } catch (error) {
    client.close();
    throw error;
  }
  const close = () => {
    client.close();
    release();
  };
  try {
    await client.execute('PRAGMA journal_mode = WAL');
    await client.execute('PRAGMA busy_timeout = 5000');
    await migrate(db, { migrationsFolder });
  } catch (error) {
    close();
    throw error;
  }
  return {
    close,
    library: libraryStore(db),
    async indexEpisodes(records: EpisodeSummary[]) {
      // The episode folders remain authoritative, including imports from older versions.
      await db.transaction(async (tx) => {
        await tx.delete(episodes);
        for (const summary of records)
          await tx.insert(episodes).values({ id: summary.id, created: summary.created, summary });
      });
    },
    async addEpisode(summary: EpisodeSummary) {
      await db
        .insert(episodes)
        .values({ id: summary.id, created: summary.created, summary })
        .onConflictDoUpdate({ target: episodes.id, set: { created: summary.created, summary } });
    },
    async summaries() {
      const rows = await db
        .select({ summary: episodes.summary })
        .from(episodes)
        .orderBy(desc(episodes.created), desc(episodes.id));
      return rows.map((row) => row.summary);
    },
    async writeJob(row: JobRow) {
      await db
        .insert(jobs)
        .values(row)
        .onConflictDoUpdate({
          target: jobs.id,
          set: {
            status: row.status,
            state: row.state,
            updated: row.updated,
            receipts: row.receipts,
          },
        });
    },
    getJob: (id: string) => db.select().from(jobs).where(eq(jobs.id, id)).get(),
    latestBatch: (key: string) =>
      db.select().from(jobs).where(eq(jobs.sheetKey, key)).orderBy(desc(jobs.created)).limit(1).get(),
    interrupted: () => db.select().from(jobs).where(eq(jobs.state, 'working')).all(),
    expired: (before: number) =>
      db
        .select({ id: jobs.id })
        .from(jobs)
        .where(and(inArray(jobs.state, ['done', 'error']), lt(jobs.updated, before)))
        .all(),
    async deleteJob(id: string) {
      await db.delete(jobs).where(eq(jobs.id, id));
    },
  };
}
export type StudioDatabase = Awaited<ReturnType<typeof openDatabase>>;
