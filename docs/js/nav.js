// Navigation entre écrans (routage par l'ancre de l'adresse : #/cardio, #/muscu…).

import { closeAllSheets } from './ui.js';

let renderer = null;

export function setRenderer(fn) {
  renderer = fn;
}

/** Redessine l'écran courant en gardant la position de défilement. */
export function refresh() {
  renderer?.({ keepScroll: true });
}

/** Va vers un écran (ferme d'abord les panneaux ouverts). */
export async function go(hash) {
  await closeAllSheets();
  if (location.hash === hash) refresh();
  else location.hash = hash;
}
