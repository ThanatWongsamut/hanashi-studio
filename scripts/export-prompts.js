import { writeFile } from 'node:fs/promises';
import { referencePrompts } from '../src/web/character/references.js';

const file = new URL('../examples/yui/reference-prompts.json', import.meta.url);
const prompts = referencePrompts();
await writeFile(file, JSON.stringify(prompts, null, 2) + '\n');
console.log('Exported ' + prompts.length + ' reference prompts to examples/yui/reference-prompts.json.');
