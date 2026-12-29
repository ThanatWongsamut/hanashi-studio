import { join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { TestContext } from 'vitest';
import type { Renderer, Writer } from '@hanashi/providers';
import { createStudio, type StudioOptions } from '../apps/api/src/app.ts';
import { episode, options, tempDir } from './helpers.ts';

export const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
export const input = { ...options, action: 'script', image: png };
export async function start(
  t: TestContext,
  overrides: {
    writer?: Partial<Writer>;
    renderer?: Partial<Renderer>;
    extraActions?: StudioOptions['extraActions'];
    home?: string;
  } = {}
) {
  const home = overrides.home ?? (await tempDir(t));
  const directory = join(home, 'episodes');
  const dist = join(home, 'web');
  await mkdir(dist, { recursive: true });
  await writeFile(join(dist, 'index.html'), '<title>Hanashi</title>');
  await writeFile(join(dist, 'app.js'), 'export {};');
  await writeFile(join(dist, 'yui.png'), Buffer.from(png.split(',')[1], 'base64'));
  const server = await createStudio({
    dist,
    episodeDir: directory,
    dataDir: join(home, 'data'),
    writer: {
      account: async () => 'connected',
      login: async () => {},
      generate: async ({ id }) => ({ ...episode, episode_id: id }),
      ...overrides.writer,
    },
    renderer: {
      rendererState: async (pair) => (pair ? 'missing' : 'ready'),
      edit: async () => png,
      ...overrides.renderer,
    },
    extraActions: overrides.extraActions,
  });
  const origin = await server.listen({ host: '127.0.0.1', port: 0 });
  let closed = false;
  const close = async () => {
    if (!closed) {
      closed = true;
      await server.close();
    }
  };
  t.onTestFinished(close);
  const get = (path: string) => fetch(origin + path);
  const send = (path: string, body: unknown = {}, method = 'POST') =>
    fetch(origin + path, {
      method,
      headers: {
        Origin: origin,
        'X-Studio': 'hanashi',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  async function finish(id: string) {
    for (let i = 0; i < 250; i++) {
      const res = await get('/api/jobs/' + id);
      if (!res.ok) throw Error('Job status failed ' + (await res.text()));
      const job = await res.json();
      if (job.state !== 'working') return job;
      await delay(10);
    }
    throw Error('Local test job did not settle');
  }
  return { server, close, origin, get, send, directory, finish };
}
