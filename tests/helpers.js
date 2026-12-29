import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const options = {
  level: 'N5',
  name: 'Yui',
  mode: 'brief',
  story: 'a bakery',
  model: '',
  seconds: 30,
};
export const episode = JSON.parse(
  await readFile(new URL('../examples/cream-buns/episode.json', import.meta.url), 'utf8')
);

export async function tempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'hanashi-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
