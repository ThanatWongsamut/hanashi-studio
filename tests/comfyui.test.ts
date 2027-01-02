import { test } from 'vitest';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createComfyUI } from '@hanashi/providers/comfyui';
import { RenderRejected } from '@hanashi/providers';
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
    prompts: Record<string, { inputs: Record<string, unknown> }>[] = [];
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

const extensible = {
  ...common,
  1: image('HANASHI_GUIDE'),
  2: {
    class_type: 'MiniMaxH3XImageEncodeLowRAM',
    inputs: {
      prompt: 'HANASHI_PROMPT',
      'images.image_1': ['8', 0],
      'images.image_2': ['1', 0],
      use_cache: false,
    },
  },
  4: { class_type: 'KSampler', inputs: { seed: 42, steps: 6 } },
  5: { class_type: 'MiniMaxH3XImageSize', inputs: { image: ['8', 0] } },
  8: image('HANASHI_BASE'),
};

test('native H3 extends a compatible pair in memory and preserves sampler, canvas and guide order', async (t) => {
  const { fetchImpl, uploads, prompts } = fakeQueue();
  const { write, edit, supportsMultiReference } = await setup(t, fetchImpl);
  await write(extensible, true);
  assert(await supportsMultiReference?.());
  const run = {
    ...renderInput,
    guides: [Buffer.from('hair'), Buffer.from('shirt')],
    change: 'Use <Picture 2> and <Picture 3>.',
  };
  await edit(run);
  await edit(run);
  assert.equal(prompts.length, 2);
  assert.deepEqual(prompts[0], prompts[1]);
  assert.deepEqual(uploads, ['base', 'hair', 'shirt', 'base', 'hair', 'shirt']);
  const graph = prompts[0];
  const third = graph[2].inputs['images.image_3'];
  assert(Array.isArray(third));
  assert.equal(graph[third[0]].inputs.image, 'trial-guide-2.png');
  assert.equal(graph[1].inputs.image, 'trial-guide.png');
  assert.equal(graph[8].inputs.image, 'trial.png');
  assert.deepEqual(graph[5].inputs.image, ['8', 0]);
  assert.deepEqual(graph[4].inputs, { seed: 42, steps: 6 });
  assert.equal(
    graph[2].inputs.prompt,
    'Preserve the identity, age and facial features of the woman in <Picture 1>. Photorealistic. ' +
      run.change
  );
  assert.equal(graph[2].inputs.use_cache, false);
  await edit({ ...renderInput, guide: Buffer.from('coat') });
  assert.equal(prompts[2][2].inputs['images.image_3'], undefined);
  assert.equal(Object.keys(prompts[2]).length, Object.keys(extensible).length);
});

test('only directly wired H3 pairs expand, incompatible workflows keep ordinary edits', async (t) => {
  const { fetchImpl, uploads, prompts } = fakeQueue();
  const { write, edit, supportsMultiReference } = await setup(t, fetchImpl);
  assert.equal(await supportsMultiReference?.(), false);
  for (const encoder of [
    common[2],
    { ...extensible[2], inputs: { ...extensible[2].inputs, 'images.image_2': ['7', 0] } },
    { ...extensible[2], inputs: { ...extensible[2].inputs, 'images.image_3': ['1', 0] } },
  ]) {
    await write({ ...extensible, 2: encoder }, true);
    assert.equal(await supportsMultiReference?.(), false);
    await assert.rejects(
      edit({ ...renderInput, guides: [Buffer.from('a'), Buffer.from('b')] }),
      /compatibility/
    );
  }
  assert.equal(uploads.length, 0);
  await write({ ...extensible, 2: common[2] }, true);
  await edit({ ...renderInput, guide: Buffer.from('a') });
  assert.deepEqual(uploads, ['base', 'a']);
  assert.equal(prompts.length, 1);
});

test('shared guide images and masks keep their original connections in paired mode', async (t) => {
  const { fetchImpl, uploads, prompts } = fakeQueue();
  const { write, edit, supportsMultiReference } = await setup(t, fetchImpl);
  for (const consumer of [
    { class_type: 'SetLatentNoiseMask', inputs: { mask: ['1', 1] } },
    { class_type: 'ImageScale', inputs: { image: ['1', 0] } },
  ]) {
    await write({ ...extensible, 6: consumer }, true);
    assert.equal(await supportsMultiReference?.(), false);
    const before = uploads.length;
    await assert.rejects(
      edit({ ...renderInput, guides: [Buffer.from('hair'), Buffer.from('shirt')] }),
      /compatibility/
    );
    assert.equal(uploads.length, before);
    await edit({ ...renderInput, guide: Buffer.from('shirt') });
    assert.deepEqual(prompts.at(-1)?.[6].inputs, consumer.inputs);
  }
  assert.deepEqual(uploads, ['base', 'shirt', 'base', 'shirt']);
});

test('a swapped or repeated H3 identity input cannot fall back to editing the wrong portrait', async (t) => {
  const { fetchImpl, uploads } = fakeQueue();
  const { write, edit, rendererState } = await setup(t, fetchImpl);
  for (const second of ['8', '1']) {
    const inputs = {
      ...extensible[2].inputs,
      'images.image_1': ['1', 0],
      'images.image_2': [second, 0],
    };
    await write({ ...extensible, 2: { ...extensible[2], inputs } }, true);
    assert.equal(await rendererState(true), 'invalid');
    await assert.rejects(edit({ ...renderInput, guide: Buffer.from('shirt') }), /base portrait/);
  }
  assert.deepEqual(uploads, []);
});

test('the standard H3 encoder can take the whole set of connected guides without reusing a slot', async (t) => {
  const { fetchImpl, prompts, uploads } = fakeQueue();
  const { write, edit } = await setup(t, fetchImpl);
  await write(
    { ...extensible, 2: { ...extensible[2], class_type: 'MiniMaxH3ImageConditioning' } },
    true
  );
  const names = ['pose', 'hair', 'shirt', 'scene', 'hat', 'makeup', 'season', 'light'];
  await edit({ ...renderInput, guides: names.map((name) => Buffer.from(name)) });
  assert.deepEqual(uploads, ['base', ...names]);
  assert.equal(prompts.length, 1);
  const graph = prompts[0];
  for (let i = 1; i <= 9; i++) {
    const link = graph[2].inputs['images.image_' + i];
    assert(Array.isArray(link));
    assert.equal(link[1], 0);
    const suffix = i === 1 ? '' : i === 2 ? '-guide' : '-guide-' + (i - 1);
    assert.equal(graph[link[0]].inputs.image, 'trial' + suffix + '.png');
  }
  assert.deepEqual(graph[4].inputs, { seed: 42, steps: 6 });
});

test('cancelling during a native upload stops subsequent uploads and submission', async (t) => {
  const { fetchImpl, prompts, uploads } = fakeQueue();
  const controller = new AbortController();
  const { write, edit } = await setup(t, async (url, options) => {
    const response = await fetchImpl(url, options);
    if (uploads.length === 2) controller.abort();
    return response;
  });
  await write(extensible, true);
  await assert.rejects(
    edit({
      ...renderInput,
      signal: controller.signal,
      guides: [Buffer.from('hair'), Buffer.from('shirt')],
    }),
    { name: 'AbortError' }
  );
  assert.deepEqual(uploads, ['base', 'hair']);
  assert.equal(prompts.length, 0);
});

test('a failed renderer status never exposes an intermediate file as the preview', async (t) => {
  const { fetchImpl } = fakeQueue();
  const { write, edit } = await setup(t, async (url, options) => {
    if (new URL(url).pathname === '/history/trial')
      return Response.json({
        trial: {
          status: { status_str: 'error' },
          outputs: { 3: { images: [{ filename: 'incomplete.png' }] } },
        },
      });
    return fetchImpl(url, options);
  });
  await write(extensible, true);
  await assert.rejects(
    edit({ ...renderInput, guides: [Buffer.from('hair'), Buffer.from('shirt')] }),
    (error) => error instanceof RenderRejected && /could not finish/.test(error.message)
  );
});

test('a transient download failure retries the finished file without resubmitting the graph', async (t) => {
  const { fetchImpl, prompts, uploads } = fakeQueue();
  const downloads: string[] = [];
  const { write, edit } = await setup(t, async (url, options) => {
    if (new URL(url).pathname === '/view') {
      downloads.push(url);
      if (downloads.length === 1) return new Response(null, { status: 503 });
    }
    return fetchImpl(url, options);
  });
  await write(extensible, true);
  const result = await edit({ ...renderInput, guides: [Buffer.from('hair'), Buffer.from('shirt')] });
  assert.equal(result, 'data:image/png;base64,cmVuZGVy');
  assert.equal(downloads.length, 2);
  assert.equal(downloads[0], downloads[1]);
  assert.deepEqual(uploads, ['base', 'hair', 'shirt']);
  assert.equal(prompts.length, 1);
});

test('only a definite submission rejection flags the edit for compatibility mode', async (t) => {
  const { fetchImpl, prompts } = fakeQueue();
  let reject = true;
  const { write, edit } = await setup(t, async (url, options) => {
    const path = new URL(url).pathname;
    if (reject && path === '/prompt') return new Response(null, { status: 400 });
    if (path === '/view') return new Response(null, { status: 503 });
    return fetchImpl(url, options);
  });
  await write(extensible, true);
  const input = { ...renderInput, guides: [Buffer.from('hair'), Buffer.from('shirt')] };
  await assert.rejects(edit(input), RenderRejected);
  reject = false;
  await assert.rejects(
    edit(input),
    (error) =>
      error instanceof Error && !(error instanceof RenderRejected) && error.message.includes('503')
  );
  assert.equal(prompts.length, 1);
});
