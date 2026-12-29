import type { FastifyInstance, FastifyReply } from 'fastify';
import { controlSchema, idSchema, sheetKeySchema, type JobStatus } from '@hanashi/contracts';
import type { StudioDatabase } from '@hanashi/database';
import type { Queue } from '../jobs/queue.ts';
import type { Artifacts } from '../storage/artifacts.ts';

type IdRoute = { Params: { id: string } };
const missing = (reply: FastifyReply) => reply.code(404).send({ error: 'Job not found.' });

export function jobRoutes(app: FastifyInstance, jobs: Queue, db: StudioDatabase, files: Artifacts) {
  app.post('/api/jobs', async (req, reply) => {
    const id = await jobs.start(req.body);
    return reply.code(202).send({ id });
  });
  app.get<IdRoute>('/api/jobs/:id', async (req, reply) => {
    const { id } = req.params;
    if (!idSchema.safeParse(id).success) return missing(reply);
    return (await jobs.get(id)) ?? missing(reply);
  });
  app.delete<IdRoute>('/api/jobs/:id', async (req, reply) => {
    const { id } = req.params;
    if (!idSchema.safeParse(id).success) return missing(reply);
    return (await jobs.cancel(id)) ?? missing(reply);
  });
  app.post<{ Params: { id: string; command: string } }>('/api/jobs/:id/:command', async (req) =>
    jobs.control(idSchema.parse(req.params.id), controlSchema.parse(req.params.command))
  );
  app.get<{ Params: { key: string } }>('/api/batches/:key', async (_req, reply) => {
    const row = await db.latestBatch(sheetKeySchema.parse(_req.params.key));
    return reply.send(row ? { id: row.id, status: row.status } : null);
  });
  app.get<{ Params: { id: string; slot: string } }>('/api/jobs/:id/views/:slot', async (req, reply) => {
    const { id, slot } = req.params;
    if (!idSchema.safeParse(id).success || !/^\d+$/.test(slot)) return missing(reply);
    const status = await jobs.get(id, false);
    if (!status?.batch?.completed.includes(+slot)) return missing(reply);
    return reply.type('image/png').send(await files.view(id, +slot));
  });

  const streams = new Set<() => void>();
  app.addHook('preClose', async () => {
    for (const close of streams) close();
  });
  app.get<IdRoute>('/api/jobs/:id/events', async (req, reply) => {
    const { id } = req.params;
    const initial = idSchema.safeParse(id).success ? await jobs.get(id, false) : undefined;
    if (!initial) return missing(reply);
    reply.hijack();
    const stream = reply.raw;
    stream.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    });
    function send(status: JobStatus) {
      stream.write('data: ' + JSON.stringify(status) + '\n\n');
      if (status.state !== 'working') stream.end();
    }
    const heartbeat = setInterval(() => stream.write(': keepalive\n\n'), 15000);
    const unsubscribe = jobs.subscribe(id, send);
    const stop = () => stream.end();
    streams.add(stop);
    stream.once('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      streams.delete(stop);
    });
    send(initial);
  });
}
