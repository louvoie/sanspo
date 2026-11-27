// Versions de la structure des données.
// Quand la structure change dans une future version de l'app :
//   1. augmenter SCHEMA_VERSION ;
//   2. ajouter dans STEPS une fonction qui convertit les données de la version précédente.
// Ces conversions servent à la fois au démarrage (données du téléphone)
// et à la restauration d'une sauvegarde ancienne.

export const SCHEMA_VERSION = 1;

const STEPS = {
  // Exemple pour plus tard :
  // 2: (data) => ({ ...data, entries: data.entries.map((e) => ({ ...e, nouveauChamp: null })) }),
};

/** data = { items: [], entries: [], settings: { clé: valeur } } */
export function migrateData(data, fromVersion) {
  let d = data;
  for (let v = (fromVersion || 0) + 1; v <= SCHEMA_VERSION; v++) {
    if (STEPS[v]) d = STEPS[v](d);
  }
  return d;
}
