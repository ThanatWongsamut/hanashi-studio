import type { FastifyInstance } from 'fastify';
import {
  deleteLibraryEntry,
  libraryEntry,
  libraryId,
  renameLibraryEntry,
  saveLibraryEntry,
} from '@hanashi/contracts';
import type { StudioDatabase } from '@hanashi/database';
import { prepareLibraryEntry, restorePictures } from '../storage/library.ts';

type ItemRoute = { Params: { id: string } };

export function libraryRoutes(app: FastifyInstance, library: StudioDatabase['library']) {
  // The global hook checks the exact origin for mutations. Require the Studio
  // header on reads too, since these private inputs can include face references.
  app.register(async (routes) => {
    routes.addHook('onRequest', async (req, reply) => {
      if (req.headers['x-studio'] !== 'hanashi') return reply.code(403).send({ error: 'Studio only.' });
    });
    routes.get('/api/library', async () => library.list());
    routes.get<ItemRoute>('/api/library/:id', async (req, reply) => {
      const entry = await library.read(libraryId.parse(req.params.id));
      if (!entry) return reply.code(404).send({ error: 'This library item no longer exists.' });
      return libraryEntry.parse({
        ...entry.row,
        content: restorePictures(entry.row.content, entry.photos),
      });
    });
    routes.post('/api/library', async (req, reply) => {
      const { input, detail, photos } = prepareLibraryEntry(saveLibraryEntry.parse(req.body));
      const item = await library.save(input, detail, photos);
      return reply.code(input.replace ? 200 : 201).send(item);
    });
    routes.patch<ItemRoute>('/api/library/:id', async (req) => {
      const { name, updated } = renameLibraryEntry.parse(req.body);
      return library.rename(libraryId.parse(req.params.id), updated, name);
    });
    routes.delete<ItemRoute>('/api/library/:id', async (req) => {
      const { updated } = deleteLibraryEntry.parse(req.body);
      return library.remove(libraryId.parse(req.params.id), updated);
    });
  });
}
