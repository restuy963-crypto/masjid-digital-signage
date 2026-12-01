// Penyimpanan MP3 hasil unggahan dari HP di IndexedDB (jalan juga di file:// pada paket webOS).
const DB = 'masjid-signage';
const STORE = 'audio';

function open() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('IndexedDB tidak tersedia')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
export const audioGet = (kind) => run('readonly', (s) => s.get(kind)).catch(() => undefined);
export const audioPut = (kind, value) => run('readwrite', (s) => s.put(value, kind));
export const audioDel = (kind) => run('readwrite', (s) => s.delete(kind)).catch(() => undefined);
