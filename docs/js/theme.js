// Thèmes de couleurs : 4 foncés, 4 pastels, ou automatique (clair/sombre selon le téléphone).
// Chaque onglet (Cardio, Muscu, Sports, Santé, Plus) garde sa propre couleur.
// Les couleurs elles-mêmes sont dans css/app.css ([data-theme="…"]).

import { h, openSheet, buzz, safe } from './ui.js';
import { getSetting, setSetting } from './store.js';

export const TAB_NAMES = { cardio: 'Cardio', muscu: 'Muscu', sports: 'Sports', sante: 'Santé', plus: 'Plus' };

/** Couleur choisie pour un onglet ; à défaut, l'ancienne couleur commune (v1.2.0), sinon automatique. */
export function themeFor(tab) {
  const map = getSetting('themes') || {};
  return map[tab] || getSetting('theme') || 'auto';
}

async function setTabTheme(tab, id) {
  const map = { ...(getSetting('themes') || {}), [tab]: id };
  await setSetting('themes', map);
  try {
    localStorage.setItem('themes', JSON.stringify(map));
  } catch {
    /* le choix reste enregistré dans les données */
  }
}

/** Recopie les choix dans le stockage du navigateur, lu au démarrage par theme-boot.js. */
export function syncThemeCache() {
  try {
    localStorage.setItem('themes', JSON.stringify(getSetting('themes') || {}));
    const legacy = getSetting('theme');
    if (legacy) localStorage.setItem('theme', legacy);
    else localStorage.removeItem('theme');
  } catch {
    /* sans effet si le stockage du navigateur est indisponible */
  }
}

export const THEMES = [
  { id: 'auto', name: 'Automatique', group: 'auto', bg: '#f3f6f5', primary: '#0f766e', text: '#102221' },
  { id: 'nuit', name: 'Nuit', group: 'dark', bg: '#0f1626', primary: '#7aa2ff', text: '#e6ecf7' },
  { id: 'foret', name: 'Forêt', group: 'dark', bg: '#0f1a14', primary: '#5fd39a', text: '#e3efe6' },
  { id: 'prune', name: 'Prune', group: 'dark', bg: '#1a1020', primary: '#e08bd6', text: '#f1e6f5' },
  { id: 'anthracite', name: 'Anthracite', group: 'dark', bg: '#141414', primary: '#f5b14c', text: '#ededed' },
  { id: 'menthe', name: 'Menthe', group: 'pastel', bg: '#eaf7f0', primary: '#2f9e74', text: '#13302a' },
  { id: 'lavande', name: 'Lavande', group: 'pastel', bg: '#f1eefb', primary: '#7b61d1', text: '#241c3d' },
  { id: 'peche', name: 'Pêche', group: 'pastel', bg: '#fdf0e8', primary: '#e07a4f', text: '#3a2218' },
  { id: 'ciel', name: 'Ciel', group: 'pastel', bg: '#eaf4fc', primary: '#3b82c4', text: '#13283a' },
];

export function currentTheme() {
  return document.documentElement.getAttribute('data-theme') || 'auto';
}

export function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  const root = document.documentElement;
  if (t.id === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t.id);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    if (!m.dataset.default) m.dataset.default = m.getAttribute('content');
    m.setAttribute('content', t.id === 'auto' ? m.dataset.default : t.bg);
  }
}

function swatch(t, onPick) {
  const sample = h('span', { class: 'swatch-sample' }, h('span', { class: 'swatch-btn' }), h('span', { class: 'swatch-name' }, t.name));
  sample.style.background = t.bg;
  sample.querySelector('.swatch-btn').style.background = t.primary;
  sample.querySelector('.swatch-name').style.color = t.text;
  return h(
    'button',
    { type: 'button', class: 'swatch' + (currentTheme() === t.id ? ' selected' : ''), 'aria-label': `Thème ${t.name}`, onclick: () => onPick(t.id) },
    sample,
  );
}

export function themeSheet(tab) {
  const pick = safe(async (id) => {
    applyTheme(id);
    buzz(15);
    await setTabTheme(tab, id);
    await s.close();
  });
  const group = (g) => THEMES.filter((t) => t.group === g).map((t) => swatch(t, pick));
  const s = openSheet({
    title: `Couleurs — onglet ${TAB_NAMES[tab] || ''}`.trim(),
    content: [
      h('p', { class: 'hint' }, 'Ce choix ne change que cet onglet ; les autres gardent leur couleur.'),
      h('div', { class: 'swatches one' }, group('auto')),
      h('p', { class: 'hint' }, 'Automatique : clair ou sombre selon le réglage du téléphone.'),
      h('div', { class: 'section-label' }, h('span', 'Foncés')),
      h('div', { class: 'swatches' }, group('dark')),
      h('div', { class: 'section-label' }, h('span', 'Pastels')),
      h('div', { class: 'swatches' }, group('pastel')),
    ],
  });
}
