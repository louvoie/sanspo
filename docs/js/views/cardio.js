// Cardio : minuteur Démarrer / Arrêter, intensité, mesures facultatives, saisie après coup, historique.
// Le minuteur ne compte pas les secondes : il affiche toujours « maintenant − heure de départ »,
// et l'heure de départ est enregistrée dès le toucher sur Démarrer.

import { h, icon, buzz, toast, safe, openSheet, confirmDialog, intensityRow, field, numInput, dateTimeInput } from '../ui.js';
import { state, itemsOf, entriesOf, getSetting, commit, putEntry, newId, itemName, item } from '../store.js';
import { fmtTimer, fmtDuration, fmtTime, fmtDate, dayKey, todayKey, fromInputDT } from '../time.js';
import { parseNum, isNum, cardioMeasureText } from '../model.js';
import { refresh } from '../nav.js';
import { editItem, emptyState, dayGroups, sectionLabel, addButton, orderLink, choiceContent, labelOf, editable, editHint } from './common.js';

let selected = null;
let measureDraft = {};

const ACTIONS = [
  { icon: 'history', label: 'Historique cardio', href: '#/cardio/historique' },
  { icon: 'list', label: 'Gérer les activités et mesures', href: '#/listes/cardio?retour=cardio' },
];

export function cardioMain() {
  const active = getSetting('activeCardio');
  if (active) return activeScreen(active);
  const pid = getSetting('pendingCardioId');
  const pending = pid && state.entries.get(pid);
  if (pending) return pendingScreen(pending);
  return startScreen();
}

// ---------- Choix de l'activité et Démarrer ----------

function startScreen() {
  const acts = itemsOf('cardio');
  if (!acts.some((a) => a.id === selected)) selected = getSetting('lastCardioActivity');
  if (!acts.some((a) => a.id === selected)) selected = acts[0]?.id ?? null;

  const newActivity = async () => {
    const it = await editItem('cardio');
    if (it) {
      selected = it.id;
      refresh();
    }
  };

  const start = safe(async (ev) => {
    if (!selected) return;
    ev.currentTarget.disabled = true;
    const startTs = Date.now();
    await commit([
      { setting: 'activeCardio', value: { itemId: selected, start: startTs } },
      { setting: 'lastCardioActivity', value: selected },
    ]);
    buzz(120);
    refresh();
  });

  const recent = entriesOf('cardio').slice(0, 3);

  return {
    title: 'Cardio',
    actions: ACTIONS,
    body: [
      sectionLabel('Activité', acts.length > 1 ? orderLink('cardio', 'cardio') : null),
      acts.length
        ? h(
            'div',
            { class: 'choice-grid' },
            acts.map((a) =>
              editable(
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'choice' + (a.id === selected ? ' selected' : ''),
                    'aria-pressed': String(a.id === selected),
                    onclick: () => {
                      selected = a.id;
                      buzz(10);
                      refresh();
                    },
                  },
                  choiceContent(a),
                ),
                a,
              ),
            ),
          )
        : emptyState('Aucune activité cardio pour l’instant. Créez la première (course, vélo, rameur…).', 'Créer une activité', newActivity),
      acts.length ? addButton('Nouvelle activité', newActivity) : null,
      acts.length ? editHint() : null,
      h('button', { type: 'button', class: 'btn btn-secondary mt', onclick: () => cardioForm(null) }, icon('edit'), 'Saisir une séance après coup'),
      recent.length ? sectionLabel('Dernières séances', h('a', { href: '#/cardio/historique', class: 'link-small' }, 'Tout voir')) : null,
      recent.length ? h('div', { class: 'card list' }, recent.map(cardioRow)) : null,
    ],
    dock: acts.length ? h('button', { type: 'button', class: 'btn btn-primary btn-huge', disabled: !selected, onclick: start }, 'Démarrer') : null,
  };
}

// ---------- Séance en cours ----------

function activeScreen(active) {
  const timerEl = h('div', { class: 'timer', role: 'timer' }, fmtTimer(Date.now() - active.start));
  let handle = null;
  const tick = () => {
    timerEl.textContent = fmtTimer(Date.now() - active.start);
    // Prochain rafraîchissement calé sur le changement de seconde.
    const delay = 1000 - ((Date.now() - active.start) % 1000) + 15;
    handle = setTimeout(tick, delay);
  };
  const onVisible = () => {
    clearTimeout(handle);
    tick();
  };

  const stop = safe(async (ev) => {
    ev.currentTarget.disabled = true;
    const end = Date.now();
    const entry = {
      id: newId(),
      kind: 'cardio',
      itemId: active.itemId,
      at: active.start,
      durationSec: Math.max(1, Math.round((end - active.start) / 1000)),
      intensity: null,
      measures: [],
    };
    await commit([{ entry }, { setting: 'pendingCardioId', value: entry.id }, { setting: 'activeCardio', value: null }]);
    measureDraft = {};
    buzz([90, 70, 90]);
    refresh();
  });

  const cancel = safe(async () => {
    const ok = await confirmDialog('Annuler cette séance ? Rien ne sera enregistré.', { ok: 'Annuler la séance', cancel: 'Continuer', danger: true });
    if (!ok) return;
    await commit([{ setting: 'activeCardio', value: null }]);
    toast('Séance annulée.');
    refresh();
  });

  const startedOtherDay = dayKey(active.start) !== todayKey();

  return {
    title: 'Cardio en cours',
    actions: [],
    body: h(
      'div',
      { class: 'live' },
      h('div', { class: 'live-badge' }, h('span', { class: 'dot' }), 'En cours'),
      item(active.itemId)?.icon ? h('div', { class: 'live-icon', 'aria-hidden': 'true' }, item(active.itemId).icon) : null,
      h('div', { class: 'live-activity' }, itemName(active.itemId)),
      timerEl,
      h('div', { class: 'muted' }, `Démarrée à ${fmtTime(active.start)}${startedOtherDay ? ` le ${fmtDate(active.start)}` : ''}`),
      h('p', { class: 'hint center' }, 'Vous pouvez éteindre l’écran ou changer d’app : la durée reste juste.'),
      h('button', { type: 'button', class: 'btn btn-link danger', onclick: cancel }, 'Annuler cette séance'),
    ),
    dock: h('button', { type: 'button', class: 'btn btn-danger btn-huge', onclick: stop }, 'Arrêter'),
    mounted: () => {
      tick();
      document.addEventListener('visibilitychange', onVisible);
    },
    cleanup: () => {
      clearTimeout(handle);
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}

// ---------- Après Arrêter : intensité puis mesures facultatives ----------

function pendingScreen(entry) {
  const head = h(
    'div',
    { class: 'done-head' },
    h('div', { class: 'big-check' }, icon('check')),
    h('h2', `${labelOf(item(entry.itemId))} terminé`),
    h('p', { class: 'muted' }, `Durée enregistrée : ${fmtDuration(entry.durationSec)}`),
  );

  if (entry.intensity == null) {
    return {
      title: 'Séance terminée',
      actions: [],
      body: [
        head,
        sectionLabel('Intensité ressentie'),
        intensityRow(
          null,
          safe(async (v) => {
            await putEntry({ ...entry, intensity: v });
            refresh();
          }),
        ),
      ],
    };
  }

  const types = itemsOf('cardioMeasure');
  const inputs = types.map((t) => {
    const inp = numInput({ placeholder: '' });
    inp.value = measureDraft[t.id] ?? '';
    inp.addEventListener('input', () => {
      measureDraft[t.id] = inp.value;
    });
    return { t, inp };
  });

  const newMeasure = async () => {
    const it = await editItem('cardioMeasure');
    if (it) refresh();
  };

  const finish = safe(async (withMeasures) => {
    let measures = [];
    if (withMeasures) measures = readMeasures(inputs);
    await commit([{ entry: { ...entry, measures } }, { setting: 'pendingCardioId', value: null }]);
    measureDraft = {};
    buzz(40);
    toast('Séance enregistrée.');
    refresh();
  });

  return {
    title: 'Séance terminée',
    actions: [],
    body: [
      head,
      h('p', { class: 'center' }, `Intensité ${entry.intensity}/7`),
      sectionLabel('Mesures facultatives'),
      h('p', { class: 'hint' }, 'Valeurs lues sur la montre. Remplissez celles que vous voulez, ou passez.'),
      inputs.length
        ? h(
            'div',
            { class: 'card pad stack' },
            inputs.map(({ t, inp }) => field(`${t.name}${t.unit ? ` (${t.unit})` : ''}`, inp)),
          )
        : h('p', { class: 'muted' }, 'Aucune mesure créée pour l’instant.'),
      addButton('Nouvelle mesure', newMeasure),
    ],
    dock: [
      h('button', { type: 'button', class: 'btn btn-secondary btn-huge', onclick: () => finish(false) }, 'Passer'),
      h('button', { type: 'button', class: 'btn btn-primary btn-huge', onclick: () => finish(true) }, 'Enregistrer'),
    ],
  };
}

function readMeasures(inputs) {
  const out = [];
  for (const { t, inp } of inputs) {
    const v = parseNum(inp.value);
    if (v === null) continue;
    if (Number.isNaN(v)) throw new Error(`Valeur illisible pour « ${t.name} ».`);
    out.push({ typeId: t.id, value: v });
  }
  return out;
}

// ---------- Saisie après coup / modification ----------

export function cardioForm(entry) {
  const editing = !!entry;
  const acts = itemsOf('cardio');
  if (editing && !acts.some((a) => a.id === entry.itemId) && item(entry.itemId)) acts.unshift(item(entry.itemId));
  if (!acts.length) {
    toast('Créez d’abord une activité cardio.', { error: true });
    return;
  }
  let itemId = entry?.itemId ?? (acts.some((a) => a.id === selected) ? selected : acts[0].id);
  const actGrid = h('div', { class: 'choice-grid small' });
  const drawActs = () =>
    actGrid.replaceChildren(
      ...acts.map((a) =>
        h(
          'button',
          {
            type: 'button',
            class: 'choice' + (a.id === itemId ? ' selected' : ''),
            onclick: () => {
              itemId = a.id;
              drawActs();
            },
          },
          choiceContent(a),
        ),
      ),
    );
  drawActs();

  const when = dateTimeInput(entry?.at ?? Date.now() - 3600 * 1000);
  const totalMin = entry ? Math.round(entry.durationSec / 60) : null;
  const hours = numInput({ value: entry ? Math.floor(totalMin / 60) : null, integer: true, placeholder: '0' });
  const mins = numInput({ value: entry ? totalMin % 60 : null, integer: true, placeholder: '30' });
  const intensity = intensityRow(entry?.intensity ?? null);

  const types = itemsOf('cardioMeasure');
  for (const m of entry?.measures || []) {
    if (!types.some((t) => t.id === m.typeId) && item(m.typeId)) types.push(item(m.typeId));
  }
  const inputs = types.map((t) => {
    const existing = entry?.measures?.find((m) => m.typeId === t.id);
    return { t, inp: numInput({ value: existing ? existing.value : null }) };
  });

  const save = safe(async () => {
    const at = fromInputDT(when.value);
    if (!Number.isFinite(at)) throw new Error('Date et heure de début illisibles.');
    const hh = parseNum(hours.value) ?? 0;
    const mm = parseNum(mins.value) ?? 0;
    if (!isNum(hh) || !isNum(mm) || hh < 0 || mm < 0) throw new Error('Durée illisible.');
    let durationSec = Math.round(hh * 3600 + mm * 60);
    if (durationSec <= 0) throw new Error('Indiquez la durée de la séance.');
    // Si la durée affichée n'a pas changé, on garde la durée exacte à la seconde.
    if (editing && Math.round(durationSec / 60) === totalMin) durationSec = entry.durationSec;
    const v = intensity.getValue();
    if (!v) throw new Error('Choisissez l’intensité ressentie.');
    const measures = readMeasures(inputs);
    await putEntry({ ...(entry || { id: newId(), kind: 'cardio' }), itemId, at, durationSec, intensity: v, measures });
    buzz(40);
    await sheet.close();
    toast(editing ? 'Séance modifiée.' : 'Séance enregistrée.');
    refresh();
  });

  const del = safe(async () => {
    if (!(await confirmDialog('Supprimer cette séance de cardio ?', { ok: 'Supprimer', danger: true }))) return;
    await commit([{ delEntry: entry.id }]);
    await sheet.close();
    toast('Séance supprimée.');
    refresh();
  });

  const sheet = openSheet({
    title: editing ? 'Modifier la séance' : 'Séance faite après coup',
    content: [
      field('Activité', actGrid),
      field('Début', when),
      field('Durée', h('div', { class: 'grid-2 inline-units' }, h('label', { class: 'unit-input' }, hours, h('span', 'h')), h('label', { class: 'unit-input' }, mins, h('span', 'min')))),
      field('Intensité ressentie', intensity),
      inputs.length ? h('div', { class: 'stack' }, sectionLabel('Mesures facultatives'), inputs.map(({ t, inp }) => field(`${t.name}${t.unit ? ` (${t.unit})` : ''}`, inp))) : null,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer')),
      editing && h('button', { type: 'button', class: 'btn btn-link danger', onclick: del }, 'Supprimer cette séance'),
    ],
  });
}

// ---------- Historique ----------

function cardioRow(e) {
  const parts = [fmtTime(e.at), fmtDuration(e.durationSec), e.intensity ? `intensité ${e.intensity}/7` : 'intensité à compléter'];
  for (const m of e.measures || []) parts.push(cardioMeasureText(m, item(m.typeId)));
  return h(
    'button',
    { type: 'button', class: 'row', onclick: () => cardioForm(e) },
    h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, labelOf(item(e.itemId))), h('span', { class: 'row-sub' }, parts.join(' · '))),
    h('span', { class: 'row-date' }, fmtDate(e.at).slice(0, 5)),
  );
}

export function cardioHistory() {
  const list = entriesOf('cardio');
  const total = list.reduce((s, e) => s + (e.durationSec || 0), 0);
  return {
    title: 'Historique cardio',
    back: '#/cardio',
    actions: [{ icon: 'add', label: 'Saisir une séance après coup', onClick: () => cardioForm(null) }],
    body: list.length
      ? [h('p', { class: 'muted' }, `${list.length} séance${list.length > 1 ? 's' : ''} · ${fmtDuration(total)} au total`), dayGroups(list, cardioRow)]
      : emptyState('Aucune séance de cardio enregistrée.'),
  };
}
