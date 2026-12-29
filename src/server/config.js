import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));

export function checkNodeVersion(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  if (major < 20 || (major === 20 && minor < 12)) {
    throw Error(
      'Hanashi Studio needs Node.js 20.12 or newer. Found ' +
        version +
        '. If you use nvm, run "nvm install" in this project first.'
    );
  }
}

export function readConfig(env = process.env) {
  checkNodeVersion();
  const port = Number(env.PORT || 8765);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('PORT must be an integer from 1 to 65535.');
  return {
    port,
    episodeDir: join(root, 'episodes'),
    workflowDir: join(root, 'workflows'),
    codexBinary: env.CODEX_BIN || undefined,
    comfyUrl: env.COMFY_URL || undefined,
  };
}
