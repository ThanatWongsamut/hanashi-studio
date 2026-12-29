import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  batchSummary,
  jobCreated,
  jobStatus,
  messageOf,
  type BatchControl,
  type JobStatus,
} from '@hanashi/contracts';
import { api, client, watchJob } from '../../lib/api.ts';
import { asPNG, load } from './images.ts';
import { saveView, type Sheet } from './sheet-storage.ts';

export function useBatch(sheet: Sheet, base: HTMLImageElement, replace: (s: Sheet) => void) {
  const key = sheet.key;
  const queryKey = ['batch', key];
  const query = useQuery({
    queryKey,
    queryFn: () => api('batches/' + key, batchSummary),
    gcTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.error ? 3500 : false),
  });
  const id = query.data?.id;
  const status = query.data?.status;
  const batch = status?.batch;
  const running = status?.state === 'working';
  const paused = status?.state === 'paused';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [reconnect, setReconnect] = useState(0);
  useEffect(() => {
    if (!id || !running) return;
    let timer: number | undefined;
    const leave = watchJob(
      id,
      (status) => {
        client.setQueryData(['batch', key], { id, status });
        setError('');
      },
      () => {
        setError('Reconnecting to the studio…');
        timer = window.setTimeout(() => {
          void client.invalidateQueries({ queryKey: ['batch', key] });
          setReconnect((n) => n + 1);
        }, 2500);
      }
    );
    return () => {
      leave();
      window.clearTimeout(timer);
    };
  }, [key, id, running, reconnect]);

  // Import one result at a time, including renders that finished while this tab was closed.
  // Preserve the import ID on manual edits so replaying a snapshot cannot revert an upload.
  const next = batch?.completed.find((slot) => sheet.imported[slot] !== id);
  useEffect(() => {
    if (!id || next === undefined || syncError) return;
    let ignore = false;
    async function sync(slot: number, jobId: string) {
      const image = await load('/api/jobs/' + jobId + '/views/' + slot);
      if (ignore) return;
      const saved = await saveView(sheet, slot, asPNG(image, 1280), jobId);
      if (!ignore) replace(saved);
    }
    sync(next, id).catch((e) => {
      if (!ignore) setSyncError(messageOf(e));
    });
    return () => {
      ignore = true;
    };
  }, [sheet, id, next, syncError, replace]);

  async function submit(command: BatchControl | 'cancel' | number[]) {
    setBusy(true);
    setError('');
    try {
      if (Array.isArray(command)) {
        const created = await api('jobs', jobCreated, {
          action: 'references',
          key,
          image: asPNG(base),
          slots: command,
        });
        const status = await api('jobs/' + created.id, jobStatus);
        client.setQueryData(queryKey, { id: created.id, status });
      } else if (id) {
        const path = 'jobs/' + id;
        const updated: JobStatus =
          command === 'cancel'
            ? await api(path, jobStatus, undefined, 'DELETE')
            : await api(path + '/' + command, jobStatus, {});
        client.setQueryData(queryKey, { id, status: updated });
        await query.refetch();
      }
    } catch (e) {
      setError(messageOf(e));
      await query.refetch();
    } finally {
      setBusy(false);
    }
  }
  return {
    submit,
    batch,
    status,
    busy,
    running,
    paused,
    locked: busy || running || paused || next !== undefined || query.isPending,
    syncing: next !== undefined,
    error: syncError || error || query.error?.message,
    syncError,
    retrySync: () => setSyncError(''),
  };
}
