import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { idSchema } from '@hanashi/contracts';
import { validatePng } from './png.ts';

const prefix = 'data:image/png;base64,';
export function decodePng(value: string) {
  if (!value.startsWith(prefix)) throw Error('Choose a PNG preview.');
  const encoded = value.slice(prefix.length);
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded) throw Error('Invalid PNG encoding.');
  return validatePng(bytes);
}

export function createArtifacts(root: string) {
  const dir = (id: string) => join(root, 'jobs', idSchema.parse(id));
  const path = (id: string, name: string) => join(dir(id), name + '.png');
  async function put(id: string, name: string, buffer: Buffer) {
    const file = path(id, name);
    await mkdir(dir(id), { recursive: true });
    await writeFile(file + '.tmp', buffer);
    await rename(file + '.tmp', file);
  }
  return {
    async defaultPortrait() {
      const file = join(root, 'default-portrait.png');
      const info = await lstat(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (!info) return null;
      if (!info.isFile() || info.size > 20 * 1024 * 1024) throw Error('Invalid default portrait.');
      return validatePng(await readFile(file));
    },
    saveSource: (id: string, source: Buffer) => put(id, 'original', source),
    source: (id: string) => readFile(path(id, 'original')),
    saveView: (id: string, slot: number, bytes: Buffer) => put(id, 'view-' + slot, bytes),
    view: (id: string, slot: number) => readFile(path(id, 'view-' + slot)),
    savePreview: (id: string, png: string) => put(id, 'preview', decodePng(png)),
    preview: async (id: string) => prefix + (await readFile(path(id, 'preview'))).toString('base64'),
    remove: (id: string) => rm(dir(id), { force: true, recursive: true }),
  };
}
export type Artifacts = ReturnType<typeof createArtifacts>;
