// A v1 portrait, sheet and per-slot overrides share this store. Do not change its name or key format.
const database = new Promise<IDBDatabase | null>((resolve) => {
  const request = indexedDB.open('hanashi', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('portraits');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => resolve(null);
}).catch(() => null);

async function transaction<T>(key: string, value?: T) {
  const db = await database;
  if (!db) throw Error('Cannot open portrait storage.');
  const tx = db.transaction('portraits', value === undefined ? 'readonly' : 'readwrite');
  const store = tx.objectStore('portraits');
  return new Promise<T | undefined>((resolve, reject) => {
    const request = value === undefined ? store.get(key) : store.put(value, key);
    tx.oncomplete = () => resolve(value === undefined ? request.result : value);
    tx.onabort = () => reject(Error('Could not save the portrait. Check available browser storage.'));
  });
}
export const getStored = <T>(key: string) => transaction<T>(key);
export const putStored = <T>(key: string, value: T) => transaction<T>(key, value);

export async function listStored<T>(prefix: string) {
  const db = await database;
  if (!db) throw Error('Cannot open preset storage.');
  const tx = db.transaction('portraits', 'readonly');
  const items = tx.objectStore('portraits').getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'));
  return new Promise<T[]>((resolve, reject) => {
    tx.oncomplete = () => resolve(items.result);
    tx.onabort = () => reject(Error('Could not load presets.'));
  });
}

export async function removeStored(key: string) {
  const db = await database;
  if (!db) throw Error('Cannot open preset storage.');
  const tx = db.transaction('portraits', 'readwrite');
  tx.objectStore('portraits').delete(key);
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(Error('Could not remove preset.'));
  });
}
