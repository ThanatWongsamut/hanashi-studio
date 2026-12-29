import { writeFile } from 'node:fs/promises';
import { referencePrompts } from '@hanashi/domain';
import { episodeJsonSchema } from '@hanashi/contracts';

async function exportJson(path: string, data: unknown) {
  await writeFile(new URL('../' + path, import.meta.url), JSON.stringify(data, null, 2) + '\n');
  console.log('Updated ' + path);
}
await exportJson('examples/yui/reference-prompts.json', referencePrompts());
await exportJson('schemas/episode.schema.json', episodeJsonSchema());
