import { useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { core, planBatch, referencePrompts, views } from '@hanashi/domain';
import { Button } from '../../components/ui/button.tsx';
import { Icon } from '../../components/Modal.tsx';
import { saveFile } from './export.ts';
import type { Sheet } from './sheet-storage.ts';
import type { useBatch } from './useBatch.ts';
import type { useRenderer } from './useRenderer.ts';

interface Props {
  base: HTMLImageElement;
  name: string;
  sheet: Sheet;
  job: ReturnType<typeof useBatch>;
  renderer: ReturnType<typeof useRenderer>;
  disabled: boolean;
}
const setup = {
  missing: 'Add workflows/h3-studio-api.json to generate. Upload or save prompts anytime.',
  invalid: 'Check the single-image H3 graph in docs/guide.md.',
  offline: 'Start ComfyUI on the GPU machine, then check again.',
  ready: 'H3 connected · Each view starts from the original portrait.',
};
export function BatchControls({ base, name, sheet, job, renderer, disabled }: Props) {
  const [all, setAll] = useState(false);
  const plan = planBatch(sheet.slots, all);
  const remaining = planBatch(sheet.slots).length;
  const count = core.length - remaining;
  const { batch, busy, running, paused, status, submit } = job;
  const setupMessage = renderer.checking ? 'Checking MiniMax H3…' : setup[renderer.state ?? 'offline'];
  const message =
    job.error ||
    (job.syncing
      ? 'Saving finished views to this browser…'
      : running && batch?.pausing
        ? 'Pausing after this view…'
        : running || paused || status?.state === 'error' || batch?.failed.length
          ? status?.message
          : all && count > 0
            ? 'Replaces all 32 views, including uploads. Each slot keeps one previous image.'
            : setupMessage);
  const failed = batch?.failed ?? [];
  return (
    <>
      <div className="sheetBase">
        <img id="sheetBase" alt="Original portrait" src={base.src} />
        <div className="sourceTitle">
          <strong id="sheetName">{name}</strong>
          <small>Original · stays fixed</small>
        </div>
        <div className="refCount">
          <strong id="countRefs">
            {count} / {core.length} ready
          </strong>
          <progress
            id="refMeter"
            max={core.length}
            value={count}
            aria-label="Reference sheet completion"
          />
        </div>
        <div className="batchActions">
          {running || paused ? (
            <>
              <Button
                variant="small"
                id="pauseBatch"
                disabled={busy || batch?.pausing || (paused && !renderer.ready)}
                onClick={() => submit(paused ? 'resume' : 'pause')}
              >
                <Icon as={paused ? Play : Pause} />
                {paused ? 'Resume' : batch?.pausing ? 'Pausing…' : 'Pause'}
              </Button>
              <Button variant="plain" id="cancelBatch" disabled={busy} onClick={() => submit('cancel')}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <select
                id="batchMode"
                aria-label="Batch scope"
                value={all ? 'all' : 'missing'}
                disabled={job.locked || disabled}
                onChange={(event) => setAll(event.target.value === 'all')}
              >
                <option value="missing">Missing only</option>
                <option value="all">All 32 · replace existing</option>
              </select>
              <Button
                variant="primary"
                id="generateRefs"
                disabled={!renderer.ready || job.locked || !plan.length || disabled}
                onClick={() => {
                  setAll(false);
                  void submit(plan);
                }}
              >
                {!plan.length ? 'Complete' : (all && count ? 'Regenerate ' : 'Generate ') + plan.length}
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="batchInfo">
        <span id="batchStatus" role="status">
          {message}
        </span>
        {job.syncError && (
          <Button variant="small" onClick={job.retrySync}>
            Retry saving
          </Button>
        )}
        {!renderer.ready && (
          <Button
            variant="plain"
            id="checkRefs"
            disabled={renderer.checking}
            onClick={() => renderer.recheck()}
          >
            Check connection
          </Button>
        )}
        <Button
          variant="plain"
          id="exportPrompts"
          onClick={() =>
            saveFile(
              new Blob([JSON.stringify(referencePrompts(), null, 2) + '\n'], {
                type: 'application/json',
              }),
              name + '-' + core.length + '-prompts.json'
            )
          }
        >
          Save prompts
        </Button>
      </div>
      {batch && (running || paused || failed.length > 0) && (
        <div className="mb-3 rounded-lg bg-muted px-3 py-2 text-sm" id="batchProgress">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {batch.completed.length} of {batch.slots.length} finished
              {failed.length > 0 ? ' · ' + failed.length + ' failed' : ''}
            </span>
            {running && (
              <span className="text-muted-foreground">
                You can close this tab. Keep the studio server running.
              </span>
            )}
            {!!failed.length && status?.state === 'done' && (
              <Button
                id="retryBatch"
                variant="small"
                disabled={job.locked || !renderer.ready}
                onClick={() => submit('retry')}
              >
                <Icon as={RotateCcw} />
                Retry failed
              </Button>
            )}
          </div>
          {!!failed.length && (
            <details>
              <summary className="cursor-pointer">Failed views</summary>
              {failed.map((f) => (
                <div key={f.slot}>
                  {views[f.slot][0]} · {f.message}
                </div>
              ))}
            </details>
          )}
        </div>
      )}
    </>
  );
}
