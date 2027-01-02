import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createStudio } from '../../apps/api/src/app.ts';
import { episode } from '../helpers.ts';
import { png } from '../studio.ts';

// Exercise the production Fastify server and browser bundle. All inputs stay in this temporary library.
const home = await mkdtemp(join(tmpdir(), 'hanashi-e2e-'));
// Seed a pre-migration folder before the production startup scan runs.
const legacyId = 'ep-1700000000000-12345678';
const legacy = join(home, 'episodes', legacyId);
await mkdir(join(legacy, 'look'), { recursive: true });
await writeFile(
  join(legacy, 'episode.json'),
  JSON.stringify({ ...episode, episode_id: legacyId, relationship: 'legacy' })
);
await writeFile(
  join(legacy, 'studio.json'),
  JSON.stringify({
    id: legacyId,
    created: 1700000000000,
    level: 'N5',
    seconds: 30,
    mode: 'brief',
    name: 'Yui',
    story: 'Two cream buns',
    title: episode.lines[0].display,
  })
);
await writeFile(join(legacy, 'look', 'approved.png'), await readFile('apps/web/public/yui.png'));
const portrait =
  'data:image/png;base64,' +
  (await readFile('apps/web/public/assets/yui-master.png')).toString('base64');
const app = await createStudio({
  dataDir: join(home, 'data'),
  episodeDir: join(home, 'episodes'),
  writer: {
    account: async () => 'connected',
    login: async () => {},
    generate: async ({ id, signal, options, progress }) => {
      progress('Writing a sample story…');
      await delay(options.mode === 'random' ? 1250 : 300, null, { signal });
      return { ...episode, level: options.level, episode_id: id };
    },
  },
  renderer: {
    rendererState: async () => 'ready',
    supportsMultiReference: async () => true,
    edit: async ({ signal, id, progress }) => {
      progress('Rendering a test view…');
      await delay(95, null, { signal });
      // Tiny, distinguishable test data keeps 32-view tests quick and independent of a GPU.
      return /^ep-\d+-[0-9a-f]+-\d+$/.test(id) ? png : portrait;
    },
  },
});
await app.listen({ host: '127.0.0.1', port: 18777 });
const stop = async () => {
  await app.close();
  await rm(home, { recursive: true, force: true });
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
