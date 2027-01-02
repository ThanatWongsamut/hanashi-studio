import { create } from 'zustand';
import { jobCreated, jobStatus, messageOf, type JobInput, type JobStatus } from '@hanashi/contracts';
import { api, client, watchJob } from './api.ts';

type Progress = { action: 'script' | 'edit'; message: string; id?: string; stopping?: boolean };
interface Feedback {
  toast: string;
  error: string;
  progress?: Progress;
}
export const useFeedback = create<Feedback>(() => ({ toast: '', error: '' }));
let timeout: number;
export function notify(toast: string) {
  useFeedback.setState({ toast });
  window.clearTimeout(timeout);
  timeout = window.setTimeout(() => useFeedback.setState({ toast: '' }), 3200);
}
export function report(error: unknown) {
  useFeedback.setState({ error: typeof error === 'string' ? error : messageOf(error) });
}

export class JobFailed extends Error {
  readonly status: JobStatus;
  constructor(status: JobStatus) {
    super(status.message);
    this.status = status;
  }
}

function follow(id: string, action: Progress['action']) {
  if (action === 'script') sessionStorage.activeScript = id;
  return new Promise<JobStatus>((resolve, reject) => {
    watchJob(
      id,
      (status) => {
        const stopping = useFeedback.getState().progress?.stopping;
        useFeedback.setState({ progress: { action, id, message: status.message, stopping } });
        if (status.state === 'done') {
          if (action === 'edit' && !status.preview) api('jobs/' + id, jobStatus).then(resolve, reject);
          else resolve(status);
        } else if (status.state === 'error' || status.state === 'paused') reject(new JobFailed(status));
      },
      reject
    );
  }).finally(() => {
    if (action === 'script') delete sessionStorage.activeScript;
    useFeedback.setState({ progress: undefined });
  });
}
export function resumeEdit(id: string) {
  return follow(id, 'edit');
}
export async function runJob(
  input: Exclude<JobInput, { action: 'references' }>,
  onSubmitted?: (id: string) => void
) {
  const action = input.action;
  const message = action === 'script' ? 'Writing your story…' : 'Preparing your portrait…';
  useFeedback.setState({ progress: { action, message } });
  try {
    const { id } = await api('jobs', jobCreated, input);
    onSubmitted?.(id);
    const status = await follow(id, action);
    return { ...status, id };
  } finally {
    useFeedback.setState({ progress: undefined });
  }
}
export function showScript(id: string) {
  void client.invalidateQueries({ queryKey: ['scripts'] });
  location.hash = 'scripts/' + id;
}
export function resumeActiveScript() {
  const id = sessionStorage.activeScript;
  if (!id || !/^ep-\d{13}-[0-9a-f]{8}$/.test(id)) return;
  useFeedback.setState({ progress: { action: 'script', message: 'Reconnecting to your story…', id } });
  follow(id, 'script')
    .then(() => showScript(id))
    .catch(report);
}
export function cancelJob() {
  const progress = useFeedback.getState().progress;
  if (!progress?.id || progress.stopping) return;
  useFeedback.setState({ progress: { ...progress, stopping: true } });
  void api('jobs/' + progress.id, jobStatus, undefined, 'DELETE').catch(() => {
    if (useFeedback.getState().progress?.id === progress.id) useFeedback.setState({ progress });
  });
}
