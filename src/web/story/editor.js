import { $, error } from '../ui.js';
import { api, job } from '../api.js';

const storageKey = 'hanashi.settings.v1';
const twists = [
  'A stranger returned something she didn’t know she had lost.',
  'A handwritten note was hidden inside a secondhand book.',
  'She waved back at someone who was waving at the person behind her.',
  'She ordered the same thing twice to avoid an awkward conversation.',
  'An unexpected downpour led her to a tiny shop with a familiar name.',
  'She got off one stop early and found a place you used to talk about.',
  'Her bag started making a very strange sound on a quiet train.',
  'She almost gave away the surprise she had been planning for you.',
  'The shop owner remembered your favorite order before she did.',
  'A neighbor’s cat followed her all the way to the station.',
];
const form = ['name', 'level', 'length', 'story', 'model'];

export function setupEditor() {
  let auth = '',
    mode = 'brief',
    settings = {};
  function save() {
    $('count').textContent = $('story').value.length + ' / 1200';
    settings = {
      ...Object.fromEntries(form.map((k) => [k, $(k).value])),
      mode,
      twist: $('twist').textContent,
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {}
  }
  function shuffle() {
    const pool = twists.filter((t) => t !== $('twist').textContent);
    $('twist').textContent = pool[Math.floor(Math.random() * pool.length)];
  }
  function setMode(key) {
    mode = key;
    $('brief').setAttribute('aria-pressed', key === 'brief');
    $('random').setAttribute('aria-pressed', key === 'random');
    $('idea').hidden = key === 'random';
    $('surprise').hidden = key === 'brief';
    error('');
    save();
  }
  try {
    settings = JSON.parse(localStorage.getItem(storageKey) || '{}');
  } catch {}
  for (const key of form) {
    if (typeof settings[key] === 'string') $(key).value = settings[key];
    $(key).oninput = () => {
      error('');
      save();
    };
  }
  if (settings.twist) $('twist').textContent = settings.twist;
  else shuffle();
  setMode(settings.mode === 'random' ? 'random' : 'brief');
  $('brief').onclick = () => setMode('brief');
  $('random').onclick = () => setMode('random');
  $('shuffle').onclick = () => {
    shuffle();
    save();
  };
  $('reset').onclick = () => {
    $('story').value = '';
    $('level').value = 'N5';
    $('length').value = '60';
    shuffle();
    setMode('brief');
  };

  async function status() {
    try {
      const result = await api('status');
      auth = result.account;
    } catch {
      auth = 'offline';
    }
    const labels = {
      connected: 'Signed in with ChatGPT through Codex CLI.',
      pending: 'Finish signing in in your browser.',
      other: 'Your CLI uses another sign-in. Switch to ChatGPT to use this studio.',
      missing: 'Codex CLI was not found. Install it and restart Hanashi.',
      offline: 'Cannot reach the local studio. Restart the server.',
      'signed-out': 'Sign in with ChatGPT to start generating scripts.',
    };
    $('connect').classList.toggle('connected', auth === 'connected');
    $('connect').title = $('status').textContent = labels[auth];
    $('signin').hidden = !['signed-out', 'other'].includes(auth);
    if (auth === 'pending') setTimeout(status, 2500);
  }
  $('connect').onclick = () => {
    $('settings').showModal();
    status();
  };
  $('signin').onclick = async () => {
    try {
      await api('login', {});
      await status();
    } catch (e) {
      $('status').textContent = e.message;
    }
  };
  $('saveModel').onclick = () => {
    save();
    $('settings').close();
  };
  status();

  $('generate').onclick = async () => {
    error('');
    save();
    if (!settings.name.trim()) {
      error('Give your character a name.');
      return $('name').focus();
    }
    if (mode === 'brief' && !settings.story.trim()) {
      error('Add a story idea or choose Surprise me.');
      return $('story').focus();
    }
    if (auth !== 'connected') return $('connect').click();
    try {
      const { id } = await job({
        action: 'script',
        image: $('preview').toDataURL(),
        mode,
        story: mode === 'brief' ? settings.story : settings.twist,
        name: settings.name,
        seconds: +settings.length,
        level: settings.level,
        model: settings.model.trim(),
      });
      if (mode === 'random') {
        shuffle();
        save();
      }
      location.hash = 'scripts/' + id;
    } catch (e) {
      error(e.message);
    }
  };

  return function reuseLevel(level) {
    $('level').value = level;
    $('story').value = '';
    shuffle();
    save();
  };
}
