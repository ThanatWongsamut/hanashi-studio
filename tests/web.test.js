import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webFiles } from '../src/server/static.js';

const files = webFiles();
const read = (url) => readFileSync(files.get(url).path, 'utf8');
const html = read('/');
const modules = [...files.keys()].filter((url) => url.endsWith('.js'));

test('the page loads local styles and every browser import resolves on the public server', () => {
  const entries = [...html.matchAll(/(?:src|href)="(\/[^"#]+)"/g)].map((match) => match[1]);
  assert(entries.includes('/app.js'));
  assert(entries.some((url) => url.endsWith('.css')));
  for (const url of entries) assert(files.has(url), 'Missing static asset ' + url);

  for (const module of modules) {
    const source = read(module);
    for (const [, specifier] of source.matchAll(/(?:from|import)\s+['"](\.[^'"]+)['"]/g)) {
      const url = new URL(specifier, 'http://localhost' + module).pathname;
      assert(files.has(url), module + ' imports missing ' + url);
    }
    for (const [, asset] of source.matchAll(/['"](\/[^'"]+\.(?:png|svg))['"#]/g)) {
      assert(files.has(asset), module + ' needs ' + asset);
    }
  }
});
test('static element IDs are unique and all named icons are bundled', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, 'Repeated HTML id');
  const sprite = read('/assets/icons.svg');
  const source = [html, ...modules.map(read)].join('\n');
  const names = new Set(
    Array.from(source.matchAll(/(?:data-icon="|icon\(['"])(\w+)/g), (match) => match[1])
  );
  assert(names.size > 0);
  for (const icon of names) assert(sprite.includes('<symbol id="' + icon + '"'), 'Missing icon ' + icon);
});
