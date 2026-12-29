import { test } from 'vitest';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createComfyUI } from '@hanashi/providers/comfyui';
import { tempDir } from './helpers.ts';

const image = (title: string) => ({
  class_type: 'LoadImage',
  inputs: { image: 'old.png' },
  _meta: { title },
});
const common = {
  1: image('HANASHI_BASE'),
  2: { class_type: 'Encode', inputs: { text: 'HANASHI_PROMPT' } },
  3: { class_type: 'SaveImage', inputs: {} },
};
const renderInput = {
  image: Buffer.from('base'),
  id: 'trial',
  change: 'blue scarf',
  signal: new AbortController().signal,
  progress: () => {},
};
async function setup(
  t: import('vitest').TestContext,
  fetchImpl: (url: string, options: RequestInit) => Promise<Response>
) {
  const workflowDir = await tempDir(t);
  const adapter = createComfyUI({ workflowDir, fetchImpl, pollMs: 0 });
  function write(graph: unknown, pair = false) {
    return writeFile(
      join(workflowDir, pair ? 'h3-studio-pair-api.json' : 'h3-studio-api.json'),
      JSON.stringify(graph)
    );
  }
  return { ...adapter, write };
}

test('renderer distinguishes missing, invalid, offline and reachable workflows', async (t) => {
  let online = false;
  const { write, rendererState } = await setup(t, async () => {
    if (!online) throw Error('offline');
    return Response.json({ system: {} });
  });
  assert.equal(await rendererState(), 'missing');
  await write({});
  assert.equal(await rendererState(), 'invalid');
  await write(common);
  assert.equal(await rendererState(), 'offline');
  online = true;
  assert.equal(await rendererState(), 'ready');
  assert.equal(await rendererState(true), 'missing');
});

function fakeQueue() {
  const uploads: string[] = [],
    prompts: Record<string, { inputs: Record<string, string | number> }>[] = [];
  async function fetchImpl(url: string, opts: RequestInit) {
    const path = new URL(url).pathname;
    if (path === '/upload/image') {
      const image = (opts.body as FormData).get('image') as File;
      uploads.push(await image.text());
      return Response.json({ name: image.name });
    }
    if (path === '/prompt') {
      prompts.push(JSON.parse(opts.body as string).prompt);
      return Response.json({ prompt_id: 'trial' });
    }
    if (path === '/history/trial')
      return Response.json({ trial: { outputs: { 3: { images: [{ filename: 'result.png' }] } } } });
    assert.equal(path, '/view');
    return new Response('render');
  }
  return { uploads, prompts, fetchImpl };
}
test('single edit replaces the prompt and filenames, varying only numeric seeds on request', async (t) => {
  const { fetchImpl, prompts, uploads } = fakeQueue();
  const { write, edit } = await setup(t, fetchImpl);
  await write({
    ...common,
    4: { class_type: 'RandomNoise', inputs: { noise_seed: 0 } },
    5: { class_type: 'KSampler', inputs: { seed: 0 } },
    6: { class_type: 'KSamplerAdvanced', inputs: { noise_seed: ['4', 0] } },
  });
  assert.equal(await edit({ ...renderInput, vary: true }), 'data:image/png;base64,cmVuZGVy');
  await edit(renderInput);
  const [prompt, fixed] = prompts;
  assert.equal(prompt[1].inputs.image, 'trial.png');
  assert.match(String(prompt[2].inputs.text), /scarf/);
  assert(Number(prompt[4].inputs.noise_seed) > 0);
  assert.equal(prompt[5].inputs.seed, prompt[4].inputs.noise_seed);
  assert.deepEqual(prompt[6].inputs.noise_seed, ['4', 0]);
  assert.equal(fixed[5].inputs.seed, 0);
  assert.deepEqual(uploads, ['base', 'base']);
});
test('paired edits require distinct titles and keep the original first even with reversed IDs', async (t) => {
  const { fetchImpl, prompts, uploads } = fakeQueue();
  const { write, edit, rendererState } = await setup(t, fetchImpl);
  await write(common);
  const run = () =>
    edit({ ...renderInput, guide: Buffer.from('coat'), change: 'Clothing from <Picture 2>' });
  await assert.rejects(run(), /pair-api/);
  const pair = { ...common, 1: image('HANASHI_GUIDE'), 4: image('HANASHI_GUIDE') };
  await write(pair, true);
  assert.equal(await rendererState(true), 'invalid');
  await assert.rejects(run(), /HANASHI_BASE/);
  assert.equal(uploads.length, 0);
  await write({ ...pair, 4: image('HANASHI_BASE') }, true);
  await run();
  assert.deepEqual(uploads, ['base', 'coat']);
  const [prompt] = prompts;
  assert.equal(prompt[4].inputs.image, 'trial.png');
  assert.equal(prompt[1].inputs.image, 'trial-guide.png');
  assert.match(String(prompt[2].inputs.text), /<Picture 1>.*Clothing from <Picture 2>/);
});
