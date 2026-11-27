// Plus : export pour Claude coach, sauvegarde et restauration, gestion des listes, réglages.

import { h, icon, toast, safe, confirmDialog, field, dateInput, numInput, copyText, buzz } from '../ui.js';
import { state, itemsOf, getSetting, setSetting, snapshot, replaceAllData, entriesOf } from '../store.js';
import { todayKey, addDays, fmtDate, fmtDateTime, isKey, dayKey } from '../time.js';
import { KINDS, fmtNum, parseNum, isNum } from '../model.js';
import { buildExport, EXPORT_SECTIONS } from '../exporter.js';
import { makeBackup, parseBackup, backupFileName } from '../backup.js';
import { refresh, go } from '../nav.js';
import { syncThemeCache } from '../theme.js';
import { editItem, emptyState, sectionLabel, row, itemSubtitle, moveItem, labelOf, measureCategory } from './common.js';

const el = h;
// Élément tout juste déplacé : mis en évidence quelques secondes pour le suivre des yeux.
let lastMoved = null;
let lastMovedAt = 0;

const APP_VERSION = self.APP_VERSION || '';

export function daysSinceBackup() {
  const last = getSetting('lastBackup');
  return last ? Math.floor((Date.now() - last) / 86400000) : null;
}

function backupStatusText() {
  const last = getSetting('lastBackup');
  if (!last) return 'Jamais sauvegardé';
  const d = daysSinceBackup();
  return `Dernière : ${fmtDate(last)}${d === 0 ? ' (aujourd’hui)' : d === 1 ? ' (hier)' : ` (il y a ${d} jours)`}`;
}

// ---------- Menu ----------

const LIST_ORDER = ['cardio', 'cardioMeasure', 'exercise', 'session', 'sport', 'symptom', 'treatment', 'measureType'];

export function plusMain() {
  const late = (daysSinceBackup() ?? Infinity) > 14 && state.entries.size > 0;
  return {
    title: 'Plus',
    actions: [],
    body: [
      h(
        'div',
        { class: 'card list' },
        row({ title: 'Export pour Claude coach', sub: 'Résumé lisible à partager vers l’app Claude', href: '#/plus/export', right: icon('export', 'row-icon') }),
        row({ title: 'Sauvegarde et restauration', sub: backupStatusText(), href: '#/plus/sauvegarde', right: icon('save', 'row-icon'), cls: late ? 'warn-row' : '' }),
      ),
      sectionLabel('Mes listes'),
      h(
        'div',
        { class: 'card list' },
        LIST_ORDER.flatMap((k) => {
          const rows = [row({ title: KINDS[k].label, sub: `${itemsOf(k).length} élément(s)`, href: `#/listes/${k}` })];
          if (k === 'exercise') {
            rows.push(row({ title: 'Poids libres disponibles', sub: getSetting('freeWeights').map(fmtNum).join(' · ') + ' kg', href: '#/plus/poids-libres' }));
          }
          return rows;
        }),
      ),
      sectionLabel('App'),
      h('div', { class: 'card list' }, row({ title: 'Réglages et stockage', href: '#/plus/reglages', right: icon('gear', 'row-icon') })),
      h('p', { class: 'muted small center mt' }, `Version ${APP_VERSION} · Données uniquement sur ce téléphone, rien n’est envoyé.`),
    ],
  };
}

// ---------- Export pour Claude coach ----------

const exp = { from: null, to: null, sections: new Set(EXPORT_SECTIONS.map((s) => s.key)) };

export function exportView() {
  const t = todayKey();
  if (!isKey(exp.from)) exp.from = addDays(t, -6);
  if (!isKey(exp.to)) exp.to = t;

  const generate = () => {
    const [from, to] = exp.from <= exp.to ? [exp.from, exp.to] : [exp.to, exp.from];
    const s = snapshot();
    return buildExport({ items: s.items, entries: s.entries, from, to, sections: [...exp.sections] });
  };

  const fromIn = dateInput(exp.from);
  const toIn = dateInput(exp.to);
  const preview = h('pre', { class: 'export-preview' });
  const update = () => {
    preview.textContent = generate();
  };
  fromIn.addEventListener('change', () => {
    if (isKey(fromIn.value)) exp.from = fromIn.value;
    update();
  });
  toIn.addEventListener('change', () => {
    if (isKey(toIn.value)) exp.to = toIn.value;
    update();
  });
  const setRange = (days) => {
    exp.to = t;
    exp.from = addDays(t, -(days - 1));
    fromIn.value = exp.from;
    toIn.value = exp.to;
    update();
  };

  const checks = EXPORT_SECTIONS.map((s) => {
    const cb = h('input', { type: 'checkbox', class: 'check', checked: exp.sections.has(s.key) });
    cb.addEventListener('change', () => {
      if (cb.checked) exp.sections.add(s.key);
      else exp.sections.delete(s.key);
      update();
    });
    return h('label', { class: 'check-line' }, cb, h('span', s.label));
  });
  update();

  const share = safe(async () => {
    if (!exp.sections.size) throw new Error('Cochez au moins une section.');
    const text = generate();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Suivi sport et santé', text });
        await setSetting('lastExport', Date.now());
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const ok = await copyText(text);
    if (ok) await setSetting('lastExport', Date.now());
    toast(ok ? 'Partage indisponible : le texte est copié dans le presse-papiers.' : 'Partage et copie impossibles.', { error: !ok });
  });

  const copy = safe(async () => {
    const ok = await copyText(generate());
    if (ok) await setSetting('lastExport', Date.now());
    toast(ok ? 'Texte copié dans le presse-papiers.' : 'Copie impossible.', { error: !ok });
  });

  const lastExport = getSetting('lastExport');
  const sinceLast = () => {
    exp.from = dayKey(lastExport);
    exp.to = t;
    fromIn.value = exp.from;
    toIn.value = exp.to;
    update();
  };

  return {
    title: 'Export pour Claude coach',
    back: '#/plus',
    actions: [],
    body: [
      sectionLabel('Période'),
      h('div', { class: 'grid-2' }, field('Du', fromIn), field('Au', toIn)),
      h(
        'div',
        { class: 'chips' },
        h('button', { type: 'button', class: 'chip', onclick: () => setRange(7) }, '7 jours'),
        h('button', { type: 'button', class: 'chip', onclick: () => setRange(14) }, '14 jours'),
        h('button', { type: 'button', class: 'chip', onclick: () => setRange(30) }, '30 jours'),
        lastExport ? h('button', { type: 'button', class: 'chip', onclick: sinceLast }, `Depuis le dernier export (${fmtDate(lastExport)})`) : null,
      ),
      sectionLabel('Sections'),
      h('div', { class: 'card pad checks' }, checks),
      sectionLabel('Aperçu'),
      preview,
      h('p', { class: 'hint' }, 'Les notes « Information » ne sont pas incluses. Ce texte sert à être lu, pas à restaurer des données.'),
    ],
    dock: [
      h('button', { type: 'button', class: 'btn btn-secondary btn-huge narrow', onclick: copy, 'aria-label': 'Copier' }, icon('copy')),
      h('button', { type: 'button', class: 'btn btn-primary btn-huge', onclick: share }, icon('share'), 'Partager'),
    ],
  };
}

// ---------- Sauvegarde et restauration ----------

export function backupView() {
  const late = (daysSinceBackup() ?? Infinity) > 14;

  const buildFile = () => {
    const now = Date.now();
    const obj = makeBackup(snapshot(), now, APP_VERSION);
    const name = backupFileName(now);
    return { now, name, blob: new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' }) };
  };

  const download = safe(async () => {
    const { now, name, blob } = buildFile();
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name, class: 'offscreen' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    await setSetting('lastBackup', now);
    buzz(40);
    toast(`Fichier ${name} enregistré (Téléchargements).`, { duration: 5000 });
    refresh();
  });

  // Chrome refuse de partager un fichier .json : le même contenu part en .txt (la restauration accepte les deux).
  const shareName = (name) => name.replace(/\.json$/, '.txt');
  const shareFile = safe(async () => {
    const { now, name, blob } = buildFile();
    const file = new File([blob], shareName(name), { type: 'text/plain' });
    try {
      await navigator.share({ files: [file], title: shareName(name) });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      throw new Error('Envoi impossible : utilisez « Enregistrer le fichier ».');
    }
    await setSetting('lastBackup', now);
    buzz(40);
    toast('Sauvegarde envoyée.');
    refresh();
  });

  let canShareFiles = false;
  try {
    canShareFiles = !!navigator.canShare?.({ files: [new File(['{}'], 'test.txt', { type: 'text/plain' })] });
  } catch {
    canShareFiles = false;
  }

  const fileIn = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', class: 'offscreen', 'aria-hidden': 'true' });
  fileIn.addEventListener(
    'change',
    safe(async () => {
      const f = fileIn.files?.[0];
      fileIn.value = '';
      if (!f) return;
      if (f.size > 100 * 1024 * 1024) throw new Error('Fichier trop volumineux pour être une sauvegarde.');
      const parsed = parseBackup(await f.text());
      const when = parsed.exportedAt ? fmtDateTime(parsed.exportedAt) : 'date inconnue';
      const ok = await confirmDialog(
        `Sauvegarde du ${when} : ${parsed.counts.items} élément(s) de listes et ${parsed.counts.entries} saisie(s).\n\nToutes les données actuelles de l’app seront remplacées par celles du fichier. Continuer ?`,
        { ok: 'Remplacer mes données', danger: true, title: 'Restaurer' },
      );
      if (!ok) return;
      await replaceAllData(parsed.data, { lastBackup: parsed.exportedAt ?? null });
      syncThemeCache();
      buzz([60, 40, 60]);
      toast('Données restaurées.');
      go('#/plus');
    }),
  );

  return {
    title: 'Sauvegarde',
    back: '#/plus',
    actions: [],
    body: [
      h(
        'div',
        { class: 'card pad' + (late ? ' warn-card' : '') },
        h('div', { class: 'row-title' }, backupStatusText()),
        h('p', { class: 'muted small' }, 'Les données n’existent que sur ce téléphone. Une sauvegarde régulière évite de tout perdre en cas de panne, de perte ou de réinitialisation.'),
      ),
      sectionLabel('Sauvegarder'),
      canShareFiles
        ? [
            h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: shareFile }, icon('share'), 'Envoyer vers Google Drive…'),
            h('p', { class: 'hint' }, `Choisissez « Drive » (ou e-mail…) dans le menu de partage. Fichier ${shareName(backupFileName())}.`),
          ]
        : null,
      h('button', { type: 'button', class: 'btn ' + (canShareFiles ? 'btn-secondary' : 'btn-primary btn-big'), onclick: download }, icon('download'), 'Enregistrer dans Téléchargements'),
      h('p', { class: 'hint' }, `Fichier ${backupFileName()}. Rangez-le ensuite où vous voulez (Google Drive, PC…).`),
      sectionLabel('Restaurer'),
      h('p', { class: 'hint' }, 'Importer un fichier de sauvegarde remplace toutes les données actuelles (après confirmation).'),
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => fileIn.click() }, icon('upload'), 'Choisir un fichier de sauvegarde'),
      fileIn,
    ],
  };
}

// ---------- Listes ----------

export function listsView(kind, query) {
  const def = KINDS[kind];
  if (!def) return { title: 'Liste inconnue', back: '#/plus', body: emptyState('Cette liste n’existe pas.') };
  const retour = query.get('retour');
  const back = retour && /^[a-z/]+$/.test(retour) ? `#/${retour}` : '#/plus';
  const active = itemsOf(kind);
  const archived = itemsOf(kind, { archived: true });
  const add = async () => {
    const it = await editItem(kind);
    if (it) refresh();
  };
  const edit = (it) => async () => {
    if (await editItem(kind, it)) refresh();
  };
  const itemRow = (it) => row({ title: labelOf(it), sub: itemSubtitle(it), onClick: edit(it) });

  // Ligne d'un élément actif : toucher le nom pour modifier, flèches pour changer sa place.
  const move = (it, dir) =>
    safe(async () => {
      if (await moveItem(it, dir)) {
        lastMoved = it.id;
        lastMovedAt = Date.now();
        refresh();
      }
    });
  const orderedRows = (list) =>
    el(
      'div',
      { class: 'card list' },
      list.map((it, i) =>
        el(
          'div',
          { class: 'row-pair ordered' + (it.id === lastMoved && Date.now() - lastMovedAt < 4000 ? ' just-moved' : '') },
          el('span', { class: 'order-num' }, String(i + 1)),
          row({ title: labelOf(it), sub: itemSubtitle(it), onClick: edit(it) }),
          el(
            'span',
            { class: 'move-btns' },
            el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Monter ${it.name}`, disabled: i === 0, onclick: move(it, -1) }, icon('up')),
            el('button', { type: 'button', class: 'icon-btn', 'aria-label': `Descendre ${it.name}`, disabled: i === list.length - 1, onclick: move(it, 1) }, icon('down')),
          ),
        ),
      ),
    );

  let activeBlock;
  if (!active.length) activeBlock = h('p', { class: 'muted' }, 'Aucun élément actif.');
  else if (kind === 'exercise') {
    const m = active.filter((e) => (e.tab || 'machine') === 'machine');
    const f = active.filter((e) => e.tab === 'free');
    activeBlock = [
      m.length ? [sectionLabel('Machines'), orderedRows(m)] : null,
      f.length ? [sectionLabel('Poids libres'), orderedRows(f)] : null,
    ];
  } else if (kind === 'measureType') {
    const m = active.filter((t) => measureCategory(t) === 'measure');
    const b = active.filter((t) => measureCategory(t) === 'blood');
    activeBlock = [
      m.length ? [sectionLabel('Mesures'), orderedRows(m)] : null,
      b.length ? [sectionLabel('Bilan sanguin'), orderedRows(b)] : null,
    ];
  } else activeBlock = orderedRows(active);

  return {
    title: def.label,
    back,
    actions: [],
    body: [
      h('button', { type: 'button', class: 'btn btn-primary', onclick: add }, icon('add'), def.add),
      h(
        'p',
        { class: 'hint' },
        'Les flèches changent l’ordre d’affichage : le n° 1 apparaît en premier (en haut à gauche des boutons). Touchez un nom pour le renommer, le mettre en premier ou l’archiver ; un élément archivé disparaît des choix mais garde son historique.',
      ),
      activeBlock,
      kind === 'cardio' ? h('a', { class: 'link-small mt-block', href: `#/listes/cardioMeasure?retour=${encodeURIComponent(retour || 'plus')}` }, 'Gérer aussi les mesures cardio (FC, distance…) →') : null,
      kind === 'exercise' ? h('a', { class: 'link-small mt-block', href: '#/plus/poids-libres' }, 'Poids libres disponibles →') : null,
      archived.length
        ? h(
            'details',
            { class: 'archived' },
            h('summary', `Archivés (${archived.length})`),
            h('div', { class: 'card list' }, archived.map(itemRow)),
          )
        : null,
    ],
  };
}

export function freeWeightsView() {
  const weights = getSetting('freeWeights');
  const inp = numInput({ placeholder: 'Ex. : 14' });
  const save = async (list) => {
    await setSetting('freeWeights', [...new Set(list)].sort((a, b) => a - b));
    refresh();
  };
  const add = safe(async () => {
    const v = parseNum(inp.value);
    if (!isNum(v) || v <= 0) throw new Error('Indiquez un poids en kg (ex. : 2,5).');
    if (weights.includes(v)) throw new Error('Ce poids est déjà dans la liste.');
    await save([...weights, v]);
    toast(`${fmtNum(v)} kg ajouté.`);
  });
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') add();
  });
  const remove = (w) =>
    safe(async () => {
      await save(weights.filter((x) => x !== w));
      toast(`${fmtNum(w)} kg retiré.`);
    });
  return {
    title: 'Poids libres disponibles',
    back: '#/plus',
    actions: [],
    body: [
      h('p', { class: 'hint' }, 'Une seule liste, commune à tous les exercices en poids libres. Le sélecteur de poids ne proposera que ces valeurs.'),
      weights.length
        ? h(
            'div',
            { class: 'chips big' },
            weights.map((w) => h('button', { type: 'button', class: 'chip removable', onclick: remove(w), 'aria-label': `Retirer ${fmtNum(w)} kg` }, `${fmtNum(w)} kg`, icon('close'))),
          )
        : h('p', { class: 'muted' }, 'Aucun poids pour l’instant.'),
      sectionLabel('Ajouter un poids'),
      h('div', { class: 'inline-add' }, h('label', { class: 'unit-input grow' }, inp, h('span', 'kg')), h('button', { type: 'button', class: 'btn btn-primary', onclick: add }, 'Ajouter')),
    ],
  };
}

// ---------- Réglages ----------

export function settingsView() {
  const persistLine = h('span', { class: 'row-sub' }, 'Vérification…');
  const usageLine = h('span', { class: 'row-sub' }, '…');
  const request = safe(async () => {
    const ok = await navigator.storage?.persist?.();
    toast(ok ? 'Stockage persistant accordé.' : 'Chrome n’a pas accordé le stockage persistant. Installer l’app sur l’écran d’accueil aide à l’obtenir.', {
      duration: 6000,
      error: !ok,
    });
    refresh();
  });
  const persistBtn = h('button', { type: 'button', class: 'btn btn-secondary small-btn', hidden: true, onclick: request }, 'Demander');

  return {
    title: 'Réglages et stockage',
    back: '#/plus',
    actions: [],
    body: [
      h(
        'div',
        { class: 'card list' },
        h('div', { class: 'row static' }, h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, 'Stockage persistant'), persistLine), persistBtn),
        h('div', { class: 'row static' }, h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, 'Espace utilisé'), usageLine)),
        h(
          'a',
          { class: 'row', href: '#/plus/sauvegarde' },
          h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, 'Sauvegarde'), h('span', { class: 'row-sub' }, backupStatusText())),
          icon('chevron', 'row-chev'),
        ),
        h(
          'div',
          { class: 'row static' },
          h(
            'span',
            { class: 'row-text' },
            h('span', { class: 'row-title' }, 'Données'),
            h('span', { class: 'row-sub' }, `${state.items.size} éléments de listes · ${state.entries.size} saisies`),
          ),
        ),
        h('div', { class: 'row static' }, h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, 'Version de l’app'), h('span', { class: 'row-sub' }, APP_VERSION))),
      ),
      h(
        'p',
        { class: 'hint mt' },
        'Confidentialité : aucun serveur, aucun compte, aucune mesure d’audience. Les données restent dans ce téléphone ; seul le code de l’app est en ligne.',
      ),
      h('p', { class: 'hint' }, `Premier lancement : ${getSetting('firstLaunch') ? fmtDate(getSetting('firstLaunch')) : '—'} · Saisies musculation : ${entriesOf('strength').length}`),
    ],
    mounted: async () => {
      try {
        const persisted = await navigator.storage?.persisted?.();
        persistLine.textContent = persisted ? 'Activé : Chrome ne videra pas les données pour libérer de la place.' : 'Non accordé : Chrome pourrait vider les données si le téléphone manque de place.';
        persistBtn.hidden = !!persisted;
      } catch {
        persistLine.textContent = 'Information indisponible.';
      }
      try {
        const est = await navigator.storage?.estimate?.();
        usageLine.textContent = est ? `${(est.usage / 1024 / 1024).toFixed(1).replace('.', ',')} Mo` : 'Information indisponible.';
      } catch {
        usageLine.textContent = 'Information indisponible.';
      }
    },
  };
}
