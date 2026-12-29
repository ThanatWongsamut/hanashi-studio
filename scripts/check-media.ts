import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { idSchema, messageOf } from '@hanashi/contracts';
import { checkPortrait } from '@hanashi/providers';
import { readConfig, root } from '../apps/api/src/config.ts';

const [id, ...extra] = process.argv.slice(2);
try {
  if (extra.length || (id !== undefined && !idSchema.safeParse(id).success))
    throw Error('Use pnpm media:check with either no argument or one saved episode ID.');
  const source = id
    ? join(readConfig().episodeDir, id, 'look', 'approved.png')
    : join(root, 'apps/web/public/yui.png');
  const png = await readFile(source);
  console.log(JSON.stringify(await checkPortrait(png), null, 2));
} catch (error) {
  console.error(
    (error as NodeJS.ErrnoException).code === 'ENOENT'
      ? 'Could not find the saved portrait.'
      : messageOf(error)
  );
  process.exitCode = 1;
}
