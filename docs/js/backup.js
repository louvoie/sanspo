// Sauvegarde complète (fichier JSON versionné) et lecture d'une sauvegarde.

import { dayKey } from './time.js';
import { SCHEMA_VERSION, migrateData } from './migrations.js';

export const APP_ID = 'suivi-sport-sante';

// Réglages propres à l'instant présent : ni sauvegardés, ni restaurés.
const EPHEMERAL = new Set(['activeCardio', 'pendingCardioId', 'schemaVersion', 'lastBackup', 'firstLaunch']);

export function backupFileName(now = Date.now()) {
  return `suivi-sport-${dayKey(now)}.json`;
}

/** data = { items, entries, settings: {clé: valeur} } */
export function makeBackup(data, now = Date.now(), appVersion = '') {
  const settings = {};
  for (const [k, v] of Object.entries(data.settings || {})) if (!EPHEMERAL.has(k)) settings[k] = v;
  return {
    app: APP_ID,
    format: SCHEMA_VERSION,
    appVersion,
    exportedAt: new Date(now).toISOString(),
    items: data.items,
    entries: data.entries,
    settings,
  };
}

/**
 * Lit le texte d'un fichier de sauvegarde, le vérifie et le convertit à la version actuelle.
 * Lève une erreur au message lisible si le fichier n'est pas utilisable.
 */
export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('Fichier illisible : ce n’est pas un fichier de sauvegarde valide.');
  }
  if (!obj || typeof obj !== 'object' || obj.app !== APP_ID) {
    throw new Error('Ce fichier n’est pas une sauvegarde de cette app.');
  }
  if (!Number.isInteger(obj.format) || obj.format < 1) {
    throw new Error('Version de sauvegarde inconnue.');
  }
  if (obj.format > SCHEMA_VERSION) {
    throw new Error('Cette sauvegarde vient d’une version plus récente de l’app. Mettez l’app à jour, puis recommencez.');
  }
  if (!Array.isArray(obj.items) || !Array.isArray(obj.entries)) {
    throw new Error('Sauvegarde incomplète : listes ou saisies manquantes.');
  }
  const okRecord = (r) => r && typeof r === 'object' && typeof r.id === 'string' && r.id && typeof r.kind === 'string';
  if (!obj.items.every(okRecord) || !obj.entries.every(okRecord)) {
    throw new Error('Sauvegarde abîmée : certains éléments sont illisibles.');
  }
  if (obj.entries.some((e) => !Number.isFinite(e.at))) {
    throw new Error('Sauvegarde abîmée : certaines dates sont illisibles.');
  }
  const settings = obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings) ? obj.settings : {};
  const clean = {};
  for (const [k, v] of Object.entries(settings)) if (!EPHEMERAL.has(k)) clean[k] = v;

  const data = migrateData({ items: obj.items, entries: obj.entries, settings: clean }, obj.format);
  const exportedAt = Date.parse(obj.exportedAt);
  return {
    data,
    exportedAt: Number.isFinite(exportedAt) ? exportedAt : null,
    counts: { items: data.items.length, entries: data.entries.length },
  };
}
