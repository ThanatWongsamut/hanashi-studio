// Persist the original and the editable version on this browser only.
const db = new Promise((resolve) => {
  const request = indexedDB.open('hanashi', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('portraits');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => resolve(null);
});
export async function portraitStore(value, key = 'current') {
  const conn = await db;
  if (!conn) throw Error('Cannot open portrait storage.');
  const store = conn.transaction('portraits', value ? 'readwrite' : 'readonly').objectStore('portraits');
  return new Promise((resolve, reject) => {
    const op = value ? store.put(value, key) : store.get(key);
    store.transaction.oncomplete = () => resolve(op.result);
    store.transaction.onabort = () => reject(Error('Could not save the portrait.'));
  });
}
