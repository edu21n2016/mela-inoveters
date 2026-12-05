// A small IndexedDB wrapper (no library). The database has a neutral name because anyone
// can see it in the browser's developer tools.
//   meta   – settings and the locked vault key (key → value)
//   items  – encrypted evidence (later steps)
//   outbox – messages waiting for internet (later steps)

const DB_NAME = 'calc-store';
let dbPromise;

function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('meta');
      db.createObjectStore('items', { keyPath: 'id' });
      db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const getMeta = (key) => run('meta', 'readonly', (s) => s.get(key));
export const setMeta = (key, value) => run('meta', 'readwrite', (s) => s.put(value, key));

// Development helper: start fresh.
export async function wipeAll() {
  for (const store of ['meta', 'items', 'outbox']) await run(store, 'readwrite', (s) => s.clear());
}

// Evidence: each record is { id, meta: box, blob?: box } (both encrypted with the vault key).
export const putItem = (record) => run('items', 'readwrite', (s) => s.put(record));
export const getAllItems = () => run('items', 'readonly', (s) => s.getAll());
export const deleteItem = (id) => run('items', 'readwrite', (s) => s.delete(id));
