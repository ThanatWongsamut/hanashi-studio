import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { schemaFile, makePrompt, checkScript } from '@hanashi/domain/episode';
import type { Writer } from './types.ts';
import { messageOf } from '@hanashi/contracts';

const run = promisify(execFile);
const fallback = join(homedir(), '.local/bin/codex');

export function createCodex({
  binary = existsSync(fallback) ? fallback : 'codex',
  env: inherited = process.env,
}: { binary?: string; env?: NodeJS.ProcessEnv } = {}): Writer {
  const env = { ...inherited };
  // Use the CLI's ChatGPT session, even on hosts with OpenAI API variables set.
  for (const key of ['OPENAI_API_KEY', 'CODEX_API_KEY', 'OPENAI_BASE_URL']) delete env[key];
  async function account(): ReturnType<Writer['account']> {
    try {
      const { stderr, stdout } = await run(binary, ['login', 'status'], { env, timeout: 8000 });
      return /logged in using chatgpt/i.test(stderr + stdout) ? 'connected' : 'other';
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'signed-out';
    }
  }
  async function login() {
    await run(binary, ['login'], { env, timeout: 180000 }).catch(() => null);
  }

  async function generate({
    options: x,
    id,
    image,
    signal,
    progress,
  }: Parameters<Writer['generate']>[0]) {
    if ((await account()) !== 'connected') throw Error('Connect Codex CLI with ChatGPT first.');
    const dir = await mkdtemp(join(tmpdir(), 'hanashi-'));
    try {
      const file = join(dir, 'script.json');
      await writeFile(join(dir, 'reference.png'), image);
      const input = makePrompt(x, id);
      let repair = '';
      for (let i = 0; i < 2; i++) {
        signal.throwIfAborted();
        await rm(file, { force: true });
        const args = [
          'exec',
          '--skip-git-repo-check',
          '--ephemeral',
          '--ignore-user-config',
          '--no-read-memories',
          '--no-subagents',
          '--sandbox',
          'read-only',
          '--web-search',
          'disabled',
          '--disable',
          'apps',
          '--disable',
          'plugins',
          '--disable',
          'shell_tool',
          '--output-schema',
          schemaFile,
          '--output-last-message',
          file,
          ...(x.model ? ['--model', x.model] : []),
          '--image',
          join(dir, 'reference.png'),
          '-',
        ];
        const task = run(binary, args, {
          cwd: dir,
          env,
          signal,
          timeout: 300000,
          maxBuffer: 4 * 1024 * 1024,
        });
        task.child.stdin?.on('error', () => {});
        task.child.stdin?.end(input + repair);
        try {
          await task;
        } catch (e) {
          signal.throwIfAborted();
          const failure = e as { stderr?: string; killed?: boolean };
          const msg = failure.stderr || '';
          if (failure.killed) throw Error('The script request timed out. Try a shorter story.');
          if (/usage limit|quota|rate limit/i.test(msg))
            throw Error('Codex usage limit reached. Check the CLI before retrying.');
          if (/model.*(not supported|does not exist|not available|not found)/i.test(msg))
            throw Error('That model is unavailable. Choose the Codex default.');
          throw Error(
            'Codex could not generate the script. Check your ChatGPT sign-in, network, model and CLI version.'
          );
        }
        progress('Checking readings and subtitles…');
        const raw = await readFile(file, 'utf8');
        try {
          const data: unknown = JSON.parse(raw);
          checkScript(data, x);
          Object.assign(data, {
            episode_id: id,
            host_id: 'host01',
            identity_version: 'v1',
            voice_preset: 'host01-casual',
          });
          data.scene.reference = 'look/approved.png';
          return data;
        } catch (e) {
          if (i) throw Error('Automatic script checks failed twice. ' + messageOf(e));
          progress('Correcting the script automatically…');
          repair =
            '\nCorrect the following previous JSON, keeping the story. Return a complete replacement. Check failed: ' +
            messageOf(e) +
            '\n' +
            raw;
        }
      }
      throw Error('Script generation did not finish.');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  return { account, login, generate };
}
