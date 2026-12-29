import { test } from 'vitest';
import assert from 'node:assert/strict';
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCodex } from '@hanashi/providers/codex';
import { options, episode, tempDir } from './helpers.ts';

test('an absent CLI reports missing and does not start inference', async (t) => {
  const writer = createCodex({ binary: join(await tempDir(t), 'no-cli') });
  assert.equal(await writer.account(), 'missing');
  await assert.rejects(
    writer.generate({
      options,
      id: 'test',
      image: Buffer.alloc(0),
      signal: new AbortController().signal,
      progress: () => {},
    }),
    /Connect Codex/
  );
});
test(
  'CLI retries once with the identical image, an isolated session and the correct output schema',
  { skip: process.platform === 'win32' },
  async (t) => {
    const dir = await tempDir(t);
    const binary = join(dir, 'mock-cli');
    const log = join(dir, 'requests.jsonl');
    await writeFile(
      binary,
      `#!/usr/bin/env node
const fs=require('node:fs');
const args=process.argv.slice(2);
if(args[0]==='login'){console.log('Logged in using ChatGPT');process.exit(0);}
const value=flag=>args[args.indexOf(flag)+1];
const input=fs.readFileSync(0,'utf8');
const entry={
  args,image:fs.readFileSync(value('--image'),'utf8'), cwd:process.cwd(),
  schema:JSON.parse(fs.readFileSync(value('--output-schema'),'utf8')).type,
  leaked:['OPENAI_API_KEY','CODEX_API_KEY','OPENAI_BASE_URL'].some(key=>key in process.env)
};
fs.appendFileSync(process.env.REQUEST_LOG, JSON.stringify(entry)+'\\n');
fs.writeFileSync(value('--output-last-message'),input.includes('Check failed:')?JSON.stringify(${JSON.stringify(
        episode
      )}):'{}');
`,
      { mode: 0o700 }
    );
    const writer = createCodex({
      binary,
      env: {
        PATH: process.env.PATH,
        REQUEST_LOG: log,
        OPENAI_API_KEY: 'dummy',
        CODEX_API_KEY: 'dummy',
        OPENAI_BASE_URL: 'dummy',
      },
    });
    const statuses: string[] = [];
    const result = await writer.generate({
      options,
      id: 'ep-test',
      image: Buffer.from('image'),
      signal: new AbortController().signal,
      progress: (message) => statuses.push(message),
    });
    assert.equal(result.episode_id, 'ep-test');
    assert.equal(result.lines.length, 4);
    assert(statuses.some((s) => s.includes('Correcting')));
    const runs = (await readFile(log, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(runs.length, 2);
    for (const run of runs) {
      assert.equal(run.image, 'image');
      assert.equal(run.schema, 'object');
      assert.equal(run.leaked, false);
      assert.notEqual(run.cwd, process.cwd());
      for (const flag of ['--ephemeral', 'read-only', '--no-subagents', 'shell_tool', 'plugins', 'apps'])
        assert(run.args.includes(flag));
      await assert.rejects(readFile(join(run.cwd, 'reference.png')), { code: 'ENOENT' });
    }
  }
);
