// Everything is kept in this browser's own database. Each item is its own record.
const open = new Promise((resolve, reject) => {
  const r = indexedDB.open('school-and-personal', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('records', { keyPath: 'id' });
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
async function tx(mode, fn) {
  const db = await open;
  return new Promise((resolve, reject) => {
    const t = db.transaction('records', mode), out = fn(t.objectStore('records'));
    t.oncomplete = () => resolve(out?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}
export const loadAll = () => tx('readonly', (s) => s.getAll());
export const putMany = (items) => tx('readwrite', (s) => { items.forEach((i) => s.put(i)); });
export const remove = (id) => tx('readwrite', (s) => { s.delete(id); });
export const replaceAll = (items) => tx('readwrite', (s) => { s.clear(); items.forEach((i) => s.put(i)); });
