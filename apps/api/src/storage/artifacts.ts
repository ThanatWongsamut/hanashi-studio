import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { idSchema } from '@hanashi/contracts';

const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const prefix = 'data:image/png;base64,';
export function decodePng(value: string) {
  if (!value.startsWith(prefix)) throw Error('Choose a PNG preview.');
  return validatePng(Buffer.from(value.slice(prefix.length), 'base64'));
}
function validatePng(bytes: Buffer) {
  if (
    bytes.length < 33 ||
    !bytes.subarray(0, 8).equals(signature) ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  )
    throw Error('Invalid PNG header.');
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (!width || !height || width > 4096 || height > 4096) throw Error('Invalid image size.');
  return bytes;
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
