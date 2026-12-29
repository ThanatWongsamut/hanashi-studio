import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const frame = z.object({
  codec_name: z.literal('png'),
  width: z.number().int().positive().max(4096),
  height: z.number().int().positive().max(4096),
  pix_fmt: z.string().min(1),
});
const worker = fileURLToPath(new URL('../../../workers/media/check_portrait.py', import.meta.url));

// The worker has no project dependencies and only receives the selected image.
export function checkPortrait(png: Buffer, signal?: AbortSignal) {
  return new Promise<z.infer<typeof frame>>((resolve, reject) => {
    const child = execFile(
      'uv',
      ['run', '--offline', '--no-cache', '--no-project', '--no-python-downloads', worker],
      { signal, timeout: 25000, maxBuffer: 32768, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error) {
          if (error.code === 'ENOENT')
            return reject(Error('Install uv to run the optional media check.'));
          return reject(Error(stderr.trim() || error.message));
        }
        try {
          resolve(frame.parse(JSON.parse(stdout)));
        } catch {
          reject(Error('The media worker returned invalid frame metadata.'));
        }
      }
    );
    child.stdin?.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EPIPE') reject(error);
    });
    child.stdin?.end(png);
  });
}
