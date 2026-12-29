import { test, expect } from 'vitest';
import { setTimeout as delay } from 'node:timers/promises';
import { core, requestFor } from '@hanashi/domain';
import { createComfyUI } from '@hanashi/providers';
import { start, png, input } from './studio.ts';
import { tempDir } from './helpers.ts';

const key = 'sheet-v1-' + Array(32).fill('255').join('-');
const batch = { action: 'references', key, image: png, slots: [15, 0, 1] };
const deferred = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
};

test('the server renders all 32 core views from the original, keeps failures and retries only failed slots', async (t) => {
  const renders: string[] = [];
  const { send, finish, get } = await start(t, {
    renderer: {
      edit: async (args) => {
        expect(args.guide).toBeUndefined();
        expect(args.vary).toBe(true);
        expect(args.image.toString('base64')).toBe(png.split(',')[1]);
        renders.push(args.change);
        if (renders.length === 3) throw Error('Busy GPU');
        return png;
      },
    },
  });
  for (const slots of [[], [9], [15, 15], [999], [0, 6]])
    expect((await send('/api/jobs', { ...batch, slots })).status).toBe(400);
  const { id } = await (await send('/api/jobs', { ...batch, slots: core })).json();
  const result = await finish(id);
  expect(renders).toEqual(core.map(requestFor));
  expect(result.batch.completed).toHaveLength(31);
  expect(result.batch.failed).toEqual([{ slot: core[2], message: 'Busy GPU' }]);
  expect((await get('/api/jobs/' + id + '/views/' + core[2])).status).toBe(404);
  expect((await send('/api/jobs/' + id + '/retry')).ok).toBe(true);
  const retried = await finish(id);
  expect(retried.batch.completed).toHaveLength(32);
  expect(renders.slice(32)).toEqual([requestFor(core[2])]);
  expect((await get('/api/jobs/' + id + '/views/' + core[2])).headers.get('content-type')).toBe(
    'image/png'
  );
});

test('SSE sends progress, pause finishes the current slot and script writing can proceed', async (t) => {
  const gate = deferred();
  const started = deferred();
  const { send, get, finish } = await start(t, {
    renderer: {
      edit: async () => {
        started.release();
        await gate.promise;
        return png;
      },
    },
  });
  const { id } = await (await send('/api/jobs', batch)).json();
  await started.promise;
  const events = await get('/api/jobs/' + id + '/events');
  expect(events.headers.get('content-type')).toMatch(/text\/event-stream/);
  const { id: scriptId } = await (await send('/api/jobs', input)).json();
  expect((await finish(scriptId)).state).toBe('done');
  expect((await send('/api/jobs', batch)).status).toBe(400);
  expect((await send('/api/jobs/' + id + '/pause')).ok).toBe(true);
  gate.release();
  expect(await events.text()).toContain('"state":"paused"');
  expect((await finish(id)).batch.completed).toEqual([15]);
  expect((await send('/api/jobs', batch)).status).toBe(400);
  expect((await send('/api/jobs/' + id + '/resume')).ok).toBe(true);
  expect((await finish(id)).batch.completed).toEqual([15, 0, 1]);
});

test('restart recovers completed slots and resumes the in-flight ComfyUI submission by receipt', async (t) => {
  const home = await tempDir(t);
  const gate = deferred();
  const first = await start(t, {
    home,
    renderer: {
      edit: async (args) => {
        if (args.change === requestFor(0)) {
          await args.onQueued?.({ promptId: 'already-running', output: '3', seed: 42 });
          gate.release();
          await delay(10000, null, { signal: args.signal });
        }
        return png;
      },
    },
  });
  const { id } = await (await first.send('/api/jobs', batch)).json();
  await gate.promise;
  await first.close();
  const receiptCalls: string[] = [];
  const second = await start(t, {
    home,
    renderer: {
      edit: async (args) => {
        receiptCalls.push(args.receipt?.promptId ?? 'new');
        return png;
      },
    },
  });
  const latest = await (await second.get('/api/batches/' + key)).json();
  expect(latest.id).toBe(id);
  expect(latest.status.state).toBe('paused');
  expect(latest.status.batch.completed).toEqual([15]);
  expect((await second.send('/api/jobs/' + id + '/resume')).ok).toBe(true);
  expect((await second.finish(id)).batch.completed).toEqual([15, 0, 1]);
  expect(receiptCalls).toEqual(['already-running', 'new']);
});

test('the ComfyUI adapter can reconnect without uploading or submitting again', async (t) => {
  const calls: string[] = [];
  const renderer = createComfyUI({
    workflowDir: await tempDir(t),
    pollMs: 0,
    fetchImpl: async (url) => {
      const path = new URL(url).pathname;
      calls.push(path);
      if (path === '/history/abc')
        return Response.json({ abc: { outputs: { 3: { images: [{ filename: 'out.png' }] } } } });
      return new Response('render');
    },
  });
  await renderer.edit({
    id: 'test',
    signal: new AbortController().signal,
    image: Buffer.alloc(0),
    change: 'sample',
    receipt: { promptId: 'abc', output: '3' },
    progress: () => {},
  });
  expect(calls).toEqual(['/history/abc', '/view']);
});

test('a cancelled batch keeps completed images and never submits the next slot', async (t) => {
  const gate = deferred();
  let count = 0;
  const { get, send, finish } = await start(t, {
    renderer: {
      edit: async ({ signal }) => {
        count++;
        if (count === 2) {
          gate.release();
          await delay(10000, null, { signal });
        }
        return png;
      },
    },
  });
  const { id } = await (await send('/api/jobs', batch)).json();
  await gate.promise;
  await send('/api/jobs/' + id, null, 'DELETE');
  const result = await finish(id);
  expect(result.state).toBe('error');
  expect(result.batch.completed).toEqual([15]);
  expect((await get('/api/jobs/' + id + '/views/15')).ok).toBe(true);
  expect(count).toBe(2);
});

test('an interrupted submission without a receipt requires explicit retry', async (t) => {
  const home = await tempDir(t);
  const gate = deferred();
  const first = await start(t, {
    home,
    renderer: {
      edit: async ({ signal }) => {
        gate.release();
        await delay(10000, null, { signal });
        return png;
      },
    },
  });
  const { id } = await (await first.send('/api/jobs', batch)).json();
  await gate.promise;
  await first.close();
  const submitted: string[] = [];
  const second = await start(t, {
    home,
    renderer: {
      edit: async ({ change }) => {
        submitted.push(change);
        return png;
      },
    },
  });
  const paused = await second.finish(id);
  expect(paused.state).toBe('paused');
  expect(paused.batch.failed[0]).toMatchObject({
    slot: 15,
    message: expect.stringMatching(/before confirmation/),
  });
  expect((await second.send('/api/jobs/' + id + '/resume')).ok).toBe(true);
  expect((await second.finish(id)).batch.completed).toEqual([0, 1]);
  expect(submitted).toEqual([requestFor(0), requestFor(1)]);
  expect((await second.send('/api/jobs/' + id + '/retry')).ok).toBe(true);
  expect((await second.finish(id)).batch.failed).toEqual([]);
  expect(submitted).toEqual([requestFor(0), requestFor(1), requestFor(15)]);
});
