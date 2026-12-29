import { createStudio } from './app.js';
import { readConfig } from './config.js';
import { createEpisodeStore } from './episode-store.js';
import { createCodex } from '../providers/codex.js';
import { createComfyUI } from '../providers/comfyui.js';

const config = readConfig();
const episodes = createEpisodeStore(config.episodeDir);
const server = createStudio({
  writer: createCodex({ binary: config.codexBinary }),
  renderer: createComfyUI({ workflowDir: config.workflowDir, baseUrl: config.comfyUrl }),
  episodes,
});
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port ' + config.port + ' is already in use. Stop the other server or set PORT.'
      : error.message
  );
  process.exitCode = 1;
});
server.listen(config.port, '127.0.0.1', () =>
  console.log('Hanashi Studio  http://127.0.0.1:' + config.port)
);
