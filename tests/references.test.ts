import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lookInstructions } from '@hanashi/domain/look-prompt';
import {
  core,
  sections,
  views,
  planBatch,
  requestFor,
  guideFor,
  referencePrompts,
} from '@hanashi/domain/references';
test('32 distinct reference prompts keep extra guides and full-body views out of a batch', () => {
  assert.deepEqual(
    sections.filter((s) => !s.extra).map((s) => s.ids.length),
    [8, 5, 12, 7]
  );
  assert.equal(new Set(core).size, 32);
  const prompts = core.map(requestFor);
  assert.equal(new Set(prompts).size, 32);
  assert(
    prompts.every(
      (p) =>
        p.includes('<Picture 1>') && !p.includes('<Picture 2>') && p.includes('opaque crew-neck shirt')
    )
  );
  const allIds = sections.flatMap((s) => s.ids);
  assert.equal(new Set(allIds).size, Object.keys(views).length);
  assert.throws(() => requestFor(9));
  assert.match(guideFor(3, '').direction, /expression/);
  assert.match(guideFor(12, '').direction, /torso/);
  assert.equal(guideFor(32, '').framing, 'waist');
});
test('reference batch resumes from saved views and honors existing and removed slots', () => {
  const saved: (string | null)[] = [];
  for (const i of [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 9]) saved[i] = 'saved';
  assert.equal(planBatch(saved).length, 22);
  assert.deepEqual(planBatch(saved, true), core);
  for (const i of planBatch(saved)) saved[i] = 'done';
  assert.deepEqual(planBatch(saved), []);
  saved[4] = null;
  assert.deepEqual(planBatch(saved), [4]);
});
test('the checked-in reference plan matches the UI export', async () => {
  const exported = await readFile(
    new URL('../examples/yui/reference-prompts.json', import.meta.url),
    'utf8'
  );
  assert.deepEqual(
    JSON.parse(exported),
    referencePrompts(),
    'Run pnpm examples after changing the prompts.'
  );
});
test('a connected expression photo overrides that preset, keeping the pose and clothing', () => {
  const data = { expression: '24', pose: '34', clothing: 'linen shirt', framing: 'waist' };
  const prompt = lookInstructions(data, guideFor(3, 'photo'));
  assert.match(prompt, /laughing/);
  assert.match(prompt, /ceramic cup/);
  assert.match(prompt, /Waist-up/);
  assert.match(prompt, /linen shirt/);
  assert.doesNotMatch(prompt, /thinking/);
  const bypassed = lookInstructions(data, null);
  assert.match(bypassed, /thinking/);
  assert.doesNotMatch(bypassed, /Picture 2/);
});
