// Minimaler Promise-Wrapper um IndexedDB.
const DB_NAME = 'schach-trainer';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' }).createIndex('endTime', 'endTime');
      if (!db.objectStoreNames.contains('analyses')) db.createObjectStore('analyses', { keyPath: 'gameId' });
      if (!db.objectStoreNames.contains('puzzles')) db.createObjectStore('puzzles', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrap(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name, mode = 'readonly') {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export const db = {
  async get(name, key) { return wrap((await store(name)).get(key)); },
  async getAll(name) { return wrap((await store(name)).getAll()); },
  async getAllKeys(name) { return wrap((await store(name)).getAllKeys()); },
  async put(name, value) { return wrap((await store(name, 'readwrite')).put(value)); },
  async delete(name, key) { return wrap((await store(name, 'readwrite')).delete(key)); },
  async clear(name) { return wrap((await store(name, 'readwrite')).clear()); },
  async putMany(name, values) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(name, 'readwrite');
      const st = tx.objectStore(name);
      for (const v of values) st.put(v);
      tx.oncomplete = () => resolve(values.length);
      tx.onerror = () => reject(tx.error);
    });
  },
  async getMeta(key, fallback = null) {
    const r = await this.get('meta', key);
    return r ? r.value : fallback;
  },
  async setMeta(key, value) { return this.put('meta', { key, value }); },
};

/** Bittet den Browser, die Daten dauerhaft zu speichern (wichtig für Safari). */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch { /* egal */ }
  return false;
}
