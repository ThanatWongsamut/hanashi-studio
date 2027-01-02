import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, notExists } from 'drizzle-orm';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import { libraryKey, type LibrarySummary, type SaveLibraryEntry } from '@hanashi/contracts';
import { libraryImages as images, libraryItems as items, libraryLinks as links } from './schema.ts';

export class LibraryConflict extends Error {}
const changed = () => new LibraryConflict('This item changed in another window. Reopen the library.');
const duplicate = () => new LibraryConflict('That name is already in use in this category.');
const { id, kind, name, updated, detail, thumbnail } = items;
const summary = { id, kind, name, updated, detail, thumbnail };

export function libraryStore(db: LibSQLDatabase) {
  type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

  async function checkVersion(tx: Transaction, itemId: string, version: number) {
    const current = await tx.select(summary).from(items).where(eq(id, itemId)).get();
    if (!current || version !== current.updated) throw changed();
    return current;
  }

  // Drop only this item's old links. Shared originals and photos survive unrelated edits.
  async function unlink(tx: Transaction, itemId: string) {
    const old = await tx.delete(links).where(eq(links.item, itemId)).returning({ hash: links.image });
    if (old.length)
      await tx.delete(images).where(
        and(
          inArray(
            images.hash,
            old.map((row) => row.hash)
          ),
          notExists(tx.select({ item: links.item }).from(links).where(eq(links.image, images.hash)))
        )
      );
  }

  return {
    list: () => db.select(summary).from(items).orderBy(desc(updated), name).all(),
    read: (itemId: string) =>
      db.transaction(async (tx) => {
        const row = await tx
          .select({ ...summary, content: items.content })
          .from(items)
          .where(eq(id, itemId))
          .get();
        if (!row) return;
        const photos = await tx
          .select({ hash: images.hash, png: images.png })
          .from(links)
          .innerJoin(images, eq(links.image, images.hash))
          .where(eq(links.item, itemId));
        return { row, photos: new Map(photos.map(({ hash, png }) => [hash, png])) };
      }),
    save: (input: SaveLibraryEntry, detail: string, photos: Map<string, Buffer>) =>
      db.transaction(async (tx) => {
        const { replace, name, thumbnail, content } = input;
        const kind = content.type === 'look' ? 'look' : content.adapter.kind;
        const entry: LibrarySummary = {
          id: replace?.id ?? randomUUID(),
          name,
          kind,
          detail,
          thumbnail,
          updated: Math.max(Date.now(), (replace?.updated ?? 0) + 1),
        };
        const key = libraryKey(kind, name);
        const row = { ...entry, content, key };
        if (replace) {
          const previous = await checkVersion(tx, replace.id, replace.updated);
          if (libraryKey(previous.kind, previous.name) !== key) throw changed();
          await tx.update(items).set(row).where(eq(id, replace.id));
          await unlink(tx, replace.id);
        } else {
          const created = await tx.insert(items).values(row).onConflictDoNothing().returning({ id });
          if (!created.length) throw duplicate();
        }
        for (const [hash, png] of photos) {
          await tx.insert(images).values({ hash, png }).onConflictDoNothing();
          await tx.insert(links).values({ item: entry.id, image: hash });
        }
        return entry;
      }),
    rename: (itemId: string, version: number, name: string) =>
      db.transaction(async (tx) => {
        const current = await checkVersion(tx, itemId, version);
        const key = libraryKey(current.kind, name);
        const existing = await tx.select({ id }).from(items).where(eq(items.key, key)).get();
        if (existing && existing.id !== itemId) throw duplicate();
        const updated = Math.max(Date.now(), version + 1);
        await tx.update(items).set({ key, name, updated }).where(eq(id, itemId));
        return { ...current, name, updated };
      }),
    remove: (itemId: string, version: number) =>
      db.transaction(async (tx) => {
        await checkVersion(tx, itemId, version);
        await unlink(tx, itemId);
        await tx.delete(items).where(eq(id, itemId));
        return { id: itemId };
      }),
  };
}
