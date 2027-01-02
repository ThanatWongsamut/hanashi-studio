import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Collaborators } from '../jobs/actions.ts';
import { isEpisodeId } from '../storage/episodes.ts';

const missing = (reply: FastifyReply) => reply.code(404).send({ error: 'Episode not found.' });
type EpisodeRoute = { Params: { id: string } };

export function studioRoutes(
  app: FastifyInstance,
  { writer, renderer, episodes, files }: Collaborators
) {
  let signingIn = false;
  app.get('/api/default-portrait', async (req, reply) => {
    if (req.headers['x-studio'] !== 'hanashi') return reply.code(403).send({ error: 'Studio only.' });
    const image = await files.defaultPortrait();
    if (!image) return reply.code(204).send();
    return reply.type('image/png').send(image);
  });
  app.get('/api/status', async () => ({ account: signingIn ? 'pending' : await writer.account() }));
  app.post('/api/login', async () => {
    if (!signingIn) {
      signingIn = true;
      void writer
        .account()
        .then((account) => (account === 'connected' ? undefined : writer.login()))
        .catch(() => {})
        .finally(() => {
          signingIn = false;
        });
    }
    return { ok: true };
  });
  app.get<{ Querystring: { guide?: string } }>('/api/renderer', async (req) => {
    const pair = req.query.guide === '1';
    const state = await renderer.rendererState(pair);
    // The local workflow still determines picture roles when the GPU is offline.
    if (pair && (state === 'ready' || state === 'offline') && renderer.supportsMultiReference)
      return { state, multiReference: await renderer.supportsMultiReference() };
    return { state };
  });
  app.get('/api/scripts', () => episodes.list());
  app.get<EpisodeRoute>('/api/scripts/:id', async (req, reply) => {
    if (!isEpisodeId(req.params.id)) return missing(reply);
    return episodes.script(req.params.id);
  });
  app.get<EpisodeRoute>('/api/scripts/:id/image', async (req, reply) => {
    if (!isEpisodeId(req.params.id)) return missing(reply);
    return reply.type('image/png').send(await episodes.image(req.params.id));
  });
}
