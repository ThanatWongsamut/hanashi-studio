import { blob, index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { EpisodeSummary, JobStatus, LibraryContent, LibraryKind } from '@hanashi/contracts';

export const episodes = sqliteTable(
  'episodes',
  {
    id: text('id').primaryKey(),
    created: integer('created').notNull(),
    summary: text('summary', { mode: 'json' }).$type<EpisodeSummary>().notNull(),
  },
  (t) => [index('episode_created').on(t.created)]
);

export type Receipt = { promptId: string; output: string; seed?: number };
export const jobs = sqliteTable(
  'jobs',
  {
    id: text('id').primaryKey(),
    action: text('action').notNull(),
    sheetKey: text('sheet_key'),
    created: integer('created').notNull(),
    updated: integer('updated').notNull(),
    state: text('state').$type<JobStatus['state']>().notNull(),
    status: text('status', { mode: 'json' }).$type<JobStatus>().notNull(),
    receipts: text('receipts', { mode: 'json' }).$type<Record<string, Receipt>>().notNull(),
  },
  (t) => [index('job_sheet_created').on(t.sheetKey, t.created), index('job_state').on(t.state)]
);
export type JobRow = typeof jobs.$inferSelect;

export const libraryItems = sqliteTable('library_items', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  kind: text('kind').$type<LibraryKind>().notNull(),
  name: text('name').notNull(),
  updated: integer('updated').notNull(),
  detail: text('detail').notNull(),
  thumbnail: text('thumbnail'),
  content: text('content', { mode: 'json' }).$type<LibraryContent>().notNull(),
});

// Identical PNGs can belong to several independent assets and look snapshots.
export const libraryImages = sqliteTable('library_images', {
  hash: text('hash').primaryKey(),
  png: blob('png', { mode: 'buffer' }).notNull(),
});
export const libraryLinks = sqliteTable(
  'library_links',
  {
    item: text('item')
      .notNull()
      .references(() => libraryItems.id),
    image: text('image')
      .notNull()
      .references(() => libraryImages.hash),
  },
  (t) => [primaryKey({ columns: [t.item, t.image] }), index('library_image_uses').on(t.image)]
);
