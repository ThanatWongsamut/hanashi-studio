import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { messageOf, type BatchControl, type JobStatus } from '@hanashi/contracts';
import type { JobRow, StudioDatabase } from '@hanashi/database';
import { RenderRejected, type TaskContext } from '@hanashi/providers';
import { createActions, type Collaborators } from './actions.ts';
import { prepareBatch, recoverBatch, renderBatch } from './batch.ts';

type Run = (ctx: TaskContext) => Promise<Record<string, unknown> | void>;
type Active = {
  row: JobRow;
  controller: AbortController;
  completion: Promise<void>;
  checkpoint: () => Promise<void>;
};
const lane = (action: string) => (action === 'edit' || action === 'references' ? 'gpu' : 'writer');

export function createQueue(deps: Collaborators, db: StudioDatabase) {
  const actions = createActions(deps);
  const active = new Map<string, Active>();
  const events = new EventEmitter();
  let stopping = false;
  function persist(row: JobRow) {
    row.updated = Date.now();
    row.state = row.status.state;
    return db.writeJob(structuredClone(row));
  }
  async function recover() {
    for (const row of await db.interrupted()) {
      if (row.status.batch) recoverBatch(row);
      else if (row.action === 'script' && (await deps.episodes.script(row.id).catch(() => null))) {
        row.status = { state: 'done', message: 'Saved in Scripts.' };
      } else
        row.status = {
          state: 'error',
          message: 'The studio restarted. Check the provider before trying again.',
        };
      await persist(row);
    }
    for (const { id } of await db.expired(Date.now() - 30 * 86400000)) {
      await deps.files.remove(id);
      await db.deleteJob(id);
    }
  }
  function subscribe(id: string, fn: (s: JobStatus) => void) {
    events.on(id, fn);
    return () => {
      events.off(id, fn);
    };
  }
  function running(id: string) {
    return [...active.values()].find((task) => task.row.id === id);
  }
  async function get(id: string, includePreview = true) {
    const row = running(id)?.row ?? (await db.getJob(id));
    if (!row) return;
    if (includePreview && row.action === 'edit' && row.status.state === 'done')
      return { ...row.status, preview: await deps.files.preview(id) };
    return row.status;
  }

  async function launch(row: JobRow, run?: Run, source?: Buffer) {
    const resource = lane(row.action);
    if (stopping || active.has(resource))
      throw Error('Another ' + resource + ' request is running. Wait for it to finish.');
    const controller = new AbortController();
    const publish = () => events.emit(row.id, row.status);
    let writing = Promise.resolve();
    function checkpoint() {
      writing = writing.then(() => persist(row));
      return writing.then(() => {
        publish();
      });
    }
    const task: Active = { controller, row, completion: Promise.resolve(), checkpoint };
    active.set(resource, task);
    try {
      if (source && row.sheetKey) {
        const prior = await db.latestBatch(row.sheetKey);
        if (prior?.state === 'paused')
          throw Error('Resume or cancel the paused batch for this portrait first.');
        await deps.files.saveSource(row.id, source);
      }
      await checkpoint();
    } catch (error) {
      active.delete(resource);
      if (source) await deps.files.remove(row.id);
      throw error;
    }
    async function execute() {
      const ctx: TaskContext = {
        id: row.id,
        signal: controller.signal,
        progress: (message) => {
          row.status.message = message;
          publish();
        },
      };
      try {
        const result = run
          ? await run(ctx)
          : await renderBatch(row, deps.renderer, deps.files, ctx, checkpoint);
        if (row.action !== 'script') ctx.signal.throwIfAborted();
        if (row.status.state !== 'paused') row.status = { ...row.status, ...result, state: 'done' };
      } catch (error) {
        // Keep an interrupted render checkpoint for recovery on the next launch.
        if (stopping && controller.signal.aborted) return;
        row.status.state = 'error';
        row.status.message = controller.signal.aborted ? 'Cancelled.' : messageOf(error);
        if (!controller.signal.aborted && error instanceof RenderRejected)
          row.status.renderRejected = true;
        if (row.status.batch) {
          delete row.status.batch.current;
          delete row.status.batch.pausing;
        }
      }
      await checkpoint();
    }
    task.completion = execute()
      .catch(() => {
        row.status = {
          ...row.status,
          state: 'error',
          message: 'Could not persist the job. Check local disk space.',
        };
        publish();
      })
      .finally(() => active.delete(resource));
    return row.id;
  }

  async function start(input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw Error('Expected a job request.');
    const body = input as Record<string, unknown>;
    const action = body.action;
    if (typeof action !== 'string') throw Error('Unknown action.');
    const handler = actions.get(action);
    const plan = action === 'references' ? prepareBatch(input) : undefined;
    if (!handler && !plan) throw Error('Unknown action.');
    const run = handler?.prepare(body);
    const now = Date.now();
    const status: JobStatus = {
      state: 'working',
      message: handler?.message ?? 'Preparing your reference sheet…',
    };
    if (plan) status.batch = plan.batch;
    return launch(
      {
        id: 'ep-' + now + '-' + randomUUID().slice(0, 8),
        action,
        created: now,
        updated: now,
        state: 'working',
        status,
        sheetKey: plan?.batch.key ?? null,
        receipts: {},
      },
      run,
      plan?.source
    );
  }
  async function control(id: string, command: BatchControl) {
    const task = running(id);
    if (command === 'pause') {
      if (!task?.row.status.batch) throw Error('There is no running batch to pause.');
      task.row.status.batch.pausing = true;
      await task.checkpoint();
      return task.row.status;
    }
    const row = await db.getJob(id);
    const batch = row?.status.batch;
    if (!row || !batch) throw Error('Reference batch not found.');
    if ((await db.latestBatch(batch.key))?.id !== id) throw Error('This batch was superseded.');
    if (command === 'retry') {
      if (row.state !== 'done' || !batch.failed.length) throw Error('No failed views to retry.');
      for (const { slot } of batch.failed) delete row.receipts[slot];
      batch.failed = [];
    } else if (row.state !== 'paused') throw Error('This batch is not paused.');
    row.status = { state: 'working', message: 'Continuing reference batch…', batch };
    await launch(row);
    return row.status;
  }
  async function cancel(id: string) {
    const task = running(id);
    if (task) {
      task.controller.abort();
      return task.row.status;
    }
    const row = await db.getJob(id);
    if (row?.state === 'paused') {
      row.status = { ...row.status, state: 'error', message: 'Cancelled.' };
      await persist(row);
      events.emit(id, row.status);
    }
    return row?.status;
  }
  async function close() {
    stopping = true;
    const tasks = [...active.values()];
    for (const task of tasks) task.controller.abort();
    await Promise.all(tasks.map((task) => task.completion));
    events.removeAllListeners();
  }
  return { start, get, recover, subscribe, control, cancel, close };
}
export type Queue = ReturnType<typeof createQueue>;
