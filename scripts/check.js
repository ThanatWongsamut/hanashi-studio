import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkNodeVersion } from '../src/server/config.js';

checkNodeVersion();
const root = fileURLToPath(new URL('../', import.meta.url));
function files(directory, extension) {
  return readdirSync(join(root, directory), { recursive: true })
    .filter((name) => name.endsWith(extension))
    .map((name) => join(directory, name));
}

const scripts = ['src', 'scripts', 'tests', 'examples/addons'].flatMap((directory) =>
  files(directory, '.js')
);
for (const file of scripts) {
  execFileSync(process.execPath, ['--check', file], { cwd: root, stdio: 'inherit' });
}
console.log('Checked syntax in ' + scripts.length + ' JavaScript files.');

// Check local inline links and heading anchors without fetching remote resources.
const docs = [
  'README.md',
  'AGENTS.md',
  'workflows/README.md',
  ...files('docs', '.md'),
  ...files('examples', '.md'),
];
function anchors(path) {
  return Array.from(readFileSync(path, 'utf8').matchAll(/^#{1,6} (.+)$/gm), ([, title]) =>
    title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-')
  );
}
let links = 0;
const broken = [];
for (const file of docs) {
  const path = join(root, file);
  const content = readFileSync(path, 'utf8');
  for (const [, link] of content.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(link)) continue;
    const [relative, hash] = decodeURI(link).split('#');
    const target = relative ? resolve(dirname(path), relative) : path;
    if (!existsSync(target) || (hash && target.endsWith('.md') && !anchors(target).includes(hash))) {
      broken.push(file + ' → ' + link);
    }
    links++;
  }
}
if (broken.length) throw Error('Broken documentation links\n' + broken.join('\n'));
console.log('Checked ' + links + ' local links in ' + docs.length + ' documents.');
