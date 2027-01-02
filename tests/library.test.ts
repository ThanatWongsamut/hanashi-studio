import { test, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  adapterKinds,
  maxGuides,
  libraryEntry,
  libraryList,
  librarySummary,
  type LookAdapter,
  type SavedLook,
} from '@hanashi/contracts';
import { activeLook, guideFor, planLook } from '@hanashi/domain';
import { openDatabase } from '@hanashi/database';
import { tempDir } from './helpers.ts';
import { png, start } from './studio.ts';

const path = '/api/library';
const shirt: LookAdapter = {
  kind: 'clothing',
  enabled: true,
  mode: 'both',
  text: 'White cuffs',
  image: png,
};
const asset = { name: 'Shirt', thumbnail: null, content: { type: 'asset', adapter: shirt } };
const look: SavedLook = {
  type: 'look',
  character: 'Yui',
  original: png,
  brightness: 100,
  warmth: 0,
  fields: { framing: 'waist', pose: '37', lighting: 'Soft daylight' },
  adapters: [
    { ...shirt, kind: 'hairstyle', text: 'Soft layers' },
    shirt,
    { kind: 'background', enabled: true, mode: 'text', text: 'A white café' },
  ],
};
const recipe = { name: 'Café', thumbnail: png, content: look };
const version = ({ id, updated }: { id: string; updated: number }) => ({ id, updated });

test('saving a look keeps active controls, the connected guide and the render order only', () => {
  const nodes: LookAdapter[] = [
    shirt,
    { ...shirt, kind: 'background', mode: 'text', text: '  White café ' },
    { ...shirt, kind: 'lighting', enabled: false },
    { ...shirt, kind: 'hairstyle', mode: 'image', text: 'hidden' },
  ];
  const values = { pose: '34', expression: '23', clothing: 'old', lighting: 'hidden', details: '  ' };
  const guide = guideFor(32, png);
  const saved = activeLook(values, nodes, guide);
  expect(saved.fields).toEqual({ expression: '23' });
  expect(saved.guide).toEqual({ index: 32, src: png });
  expect(saved.adapters.map((node) => node.kind)).toEqual(['clothing', 'background', 'hairstyle']);
  expect(saved.adapters[1].image).toBeUndefined();
  expect(saved.adapters[2].text).toBe('');
  expect(activeLook(values, nodes, guideFor(41, png)).guide).toBeUndefined();
  expect(planLook(saved.fields, guide, saved.adapters)).toEqual(
    planLook({ ...values, details: '' }, guide, nodes)
  );
});

test('the library migration keeps pre-existing script and job records intact', async (t) => {
  const root = join(await tempDir(t), 'data');
  await mkdir(root);
  const db = new DatabaseSync(join(root, 'studio.sqlite'));
  db.exec(await readFile('packages/database/migrations/0000_initial.sql', 'utf8'));
  db.exec(`
    CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric);
    INSERT INTO __drizzle_migrations(hash, created_at) VALUES ('initial', 1798531334731);
    INSERT INTO episodes VALUES ('one', 12, '{"id":"one"}');
    INSERT INTO jobs VALUES ('two', 'edit', NULL, 10, 10, 'done', '{}', '{}');
  `);
  db.close();
  const migrated = await openDatabase(root);
  try {
    expect(await migrated.summaries()).toEqual([{ id: 'one' }]);
    expect(await migrated.getJob('two')).toMatchObject({ state: 'done' });
    expect(await migrated.library.list()).toEqual([]);
  } finally {
    migrated.close();
  }
});

test('a local look keeps exact pictures across server restarts, asset replacement and deletion', async (t) => {
  const home = await tempDir(t);
  const first = await start(t, { home });
  const alternate =
    'data:image/png;base64,' +
    (await readFile('apps/web/public/assets/yui-master.png')).toString('base64');
  const original = { ...look, master: alternate, guide: { index: 23, src: png } };
  const source = librarySummary.parse(await (await first.send(path, asset)).json());
  const saved = librarySummary.parse(
    await (await first.send(path, { ...recipe, content: original })).json()
  );
  expect(saved.detail).toContain('Hands on table');
  expect(saved.detail).toContain('Lighting');
  const counts = () => {
    const db = new DatabaseSync(join(home, 'data', 'studio.sqlite'), { readOnly: true });
    try {
      return db
        .prepare(
          'SELECT (SELECT count(*) FROM library_images) AS photos, (SELECT count(*) FROM library_links) AS links'
        )
        .get();
    } finally {
      db.close();
    }
  };
  expect(counts()).toEqual({ photos: 2, links: 3 });
  const replacement = await first.send(path, {
    ...asset,
    replace: version(source),
    content: { type: 'asset', adapter: { ...shirt, image: alternate } },
  });
  expect(replacement.status).toBe(200);
  const updated = librarySummary.parse(await replacement.json());
  expect(updated.id).toBe(source.id);
  expect((await first.send(path + '/' + source.id, { updated: updated.updated }, 'DELETE')).status).toBe(
    200
  );
  expect(counts()).toEqual({ photos: 2, links: 2 });
  await first.close();
  const next = await start(t, { home });
  const list = libraryList.parse(await (await next.send(path, null, 'GET')).json());
  expect(list).toEqual([saved]);
  expect(list[0]).not.toHaveProperty('content');
  const restored = libraryEntry.parse(
    await (await next.send(path + '/' + saved.id, null, 'GET')).json()
  );
  expect(restored.content).toEqual(original);
  const other = await start(t);
  expect(await (await other.send(path, null, 'GET')).json()).toEqual([]);
  expect((await next.send(path + '/' + saved.id, { updated: saved.updated }, 'DELETE')).status).toBe(
    200
  );
  expect(counts()).toEqual({ photos: 0, links: 0 });
  expect((await next.send(path + '/' + saved.id, null, 'GET')).status).toBe(404);
});

test('names are unique per category and stale updates, renames and deletes cannot clobber a save', async (t) => {
  const { send } = await start(t);
  const created = await send(path, recipe);
  expect(created.status).toBe(201);
  const old = librarySummary.parse(await created.json());
  const url = path + '/' + old.id;
  expect((await send(path, { ...recipe, name: '  CAFE\u0301 ' })).status).toBe(409);
  expect((await send(path, { ...asset, name: recipe.name })).status).toBe(201);
  expect((await send(path, { ...asset, name: recipe.name, replace: version(old) })).status).toBe(409);
  const fresh = librarySummary.parse(
    await (await send(url, { updated: old.updated, name: 'Window seat' }, 'PATCH')).json()
  );
  expect(fresh.updated).toBeGreaterThan(old.updated);
  expect((await send(url, { updated: old.updated, name: 'Old' }, 'PATCH')).status).toBe(409);
  expect((await send(url, { updated: old.updated }, 'DELETE')).status).toBe(409);
  expect((await send(path, { ...recipe, name: fresh.name, replace: version(old) })).status).toBe(409);
  expect(
    (
      await send(path, {
        ...recipe,
        name: fresh.name,
        replace: version(fresh),
        content: { ...look, original: 'data:image/png;base64,bad' },
      })
    ).status
  ).toBe(400);
  expect(await (await send(url, null, 'GET')).json()).toEqual({ ...fresh, content: look });
});

test('private library reads and changes are protected and malformed or hidden inputs never reach disk', async (t) => {
  const { send, get, origin } = await start(t);
  expect((await get(path)).status).toBe(403);
  expect((await get(path + '/no')).status).toBe(403);
  expect((await get('/data/studio.sqlite')).status).toBe(404);
  expect(
    (
      await fetch(origin + path, {
        method: 'POST',
        headers: { 'X-Studio': 'hanashi', Origin: 'https://example.com' },
      })
    ).status
  ).toBe(403);
  expect((await send(path + '/bad', null, 'GET')).status).toBe(400);
  const damaged = Buffer.from(png.split(',')[1], 'base64');
  damaged[42] ^= 1;
  for (const content of [
    { ...look, original: 'data:image/png;base64,' + damaged.toString('base64') },
    { ...look, adapters: [shirt, shirt] },
    { ...look, original: 'file:///x' },
    { ...look, fields: { pose: '3' } },
    { ...look, fields: { expression: '999' } },
    { ...look, fields: { framing: 'invisible' } },
    { ...look, fields: { clothing: 'old' } },
    { ...look, guide: { index: 15, src: png } },
    { ...look, guide: { index: 92, src: png } },
    { ...look, guide: { index: 37, src: png } },
    { ...look, guide: { index: 9, src: png } },
    { ...look, master: png.slice(0, -12) },
    { ...look, adapters: [], fields: {} },
    { ...look, adapters: [{ ...shirt, enabled: false }] },
    { ...asset.content, adapter: { ...shirt, mode: 'text' } },
    { ...asset.content, adapter: { ...shirt, mode: 'image' } },
    { ...asset.content, adapter: { ...shirt, image: undefined } },
  ])
    expect((await send(path, { ...recipe, content })).status).toBe(400);
  expect(await (await send(path, null, 'GET')).json()).toEqual([]);
});

test('concurrent writers cannot both replace the same revision', async (t) => {
  const { send } = await start(t);
  const saved = librarySummary.parse(await (await send(path, asset)).json());
  const changes = ['Green', 'Indigo'].map((text) => ({
    ...asset,
    replace: version(saved),
    content: { type: 'asset', adapter: { ...shirt, text } },
  }));
  const results = await Promise.all(changes.map((value) => send(path, value)));
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const winner = changes[results.findIndex((r) => r.ok)];
  const item = libraryEntry.parse(await (await send(path + '/' + saved.id, null, 'GET')).json());
  expect(item.content).toEqual(winner.content);
});

test('all seven categories can share a name and keep the full native and paired plans offline', async (t) => {
  const { send } = await start(t, { renderer: { rendererState: async () => 'offline' } });
  const adapters = adapterKinds
    .toReversed()
    .map((kind) => ({ ...shirt, kind, text: 'Reference for ' + kind }));
  for (const adapter of adapters) {
    const item = await send(path, { ...asset, name: 'Morning', content: { type: 'asset', adapter } });
    expect(item.status).toBe(201);
    expect(librarySummary.parse(await item.json()).kind).toBe(adapter.kind);
  }
  const guide = guideFor(37, png);
  const fields = { framing: 'waist', angle: '0', expression: '23' };
  const content = { ...look, ...activeLook(fields, adapters, guide), master: png };
  const saved = librarySummary.parse(
    await (await send(path, { ...recipe, name: 'Morning', content })).json()
  );
  const restored = libraryEntry.parse(
    await (await send(path + '/' + saved.id, null, 'GET')).json()
  ).content;
  if (restored.type !== 'look' || !restored.guide) throw Error('Missing saved look or guide.');
  const plan = planLook(
    restored.fields,
    guideFor(restored.guide.index, restored.guide.src),
    restored.adapters
  );
  expect(plan.native?.guides).toHaveLength(maxGuides);
  expect(plan.passes).toHaveLength(maxGuides);
  expect(plan).toEqual(planLook(fields, guide, adapters));
});
