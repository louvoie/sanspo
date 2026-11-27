// Démarrage de l'app : chargement des données, routage, bandeaux, service worker.

import { load, state, getSetting, setSetting, itemName } from './store.js';
import { setRenderer } from './nav.js';
import { h, icon, toast } from './ui.js';
import { fmtTimer } from './time.js';
import { applyTheme, themeFor, themeSheet, syncThemeCache } from './theme.js';
import { cardioMain, cardioHistory } from './views/cardio.js';
import { muscuMain, muscuHistory, exerciseHistory } from './views/muscu.js';
import { sportsMain, sportsHistory } from './views/sports.js';
import { santeMain, symptomDetail, treatmentDetail, measureDetail } from './views/sante.js';
import { plusMain, exportView, backupView, settingsView, freeWeightsView, listsView, daysSinceBackup } from './views/plus.js';

const ROUTES = [
  [/^cardio$/, cardioMain, 'cardio'],
  [/^cardio\/historique$/, cardioHistory, 'cardio'],
  [/^muscu$/, () => muscuMain(null), 'muscu'],
  [/^muscu\/(machines|libres|seance)$/, muscuMain, 'muscu'],
  [/^muscu\/historique$/, muscuHistory, 'muscu'],
  [/^muscu\/exercice\/([\w-]+)$/, exerciseHistory, 'muscu'],
  [/^sports$/, sportsMain, 'sports'],
  [/^sports\/historique$/, sportsHistory, 'sports'],
  [/^sante$/, () => santeMain(null), 'sante'],
  [/^sante\/(symptomes|traitements|mesures)$/, santeMain, 'sante'],
  [/^sante\/symptome\/([\w-]+)$/, symptomDetail, 'sante'],
  [/^sante\/traitement\/([\w-]+)$/, treatmentDetail, 'sante'],
  [/^sante\/mesure\/([\w-]+)$/, measureDetail, 'sante'],
  [/^plus$/, plusMain, 'plus'],
  [/^plus\/export$/, exportView, 'plus'],
  [/^plus\/sauvegarde$/, backupView, 'plus'],
  [/^plus\/reglages$/, settingsView, 'plus'],
  [/^plus\/poids-libres$/, freeWeightsView, 'plus'],
  [/^listes\/(\w+)$/, listsView, 'plus'],
];

const MAIN_TABS = ['cardio', 'muscu', 'sports', 'sante', 'plus'];

const $ = (sel) => document.querySelector(sel);
const els = {};
let cleanup = null;
let currentNav = null;
let updateReady = false;
let liveTimerEl = null;
const navStack = [];

const lsGet = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* préférence d'affichage seulement */
  }
};

// ---------- Rendu d'un écran ----------

function render({ keepScroll = false } = {}) {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  if (!path) {
    const last = lsGet('lastTab');
    location.replace(`#/${MAIN_TABS.includes(last) ? last : 'muscu'}`);
    return;
  }
  let match = null;
  for (const [re, fn, nav] of ROUTES) {
    const m = re.exec(path);
    if (m) {
      match = { fn, nav, args: m.slice(1) };
      break;
    }
  }
  if (!match) {
    location.replace('#/muscu');
    return;
  }

  const hash = location.hash;
  if (!keepScroll) {
    if (navStack.length >= 2 && navStack[navStack.length - 2] === hash) navStack.pop();
    else if (navStack[navStack.length - 1] !== hash) navStack.push(hash);
  }

  const scrollY = window.scrollY;
  try {
    cleanup?.();
  } catch (err) {
    console.error(err);
  }
  cleanup = null;

  let v;
  try {
    v = match.fn(...match.args, new URLSearchParams(qs || ''));
  } catch (err) {
    console.error(err);
    v = { title: 'Erreur', body: h('div', { class: 'empty' }, h('p', 'Un problème est survenu sur cet écran.'), h('p', { class: 'muted small' }, String(err?.message || err))) };
  }

  els.title.textContent = v.title || 'SanSpo';
  document.title = `${v.title || 'SanSpo'} — SanSpo`;
  els.back.hidden = !v.back;
  els.themeBtn.hidden = !!v.back;
  if (v.back) els.back.setAttribute('href', v.back);
  els.actions.replaceChildren(
    ...(v.actions || []).map((a) =>
      a.href
        ? h('a', { class: 'icon-btn', href: a.href, 'aria-label': a.label, title: a.label }, icon(a.icon))
        : h('button', { type: 'button', class: 'icon-btn', 'aria-label': a.label, title: a.label, onclick: a.onClick }, icon(a.icon)),
    ),
  );
  els.view.replaceChildren(...[v.body].flat(Infinity).filter(Boolean));
  const dock = [v.dock].flat().filter(Boolean);
  els.dock.replaceChildren(...dock);
  document.body.classList.toggle('has-dock', dock.length > 0);

  // Les listes ouvertes depuis un onglet (ex. : « Changer l'ordre » dans Santé) gardent la couleur de cet onglet.
  const retourTab = new URLSearchParams(qs || '').get('retour')?.split('/')[0];
  currentNav = path.startsWith('listes/') && MAIN_TABS.includes(retourTab) ? retourTab : match.nav;
  applyTheme(themeFor(currentNav));
  for (const a of els.tabs) {
    const on = a.dataset.tab === currentNav;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (MAIN_TABS.includes(currentNav)) lsSet('lastTab', currentNav);

  renderBanners(path);
  cleanup = v.cleanup || null;
  window.scrollTo(0, keepScroll ? scrollY : 0);
  try {
    v.mounted?.();
  } catch (err) {
    console.error(err);
  }
}

// ---------- Bandeaux discrets en haut de l'écran ----------

function renderBanners(path = '') {
  const list = [];
  liveTimerEl = null;
  const active = getSetting('activeCardio');
  if (active && currentNav !== 'cardio') {
    liveTimerEl = h('strong', fmtTimer(Date.now() - active.start));
    list.push(h('a', { class: 'banner banner-live', href: '#/cardio' }, h('span', { class: 'dot' }), `Cardio en cours · ${itemName(active.itemId)} · `, liveTimerEl));
  }
  const pid = getSetting('pendingCardioId');
  if (!active && pid && state.entries.get(pid) && currentNav !== 'cardio') {
    list.push(h('a', { class: 'banner banner-live', href: '#/cardio' }, 'Séance cardio à terminer : indiquez l’intensité ›'));
  }
  if (updateReady) {
    list.push(
      h(
        'div',
        { class: 'banner' },
        h('span', 'Nouvelle version de l’app installée.'),
        h('button', { type: 'button', class: 'banner-link', onclick: () => location.reload() }, 'Recharger'),
      ),
    );
  }
  const reminder = backupReminder(path);
  if (reminder) list.push(reminder);
  els.banners.replaceChildren(...list);
}

function backupReminder(path) {
  if (!state.entries.size || path === 'plus/sauvegarde') return null;
  const days = daysSinceBackup();
  const sinceFirst = Math.floor((Date.now() - (getSetting('firstLaunch') || Date.now())) / 86400000);
  if (days === null ? sinceFirst <= 14 : days <= 14) return null;
  if (Date.now() < Number(lsGet('backupSnooze') || 0)) return null;
  return h(
    'div',
    { class: 'banner banner-soft' },
    h('span', days === null ? 'Aucune sauvegarde pour l’instant.' : `Dernière sauvegarde il y a ${days} jours.`),
    h('a', { class: 'banner-link', href: '#/plus/sauvegarde' }, 'Sauvegarder'),
    h(
      'button',
      {
        type: 'button',
        class: 'banner-close',
        'aria-label': 'Masquer le rappel pour 3 jours',
        onclick: () => {
          lsSet('backupSnooze', String(Date.now() + 3 * 86400000));
          renderBanners(path);
        },
      },
      icon('close'),
    ),
  );
}

function tickBanners() {
  const active = getSetting('activeCardio');
  if (liveTimerEl && active) liveTimerEl.textContent = fmtTimer(Date.now() - active.start);
}

// ---------- Service worker (hors ligne et mises à jour) ----------

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    updateReady = true;
    renderBanners(location.hash.replace(/^#\/?/, '').split('?')[0]);
  });
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch((err) => console.warn('Service worker non enregistré :', err));
}

async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return;
    if (await navigator.storage.persisted()) return;
    await navigator.storage.persist();
  } catch {
    /* sans effet si indisponible */
  }
}

// ---------- Démarrage ----------

async function init() {
  els.title = $('#title');
  els.back = $('#back');
  els.actions = $('#actions');
  els.view = $('#view');
  els.dock = $('#dock');
  els.banners = $('#banners');
  els.tabs = [...document.querySelectorAll('#tabbar a')];
  els.themeBtn = $('#theme-btn');

  els.back.replaceChildren(icon('back'));
  els.themeBtn.replaceChildren(icon('palette'));
  els.themeBtn.addEventListener('click', () => themeSheet(currentNav));
  els.back.addEventListener('click', (ev) => {
    ev.preventDefault();
    const target = els.back.getAttribute('href');
    if (navStack.length >= 2 && navStack[navStack.length - 2] === target) history.back();
    else location.hash = target;
  });

  try {
    await load();
  } catch (err) {
    console.error(err);
    els.view.replaceChildren(
      h(
        'div',
        { class: 'empty' },
        h('p', 'Impossible d’ouvrir les données de l’app.'),
        h('p', { class: 'muted small' }, String(err?.message || err)),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => location.reload() }, 'Réessayer'),
      ),
    );
    return;
  }

  if (!getSetting('firstLaunch')) await setSetting('firstLaunch', Date.now());
  // Couleurs par onglet : la référence est dans les données (sauvegarde comprise) ; copie pour le démarrage.
  syncThemeCache();
  // Au premier lancement (et tant que ce n'est pas accordé) : demande de stockage persistant.
  requestPersistence();

  if (history.state?.sheet) history.replaceState(null, '');
  setRenderer(render);
  window.addEventListener('hashchange', () => render());
  render();
  setInterval(tickBanners, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tickBanners();
  });
  registerServiceWorker();
}

window.addEventListener('unhandledrejection', (ev) => {
  console.error(ev.reason);
  toast(String(ev.reason?.message || ev.reason || 'Erreur inattendue'), { error: true });
});

init();
