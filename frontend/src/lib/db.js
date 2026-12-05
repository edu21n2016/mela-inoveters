// Tiny IndexedDB wrapper (no library). Three stores:
//   meta    – settings and the encrypted PIN checks (key → value)
//   items   – encrypted evidence (id → { meta box, blob box })
//   outbox  – messages waiting for internet (auto id → payload)

const DB_NAME = 'calc-store'; // neutral name: visible in browser dev tools
const VERSION = 1;
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('meta');
        db.createObjectStore('items', { keyPath: 'id' });
        db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const getMeta = (k) => run('meta', 'readonly', (s) => s.get(k));
export const setMeta = (k, v) => run('meta', 'readwrite', (s) => s.put(v, k));

export const putItem = (rec) => run('items', 'readwrite', (s) => s.put(rec));
export const getAllItems = () => run('items', 'readonly', (s) => s.getAll());
export const deleteItem = (id) => run('items', 'readwrite', (s) => s.delete(id));
export const clearItems = () => run('items', 'readwrite', (s) => s.clear());

export const addOutbox = (msg) => run('outbox', 'readwrite', (s) => s.add(msg));
export const getOutbox = () => run('outbox', 'readonly', (s) => s.getAll());
export const deleteOutbox = (id) => run('outbox', 'readwrite', (s) => s.delete(id));

// Full reset, used by "forgot PIN": wipes everything, there is no back door.
export async function wipeAll() {
  await run('items', 'readwrite', (s) => s.clear());
  await run('meta', 'readwrite', (s) => s.clear());
  await run('outbox', 'readwrite', (s) => s.clear());
}
