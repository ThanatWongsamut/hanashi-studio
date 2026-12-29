import type { Episode, ScriptOptions } from '@hanashi/contracts';
import type { TestContext } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const options: ScriptOptions = {
  level: 'N5',
  name: 'Yui',
  mode: 'brief',
  story: 'a bakery',
  model: '',
  seconds: 30,
};
export const episode: Episode = JSON.parse(
  await readFile(new URL('../examples/cream-buns/episode.json', import.meta.url), 'utf8')
);

export async function tempDir(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'hanashi-test-'));
  t.onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
