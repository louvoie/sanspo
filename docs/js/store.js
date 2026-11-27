// Données en mémoire, synchronisées avec IndexedDB.
// Toute écriture va d'abord dans IndexedDB ; la mémoire n'est mise à jour qu'une fois l'écriture confirmée.

import * as db from './db.js';
import { SCHEMA_VERSION, migrateData } from './migrations.js';

export const state = {
  items: new Map(),
  entries: new Map(),
  settings: new Map(),
};

const DEFAULTS = {
  freeWeights: [2, 4, 6, 8, 10, 12],
};

export async function load() {
  await db.open();
  const [items, entries, settings] = await Promise.all([db.getAll('items'), db.getAll('entries'), db.getAll('settings')]);
  let data = {
    items,
    entries,
    settings: Object.fromEntries(settings.map((s) => [s.key, s.value])),
  };
  const stored = data.settings.schemaVersion;
  const isEmpty = !items.length && !entries.length && !settings.length;
  if (!isEmpty && (stored || 0) < SCHEMA_VERSION) {
    data = migrateData(data, stored || 0);
    data.settings.schemaVersion = SCHEMA_VERSION;
    await db.replaceAll(data);
  } else if (isEmpty) {
    data.settings.schemaVersion = SCHEMA_VERSION;
    await db.write([{ store: 'settings', put: { key: 'schemaVersion', value: SCHEMA_VERSION } }]);
  }
  fill(data);
}

function fill(data) {
  state.items = new Map(data.items.map((i) => [i.id, i]));
  state.entries = new Map(data.entries.map((e) => [e.id, e]));
  state.settings = new Map(Object.entries(data.settings));
}

export function snapshot() {
  return {
    items: [...state.items.values()],
    entries: [...state.entries.values()],
    settings: Object.fromEntries(state.settings),
  };
}

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------- Lecture ----------

const byName = (a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
const byDateDesc = (a, b) => b.at - a.at || (b.createdAt || 0) - (a.createdAt || 0);

/** archived : false (actifs), true (archivés) ou 'all' */
export function itemsOf(kind, { archived = false } = {}) {
  const out = [];
  for (const i of state.items.values()) {
    if (i.kind !== kind) continue;
    if (archived !== 'all' && !!i.archived !== archived) continue;
    out.push(i);
  }
  return out.sort(byName);
}

export const item = (id) => state.items.get(id);
export const itemName = (id) => state.items.get(id)?.name ?? 'Élément supprimé';

/** Saisies d'un type, de la plus récente à la plus ancienne. */
export function entriesOf(kind, pred) {
  const out = [];
  for (const e of state.entries.values()) if (e.kind === kind && (!pred || pred(e))) out.push(e);
  return out.sort(byDateDesc);
}

export function getSetting(key) {
  if (state.settings.has(key)) return state.settings.get(key);
  return key in DEFAULTS ? structuredClone(DEFAULTS[key]) : null;
}

// ---------- Écriture ----------

/**
 * Applique plusieurs changements d'un coup (une seule transaction).
 * ops : { item } | { entry } | { delEntry: id } | { setting: clé, value }  (value null = suppression)
 */
export async function commit(ops) {
  const now = Date.now();
  const dbOps = [];
  for (const op of ops) {
    if (op.item) {
      op.item.updatedAt = now;
      dbOps.push({ store: 'items', put: op.item });
    } else if (op.entry) {
      op.entry.createdAt ??= now;
      op.entry.updatedAt = now;
      dbOps.push({ store: 'entries', put: op.entry });
    } else if (op.delEntry) {
      dbOps.push({ store: 'entries', del: op.delEntry });
    } else if ('setting' in op) {
      if (op.value == null) dbOps.push({ store: 'settings', del: op.setting });
      else dbOps.push({ store: 'settings', put: { key: op.setting, value: op.value } });
    }
  }
  await db.write(dbOps);
  for (const op of ops) {
    if (op.item) state.items.set(op.item.id, op.item);
    else if (op.entry) state.entries.set(op.entry.id, op.entry);
    else if (op.delEntry) state.entries.delete(op.delEntry);
    else if ('setting' in op) {
      if (op.value == null) state.settings.delete(op.setting);
      else state.settings.set(op.setting, op.value);
    }
  }
}

export const saveItem = (item) => commit([{ item }]);
export const putEntry = (entry) => commit([{ entry }]);
export const deleteEntry = (id) => commit([{ delEntry: id }]);
export const setSetting = (key, value) => commit([{ setting: key, value }]);

/** Restauration : remplace toutes les données. */
export async function replaceAllData(data, extraSettings = {}) {
  const current = Object.fromEntries(state.settings);
  const next = {
    items: data.items,
    entries: data.entries,
    settings: {
      ...data.settings,
      schemaVersion: SCHEMA_VERSION,
      firstLaunch: current.firstLaunch ?? Date.now(),
      ...extraSettings,
    },
  };
  for (const k of Object.keys(next.settings)) if (next.settings[k] == null) delete next.settings[k];
  await db.replaceAll(next);
  fill(next);
}
