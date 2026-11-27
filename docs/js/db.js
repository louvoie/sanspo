// Accès bas niveau à IndexedDB (stockage local du téléphone).
// Trois magasins : items (listes créées par l'utilisatrice), entries (saisies), settings (réglages).

const DB_NAME = 'suivi-sport-sante';
const DB_VERSION = 1;
export const STORES = ['items', 'entries', 'settings'];

let dbPromise = null;

export function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) {
      reject(new Error('Ce navigateur ne permet pas le stockage local.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      const old = ev.oldVersion;
      // Chaque version ajoute ses changements sans jamais effacer les données existantes.
      if (old < 1) {
        const items = db.createObjectStore('items', { keyPath: 'id' });
        items.createIndex('kind', 'kind');
        const entries = db.createObjectStore('entries', { keyPath: 'id' });
        entries.createIndex('kind', 'kind');
        entries.createIndex('itemId', 'itemId');
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Si une version plus récente de l'app s'ouvre ailleurs, on lui laisse la place.
      db.onversionchange = () => {
        db.close();
        location.reload();
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Base de données bloquée : fermez les autres onglets de l’app.'));
  });
  return dbPromise;
}

export async function getAll(store) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = db.transaction(store, 'readonly').objectStore(store).getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function run(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORES, mode, { durability: 'strict' });
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Enregistrement annulé.'));
    fn(t);
  });
}

/**
 * Écrit plusieurs changements en une seule transaction (tout ou rien).
 * ops : [{ store, put: valeur } | { store, del: clé }]
 */
export async function write(ops) {
  const db = await open();
  return run(db, 'readwrite', (t) => {
    for (const op of ops) {
      const s = t.objectStore(op.store);
      if ('put' in op) s.put(op.put);
      else s.delete(op.del);
    }
  });
}

/** Remplace tout le contenu (restauration, migration). */
export async function replaceAll({ items, entries, settings }) {
  const db = await open();
  return run(db, 'readwrite', (t) => {
    for (const s of STORES) t.objectStore(s).clear();
    for (const i of items) t.objectStore('items').put(i);
    for (const e of entries) t.objectStore('entries').put(e);
    for (const [key, value] of Object.entries(settings)) t.objectStore('settings').put({ key, value });
  });
}
