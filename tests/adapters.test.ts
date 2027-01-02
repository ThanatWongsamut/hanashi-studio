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
  const copied = copyablePlan(plan);
  expect(copied).toContain('Use only the clothing from <Picture 2>.');
  expect(copied).toContain('Use only the background from <Picture 3>.');
  expect(copied).not.toMatch(/base64|\bpass(es)?\b|previous result/i);
  const fallback = copyablePlan({ ...plan, native: undefined });
  expect(fallback).toContain('previous result');
  expect(fallback).not.toMatch(/\bpass(es)?\b|base64/i);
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
  expect((await (await get('/api/jobs/' + id)).json()).message).not.toMatch(/\bpass(es)?\b|ComfyUI/i);
  await send('/api/jobs/' + id, null, 'DELETE');
  expect(await finish(id)).toEqual({ state: 'error', message: 'Cancelled.' });
  expect(calls).toEqual(['coat']);
});

test('native prompts have stable picture roles regardless of node order or hidden inputs', () => {
  const cut: LookAdapter = { ...hair, mode: 'both', text: 'Soft layers from <Picture 2>', image: 'cut' };
  const shirt: LookAdapter = { ...coat, text: 'Cuffs like <Picture 2>', image: 'shirt' };
  const cafe: LookAdapter = { ...scene, mode: 'text', text: 'White café', image: 'unused' };
  const hidden: LookAdapter = { ...coat, kind: 'lighting', text: 'red lights', enabled: false };
  const look = { framing: 'waist', pose: '37', lighting: 'hidden lighting', clothing: 'stale' };
  const a = planLook(look, undefined, [shirt, cafe, hidden, cut]);
  const b = planLook(look, undefined, [cut, hidden, shirt, cafe]);
  expect(a.native).toEqual(b.native);
  expect(a.native?.guides).toEqual(['cut', 'shirt']);
  const text = copyablePlan(a);
  expect(text).toBe(copyablePlan(b));
  expect(text).toContain(
    'Use only the hairstyle from <Picture 2>. Use only the clothing from <Picture 3>.'
  );
  expect(text).toContain('Cuffs like <Picture 3>');
  expect(text).toContain('Soft layers from <Picture 2>');
  expect(text.match(/White café/g)).toHaveLength(1);
  expect(text).toContain('both hands relaxed on a wooden table');
  expect(text).not.toMatch(
    /red lights|hidden lighting|stale|unused|Picture 4|previous result|\bpass(es)?\b/i
  );
  expect(a.passes.map((step) => step.guide)).toEqual(['shirt', 'cut']);
  const sheet = planLook({ clothing: shirt.text }, guideFor(9, 'shirt'), [cut]);
  expect(sheet.native?.guides).toEqual(['cut', 'shirt']);
  expect(sheet.native?.change).toContain('Cuffs like <Picture 3>');
  expect(sheet.passes[0].change).toContain('Cuffs like <Picture 2>');
  expect(planLook(look, undefined, [cut, { ...shirt, enabled: false }, cafe]).native).toBeUndefined();
  expect(planLook(look, undefined, [cut, { ...shirt, image: undefined }]).native).toBeUndefined();
});

test('a sheet pose keeps priority with eight guides and input roles stay aligned', () => {
  const nodes = adapterKinds.map((kind): LookAdapter => ({ ...scene, kind, image: kind }));
  const pose = guideFor(32, 'pose');
  const plan = planLook({ pose: '34', expression: '23' }, pose, nodes);
  expect(plan.native?.guides).toEqual([
    'pose',
    'hairstyle',
    'clothing',
    'background',
    'accessories',
    'makeup',
    'season',
    'lighting',
  ]);
  expect(plan.native?.change).toContain('Use <Picture 2> for gesture and pose only');
  expect(plan.native?.change).toContain('hairstyle from <Picture 3>');
  expect(plan.native?.change).toContain('lighting from <Picture 9>');
  expect(plan.native?.change).toContain('warm eye contact');
  expect(plan.native?.change).not.toMatch(/ceramic cup|ignored|identity and pose/);
  const replaced = planLook({}, guideFor(9, 'stale'), nodes);
  expect(replaced.native?.guides).toHaveLength(7);
  expect(replaced.native?.guides).not.toContain('stale');
});

test('native edits validate all guides up front and send exactly one fixed request', async (t) => {
  const picture = await readFile('apps/web/public/assets/yui-master.png');
  const photo = 'data:image/png;base64,' + picture.toString('base64');
  const body = { action: 'edit', image: png, guides: [photo, png], change: 'Hair and shirt' };
  const calls: string[] = [];
  const { get, send, finish } = await start(t, {
    renderer: {
      rendererState: async () => 'ready',
      supportsMultiReference: async () => true,
      edit: async (input) => {
        calls.push(input.change);
        expect(input.vary).toBe(false);
        expect(input.guide).toBeUndefined();
        expect(input.guides?.length).toBe(2);
        expect(input.guides?.[0].equals(picture)).toBe(true);
        expect(input.guides?.[1].equals(input.image)).toBe(true);
        return png;
      },
    },
  });
  expect(await (await get('/api/renderer?guide=1')).json()).toEqual({
    state: 'ready',
    multiReference: true,
  });
  for (const invalid of [
    { guide: png },
    { extraPasses: request.extraPasses },
    { vary: true },
    { guides: [] },
    { guides: [png] },
    { guides: Array(9).fill(png) },
    { guides: [png, 'data:image/png;base64,invalid'] },
    { change: 'x'.repeat(4097) },
  ])
    expect((await send('/api/jobs', { ...body, ...invalid })).status).toBe(400);
  expect(calls).toEqual([]);
  const { id } = await (await send('/api/jobs', body)).json();
  expect(await finish(id)).toMatchObject({ state: 'done', preview: png });
  expect(calls).toEqual(['Hair and shirt']);
});

test('a lost capability or a failed native request cannot silently retry or publish a partial portrait', async (t) => {
  let available = false;
  let calls = 0;
  const { send, finish } = await start(t, {
    renderer: {
      supportsMultiReference: async () => available,
      edit: async () => {
        calls++;
        throw Error('Failed native render');
      },
    },
  });
  for (const ready of [false, true]) {
    available = ready;
    const { id } = await (
      await send('/api/jobs', { action: 'edit', image: png, guides: [png, png], change: 'two' })
    ).json();
    const result = await finish(id);
    expect(result.state).toBe('error');
    expect(result).not.toHaveProperty('preview');
    expect(calls).toBe(ready ? 1 : 0);
  }
});
