import type { z } from 'zod';
import { jobStatus, type JobStatus } from '@hanashi/contracts';
import { QueryClient } from '@tanstack/react-query';

export const client = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 0 } },
});

export async function defaultPortrait(): Promise<Blob | null> {
  const response = await fetch('/api/default-portrait', { headers: { 'X-Studio': 'hanashi' } });
  if (response.status === 204) return null;
  if (!response.ok) throw Error('Cannot load the library portrait.');
  return response.blob();
}

export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST'
): Promise<T> {
  const response = await fetch('/api/' + path, {
    method,
    headers: {
      'X-Studio': 'hanashi',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result?.error || 'Cannot reach the local studio.');
  return schema.parse(result);
}

// Every event is a full snapshot. A dropped stream can continue via ordinary status requests.
export function watchJob(
  id: string,
  update: (status: JobStatus) => void,
  failure: (error: unknown) => void
) {
  let closed = false;
  let timer: number | undefined;
  let stream: EventSource | undefined;
  function close() {
    closed = true;
    stream?.close();
    window.clearTimeout(timer);
  }
  function deliver(status: JobStatus) {
    if (closed) return;
    update(status);
    if (status.state !== 'working') close();
  }
  async function poll() {
    if (closed) return;
    try {
      deliver(await api('jobs/' + id, jobStatus));
      if (!closed) timer = window.setTimeout(poll, 1200);
    } catch (e) {
      if (!closed) {
        close();
        failure(e);
      }
    }
  }
  if (typeof EventSource === 'undefined') void poll();
  else {
    stream = new EventSource('/api/jobs/' + id + '/events');
    stream.onmessage = (event) => {
      try {
        deliver(jobStatus.parse(JSON.parse(event.data)));
      } catch (e) {
        close();
        failure(e);
      }
    };
    stream.onerror = () => {
      stream?.close();
      void poll();
    };
  }
  return close;
}
