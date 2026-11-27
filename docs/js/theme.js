// Thèmes de couleurs : 4 foncés, 4 pastels, ou automatique (clair/sombre selon le téléphone).
// Les couleurs elles-mêmes sont dans css/app.css ([data-theme="…"]).

import { h, openSheet, buzz, safe } from './ui.js';
import { setSetting } from './store.js';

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
  try {
    localStorage.setItem('theme', t.id);
  } catch {
    /* le thème reste appliqué pour cette ouverture */
  }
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

export function themeSheet() {
  const pick = safe(async (id) => {
    applyTheme(id);
    buzz(15);
    await setSetting('theme', id);
    await s.close();
  });
  const group = (g) => THEMES.filter((t) => t.group === g).map((t) => swatch(t, pick));
  const s = openSheet({
    title: 'Couleurs',
    content: [
      h('div', { class: 'swatches one' }, group('auto')),
      h('p', { class: 'hint' }, 'Automatique : clair ou sombre selon le réglage du téléphone.'),
      h('div', { class: 'section-label' }, h('span', 'Foncés')),
      h('div', { class: 'swatches' }, group('dark')),
      h('div', { class: 'section-label' }, h('span', 'Pastels')),
      h('div', { class: 'swatches' }, group('pastel')),
    ],
  });
}
