import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { root } from '../config.ts';

const webRoot = join(root, 'apps/web');
const types: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

// Build an allowlist once. A request path must never choose an arbitrary file on disk.
export function webFiles(dist = join(webRoot, 'dist')) {
  const files = new Map<string, { path: string; type: string }>();
  function collect(dir: string, base: string) {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const path = join(dir, entry.name),
        url = base + '/' + entry.name;
      if (entry.isDirectory()) collect(path, url);
      const type = types[extname(entry.name)];
      if (type && entry.isFile()) files.set(url, { path, type });
    }
  }
  collect(dist, '');
  files.set('/', { path: join(dist, 'index.html'), type: 'text/html; charset=utf-8' });
  return files;
}

export async function webRoutes(app: FastifyInstance, dev: boolean, dist?: string) {
  if (dev) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      // The workspace already loads TypeScript directly. Bundling config into
      // a temporary module makes Node's watcher restart on every Vite startup.
      root: webRoot,
      appType: 'mpa',
      configLoader: 'native',
      server: {
        middlewareMode: true,
        hmr: { server: app.server },
        fs: {
          strict: true,
          allow: [
            webRoot,
            join(root, 'node_modules'),
            join(root, 'packages/contracts'),
            join(root, 'packages/domain'),
          ],
        },
      },
    });
    app.addHook('preClose', async () => vite.close());
    app.get('/*', (req, reply) => {
      if (req.url.startsWith('/api/')) return reply.callNotFound();
      reply.hijack();
      for (const [name, value] of Object.entries(reply.getHeaders()))
        if (value !== undefined) reply.raw.setHeader(name, value);
      vite.middlewares(req.raw, reply.raw, () => {
        reply.raw.writeHead(404);
        reply.raw.end('Not found.');
      });
    });
    return;
  }
  const files = webFiles(dist);
  app.get('/*', async (req, reply) => {
    const key = req.url.split('?')[0];
    const file = files.get(key === '/assets/yui.png' ? '/yui.png' : key);
    if (!file) return reply.callNotFound();
    return reply.type(file.type).send(await readFile(file.path));
  });
}
