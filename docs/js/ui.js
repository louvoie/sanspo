// Petits outils d'interface : création d'éléments, panneaux, confirmations, messages, sélecteurs.
// Tout le texte est inséré via textContent : aucune donnée n'est interprétée comme du HTML.

import { toInputDT } from './time.js';
import { fmtNum } from './model.js';

// ---------- Création d'éléments ----------

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    children.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'hidden') el.hidden = !!v;
    else if (k === 'disabled') el.disabled = !!v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  appendAll(el, children);
  return el;
}

function appendAll(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === '') continue;
    el.append(c instanceof Node ? c : String(c));
  }
}

// ---------- Icônes (dessinées ici, aucune ressource externe) ----------

const ICONS = {
  cardio: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  muscu: '<path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11"/>',
  sports: '<circle cx="12" cy="12" r="9"/><path d="M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18M3.5 9h17M3.5 15h17"/>',
  sante: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/><path d="M12 10.5v5M9.5 13h5"/>',
  plus: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4.5h4.5"/><path d="M12 7.5V12l3 2"/>',
  edit: '<path d="M4 20h4.5L19 9.5 14.5 5 4 15.5z"/><path d="M13 6.5l4.5 4.5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  palette:
    '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10" cy="7.5" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  chart: '<path d="M4 4v16h16"/><path d="M7 15l4-5 3 3 5-6"/>',
  bolt: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  top: '<path d="M5 4h14M7 13l5-5 5 5M12 8v12"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.3 10.8l7.4-3.6M8.3 13.2l7.4 3.6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  export: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  save: '<path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  weight: '<path d="M7 8h10l2.5 12h-15z"/><circle cx="12" cy="5.5" r="2.5"/>',
};

export function icon(name, cls = '') {
  const s = document.createElement('span');
  s.className = `icon ${cls}`.trim();
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return s;
}

// ---------- Vibration (l'app n'émet jamais de son) ----------

export function buzz(pattern = 30) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* vibration indisponible : sans importance */
  }
}

// ---------- Appui long ----------

/**
 * Déclenche fn après un appui prolongé (ou un clic droit sur ordinateur).
 * Le toucher normal garde son rôle ; celui qui suit un appui long est ignoré.
 */
export function longPress(el, fn, ms = 550) {
  let timer = null;
  let fired = false;
  let x0 = 0;
  let y0 = 0;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };
  const fire = () => {
    cancel();
    if (fired) return;
    fired = true;
    buzz(30);
    fn();
  };
  el.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    fired = false;
    x0 = ev.clientX;
    y0 = ev.clientY;
    cancel();
    timer = setTimeout(fire, ms);
  });
  el.addEventListener('pointermove', (ev) => {
    if (timer && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) cancel();
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, cancel);
  el.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    fire();
  });
  el.addEventListener(
    'click',
    (ev) => {
      if (fired) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        fired = false;
      }
    },
    true,
  );
  el.classList.add('long-press');
  return el;
}

// ---------- Messages ----------

let toastTimer = null;

export function toast(message, { action, onAction, error = false, duration } = {}) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = h(
    'div',
    { class: 'toast' + (error ? ' toast-error' : ''), role: error ? 'alert' : 'status' },
    h('span', { class: 'toast-msg' }, message),
    action &&
      h(
        'button',
        {
          type: 'button',
          class: 'toast-action',
          onclick: () => {
            el.remove();
            onAction?.();
          },
        },
        action,
      ),
  );
  box.replaceChildren(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), duration ?? (action ? 6000 : error ? 5000 : 2800));
}

/** Enveloppe une action : toute erreur s'affiche dans un message au lieu de se perdre. */
export function safe(fn) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      console.error(err);
      toast(err?.message || String(err), { error: true });
      return undefined;
    }
  };
}

// ---------- Panneaux (feuilles qui montent du bas de l'écran) ----------
// Chaque panneau ajoute une entrée d'historique : le bouton Retour d'Android le ferme.

const stack = [];
let popWaiters = [];

window.addEventListener('popstate', () => {
  const top = stack.pop();
  if (top) teardown(top);
  const waiters = popWaiters;
  popWaiters = [];
  waiters.forEach((w) => w());
});

function teardown(entry) {
  entry.closed = true;
  entry.layer.classList.remove('open');
  setTimeout(() => entry.layer.remove(), 200);
  if (!stack.length) document.documentElement.classList.remove('sheet-open');
  try {
    entry.onClose?.();
  } catch (err) {
    console.error(err);
  }
}

export function openSheet({ title, content, onClose }) {
  const entry = { closed: false, onClose };
  entry.close = () =>
    new Promise((resolve) => {
      if (entry.closed) return resolve();
      popWaiters.push(resolve);
      history.back();
    });
  const panel = h(
    'div',
    { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Panneau' },
    h(
      'div',
      { class: 'sheet-head' },
      h('h2', { class: 'sheet-title' }, title || ''),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => entry.close() }, icon('close')),
    ),
    h('div', { class: 'sheet-body' }, content),
  );
  const backdrop = h('div', { class: 'sheet-backdrop', onclick: () => entry.close() });
  entry.layer = h('div', { class: 'sheet-layer' }, backdrop, panel);
  entry.panel = panel;
  document.body.append(entry.layer);
  document.documentElement.classList.add('sheet-open');
  stack.push(entry);
  history.pushState({ sheet: stack.length }, '');
  requestAnimationFrame(() => requestAnimationFrame(() => entry.layer.classList.add('open')));
  return entry;
}

export async function closeAllSheets() {
  while (stack.length) await stack[stack.length - 1].close();
}

export function confirmDialog(message, { ok = 'Confirmer', cancel = 'Annuler', danger = false, title = 'Confirmation' } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const s = openSheet({
      title,
      onClose: () => resolve(result),
      content: [
        h('p', { class: 'confirm-msg' }, message),
        h(
          'div',
          { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn', onclick: () => s.close() }, cancel),
          h(
            'button',
            {
              type: 'button',
              class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'),
              onclick: () => {
                result = true;
                s.close();
              },
            },
            ok,
          ),
        ),
      ],
    });
  });
}

/**
 * Sélecteur en grille de gros boutons. Renvoie la valeur choisie, ou undefined si fermé.
 * options : [{ value, label, wide }]
 */
export function pick({ title, options, current, cols = 4, footer }) {
  return new Promise((resolve) => {
    let chosen;
    const choose = (v) => {
      chosen = v;
      buzz(15);
      s.close();
    };
    const grid = h(
      'div',
      { class: `pick-grid cols-${cols}` },
      options.map((o) =>
        h(
          'button',
          {
            type: 'button',
            class: 'pick' + (o.value === current ? ' selected' : '') + (o.wide ? ' wide' : ''),
            onclick: () => choose(o.value),
          },
          o.label,
        ),
      ),
    );
    const s = openSheet({
      title,
      onClose: () => resolve(chosen),
      content: [grid, footer ? footer(choose) : null],
    });
    requestAnimationFrame(() => s.panel.querySelector('.pick.selected')?.scrollIntoView({ block: 'center' }));
  });
}

// ---------- Champs de formulaire ----------

export function field(label, control, hint) {
  const isInput = control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement;
  return h(
    isInput ? 'label' : 'div',
    { class: 'field' },
    h('span', { class: 'field-label' }, label),
    control,
    hint && h('span', { class: 'field-hint' }, hint),
  );
}

export function textInput({ value = '', placeholder = '', maxlength = 120 } = {}) {
  return h('input', { type: 'text', class: 'input', value, placeholder, maxlength, autocomplete: 'off', enterkeyhint: 'done' });
}

export function textArea({ value = '', placeholder = '', rows = 3, maxlength = 5000 } = {}) {
  return h('textarea', { class: 'input textarea', rows, placeholder, maxlength }, value);
}

/** Champ numérique (clavier chiffres, virgule acceptée). Jamais prérempli d'une ancienne mesure. */
export function numInput({ value = null, placeholder = '', integer = false } = {}) {
  return h('input', {
    type: 'text',
    class: 'input num',
    inputmode: integer ? 'numeric' : 'decimal',
    value: value == null ? '' : fmtNum(value),
    placeholder,
    autocomplete: 'off',
    enterkeyhint: 'done',
  });
}

export function dateTimeInput(ts) {
  return h('input', { type: 'datetime-local', class: 'input', value: toInputDT(ts), required: true });
}

export function dateInput(key) {
  return h('input', { type: 'date', class: 'input', value: key || '' });
}

/** Choix exclusif en boutons côte à côte. */
export function segmented(options, value, onChange) {
  let current = value;
  const btns = [];
  const el = h('div', { class: 'segmented', role: 'radiogroup' });
  for (const o of options) {
    const b = h(
      'button',
      {
        type: 'button',
        class: 'seg',
        role: 'radio',
        disabled: o.disabled,
        onclick: () => {
          current = o.value;
          sync();
          onChange?.(o.value);
        },
      },
      o.label,
    );
    btns.push([o.value, b]);
    el.append(b);
  }
  const sync = () =>
    btns.forEach(([v, b]) => {
      b.classList.toggle('selected', v === current);
      b.setAttribute('aria-checked', String(v === current));
    });
  sync();
  el.getValue = () => current;
  return el;
}

/** Échelle d'intensité ressentie de 1 à 7, la même partout. */
export function intensityRow(value, onChange) {
  let current = value ?? null;
  const btns = [];
  const row = h('div', { class: 'intensity', role: 'radiogroup', 'aria-label': 'Intensité ressentie, de 1 à 7' });
  for (let i = 1; i <= 7; i++) {
    const b = h(
      'button',
      {
        type: 'button',
        class: `intensity-btn lvl-${i}`,
        role: 'radio',
        onclick: () => {
          current = i;
          sync();
          buzz(15);
          onChange?.(i);
        },
      },
      String(i),
    );
    btns.push(b);
    row.append(b);
  }
  const sync = () =>
    btns.forEach((b, j) => {
      const on = j + 1 === current;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-checked', String(on));
    });
  sync();
  const wrap = h('div', { class: 'intensity-wrap' }, row, h('div', { class: 'intensity-legend' }, h('span', 'très facile'), h('span', 'maximale')));
  wrap.getValue = () => current;
  return wrap;
}

// ---------- Presse-papiers ----------

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { class: 'offscreen', readonly: true }, text);
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
