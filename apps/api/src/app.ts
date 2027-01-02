import Fastify, { LogController } from 'fastify';
import { ZodError } from 'zod';
import { LibraryConflict, openDatabase } from '@hanashi/database';
import type { Writer, Renderer } from '@hanashi/providers';
import { createQueue } from './jobs/queue.ts';
import type { RegisteredAction } from './jobs/actions.ts';
import { createEpisodeStore, type EpisodeStore } from './storage/episodes.ts';
import { createArtifacts } from './storage/artifacts.ts';
import { jobRoutes } from './routes/jobs.ts';
import { libraryRoutes } from './routes/library.ts';
import { studioRoutes } from './routes/studio.ts';
import { webRoutes } from './routes/web.ts';

export interface StudioOptions {
  writer: Writer;
  renderer: Renderer;
  episodeDir: string;
  dataDir: string;
  extraActions?: (episodes: EpisodeStore) => Record<string, RegisteredAction>;
  dev?: boolean;
  logger?: boolean;
  dist?: string;
}

export async function createStudio(options: StudioOptions) {
  const app = Fastify({
    logger: options.logger ?? false,
    logController: new LogController({ disableRequestLogging: true }),
    routerOptions: { maxParamLength: 160 },
    bodyLimit: 28 * 1024 * 1024,
  });
  app.addHook('onRequest', async (req, reply) => {
    const host = '127.0.0.1:' + req.raw.socket.localPort;
    const origin = 'http://' + host;
    const mutation = req.method !== 'GET' && req.method !== 'HEAD';
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (mutation && (req.headers.origin !== origin || req.headers['x-studio'] !== 'hanashi'))
    ) {
      return reply.code(403).send({ error: 'Local requests only.' });
    }
    const scripts = options.dev ? "'self' 'unsafe-inline'" : "'self'";
    reply.header(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src " +
        scripts +
        "; frame-ancestors 'none'; base-uri 'none'"
    );
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'no-store');
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'Not found.' }));
  app.setErrorHandler((error, _req, reply) => {
    const err = error as Error & { code?: string; statusCode?: number };
    if (error instanceof LibraryConflict) return reply.code(409).send({ error: error.message });
    if (error instanceof ZodError)
      return reply
        .code(400)
        .send({ error: 'Check the ' + (error.issues[0]?.path.join('.') || 'request') + ' field.' });
    if (err.code === 'ENOENT') return reply.code(404).send({ error: 'Missing file.' });
    if (err.statusCode === 413) return reply.code(413).send({ error: 'Try smaller images.' });
    if (err.statusCode && err.statusCode < 500)
      return reply.code(err.statusCode).send({ error: 'Expected valid JSON.' });
    if (err.code) return reply.code(500).send({ error: 'Could not access local project files.' });
    return reply.code(400).send({ error: err.message });
  });
  const db = await openDatabase(options.dataDir);
  try {
    const episodes = createEpisodeStore(options.episodeDir, db);
    const files = createArtifacts(options.dataDir);
    const deps = {
      writer: options.writer,
      renderer: options.renderer,
      episodes,
      files,
      extraActions: options.extraActions?.(episodes),
    };
    const queue = createQueue(deps, db);
    await episodes.reindex();
    await queue.recover();
    studioRoutes(app, deps);
    libraryRoutes(app, db.library);
    jobRoutes(app, queue, db, files);
    await webRoutes(app, !!options.dev, options.dist);
    app.addHook('onClose', async () => {
      await queue.close();
      db.close();
    });
    return app;
  } catch (error) {
    db.close();
    throw error;
  }
}
