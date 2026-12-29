import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { EpisodeSummary, JobStatus } from '@hanashi/contracts';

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
