import { createComfyUI, createCodex } from '@hanashi/providers';
import { createStudio } from './app.ts';
import { readConfig } from './config.ts';

const config = readConfig();
const app = await createStudio({
  writer: createCodex({ binary: config.codexBinary }),
  renderer: createComfyUI({ workflowDir: config.workflowDir, baseUrl: config.comfyUrl }),
  episodeDir: config.episodeDir,
  dataDir: config.dataDir,
  dev: process.argv.includes('--dev'),
  logger: true,
});
try {
  const url = await app.listen({ port: config.port, host: '127.0.0.1' });
  console.log('Hanashi Studio  ' + url);
  const close = () => {
    void app.close();
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
} catch (error) {
  const err = error as NodeJS.ErrnoException;
  console.error(
    err.code === 'EADDRINUSE'
      ? 'Port ' + config.port + ' is already in use. Stop the other server or set PORT.'
      : err.message
  );
  await app.close();
  process.exitCode = 1;
}
