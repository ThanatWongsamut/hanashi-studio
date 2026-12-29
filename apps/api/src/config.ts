import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

export const root = fileURLToPath(new URL('../../../', import.meta.url));

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const port = Number(env.PORT || 8765);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('PORT must be an integer from 1 to 65535.');
  // HANASHI_HOME isolates a complete studio (including local workflows) for tests and additional libraries.
  const home = env.HANASHI_HOME ? resolve(env.HANASHI_HOME) : root;
  return {
    port,
    episodeDir: join(home, 'episodes'),
    workflowDir: join(home, 'workflows'),
    dataDir: join(home, 'data'),
    codexBinary: env.CODEX_BIN || undefined,
    comfyUrl: env.COMFY_URL || undefined,
  };
}
