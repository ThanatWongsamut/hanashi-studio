import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createKanjiReport } from '../examples/addons/kanji-report.js';
import { createStudio } from '../src/server/app.js';
import { checkNodeVersion, readConfig } from '../src/server/config.js';
import { createEpisodeStore } from '../src/server/episode-store.js';
import { episode, options, tempDir } from './helpers.js';

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const input = { ...options, action: 'script', image: png };

async function start(t, overrides = {}) {
  const directory = join(await tempDir(t), 'episodes');
  const episodes = createEpisodeStore(directory);
  const writer = {
    account: async () => 'connected',
    generate: async ({ id }) => ({ ...episode, episode_id: id }),
    ...overrides.writer,
  };
  const renderer = {
    rendererState: async (pair) => (pair ? 'missing' : 'ready'),
    edit: async () => png,
    ...overrides.renderer,
  };
  const server = createStudio({
    writer,
    renderer,
    episodes,
    extraActions: overrides.extraActions?.(episodes),
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const get = (path) => fetch(origin + path);
  const send = (path, body, method = 'POST') =>
    fetch(origin + path, {
      method,
      headers: { Origin: origin, 'X-Studio': 'hanashi', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  async function finish(id) {
    for (let i = 0; i < 100; i++) {
      const job = await (await get('/api/jobs/' + id)).json();
      if (job.state !== 'working') return job;
      await delay(10);
    }
    assert.fail('Local test job did not settle');
  }
  return { origin, get, send, directory, finish };
}

test('an optional add-on counts kanji through the same job API as the built-in script action', async (t) => {
  const { send, finish } = await start(t, {
    extraActions: (episodes) => ({ kanjiReport: createKanjiReport(episodes) }),
  });
  const invalid = await send('/api/jobs', { action: 'kanjiReport', episodeId: '../unsafe' });
  assert.equal(invalid.status, 400);
  const { id: episodeId } = await (await send('/api/jobs', input)).json();
  assert.equal((await finish(episodeId)).state, 'done');
  const response = await send('/api/jobs', { action: 'kanjiReport', episodeId });
  assert.equal(response.status, 202);
  const { id } = await response.json();
  const result = await finish(id);
  assert.equal(result.state, 'done');
  assert.equal(result.message, 'Counting target kanji…');
  assert.deepEqual(result.counts, { 一: 1, 二: 2, 食: 1 });
});

test('invalid add-ons and collisions with built-in actions fail at startup', () => {
  for (const name of ['script', 'edit', 'constructor', '__proto__']) {
    assert.throws(() => createStudio({ extraActions: { [name]: {} } }), /Reserved action name/);
  }
  assert.throws(() => createStudio({ extraActions: { example: {} } }), /message, prepare and run/);
});

test('local server exposes browser assets and preserves the old sample URL', async (t) => {
  const { get } = await start(t);
  assert.match(await (await get('/')).text(), /Hanashi/);
  assert.match((await get('/app.js')).headers.get('content-type'), /javascript/);
  assert.match((await get('/yui.png')).headers.get('content-type'), /image\/png/);
  assert.equal((await get('/server/index.js')).status, 404);
  assert.equal((await get('/workflows/h3-studio-api.json')).status, 404);
  assert.deepEqual(await (await get('/api/status')).json(), { account: 'connected' });
  assert.deepEqual(await (await get('/api/renderer?guide=1')).json(), { state: 'missing' });
  assert.deepEqual(await (await get('/api/renderer')).json(), { state: 'ready' });
});
test('a new checkout lists an empty library and saves exactly the applied preview on the first script', async (t) => {
  const { directory, get, send, finish } = await start(t, {
    writer: {
      generate: async ({ id, options: sent, guide }) => {
        assert.equal(guide, undefined);
        assert.deepEqual(sent, options);
        return { ...episode, episode_id: id };
      },
    },
  });
  assert.deepEqual(await (await get('/api/scripts')).json(), []);
  const res = await send('/api/jobs', { ...input, guide: 'unused', extraField: 'never store' });
  assert.equal(res.status, 202);
  const { id } = await res.json();
  assert.equal((await finish(id)).state, 'done');
  assert.deepEqual(await readdir(directory), [id]);
  const files = await readdir(join(directory, id));
  assert.deepEqual(files.sort(), ['episode.json', 'look', 'studio.json']);
  const [summary] = await (await get('/api/scripts')).json();
  assert.equal(summary.id, id);
  assert.equal(summary.title, episode.lines[0].display);
  assert.equal(summary.extraField, undefined);
  const scriptPath = '/api/scripts/' + id;
  const script = await (await get(scriptPath)).json();
  assert.deepEqual(script, { ...episode, episode_id: id });
  const expected = Buffer.from(png.split(',')[1], 'base64');
  assert.deepEqual(Buffer.from(await (await get(scriptPath + '/image')).arrayBuffer()), expected);
  assert.deepEqual(await readFile(join(directory, id, script.scene.reference)), expected);
  assert.equal((await get(scriptPath + '/other')).status, 404);
});
test('edits forward the guide and variation request, without creating an episode', async (t) => {
  let call;
  const { get, send, finish } = await start(t, {
    renderer: {
      edit: async (input) => {
        call = input;
        return png;
      },
    },
  });
  const { id } = await (
    await send('/api/jobs', { action: 'edit', image: png, guide: png, change: 'scarf', vary: true })
  ).json();
  assert.equal((await finish(id)).preview, png);
  assert(call.vary);
  assert.equal(call.change, 'scarf');
  assert.deepEqual(call.guide, call.image);
  assert.deepEqual(await (await get('/api/scripts')).json(), []);
});
test('mutation requests require the local origin and studio header', async (t) => {
  const { origin } = await start(t);
  for (const headers of [
    { Origin: origin },
    { 'X-Studio': 'hanashi' },
    { Origin: 'https://example.org', 'X-Studio': 'hanashi' },
  ]) {
    assert.equal((await fetch(origin + '/api/jobs', { method: 'POST', headers })).status, 403);
  }
});
test('invalid jobs fail before provider calls', async (t) => {
  const { send } = await start(t);
  for (const data of [
    { ...input, action: 'unknown' },
    { ...input, action: 'constructor' },
    { ...input, level: 'N1' },
    { ...input, image: 'data:image/png;base64,QQ==' },
    { action: 'edit', image: png, change: ' ' },
    { action: 'edit', image: png, guide: 'invalid', change: 'test' },
  ]) {
    assert.equal((await send('/api/jobs', data)).status, 400);
  }
});
test('one worker processes requests, and cancelled scripts never reach the library', async (t) => {
  let finishProvider;
  const waiting = new Promise((resolve) => {
    finishProvider = resolve;
  });
  const { get, send, finish } = await start(t, {
    writer: {
      generate: async ({ progress }) => {
        progress('Test progress');
        await waiting;
        return episode;
      },
    },
  });
  const { id } = await (await send('/api/jobs', input)).json();
  assert.equal((await (await get('/api/jobs/' + id)).json()).message, 'Test progress');
  const overlap = await send('/api/jobs', input);
  assert.match((await overlap.json()).error, /running/);
  await send('/api/jobs/' + id, null, 'DELETE');
  finishProvider();
  assert.deepEqual(await finish(id), { state: 'error', message: 'Cancelled.' });
  assert.deepEqual(await (await get('/api/scripts')).json(), []);
});
test('an incomplete write leaves no temporary folder and broken summaries are skipped', async (t) => {
  const directory = await tempDir(t);
  const store = createEpisodeStore(directory);
  const id = 'ep-1234567890123-aaaaaaaa';
  await assert.rejects(store.save(id, Buffer.from('image'), { lines: [] }, options));
  assert.deepEqual(await readdir(directory), []);
  await mkdir(join(directory, id));
  await writeFile(join(directory, id, 'studio.json'), '{');
  assert.deepEqual(await store.list(), []);
});
test('unsupported Node versions explain how to select the project runtime', () => {
  assert.throws(() => checkNodeVersion('16.16.0'), /Node.js 20.12 or newer/);
  assert.throws(() => checkNodeVersion('20.11.1'), /nvm install/);
  checkNodeVersion('20.12.0');
  checkNodeVersion('22.9.0');
});

test('configuration resolves fixed paths and rejects unusable ports', () => {
  assert.equal(readConfig({}).port, 8765);
  assert.equal(readConfig({ PORT: '8877' }).port, 8877);
  assert.throws(() => readConfig({ PORT: 'hello' }), /PORT/);
  assert.throws(() => readConfig({ PORT: '65536' }), /PORT/);
});
