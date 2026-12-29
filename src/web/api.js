import { $, error } from './ui.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let currentJob = '';
export async function api(path, payload, method = payload ? 'POST' : 'GET') {
  const res = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Studio': 'hanashi' },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Request failed.');
  return data;
}
let stopRequested = false;
const jobMessages = {
  edit: ['Preparing your portrait…', 'Closing this request won’t stop a queued ComfyUI render.'],
  script: ['Writing your story…', 'The script will be saved automatically in Scripts.'],
};
function showProgress(action, label = '') {
  stopRequested = false;
  $('batchProgress').hidden = !label;
  $('batchProgress').textContent = label;
  const [message, hint] = jobMessages[action] ?? ['Starting…', ''];
  $('jobMessage').textContent = message;
  $('jobHint').textContent = hint;
  $('progress').showModal();
}
export async function job(input, label = '') {
  showProgress(input.action, label);
  $('stop').disabled = true;
  try {
    const { id } = await api('jobs', input);
    currentJob = id;
    $('stop').disabled = false;
    if (input.action === 'script') sessionStorage.activeScript = id;
    const result = await follow(id);
    if (stopRequested) throw Error('Cancelled.');
    return result;
  } finally {
    $('progress').close();
    currentJob = '';
    if (input.action === 'script') delete sessionStorage.activeScript;
  }
}
async function follow(id) {
  while (true) {
    const j = await api('jobs/' + id);
    if (j.state === 'done') return { ...j, id };
    if (j.state === 'error') throw Error(j.message);
    $('jobMessage').textContent = j.message;
    await wait(1200);
  }
}
$('progress').oncancel = (e) => e.preventDefault();
$('stop').onclick = async () => {
  stopRequested = true;
  if (currentJob) await api('jobs/' + currentJob, null, 'DELETE').catch(() => {});
};

export function resumeScript() {
  if (sessionStorage.activeScript) {
    currentJob = sessionStorage.activeScript;
    showProgress('script');
    follow(currentJob)
      .then(({ id }) => (location.hash = 'scripts/' + id))
      .catch((e) => error(e.message))
      .finally(() => {
        delete sessionStorage.activeScript;
        currentJob = '';
        $('progress').close();
      });
  }
}
