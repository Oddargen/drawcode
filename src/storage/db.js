/* IndexedDB access layer. */
const DB_NAME = 'drawcode';
const DB_VERSION = 1;

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        const store = db.createObjectStore('projects', { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains('assets')) {
        db.createObjectStore('assets', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open project database.'));
    req.onblocked = () => reject(new Error('Close other DrawCode tabs and try again.'));
  });
  return dbPromise;
}

function tx(storeNames, mode = 'readonly') {
  return openDB().then((db) => db.transaction(storeNames, mode));
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));
  });
}

export async function dbGet(store, key) {
  const t = await tx(store);
  return requestToPromise(t.objectStore(store).get(key));
}

export async function dbGetAll(store) {
  const t = await tx(store);
  return requestToPromise(t.objectStore(store).getAll());
}

export async function dbPut(store, value) {
  const t = await tx(store, 'readwrite');
  t.objectStore(store).put(value);
  return txDone(t);
}

export async function dbDelete(store, key) {
  const t = await tx(store, 'readwrite');
  t.objectStore(store).delete(key);
  return txDone(t);
}

export async function dbClear(store) {
  const t = await tx(store, 'readwrite');
  t.objectStore(store).clear();
  return txDone(t);
}

export async function dbGetMany(store, keys) {
  if (!keys.length) return [];
  const t = await tx(store);
  const objectStore = t.objectStore(store);
  const results = await Promise.all(keys.map((key) => requestToPromise(objectStore.get(key))));
  return results.filter(Boolean);
}
