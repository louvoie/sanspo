// Musculation : onglets Machines / Poids libres. Toucher un exercice affiche ses réglages habituels,
// un toucher sur Valider enregistre. Une séance = toutes les saisies d'une même journée.

import { h, icon, buzz, toast, safe, openSheet, confirmDialog, pick, field, textArea, numInput, dateTimeInput } from '../ui.js';
import { state, itemsOf, entriesOf, getSetting, commit, newId, item, saveItem } from '../store.js';
import { dayKey, todayKey, fmtDate, fmtTime, fmtDateTime, fmtKey, fromInputDT, dayLabel } from '../time.js';
import {
  weightOptions,
  strengthDefaults,
  strengthSummary,
  fmtWeight,
  fmtReps,
  fmtNum,
  parseNum,
  markCode,
  markSign,
  nextSign,
  signGlyph,
  setLines,
  nextFeel,
  FEELS,
  BODYWEIGHT,
} from '../model.js';
import { refresh } from '../nav.js';
import { lineChart } from '../charts.js';
import { editItem, emptyState, dayGroups, addButton, orderLink, labelOf, editable, editHint, deleteWithUndo } from './common.js';

const TAB_KEY = 'muscuTab';
let expandedId = null;
let draft = null;
let scrollToOpen = false;

const TABS = ['machines', 'libres', 'seance'];
const SESSION_KEY = 'muscuSession';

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

function storedTab() {
  const t = lsGet(TAB_KEY);
  return TABS.includes(t) ? t : 'machines';
}

const exEntries = (exId) => entriesOf('strength', (e) => e.itemId === exId);

// ---------- Brouillon de saisie ----------

const padTo = (arr, n) => {
  const out = (arr || []).slice(0, n);
  while (out.length < n) out.push('');
  return out;
};

function draftFromEntry(e) {
  return {
    entryId: e.id,
    at: e.at,
    weight: e.weight,
    sets: e.sets,
    reps: e.reps,
    signs: padTo((e.marks || []).map(markSign), e.sets),
    feel: padTo(e.feel, e.sets),
    note: e.note || '',
  };
}

function makeDraft(ex) {
  const list = exEntries(ex.id);
  const today = todayKey();
  const todayEntry = list.find((e) => dayKey(e.at) === today);
  if (todayEntry) return draftFromEntry(todayEntry);
  const d = strengthDefaults(ex, list, getSetting('freeWeights'));
  // Repères et ressentis repartent toujours de zéro : seuls poids, séries et répétitions sont repris.
  return { entryId: null, at: null, weight: d.weight, sets: d.sets, reps: d.reps, signs: Array(d.sets).fill(''), feel: Array(d.sets).fill(''), note: '' };
}

/** Enregistre un brouillon. Renvoie false si l'utilisatrice a renoncé. */
async function saveStrength(ex, d) {
  if (d.weight == null) throw new Error('Choisissez un poids.');
  const at = d.at ?? Date.now();
  const day = dayKey(at);
  const ops = [];
  const sameDay = exEntries(ex.id).filter((e) => e.id !== d.entryId && dayKey(e.at) === day);
  if (sameDay.length) {
    const ok = await confirmDialog(`Une saisie existe déjà pour « ${ex.name} » le ${fmtKey(day)} (un seul poids par exercice et par séance). La remplacer ?`, {
      ok: 'Remplacer',
      danger: true,
    });
    if (!ok) return false;
    for (const e of sameDay) ops.push({ delEntry: e.id });
  }
  const signs = padTo(d.signs, d.sets);
  const feel = padTo(d.feel, d.sets);
  const previous = d.entryId ? state.entries.get(d.entryId) : null;
  ops.push({
    entry: {
      ...(previous || { id: newId(), kind: 'strength' }),
      itemId: ex.id,
      at,
      weight: d.weight,
      sets: d.sets,
      reps: d.reps,
      marks: signs.map((s) => markCode(s, d.reps)),
      feel,
      note: d.note.trim(),
    },
  });
  await commit(ops);
  buzz(50);
  return true;
}

// ---------- Éditeur (carte dépliée ou panneau de modification) ----------

function strengthEditor(ex, d, { onSave, onDelete }) {
  const root = h('div', { class: 'strength-editor' });
  const opts = weightOptions(ex, getSetting('freeWeights'));

  const chooseWeight = async () => {
    const options = [...opts.map((w) => ({ value: w, label: fmtNum(w) })), { value: BODYWEIGHT, label: 'Poids du corps', wide: true }];
    const v = await pick({ title: `Poids — ${ex.name}`, options, current: d.weight, cols: 4 });
    if (v !== undefined) {
      d.weight = v;
      draw();
    }
  };

  const otherNumber = (label, max) => (choose) => {
    const inp = numInput({ integer: true, placeholder: label });
    return h(
      'div',
      { class: 'pick-other' },
      inp,
      h(
        'button',
        {
          type: 'button',
          class: 'btn',
          onclick: () => {
            const n = parseNum(inp.value);
            if (!Number.isInteger(n) || n < 1 || n > max) {
              toast(`Nombre entier entre 1 et ${max}.`, { error: true });
              return;
            }
            choose(n);
          },
        },
        'OK',
      ),
    );
  };

  const chooseSets = async () => {
    const options = [3, 4, 5].map((n) => ({ value: n, label: String(n) }));
    if (!options.some((o) => o.value === d.sets)) {
      options.push({ value: d.sets, label: String(d.sets) });
      options.sort((a, b) => a.value - b.value);
    }
    const v = await pick({ title: 'Nombre de séries', options, current: d.sets, cols: options.length, footer: otherNumber('Autre nombre', 50) });
    if (v !== undefined) {
      d.sets = v;
      d.signs = padTo(d.signs, v);
      d.feel = padTo(d.feel, v);
      draw();
    }
  };

  const chooseReps = async () => {
    const options = [{ value: 'instinct', label: 'Instinct (non comptées)', wide: true }, ...Array.from({ length: 15 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))];
    if (typeof d.reps === 'number' && d.reps > 15) options.push({ value: d.reps, label: String(d.reps) });
    const v = await pick({ title: 'Répétitions', options, current: d.reps, cols: 5, footer: otherNumber('Autre nombre', 500) });
    if (v !== undefined) {
      d.reps = v;
      draw();
    }
  };

  const chooseDate = () => {
    const inp = dateTimeInput(d.at ?? Date.now());
    const s = openSheet({
      title: 'Date et heure de la saisie',
      content: [
        field('Date et heure', inp),
        h(
          'div',
          { class: 'btn-row' },
          h(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: async () => {
                d.at = null;
                await s.close();
                draw();
              },
            },
            'Maintenant',
          ),
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary',
              onclick: async () => {
                const ts = fromInputDT(inp.value);
                if (!Number.isFinite(ts)) return toast('Date illisible.', { error: true });
                d.at = ts;
                await s.close();
                draw();
              },
            },
            'OK',
          ),
        ),
      ],
    });
  };

  let noteOpen = !!d.note;

  function draw() {
    const instinct = d.reps === 'instinct';
    const legend = instinct ? '+ série plus longue · − série plus courte' : '+ tenté plus lourd · − a dû baisser le poids';
    const noteBox = noteOpen
      ? (() => {
          const ta = textArea({ value: d.note, placeholder: 'Difficultés rencontrées (facultatif)', rows: 2 });
          ta.addEventListener('input', () => {
            d.note = ta.value;
          });
          return field('Note de séance', ta);
        })()
      : h(
          'button',
          {
            type: 'button',
            class: 'btn btn-link left',
            onclick: () => {
              noteOpen = true;
              draw();
              root.querySelector('textarea')?.focus();
            },
          },
          icon('add'),
          'Note de séance',
        );

    root.replaceChildren(
      h(
        'div',
        { class: 'value-row' },
        valueBtn('Poids', fmtWeight(d.weight), chooseWeight),
        valueBtn('Séries', String(d.sets), chooseSets),
        valueBtn('Répétitions', fmtReps(d.reps), chooseReps),
      ),
      h('div', { class: 'marks-head' }, h('span', 'Repères par série'), h('span', { class: 'hint' }, legend)),
      h(
        'div',
        { class: 'pastilles' },
        d.signs.map((s, i) =>
          h(
            'button',
            {
              type: 'button',
              class: `pastille ${s === '+' ? 'plus' : s === '-' ? 'minus' : ''}`,
              'aria-label': `Série ${i + 1} : ${s === '+' ? 'plus' : s === '-' ? 'moins' : 'neutre'}`,
              onclick: () => {
                d.signs[i] = nextSign(s);
                buzz(12);
                draw();
              },
            },
            h('span', { class: 'pastille-n' }, String(i + 1)),
            h('span', { class: 'pastille-s' }, signGlyph(s) || '·'),
          ),
        ),
      ),
      h('div', { class: 'marks-head' }, h('span', 'Ressenti par série'), h('span', { class: 'hint' }, 'Normal → Facile → Difficile · non touché = non évalué')),
      h(
        'div',
        { class: 'pastilles' },
        d.feel.map((f, i) =>
          h(
            'button',
            {
              type: 'button',
              class: `feel ${f}`,
              'aria-label': `Série ${i + 1} : ${FEELS[f] ? FEELS[f].label : 'non évaluée'}`,
              onclick: () => {
                d.feel[i] = nextFeel(f);
                buzz(12);
                draw();
              },
            },
            h('span', { class: 'pastille-n' }, String(i + 1)),
            h('span', { class: 'feel-s' }, FEELS[f] ? FEELS[f].short : '·'),
          ),
        ),
      ),
      noteBox,
      h(
        'div',
        { class: 'date-line' },
        h('span', d.at == null ? 'Date : maintenant' : `Date : ${fmtDateTime(d.at)}`),
        h('button', { type: 'button', class: 'btn btn-link', onclick: chooseDate }, 'Changer'),
      ),
      h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: onSave }, icon('check'), d.entryId ? 'Enregistrer' : 'Valider'),
      d.entryId && onDelete ? h('button', { type: 'button', class: 'btn btn-link danger', onclick: onDelete }, 'Supprimer cette saisie') : null,
    );
  }
  draw();
  return root;
}

function valueBtn(label, value, onClick) {
  return h(
    'button',
    { type: 'button', class: 'value-btn', onclick: onClick },
    h('span', { class: 'value-label' }, label),
    h('span', { class: 'value-val' + (value.length > 8 ? ' long' : '') }, value),
  );
}

// ---------- Note « Information » ----------

function infoSheet(ex) {
  let editing = !ex.info;
  const body = h('div');
  const draw = () => {
    if (editing) {
      const ta = textArea({ value: ex.info || '', placeholder: 'Collez ici les conseils d’exécution de Claude coach.', rows: 10, maxlength: 20000 });
      body.replaceChildren(
        ta,
        h(
          'div',
          { class: 'sheet-actions' },
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary btn-big',
              onclick: safe(async () => {
                const next = { ...item(ex.id), info: ta.value.trim() };
                await saveItem(next);
                ex = next;
                toast('Information enregistrée.');
                editing = false;
                draw();
                refresh();
              }),
            },
            'Enregistrer',
          ),
        ),
      );
    } else {
      body.replaceChildren(
        h('div', { class: 'info-text' }, ex.info),
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-secondary mt',
            onclick: () => {
              editing = true;
              draw();
            },
          },
          icon('edit'),
          'Modifier',
        ),
      );
    }
  };
  draw();
  openSheet({ title: `Information — ${ex.name}`, content: body });
}

// ---------- Écran principal ----------

function exerciseCard(ex, showTab = false) {
  const isOpen = expandedId === ex.id;
  const list = exEntries(ex.id);
  const today = todayKey();
  const doneToday = list.find((e) => dayKey(e.at) === today);
  const summary = strengthSummary(doneToday || strengthDefaults(ex, list, getSetting('freeWeights')));

  const toggle = () => {
    if (expandedId === ex.id) {
      expandedId = null;
      draft = null;
    } else {
      expandedId = ex.id;
      draft = makeDraft(ex);
      scrollToOpen = true;
    }
    refresh();
  };

  const onSave = safe(async () => {
    if (await saveStrength(ex, draft)) {
      toast(`${ex.name} : enregistré.`);
      expandedId = null;
      draft = null;
      refresh();
    }
  });

  const onDelete = safe(async () => {
    if (!(await confirmDialog(`Supprimer la saisie de « ${ex.name} » ?`, { ok: 'Supprimer', danger: true }))) return;
    const removed = state.entries.get(draft.entryId);
    expandedId = null;
    draft = null;
    await deleteWithUndo(removed, 'Saisie supprimée.');
  });

  // Validation en un toucher, sans déplier : réglages habituels, séries neutres et non évaluées.
  const quickValidate = safe(async (ev) => {
    ev.currentTarget.disabled = true;
    const d = makeDraft(ex);
    if (await saveStrength(ex, d)) {
      const saved = exEntries(ex.id)[0];
      toast(`${ex.name} : ${strengthSummary(d)} enregistré.`, {
        action: 'Annuler',
        onAction: safe(async () => {
          await commit([{ delEntry: saved.id }]);
          toast('Saisie annulée.');
          refresh();
        }),
      });
      refresh();
    }
  });

  return h(
    'div',
    { class: 'card ex-card' + (isOpen ? ' open' : '') + (doneToday ? ' done' : ''), 'data-ex': ex.id },
    h(
      'div',
      { class: 'ex-head' },
      editable(
        h(
          'button',
          { type: 'button', class: 'ex-main', 'aria-expanded': String(isOpen), onclick: toggle },
          h(
            'span',
            { class: 'ex-name' },
            ex.icon ? h('span', { class: 'ex-icon', 'aria-hidden': 'true' }, ex.icon) : null,
            h('span', ex.name),
            doneToday ? icon('check', 'ex-check') : null,
          ),
          h(
            'span',
            { class: 'ex-defaults' },
            (showTab ? (ex.tab === 'free' ? 'Poids libres · ' : 'Machine · ') : '') + (doneToday ? `Fait aujourd’hui · ${summary}` : summary),
          ),
        ),
        ex,
      ),
      !isOpen && !doneToday
        ? h(
            'button',
            { type: 'button', class: 'quick-btn', 'aria-label': `Valider ${ex.name} avec les réglages habituels`, title: 'Valider tel quel', onclick: quickValidate },
            icon('check'),
          )
        : null,
      h(
        'button',
        { type: 'button', class: 'info-btn' + (ex.info ? ' has-info' : ''), 'aria-label': `Information sur ${ex.name}`, onclick: () => infoSheet(ex) },
        'i',
      ),
    ),
    isOpen ? strengthEditor(ex, draft, { onSave, onDelete }) : null,
    isOpen
      ? h(
          'div',
          { class: 'ex-links' },
          h('a', { class: 'link-small', href: `#/muscu/exercice/${ex.id}` }, icon('history'), 'Historique'),
          h(
            'button',
            { type: 'button', class: 'btn btn-link', onclick: async () => (await editItem('exercise', item(ex.id))) && refresh() },
            icon('edit'),
            'Nom, icône, poids',
          ),
        )
      : null,
  );
}

/** Onglet Séance : séances types composées d'exercices machines et poids libres. */
function sessionBlock() {
  const sessions = itemsOf('session');
  let selId = lsGet(SESSION_KEY);
  if (!sessions.some((s) => s.id === selId)) selId = sessions[0]?.id ?? null;
  const sel = sessions.find((s) => s.id === selId);

  const newSession = async () => {
    const it = await editItem('session');
    if (it) {
      lsSet(SESSION_KEY, it.id);
      refresh();
    }
  };
  const editSession = async () => {
    if (await editItem('session', item(sel.id))) refresh();
  };

  if (!sessions.length) {
    return {
      list: [],
      body: emptyState('Composez vos séances types (ex. : Jambes, Haut du corps) avec vos exercices sur machine et en poids libres.', 'Créer une séance', newSession),
    };
  }

  const list = (sel?.exerciseIds || []).map((id) => item(id)).filter((e) => e && e.kind === 'exercise' && !e.archived);
  return {
    list,
    body: [
      h(
        'div',
        { class: 'chips session-chips' },
        sessions.map((s) =>
          editable(
            h(
              'button',
              {
                type: 'button',
                class: 'chip' + (s.id === selId ? ' selected' : ''),
                onclick: () => {
                  lsSet(SESSION_KEY, s.id);
                  buzz(10);
                  refresh();
                },
              },
              labelOf(s),
            ),
            s,
          ),
        ),
        h('button', { type: 'button', class: 'chip', onclick: newSession, 'aria-label': 'Nouvelle séance' }, '＋'),
      ),
      list.length
        ? h('div', { class: 'stack mt' }, list.map((ex) => exerciseCard(ex, true)))
        : emptyState('Cette séance ne contient encore aucun exercice.', 'Ajouter des exercices', editSession),
      list.length ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: editSession }, icon('edit'), 'Modifier la séance (exercices, ordre, nom)') : null,
    ],
  };
}

export function muscuMain(tabParam) {
  const tab = TABS.includes(tabParam) ? tabParam : storedTab();
  lsSet(TAB_KEY, tab);
  const kind = tab === 'machines' ? 'machine' : 'free';
  const session = tab === 'seance' ? sessionBlock() : null;
  const list = session ? session.list : itemsOf('exercise').filter((e) => (e.tab || 'machine') === kind);
  if (expandedId && !list.some((e) => e.id === expandedId)) {
    expandedId = null;
    draft = null;
  }
  const doneCount = entriesOf('strength', (e) => dayKey(e.at) === todayKey()).length;

  const newExercise = async () => {
    const it = await editItem('exercise', null, { tab: kind });
    if (it) {
      if ((it.tab === 'machine') !== (kind === 'machine')) location.hash = it.tab === 'machine' ? '#/muscu/machines' : '#/muscu/libres';
      else refresh();
    }
  };

  const tabLink = (id, label) => h('a', { class: 'tab' + (tab === id ? ' active' : ''), href: `#/muscu/${id}` }, label);

  const exerciseBody = [
    list.length
      ? h('div', { class: 'stack' }, list.map((ex) => exerciseCard(ex)))
      : emptyState(
          kind === 'machine' ? 'Aucun exercice sur machine. Créez le premier, avec les poids disponibles de la machine.' : 'Aucun exercice en poids libres pour l’instant.',
          'Créer un exercice',
          newExercise,
        ),
    list.length ? addButton('Nouvel exercice', newExercise) : null,
    list.length ? editHint() : null,
    list.length > 1 ? h('div', { class: 'center mt' }, orderLink('exercise', `muscu/${tab}`)) : null,
  ];

  return {
    title: 'Musculation',
    actions: [
      { icon: 'history', label: 'Historique des séances', href: '#/muscu/historique' },
      tab === 'seance'
        ? { icon: 'list', label: 'Gérer les séances types', href: `#/listes/session?retour=${encodeURIComponent('muscu/seance')}` }
        : { icon: 'list', label: 'Gérer les exercices', href: `#/listes/exercise?retour=${encodeURIComponent('muscu/' + tab)}` },
    ],
    body: [
      h('div', { class: 'tabs' }, tabLink('machines', 'Machines'), tabLink('libres', 'Poids libres'), tabLink('seance', 'Séance')),
      doneCount ? h('p', { class: 'muted small' }, `Séance du jour : ${doneCount} exercice${doneCount > 1 ? 's' : ''} enregistré${doneCount > 1 ? 's' : ''}.`) : null,
      session ? session.body : exerciseBody,
    ],
    mounted: () => {
      if (scrollToOpen && expandedId) {
        scrollToOpen = false;
        document.querySelector(`[data-ex="${expandedId}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    },
  };
}

// ---------- Historique ----------

function marksAndNote(e) {
  return [
    ...setLines(e).map((l) => h('span', { class: 'row-note' }, l)),
    e.note ? h('span', { class: 'row-note' }, `Difficultés : ${e.note}`) : null,
  ];
}

function editStrengthSheet(e) {
  const ex = item(e.itemId);
  if (!ex) return;
  const d = draftFromEntry(e);
  const sheet = openSheet({
    title: `${ex.name} — ${fmtDate(e.at)}`,
    content: strengthEditor(ex, d, {
      onSave: safe(async () => {
        if (await saveStrength(ex, d)) {
          await sheet.close();
          toast('Saisie modifiée.');
          refresh();
        }
      }),
      onDelete: safe(async () => {
        if (!(await confirmDialog('Supprimer cette saisie ?', { ok: 'Supprimer', danger: true }))) return;
        await sheet.close();
        await deleteWithUndo(e, 'Saisie supprimée.');
      }),
    }),
  });
}

function strengthRow(e, withName = true) {
  return h(
    'button',
    { type: 'button', class: 'row', onclick: () => editStrengthSheet(e) },
    h(
      'span',
      { class: 'row-text' },
      h('span', { class: 'row-title' }, withName ? labelOf(item(e.itemId)) : fmtDate(e.at)),
      h('span', { class: 'row-sub' }, `${strengthSummary(e)}${withName ? '' : ` · ${fmtTime(e.at)}`}`),
      marksAndNote(e),
    ),
  );
}

export function muscuHistory() {
  const list = entriesOf('strength');
  return {
    title: 'Séances de musculation',
    back: `#/muscu/${storedTab()}`,
    actions: [],
    body: list.length ? dayGroups(list, (e) => strengthRow(e, true), { title: (k) => `Séance — ${dayLabel(k)}` }) : emptyState('Aucune séance enregistrée.'),
  };
}

export function exerciseHistory(id) {
  const ex = item(id);
  if (!ex) return { title: 'Exercice introuvable', back: '#/muscu', body: emptyState('Cet exercice n’existe plus.') };
  const list = exEntries(id);
  return {
    title: ex.name,
    back: `#/muscu/${ex.tab === 'free' ? 'libres' : 'machines'}`,
    actions: [
      { icon: 'edit', label: 'Modifier l’exercice', onClick: async () => (await editItem('exercise', ex)) && refresh() },
    ],
    body: [
      h(
        'button',
        { type: 'button', class: 'btn btn-secondary', onclick: () => infoSheet(item(id)) },
        h('span', { class: 'info-btn inline' + (ex.info ? ' has-info' : '') }, 'i'),
        ex.info ? 'Voir la note Information' : 'Ajouter une note Information',
      ),
      lineChart({
        title: 'Évolution du poids',
        unit: 'kg',
        series: [{ name: 'Poids', points: list.filter((e) => typeof e.weight === 'number').map((e) => ({ x: e.at, y: e.weight })) }],
      }),
      list.length ? h('div', { class: 'card list mt' }, list.map((e) => strengthRow(e, false))) : emptyState('Aucune saisie pour cet exercice.'),
    ],
  };
}
