import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createActions } from './actions.js';
import { createJobs } from './jobs.js';
import { isEpisodeId } from './episode-store.js';
import { webFiles } from './static.js';

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
    throw Error('Expected JSON.');
  let size = 0;
  const parts = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 28 * 1024 * 1024) throw Error('Try smaller images.');
    parts.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw Error('Invalid JSON.');
  }
}

function isLocal(req) {
  const host = '127.0.0.1:' + req.socket.localPort;
  const origin = 'http://' + host;
  if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) return false;
  return (
    req.method === 'GET' || (req.headers.origin === origin && req.headers['x-studio'] === 'hanashi')
  );
}

export function createStudio({ writer, renderer, episodes, extraActions }) {
  const files = webFiles();
  const jobs = createJobs(createActions({ writer, renderer, episodes, extraActions }));
  let signingIn = false;
  return createServer(async (req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const reply = (data, status = 200, type = 'application/json') => {
      res.writeHead(status, { 'Content-Type': type });
      res.end(type === 'application/json' ? JSON.stringify(data) : data);
    };
    try {
      if (!isLocal(req)) return reply({ error: 'Local requests only.' }, 403);
      const { url, method } = req;
      if (method === 'GET') {
        const file = files.get(url);
        if (file) return reply(await readFile(file.path), 200, file.type);
        if (url === '/api/renderer' || url === '/api/renderer?guide=1')
          return reply({ state: await renderer.rendererState(url.endsWith('?guide=1')) });
        if (url === '/api/status')
          return reply({ account: signingIn ? 'pending' : await writer.account() });
        if (url === '/api/scripts') return reply(await episodes.list());
      }
      if (method === 'POST' && url === '/api/login') {
        if (!signingIn) {
          signingIn = true;
          // Login opens the user's browser. Poll /status until the process exits.
          (async () => {
            if ((await writer.account()) !== 'connected') await writer.login();
          })()
            .catch(() => {})
            .finally(() => {
              signingIn = false;
            });
        }
        return reply({ ok: true });
      }
      if (method === 'POST' && url === '/api/jobs')
        return reply({ id: jobs.start(await readBody(req)) }, 202);
      const route = /^\/api\/(jobs|scripts)\/([^/]+)(\/image)?$/.exec(url);
      if (route && isEpisodeId(route[2])) {
        const [, group, id, image] = route;
        if (group === 'jobs' && !image && ['GET', 'DELETE'].includes(method)) {
          const job = method === 'DELETE' ? jobs.cancel(id) : jobs.get(id);
          if (job) return reply(job);
        }
        if (group === 'scripts' && method === 'GET') {
          if (image) return reply(await episodes.image(id), 200, 'image/png');
          return reply(await episodes.script(id));
        }
      }
      reply({ error: 'Not found.' }, 404);
    } catch (error) {
      if (error.code === 'ENOENT') return reply({ error: 'Missing file.' }, 404);
      if (error.code) return reply({ error: 'Could not access the local project files.' }, 500);
      reply({ error: error.message }, 400);
    }
  });
}
