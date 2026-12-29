import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { episodeJsonSchema } from '@hanashi/contracts';
import { checkOptions, checkScript, makePrompt } from '@hanashi/domain/episode';
import { allowed } from '@hanashi/domain/kanji';
import { options as input, episode as fixture } from './helpers.ts';
test('the checked-in script schema matches the provider contract', async () => {
  const file = await readFile(new URL('../schemas/episode.schema.json', import.meta.url), 'utf8');
  assert.deepEqual(
    JSON.parse(file),
    episodeJsonSchema(),
    'Run pnpm examples after changing the schema.'
  );
});
test('pilot and UI settings pass', () => {
  checkOptions(input);
  assert.doesNotMatch(
    makePrompt(Object.assign({}, input, { relationship: 'partner' }), 'test'),
    /romantic partner|close friend|\x22relationship\x22/
  );
  checkScript(fixture, input);
  assert.throws(() => checkScript({ ...fixture, relationship: 'legacy' }, input));
  assert.throws(() => checkOptions({ ...input, model: '--other-option' }));
  assert.throws(() => checkOptions({ ...input, story: '  ' }));
});
test('automatic checks catch out-of-scope kanji, repeated IDs and missing translations', () => {
  for (const line of [
    { id: 's05' },
    { display: '猫' },
    { thai: '' },
    { reading: '漢字' },
    { romaji: '…' },
  ]) {
    const episode = structuredClone(fixture);
    Object.assign(episode.lines[0], line);
    assert.throws(() => checkScript(episode, input));
  }
});
test('surprise request uses a visible detail and twist, manual request preserves brief', () => {
  assert.match(makePrompt(input, 'test'), /a bakery/);
  const text = makePrompt({ ...input, story: 'lost ticket', mode: 'random' }, 'test');
  for (const phrase of ['visible detail', 'lost ticket', 'without labeling the listener'])
    assert(text.includes(phrase));
});
test('N4 expands the N5 list while preserving N5 and checking targets in context', () => {
  const additional = Array.from(allowed('N4')).find((k) => !allowed('N5').includes(k));
  assert(additional);
  for (const k of allowed('N5')) assert(allowed('N4').includes(k));
  const episode = structuredClone(fixture);
  episode.lines[0].display += additional;
  episode.targets = [additional];
  assert.throws(() => checkScript(episode, input), /target kanji/);
  episode.level = 'N4';
  checkScript(episode, { level: 'N4' });
  episode.targets = [additional, additional];
  assert.throws(() => checkScript(episode, { level: 'N4' }), /target kanji/);
});
test('the episode schema rejects missing and extra fields', () => {
  const episode = structuredClone(fixture);
  Object.assign(episode.scene, { extra: 'invalid' });
  assert.throws(() => checkScript(episode, input), /unexpected/);
  Reflect.deleteProperty(episode.scene, 'extra');
  Reflect.deleteProperty(episode.lines[0], 'performance');
  assert.throws(() => checkScript(episode, input), /performance/);
});
