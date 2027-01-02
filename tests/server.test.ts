import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readdir, readFile, mkdir, truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RenderInput } from '@hanashi/providers';
import { openDatabase } from '@hanashi/database';
import { createKanjiReport } from '../examples/addons/kanji-report.ts';
import { readConfig } from '../apps/api/src/config.ts';
import { createEpisodeStore } from '../apps/api/src/storage/episodes.ts';
import { episode, options, tempDir } from './helpers.ts';
import { start, input, png } from './studio.ts';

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

test('invalid add-ons and collisions with built-in actions fail at startup', async (t) => {
  for (const name of ['script', 'edit', 'constructor', '__proto__', 'references']) {
    await assert.rejects(
      start(t, { extraActions: (store) => ({ [name]: createKanjiReport(store) }) }),
      /Reserved action name/
    );
  }
  await assert.rejects(
    start(t, { extraActions: () => ({ invalid: {} as never }) }),
    /message, prepare and run/
  );
});

test('local server exposes browser assets and preserves the old sample URL', async (t) => {
  const { get } = await start(t);
  assert.match(await (await get('/')).text(), /Hanashi/);
  assert.match(String((await get('/app.js')).headers.get('content-type')), /javascript/);
  assert.match(String((await get('/yui.png')).headers.get('content-type')), /image\/png/);
  assert.equal((await get('/server/index.js')).status, 404);
  assert.equal((await get('/workflows/h3-studio-api.json')).status, 404);
  assert.deepEqual(await (await get('/api/status')).json(), { account: 'connected' });
  assert.deepEqual(await (await get('/api/renderer?guide=1')).json(), { state: 'missing' });
  assert.deepEqual(await (await get('/api/renderer')).json(), { state: 'ready' });
});
test('only Studio can request the optional library portrait and it is independent of Yui', async (t) => {
  const home = await tempDir(t);
  const { get, send } = await start(t, { home });
  const path = '/api/default-portrait';
  const request = () => send(path, null, 'GET');
  assert.equal((await request()).status, 204);
  const file = join(home, 'data', 'default-portrait.png');
  await writeFile(file, 'invalid');
  assert.equal((await request()).status, 400);
  const photo = await readFile('apps/web/public/assets/yui-master.png');
  const tooWide = Buffer.from(photo);
  tooWide.writeUInt32BE(4097, 16);
  await writeFile(file, tooWide);
  assert.equal((await request()).status, 400);
  await writeFile(file, photo);
  await truncate(file, 20 * 1024 * 1024 + 1);
  assert.equal((await request()).status, 400);
  await writeFile(file, photo);
  assert.equal((await get(path)).status, 403);
  assert.equal((await get('/data/default-portrait.png')).status, 404);
  const response = await request();
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), photo);
  assert.deepEqual(
    Buffer.from(await (await get('/yui.png')).arrayBuffer()),
    Buffer.from(png.split(',')[1], 'base64')
  );
});

test('a new checkout lists an empty library and saves exactly the applied preview on the first script', async (t) => {
  const { directory, get, send, finish } = await start(t, {
    writer: {
      generate: async (request) => {
        const { id, options: sent } = request;
        assert(!('guide' in request));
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
  let call: RenderInput | undefined;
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
  assert(call && call.vary);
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
    assert.equal(
      (await fetch(origin + '/api/jobs', { method: 'POST', headers: headers as HeadersInit })).status,
      403
    );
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
  let finishProvider!: () => void;
  const waiting = new Promise<void>((resolve) => {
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
  const db = await openDatabase(await tempDir(t));
  t.onTestFinished(() => db.close());
  const store = createEpisodeStore(directory, db);
  const id = 'ep-1234567890123-aaaaaaaa';
  await assert.rejects(store.save(id, Buffer.from('image'), { ...episode, lines: [] }, options));
  assert.deepEqual(await readdir(directory), []);
  await mkdir(join(directory, id));
  await writeFile(join(directory, id, 'studio.json'), '{');
  await store.reindex();
  assert.deepEqual(await store.list(), []);
});
test('configuration resolves fixed paths and rejects unusable ports', () => {
  assert.equal(readConfig({}).port, 8765);
  assert.equal(readConfig({ PORT: '8877' }).port, 8877);
  assert.throws(() => readConfig({ PORT: 'hello' }), /PORT/);
  assert.throws(() => readConfig({ PORT: '65536' }), /PORT/);
});
test('a library cannot be recovered by a second studio until its owner closes', async (t) => {
  const home = await tempDir(t);
  const first = await start(t, { home });
  await assert.rejects(start(t, { home }), /already open/);
  await first.close();
  const second = await start(t, { home });
  assert.equal((await second.get('/api/scripts')).status, 200);
});

test('v1 folders are indexed on startup without rewriting scripts, portraits or summaries', async (t) => {
  const home = join(await tempDir(t), 'my library');
  const id = 'ep-1737445567123-abcd1234';
  const directory = join(home, 'episodes', id);
  const summary = {
    id,
    name: 'Yui',
    mode: 'brief',
    story: 'ขนมปัง',
    seconds: 60,
    level: 'N5',
    created: 1737445567123,
    title: episode.lines[0].display,
  };
  const script = { ...episode, episode_id: id, relationship: 'legacy' };
  const files = [
    ['studio.json', Buffer.from(JSON.stringify(summary, null, 4))],
    ['episode.json', Buffer.from(JSON.stringify(script))],
    ['look/approved.png', Buffer.from(png.split(',')[1], 'base64')],
  ] as const;
  await mkdir(join(directory, 'look'), { recursive: true });
  for (const [name, bytes] of files) await writeFile(join(directory, name), bytes);
  const broken = join(home, 'episodes', 'ep-1737445567124-ffffffff');
  await mkdir(broken);
  await writeFile(join(broken, 'studio.json'), '{');
  for (let i = 0; i < 2; i++) {
    const studio = await start(t, { home });
    assert.deepEqual(await (await studio.get('/api/scripts')).json(), [summary]);
    assert.deepEqual(await (await studio.get('/api/scripts/' + id)).json(), script);
    assert.deepEqual(
      Buffer.from(await (await studio.get('/api/scripts/' + id + '/image')).arrayBuffer()),
      files[2][1]
    );
    await studio.close();
    for (const [name, bytes] of files) assert.deepEqual(await readFile(join(directory, name)), bytes);
  }
});
