import { randomUUID } from 'node:crypto';

// This is a single local worker. Reserve it synchronously after the full request arrives.
export function createJobs(actions, { retentionMs = 600000 } = {}) {
  const jobs = new Map();
  let active = false;
  function start(input) {
    if (active) throw Error('Another request is running. Wait for it to finish.');
    if (typeof input?.action !== 'string' || !Object.hasOwn(actions, input.action))
      throw Error('Unknown action.');
    const action = actions[input.action];
    const prepared = action.prepare(input);
    const id = 'ep-' + Date.now() + '-' + randomUUID().slice(0, 8);
    const controller = new AbortController();
    const status = { state: 'working', message: action.message };
    jobs.set(id, { controller, status });
    active = true;
    const progress = (message) => {
      status.message = message;
    };
    run();
    return id;

    async function run() {
      try {
        const result = await action.run({ id, progress, signal: controller.signal }, prepared);
        controller.signal.throwIfAborted();
        Object.assign(status, result, { state: 'done' });
      } catch (error) {
        status.state = 'error';
        status.message = controller.signal.aborted ? 'Cancelled.' : error.message;
      } finally {
        active = false;
        setTimeout(() => jobs.delete(id), retentionMs).unref();
      }
    }
  }
  function get(id) {
    return jobs.get(id)?.status;
  }
  function cancel(id) {
    const job = jobs.get(id);
    if (job?.status.state === 'working') job.controller.abort();
    return get(id);
  }
  return { start, get, cancel };
}
