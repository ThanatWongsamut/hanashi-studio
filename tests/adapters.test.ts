import { test, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { adapterKinds, adapterListSchema, type LookAdapter } from '@hanashi/contracts';
import { adapters, copyablePlan, guideFor, planLook, selectedInputs } from '@hanashi/domain';
import { png, start } from './studio.ts';

const coat: LookAdapter = {
  kind: 'clothing',
  mode: 'both',
  text: 'Make the lapel blue',
  image: png,
  enabled: true,
};
const scene: LookAdapter = {
  kind: 'background',
  mode: 'image',
  text: 'ignored',
  image: png,
  enabled: true,
};
const hair: LookAdapter = {
  kind: 'hairstyle',
  mode: 'text',
  text: 'Low bun',
  image: png,
  enabled: true,
};
test('each of the seven feature adapters supports text, an image, or both', () => {
  for (const kind of adapterKinds) {
    const node = { ...coat, kind };
    const both = planLook({}, undefined, [node]);
    expect(both.passes[0].guide).toBe(png);
    expect(both.passes[0].change).toContain(guideFor(adapters[kind].slot, png).direction);
    expect(both.passes[0].change).toContain(coat.text);
    const text = planLook({}, undefined, [{ ...node, mode: 'text' }]);
    expect(text.passes[0].guide).toBeUndefined();
    expect(text.passes[0].change).toContain(coat.text);
    const image = planLook({}, undefined, [{ ...node, mode: 'image' }]);
    expect(image.passes[0].change).not.toContain(coat.text);
    expect(image.passes[0].guide).toBe(png);
  }
  expect(adapterListSchema.safeParse([coat, coat]).success).toBe(false);
  expect(selectedInputs(hair)).not.toHaveProperty('image');
  expect(selectedInputs(scene).text).toBe('');
});

test('text is combined once and guide instructions only apply to their own pass', () => {
  const plan = planLook({ framing: 'waist', clothing: 'old' }, undefined, [coat, scene, hair]);
  expect(plan.passes.map((p) => p.label)).toEqual(['Clothing', 'Background']);
  const [first, second] = plan.passes;
  expect(first.change).toContain('Waist-up');
  expect(first.change).toContain(hair.text);
  expect(first.change).toContain(coat.text);
  expect(first.change).not.toContain('old');
  expect(second.change).not.toMatch(/lapel|ignored|Low bun|Waist-up/);
  expect(second.change).toContain('background');
  const copied = copyablePlan(plan.passes);
  expect(copied).toContain('Pass 2 of 2');
  expect(copied).toContain('previous result');
  expect(copied).not.toMatch(/base64/);
  const withPose = planLook({ pose: '34' }, guideFor(32, png), [hair, coat, scene]);
  expect(withPose.passes).toHaveLength(3);
  expect(withPose.passes[0].change).not.toContain('ceramic cup');
  expect(withPose.passes[0].change).toContain(hair.text);
  expect(withPose.passes[1].change).toContain(coat.text);
});

test('incomplete connections block rendering, bypassed inputs never leak into an edit', () => {
  expect(planLook({}, undefined, [{ ...coat, image: undefined }]).problem).toContain('image');
  expect(planLook({}, undefined, [{ ...coat, text: ' ' }]).problem).toContain('text');
  const plan = planLook({ clothing: 'old' }, guideFor(9, png), [{ ...coat, enabled: false }, hair]);
  expect(plan.passes).toHaveLength(1);
  expect(plan.passes[0].guide).toBeUndefined();
  expect(plan.passes[0].change).not.toMatch(/lapel|old|Picture 2/);
});

const request = {
  action: 'edit',
  image: png,
  guide: png,
  change: 'coat',
  extraPasses: [{ guide: png, change: 'scene' }],
};
test('the API validates every part first and chains actual intermediate PNGs under one job', async (t) => {
  const calls: string[] = [];
  const frame = await readFile('apps/web/public/yui.png');
  const output = 'data:image/png;base64,' + frame.toString('base64');
  const { send, finish } = await start(t, {
    renderer: {
      edit: async ({ change, guide, image }) => {
        calls.push(change);
        expect(guide?.toString('base64')).toBe(png.split(',')[1]);
        if (change === 'coat') return output;
        expect(image.equals(frame)).toBe(true);
        return png;
      },
    },
  });
  for (const extraPasses of [
    [{ guide: 'data:image/png;base64,invalid', change: 'bad' }],
    Array(8).fill(request.extraPasses[0]),
  ])
    expect((await send('/api/jobs', { ...request, extraPasses })).status).toBe(400);
  expect((await send('/api/jobs', { ...request, guide: undefined })).status).toBe(400);
  expect(calls).toEqual([]);
  const { id } = await (await send('/api/jobs', request)).json();
  const job = await finish(id);
  expect(job.state).toBe('done');
  expect(job.preview).toBe(png);
  expect(calls).toEqual(['coat', 'scene']);
});

test('cancelling a styling job stops later passes and does not publish a partial preview', async (t) => {
  let signalStart!: () => void;
  const started = new Promise<void>((res) => {
    signalStart = res;
  });
  const calls: string[] = [];
  const { get, send, finish } = await start(t, {
    renderer: {
      edit: async ({ change, signal }) => {
        calls.push(change);
        signalStart();
        await delay(10000, null, { signal });
        return png;
      },
    },
  });
  const { id } = await (await send('/api/jobs', request)).json();
  await started;
  expect((await (await get('/api/jobs/' + id)).json()).message).toContain('Pass 1 of 2');
  await send('/api/jobs/' + id, null, 'DELETE');
  expect(await finish(id)).toEqual({ state: 'error', message: 'Cancelled.' });
  expect(calls).toEqual(['coat']);
});
