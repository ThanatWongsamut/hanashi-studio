import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';

const publicDir = fileURLToPath(new URL('../web/', import.meta.url));
const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

// Only files in the public source tree are addressable. Never join a request URL to a disk path.
export function webFiles() {
  const files = new Map([
    ['/', { path: join(publicDir, 'index.html'), type: 'text/html; charset=utf-8' }],
  ]);
  function collect(folder, prefix) {
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      if (file.name.startsWith('.')) continue;
      const path = join(folder, file.name);
      const url = prefix + '/' + file.name;
      if (file.isDirectory()) collect(path, url);
      const type = types[extname(file.name)];
      if (file.isFile() && type) files.set(url, { path, type });
    }
  }
  collect(publicDir, '');
  // Existing IndexedDB keys include the absolute sample portrait URL.
  files.set('/yui.png', files.get('/assets/yui.png'));
  return files;
}
