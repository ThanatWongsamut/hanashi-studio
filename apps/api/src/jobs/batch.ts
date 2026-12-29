import { batchRequest, type BatchProgress, messageOf } from '@hanashi/contracts';
import type { JobRow } from '@hanashi/database';
import { core, requestFor, views } from '@hanashi/domain';
import type { Renderer, TaskContext } from '@hanashi/providers';
import { decodePng, type Artifacts } from '../storage/artifacts.ts';

export function prepareBatch(input: unknown) {
  const { key, image, slots } = batchRequest.parse(input);
  if (!slots.every((slot) => core.includes(slot))) throw Error('Choose core reference views only.');
  const batch: BatchProgress = { key, slots, completed: [], failed: [] };
  return { batch, source: decodePng(image) };
}

// A graceful stop and a power loss use the same checkpoint. A receipt lets us reattach
// to ComfyUI. If submission was interrupted in the small gap before the receipt, defer
// that slot to an explicit retry instead of spending another render automatically.
export function recoverBatch(row: JobRow) {
  const batch = row.status.batch;
  if (!batch) return;
  if (batch.current !== undefined && !row.receipts[batch.current]) {
    batch.failed.push({
      slot: batch.current,
      message: 'Interrupted before confirmation. Check the GPU queue before retrying.',
    });
    delete batch.current;
  }
  batch.pausing = false;
  row.status.state = 'paused';
  row.status.message = 'Studio restarted. Resume to continue your batch.';
}

export async function renderBatch(
  row: JobRow,
  renderer: Renderer,
  files: Artifacts,
  ctx: TaskContext,
  checkpoint: () => Promise<void>
) {
  const batch = row.status.batch;
  if (!batch) throw Error('Reference plan missing.');
  const source = await files.source(row.id);
  const pending = batch.slots.filter(
    (slot) => !batch.completed.includes(slot) && !batch.failed.some((f) => f.slot === slot)
  );
  for (const slot of pending) {
    ctx.signal.throwIfAborted();
    if (batch.pausing) {
      batch.pausing = false;
      row.status.state = 'paused';
      row.status.message = 'Paused. Your completed views are saved.';
      return;
    }
    batch.current = slot;
    const label =
      views[slot][0] +
      ' · ' +
      (batch.completed.length + batch.failed.length + 1) +
      ' / ' +
      batch.slots.length;
    row.status.message = label;
    await checkpoint();
    try {
      const value = await renderer.edit({
        ...ctx,
        id: row.id + '-' + slot,
        image: source,
        change: requestFor(slot),
        vary: true,
        progress: (message) => ctx.progress(label + ' · ' + message),
        receipt: row.receipts[slot],
        onQueued: async (receipt) => {
          row.receipts[slot] = receipt;
          await checkpoint();
        },
      });
      ctx.signal.throwIfAborted();
      await files.saveView(row.id, slot, decodePng(value));
      batch.completed.push(slot);
    } catch (error) {
      ctx.signal.throwIfAborted();
      batch.failed.push({ slot, message: messageOf(error) });
    }
    delete batch.current;
    await checkpoint();
  }
  batch.pausing = false;
  row.status.message = batch.failed.length
    ? batch.completed.length +
      ' saved · ' +
      batch.failed.length +
      ' failed. Retry failed views when ready.'
    : 'All requested views are ready.';
}
