import { readFile, writeFile, mkdir, rename, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

export const isEpisodeId = (id) => /^ep-\d{13}-[0-9a-f]{8}$/.test(id);
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

export function createEpisodeStore(directory) {
  function location(id) {
    if (!isEpisodeId(id)) throw Error('Invalid episode ID.');
    return join(directory, id);
  }

  async function save(id, image, script, options) {
    const destination = location(id);
    // Keep temporary files on the same filesystem. Readers see only complete episodes.
    const tmp = join(directory, '.studio-' + id);
    await mkdir(directory, { recursive: true });
    await mkdir(tmp);
    try {
      await mkdir(join(tmp, 'look'));
      await writeFile(join(tmp, 'look/approved.png'), image);
      await writeFile(join(tmp, 'episode.json'), json(script));
      await writeFile(
        join(tmp, 'studio.json'),
        json({
          id,
          name: options.name,
          story: options.story,
          mode: options.mode,
          seconds: options.seconds,
          level: options.level,
          created: Date.now(),
          title: script.lines[0].display,
        })
      );
      await rename(tmp, destination);
    } finally {
      await rm(tmp, { force: true, recursive: true });
    }
  }

  async function list() {
    let folders;
    try {
      folders = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
    const ids = folders
      .filter((folder) => folder.isDirectory() && isEpisodeId(folder.name))
      .map((folder) => folder.name)
      .sort()
      .reverse();
    const results = await Promise.all(
      ids.map(async (id) => {
        try {
          const item = await readJson(join(location(id), 'studio.json'));
          return item?.id === id ? item : null;
        } catch (error) {
          if (error.code === 'ENOENT' || error instanceof SyntaxError) return null;
          throw error;
        }
      })
    );
    return results.filter(Boolean);
  }
  return {
    save,
    list,
    script: (id) => readJson(join(location(id), 'episode.json')),
    image: (id) => readFile(join(location(id), 'look/approved.png')),
  };
}
