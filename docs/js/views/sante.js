// Santé : symptômes (saisie en un toucher, comptage), traitements (prise, période, au long cours),
// mesures et analyses (valeurs simples, tension artérielle, bilan sanguin).

import { h, icon, buzz, toast, safe, openSheet, confirmDialog, field, numInput, textArea, dateTimeInput, dateInput, segmented } from '../ui.js';
import { itemsOf, entriesOf, commit, putEntry, newId, item } from '../store.js';
import { dayKey, todayKey, addDays, fmtKey, fmtDate, fmtTime, fmtDateTime, fromInputDT, keyToTs, isKey, weekStart } from '../time.js';
import { lineChart, barChart } from '../charts.js';
import { parseNum, isNum, treatmentActiveOn, treatmentLabel, measureValueText, refText, isOut, refsFor } from '../model.js';
import { refresh, go } from '../nav.js';
import {
  editItem,
  emptyState,
  dayGroups,
  sectionLabel,
  addButton,
  row,
  orderLink,
  choiceContent,
  labelOf,
  editable,
  editHint,
  deleteWithUndo,
  measureCategory,
} from './common.js';

const SUB_KEY = 'santeTab';

function storedSub() {
  try {
    const v = localStorage.getItem(SUB_KEY);
    return ['symptomes', 'traitements', 'mesures'].includes(v) ? v : 'symptomes';
  } catch {
    return 'symptomes';
  }
}

export function santeMain(sub) {
  const tab = ['symptomes', 'traitements', 'mesures'].includes(sub) ? sub : storedSub();
  try {
    localStorage.setItem(SUB_KEY, tab);
  } catch {
    /* préférence d'affichage seulement */
  }
  const tabs = h(
    'div',
    { class: 'tabs' },
    [
      ['symptomes', 'Symptômes'],
      ['traitements', 'Traitements'],
      ['mesures', 'Mesures'],
    ].map(([k, label]) => h('a', { class: 'tab' + (k === tab ? ' active' : ''), href: `#/sante/${k}` }, label)),
  );
  const view = tab === 'traitements' ? treatmentsBody() : tab === 'mesures' ? measuresBody() : symptomsBody();
  return { title: 'Santé', ...view, body: [tabs, view.body] };
}

// =====================================================================
// Symptômes
// =====================================================================

const period = { mode: '7', from: null, to: null };

function periodRange() {
  const t = todayKey();
  if (period.mode === '30') return [addDays(t, -29), t];
  if (period.mode === 'custom' && isKey(period.from) && isKey(period.to)) {
    return period.from <= period.to ? [period.from, period.to] : [period.to, period.from];
  }
  return [addDays(t, -6), t];
}

export function symptomForm(entry) {
  const when = dateTimeInput(entry.at);
  const note = textArea({ value: entry.note || '', placeholder: 'Facultatif', rows: 3 });
  const save = safe(async () => {
    const at = fromInputDT(when.value);
    if (!Number.isFinite(at)) throw new Error('Date illisible.');
    await putEntry({ ...entry, at, note: note.value.trim() });
    await sheet.close();
    toast('Occurrence modifiée.');
    refresh();
  });
  const del = safe(async () => {
    if (!(await confirmDialog('Supprimer cette occurrence ?', { ok: 'Supprimer', danger: true }))) return;
    await sheet.close();
    await deleteWithUndo(entry, 'Occurrence supprimée.');
  });
  const sheet = openSheet({
    title: labelOf(item(entry.itemId)),
    content: [
      field('Date et heure', when),
      field('Note', note),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer')),
      h('button', { type: 'button', class: 'btn btn-link danger', onclick: del }, 'Supprimer cette occurrence'),
    ],
  });
}

function symptomsBody() {
  const syms = itemsOf('symptom');
  const t = todayKey();
  const from7 = addDays(t, -6);
  const all = entriesOf('symptom');
  const count7 = new Map();
  for (const e of all) if (dayKey(e.at) >= from7) count7.set(e.itemId, (count7.get(e.itemId) || 0) + 1);

  const record = safe(async (s) => {
    const entry = { id: newId(), kind: 'symptom', itemId: s.id, at: Date.now(), note: '' };
    await putEntry(entry);
    buzz(60);
    toast(`${s.name} noté à ${fmtTime(entry.at)}.`, { action: 'Modifier', onAction: () => symptomForm(entry) });
    refresh();
  });

  const newSymptom = async () => {
    const it = await editItem('symptom');
    if (it) refresh();
  };

  // Comptage sur la période choisie
  const [from, to] = periodRange();
  const counts = new Map();
  for (const e of all) {
    const k = dayKey(e.at);
    if (k >= from && k <= to) counts.set(e.itemId, (counts.get(e.itemId) || 0) + 1);
  }
  const countRows = itemsOf('symptom', { archived: 'all' })
    .filter((s) => !s.archived || counts.get(s.id))
    .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0) || a.name.localeCompare(b.name, 'fr'));

  const seg = segmented(
    [
      { value: '7', label: '7 jours' },
      { value: '30', label: '30 jours' },
      { value: 'custom', label: 'Période' },
    ],
    period.mode,
    (v) => {
      period.mode = v;
      if (v === 'custom' && !period.from) {
        period.from = addDays(t, -13);
        period.to = t;
      }
      refresh();
    },
  );
  let custom = null;
  if (period.mode === 'custom') {
    const a = dateInput(period.from);
    const b = dateInput(period.to);
    a.addEventListener('change', () => {
      period.from = a.value;
      refresh();
    });
    b.addEventListener('change', () => {
      period.to = b.value;
      refresh();
    });
    custom = h('div', { class: 'grid-2' }, field('Du', a), field('Au', b));
  }

  return {
    actions: [{ icon: 'list', label: 'Gérer les symptômes', href: '#/listes/symptom?retour=sante%2Fsymptomes' }],
    body: [
      sectionLabel('Noter un symptôme', syms.length > 1 ? orderLink('symptom', 'sante/symptomes') : null),
      syms.length
        ? h(
            'div',
            { class: 'choice-grid' },
            syms.map((s) =>
              editable(
                h(
                  'button',
                  { type: 'button', class: 'choice tap', onclick: () => record(s) },
                  choiceContent(s, `${count7.get(s.id) || 0} sur 7 jours`),
                ),
                s,
              ),
            ),
          )
        : emptyState('Aucun symptôme pour l’instant. Chaque symptôme créé devient une catégorie comptée.', 'Créer un symptôme', newSymptom),
      syms.length ? addButton('Nouveau symptôme', newSymptom) : null,
      syms.length ? editHint() : null,
      sectionLabel('Comptage'),
      seg,
      custom,
      h('p', { class: 'muted small' }, `Du ${fmtKey(from)} au ${fmtKey(to)}`),
      countRows.length
        ? h(
            'div',
            { class: 'card list' },
            countRows.map((s) =>
              row({
                title: labelOf(s) + (s.archived ? ' (archivé)' : ''),
                right: h('span', { class: 'count' }, String(counts.get(s.id) || 0)),
                href: `#/sante/symptome/${s.id}?du=${from}&au=${to}`,
              }),
            ),
          )
        : null,
    ],
  };
}

/** Occurrences par semaine (lundi → dimanche) sur les 12 dernières semaines. */
function symptomWeeks(id) {
  const all = entriesOf('symptom', (e) => e.itemId === id);
  if (!all.length) return null;
  const first = weekStart(todayKey());
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(first, -7 * (11 - i)));
  const counts = new Map(weeks.map((w) => [w, 0]));
  for (const e of all) {
    const w = weekStart(dayKey(e.at));
    if (counts.has(w)) counts.set(w, counts.get(w) + 1);
  }
  return barChart({
    title: 'Par semaine (12 dernières semaines)',
    unitLabel: 'fois',
    bars: weeks.map((w) => ({ label: fmtKey(w).slice(0, 5), detail: `Semaine du ${fmtKey(w)}`, value: counts.get(w) })),
  });
}

export function symptomDetail(id, query) {
  const s = item(id);
  if (!s) return { title: 'Symptôme introuvable', back: '#/sante/symptomes', body: emptyState('Ce symptôme n’existe plus.') };
  const from = isKey(query.get('du')) ? query.get('du') : null;
  const to = isKey(query.get('au')) ? query.get('au') : null;
  const list = entriesOf('symptom', (e) => {
    if (e.itemId !== id) return false;
    const k = dayKey(e.at);
    return (!from || k >= from) && (!to || k <= to);
  });
  const occRow = (e) =>
    h(
      'button',
      { type: 'button', class: 'row', onclick: () => symptomForm(e) },
      h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, fmtTime(e.at)), e.note ? h('span', { class: 'row-note' }, e.note) : null),
    );
  return {
    title: s.name,
    back: '#/sante/symptomes',
    actions: [{ icon: 'edit', label: 'Renommer ou archiver', onClick: async () => (await editItem('symptom', s)) && refresh() }],
    body: [
      h(
        'p',
        { class: 'summary' },
        h('strong', String(list.length)),
        ` occurrence${list.length > 1 ? 's' : ''} ${from ? `du ${fmtKey(from)} au ${fmtKey(to)}` : 'au total'}`,
      ),
      from ? h('a', { class: 'link-small', href: `#/sante/symptome/${id}` }, 'Voir tout l’historique') : null,
      symptomWeeks(id),
      list.length ? dayGroups(list, occRow) : emptyState('Aucune occurrence sur cette période.'),
    ],
  };
}

// =====================================================================
// Traitements
// =====================================================================

function describeTreatment(e) {
  if (e.mode === 'once') return `Prise le ${fmtDateTime(e.at)}`;
  if (e.mode === 'period') return `Période du ${fmtKey(e.start)} au ${fmtKey(e.end)}`;
  return e.end ? `Au long cours, du ${fmtKey(e.start)} au ${fmtKey(e.end)}` : `Au long cours depuis le ${fmtKey(e.start)}`;
}

export function treatmentForm(entry, itemId) {
  const editing = !!entry;
  const tid = entry?.itemId ?? itemId;
  const tr = item(tid);
  let mode = entry?.mode ?? 'once';
  const when = dateTimeInput(entry?.mode === 'once' ? entry.at : Date.now());
  const start = dateInput(entry?.start ?? todayKey());
  const end = dateInput(entry?.end ?? '');
  const quick = h(
    'div',
    { class: 'chips' },
    [3, 5, 7, 10, 14, 30].map((n) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chip',
          onclick: () => {
            const s = isKey(start.value) ? start.value : todayKey();
            end.value = addDays(s, n - 1);
          },
        },
        `${n} j`,
      ),
    ),
  );
  const onceBox = h('div', field('Date et heure de la prise', when));
  const endLabel = h('span', { class: 'field-label' });
  const rangeBox = h(
    'div',
    { class: 'stack' },
    field('Début', start),
    h('label', { class: 'field' }, endLabel, end),
    quick,
  );
  const sync = () => {
    onceBox.hidden = mode !== 'once';
    rangeBox.hidden = mode === 'once';
    endLabel.textContent = mode === 'period' ? 'Fin' : 'Fin (facultative, à ajouter plus tard)';
    quick.hidden = mode !== 'period';
  };
  const seg = segmented(
    [
      { value: 'once', label: 'Une prise' },
      { value: 'period', label: 'Période' },
      { value: 'ongoing', label: 'Au long cours' },
    ],
    mode,
    (v) => {
      mode = v;
      sync();
    },
  );
  sync();

  const save = safe(async () => {
    let data;
    if (mode === 'once') {
      const at = fromInputDT(when.value);
      if (!Number.isFinite(at)) throw new Error('Date illisible.');
      data = { mode, at, start: null, end: null };
    } else {
      if (!isKey(start.value)) throw new Error('Indiquez la date de début.');
      const e = end.value || null;
      if (mode === 'period' && !isKey(e)) throw new Error('Indiquez la date de fin de la période.');
      if (e && e < start.value) throw new Error('La fin est avant le début.');
      data = { mode, at: keyToTs(start.value), start: start.value, end: e };
    }
    await putEntry({ ...(entry || { id: newId(), kind: 'treatment' }), itemId: tid, ...data });
    buzz(40);
    await sheet.close();
    toast(editing ? 'Traitement modifié.' : 'Traitement enregistré.');
    refresh();
  });

  const del = safe(async () => {
    if (!(await confirmDialog('Supprimer cette saisie de traitement ?', { ok: 'Supprimer', danger: true }))) return;
    await sheet.close();
    await deleteWithUndo(entry, 'Saisie supprimée.');
  });

  const sheet = openSheet({
    title: treatmentLabel(tr),
    content: [
      field('Forme', seg),
      onceBox,
      rangeBox,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer')),
      editing && h('button', { type: 'button', class: 'btn btn-link danger', onclick: del }, 'Supprimer cette saisie'),
      !editing && h('button', { type: 'button', class: 'btn btn-link', onclick: () => go(`#/sante/traitement/${tid}`) }, 'Voir l’historique de ce traitement'),
    ],
  });
}

function addEndSheet(entry) {
  const end = dateInput(todayKey());
  const save = safe(async () => {
    if (!isKey(end.value)) throw new Error('Date illisible.');
    if (end.value < entry.start) throw new Error('La fin est avant le début.');
    await putEntry({ ...entry, end: end.value });
    await sheet.close();
    toast('Fin enregistrée.');
    refresh();
  });
  const sheet = openSheet({
    title: `Fin — ${treatmentLabel(item(entry.itemId))}`,
    content: [
      h('p', { class: 'muted' }, `Commencé le ${fmtKey(entry.start)}.`),
      field('Date de fin', end),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer la fin')),
    ],
  });
}

function treatmentsBody() {
  const t = todayKey();
  const active = entriesOf('treatment', (e) => treatmentActiveOn(e, t));
  const trs = itemsOf('treatment');
  const newTreatment = async () => {
    const it = await editItem('treatment');
    if (it) refresh();
  };
  return {
    actions: [{ icon: 'list', label: 'Gérer les traitements', href: '#/listes/treatment?retour=sante%2Ftraitements' }],
    body: [
      sectionLabel('En cours aujourd’hui'),
      active.length
        ? h(
            'div',
            { class: 'stack' },
            active.map((e) =>
              h(
                'div',
                { class: 'card pad current-tr' },
                h(
                  'button',
                  { type: 'button', class: 'plain', onclick: () => treatmentForm(e) },
                  h('span', { class: 'row-title' }, (item(e.itemId)?.icon ? item(e.itemId).icon + ' ' : '') + treatmentLabel(item(e.itemId))),
                  h('span', { class: 'row-sub' }, describeTreatment(e)),
                ),
                e.mode === 'ongoing' && !e.end ? h('button', { type: 'button', class: 'btn btn-secondary small-btn', onclick: () => addEndSheet(e) }, 'Ajouter une fin') : null,
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Aucun traitement en cours.'),
      sectionLabel('Nouvelle saisie', trs.length > 1 ? orderLink('treatment', 'sante/traitements') : null),
      trs.length
        ? h(
            'div',
            { class: 'choice-grid' },
            trs.map((tr) => editable(h('button', { type: 'button', class: 'choice', onclick: () => treatmentForm(null, tr.id) }, choiceContent(tr, tr.dosage)), tr)),
          )
        : emptyState('Aucun traitement pour l’instant.', 'Créer un traitement', newTreatment),
      trs.length ? addButton('Nouveau traitement', newTreatment) : null,
      trs.length ? editHint() : null,
      trs.length ? sectionLabel('Historiques') : null,
      trs.length
        ? h(
            'div',
            { class: 'card list' },
            itemsOf('treatment', { archived: 'all' })
              .filter((tr) => !tr.archived || entriesOf('treatment', (e) => e.itemId === tr.id).length)
              .map((tr) =>
                row({
                  title: labelOf(tr) + (tr.archived ? ' (archivé)' : ''),
                  sub: `${entriesOf('treatment', (e) => e.itemId === tr.id).length} saisie(s)`,
                  href: `#/sante/traitement/${tr.id}`,
                }),
              ),
          )
        : null,
    ],
  };
}

export function treatmentDetail(id) {
  const tr = item(id);
  if (!tr) return { title: 'Traitement introuvable', back: '#/sante/traitements', body: emptyState('Ce traitement n’existe plus.') };
  const list = entriesOf('treatment', (e) => e.itemId === id);
  const t = todayKey();
  return {
    title: tr.name,
    back: '#/sante/traitements',
    actions: [{ icon: 'edit', label: 'Modifier le traitement', onClick: async () => (await editItem('treatment', tr)) && refresh() }],
    body: [
      tr.dosage ? h('p', { class: 'muted' }, `Dosage : ${tr.dosage}`) : null,
      tr.archived ? null : h('button', { type: 'button', class: 'btn btn-primary', onclick: () => treatmentForm(null, id) }, icon('add'), 'Nouvelle saisie'),
      list.length
        ? h(
            'div',
            { class: 'card list mt' },
            list.map((e) =>
              h(
                'button',
                { type: 'button', class: 'row', onclick: () => treatmentForm(e) },
                h(
                  'span',
                  { class: 'row-text' },
                  h('span', { class: 'row-title' }, describeTreatment(e)),
                  treatmentActiveOn(e, t) ? h('span', { class: 'badge ok' }, 'en cours') : null,
                ),
              ),
            ),
          )
        : emptyState('Aucune saisie pour ce traitement.'),
    ],
  };
}

// =====================================================================
// Mesures et analyses
// =====================================================================

function valueBadge(e, t) {
  return isOut(e, t) ? h('span', { class: 'badge out' }, 'hors réf.') : null;
}

export function measureForm(entry, typeId) {
  const editing = !!entry;
  const t = item(entry?.itemId ?? typeId);
  if (!t) return;
  const when = dateTimeInput(entry?.at ?? Date.now());
  const bp = t.mtype === 'bp';
  // Jamais prérempli avec une ancienne mesure : seuls les champs de la saisie modifiée sont remplis.
  const value = numInput({ value: editing ? entry.value : null });
  const sys = numInput({ value: editing ? entry.sys : null, integer: true, placeholder: '120' });
  const dia = numInput({ value: editing ? entry.dia : null, integer: true, placeholder: '80' });
  const pulse = numInput({ value: editing ? entry.pulse : null, integer: true, placeholder: 'facultatif' });
  const ref = refText(t);
  // Analyse de sang : références du laboratoire modifiables avec le résultat.
  const blood = !bp && measureCategory(t) === 'blood';
  const refs = blood ? refInputs(editing && ('refMin' in entry || 'refMax' in entry) ? entry : t) : null;

  const save = safe(async () => {
    const at = fromInputDT(when.value);
    if (!Number.isFinite(at)) throw new Error('Date illisible.');
    let data;
    if (bp) {
      const s = parseNum(sys.value);
      const d = parseNum(dia.value);
      const p = parseNum(pulse.value);
      if (!isNum(s) || !isNum(d)) throw new Error('Indiquez la systolique et la diastolique.');
      if (Number.isNaN(p)) throw new Error('Pouls illisible.');
      data = { sys: s, dia: d, pulse: p, value: null };
    } else {
      const v = parseNum(value.value);
      if (!isNum(v)) throw new Error('Indiquez une valeur.');
      data = { value: v };
    }
    const ops = [];
    if (refs) {
      const r = refs.read(t.name);
      Object.assign(data, r);
      if (!editing) ops.push(refUpdateOp(t, r));
    }
    const saved = { ...(entry || { id: newId(), kind: 'measure', bilanId: null }), itemId: t.id, at, ...data };
    ops.unshift({ entry: saved });
    await commit(ops.filter(Boolean));
    buzz(40);
    await sheet.close();
    if (isOut(saved, t)) toast(`Enregistré — valeur hors des valeurs de référence (${refText(refsFor(saved, t))}).`, { duration: 5000 });
    else toast(editing ? 'Mesure modifiée.' : 'Mesure enregistrée.');
    refresh();
  });

  const del = safe(async () => {
    if (!(await confirmDialog('Supprimer cette mesure ?', { ok: 'Supprimer', danger: true }))) return;
    await sheet.close();
    await deleteWithUndo(entry, 'Mesure supprimée.');
  });

  const last = editing ? [] : entriesOf('measure', (e) => e.itemId === t.id).slice(0, 3);

  const sheet = openSheet({
    title: t.name,
    content: [
      bp
        ? h('div', { class: 'grid-3' }, field('Systolique', sys), field('Diastolique', dia), field('Pouls', pulse))
        : field(`Valeur${t.unit ? ` (${t.unit})` : ''}`, value, blood ? null : ref || null),
      refs ? refs.el : null,
      bp ? h('p', { class: 'hint' }, 'En mmHg ; pouls en battements par minute.') : null,
      field('Date et heure', when),
      editing && entry.bilanId ? h('p', { class: 'hint' }, 'Résultat saisi dans un bilan sanguin.') : null,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer')),
      editing && h('button', { type: 'button', class: 'btn btn-link danger', onclick: del }, 'Supprimer cette mesure'),
      last.length
        ? h(
            'div',
            { class: 'mt' },
            sectionLabel('Dernières valeurs'),
            h(
              'div',
              { class: 'card list' },
              last.map((e) =>
                h(
                  'div',
                  { class: 'row static' },
                  h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, measureValueText(e, t)), h('span', { class: 'row-sub' }, fmtDateTime(e.at))),
                  valueBadge(e, t),
                ),
              ),
            ),
          )
        : null,
      !editing && h('button', { type: 'button', class: 'btn btn-link', onclick: () => go(`#/sante/mesure/${t.id}`) }, 'Voir tout l’historique'),
    ],
  });
  if (!editing) setTimeout(() => (bp ? sys : value).focus(), 260);
}

/** Champs « Référence min / max », préremplis avec les références connues (ce ne sont pas des mesures). */
function refInputs(refs) {
  const min = numInput({ value: refs?.refMin ?? null, placeholder: 'min' });
  const max = numInput({ value: refs?.refMax ?? null, placeholder: 'max' });
  const el = h('div', { class: 'ref-inputs' }, h('span', { class: 'ref-label' }, 'Réf. labo'), min, h('span', { class: 'muted' }, 'à'), max);
  const read = (name) => {
    const a = parseNum(min.value);
    const b = parseNum(max.value);
    if (Number.isNaN(a) || Number.isNaN(b)) throw new Error(`Valeur de référence illisible pour « ${name} ».`);
    if (isNum(a) && isNum(b) && a > b) throw new Error(`Références inversées pour « ${name} » (minimum au-dessus du maximum).`);
    return { refMin: a, refMax: b };
  };
  return { el, read };
}

/** Si les références saisies diffèrent de celles du type, elles deviennent les nouvelles références. */
function refUpdateOp(t, refs) {
  if ((t.refMin ?? null) === refs.refMin && (t.refMax ?? null) === refs.refMax) return null;
  return { item: { ...t, refMin: refs.refMin, refMax: refs.refMax } };
}

function bilanForm() {
  const types = itemsOf('measureType').filter((t) => t.mtype !== 'bp' && measureCategory(t) === 'blood');
  const when = dateTimeInput(Date.now());
  const rows = types.map((t) => {
    const cb = h('input', { type: 'checkbox', class: 'check' });
    const inp = numInput({});
    const refs = refInputs(t);
    const inputWrap = h(
      'div',
      { class: 'bilan-input', hidden: true },
      h('div', { class: 'bilan-value' }, inp, h('span', { class: 'unit' }, t.unit || '')),
      refs.el,
    );
    cb.addEventListener('change', () => {
      inputWrap.hidden = !cb.checked;
      if (cb.checked) inp.focus();
    });
    return { t, cb, inp, refs, el: h('div', { class: 'bilan-row' }, h('label', { class: 'check-line' }, cb, h('span', labelOf(t))), inputWrap) };
  });

  const save = safe(async () => {
    const at = fromInputDT(when.value);
    if (!Number.isFinite(at)) throw new Error('Date illisible.');
    const chosen = rows.filter((r) => r.cb.checked);
    if (!chosen.length) throw new Error('Cochez les analyses présentes dans le bilan.');
    const bilanId = newId();
    const ops = [];
    let out = 0;
    for (const r of chosen) {
      const v = parseNum(r.inp.value);
      if (!isNum(v)) throw new Error(`Valeur manquante ou illisible pour « ${r.t.name} ».`);
      const refs = r.refs.read(r.t.name);
      const e = { id: newId(), kind: 'measure', itemId: r.t.id, at, value: v, bilanId, ...refs };
      if (isOut(e, r.t)) out++;
      ops.push({ entry: e });
      const upd = refUpdateOp(r.t, refs);
      if (upd) ops.push(upd);
    }
    await commit(ops);
    buzz(50);
    await sheet.close();
    const n = chosen.length;
    toast(`Bilan enregistré : ${n} résultat${n > 1 ? 's' : ''}${out ? `, dont ${out} hors valeurs de référence` : ''}.`, { duration: 5000 });
    refresh();
  });

  const newType = async () => {
    const it = await editItem('measureType', null, { mtype: 'simple', category: 'blood' });
    if (it) {
      await sheet.close();
      bilanForm();
    }
  };

  const sheet = openSheet({
    title: 'Bilan sanguin',
    content: [
      field('Date et heure du bilan', when),
      sectionLabel('Analyses présentes dans le bilan'),
      h('p', { class: 'hint' }, 'Cochez chaque analyse, puis notez le résultat. Les références sont celles du dernier bilan : corrigez-les si le laboratoire en indique d’autres.'),
      rows.length ? h('div', { class: 'card pad stack' }, rows.map((r) => r.el)) : h('p', { class: 'muted' }, 'Aucune analyse créée pour l’instant.'),
      h('button', { type: 'button', class: 'btn btn-link left', onclick: newType }, icon('add'), 'Nouvelle analyse'),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer le bilan')),
    ],
  });
}

function measureRows(types) {
  return h(
    'div',
    { class: 'card list' },
    types.map((t) => {
      const last = entriesOf('measure', (e) => e.itemId === t.id)[0];
      return h(
        'div',
        { class: 'row-pair' },
        editable(
          h(
            'button',
            { type: 'button', class: 'row', onclick: () => measureForm(null, t.id) },
            h(
              'span',
              { class: 'row-text' },
              h('span', { class: 'row-title' }, labelOf(t)),
              h(
                'span',
                { class: 'row-sub' },
                last ? `Dernière : ${measureValueText(last, t)} · ${fmtDate(last.at)}` : t.mtype === 'bp' ? 'Tension artérielle' : [t.unit, refText(t)].filter(Boolean).join(' · '),
              ),
            ),
            last ? valueBadge(last, t) : null,
            icon('add', 'row-chev'),
          ),
          t,
        ),
        h('a', { class: 'icon-btn', href: `#/sante/mesure/${t.id}`, 'aria-label': `Historique ${t.name}` }, icon('history')),
      );
    }),
  );
}

function measuresBody() {
  const types = itemsOf('measureType');
  const measures = types.filter((t) => measureCategory(t) === 'measure');
  const analyses = types.filter((t) => measureCategory(t) === 'blood');
  const create = (category) => async () => {
    const it = await editItem('measureType', null, { category, mtype: 'simple' });
    if (it) refresh();
  };
  return {
    actions: [{ icon: 'list', label: 'Gérer les mesures et analyses', href: '#/listes/measureType?retour=sante%2Fmesures' }],
    body: [
      sectionLabel('Mesures', measures.length > 1 ? orderLink('measureType', 'sante/mesures') : null),
      measures.length ? measureRows(measures) : h('p', { class: 'muted' }, 'Poids, tension, tour de taille… : créez vos mesures.'),
      addButton('Nouvelle mesure', create('measure')),
      sectionLabel('Bilan sanguin', analyses.length > 1 ? orderLink('measureType', 'sante/mesures') : null),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: bilanForm }, icon('add'), 'Saisir un bilan sanguin'),
      analyses.length ? h('div', { class: 'mt' }, measureRows(analyses)) : h('p', { class: 'muted' }, 'Ferritine, glycémie, vitamine D… : créez vos analyses, avec leurs valeurs de référence.'),
      addButton('Nouvelle analyse', create('blood')),
      types.length ? editHint() : null,
    ],
  };
}

export function measureDetail(id) {
  const t = item(id);
  if (!t) return { title: 'Mesure introuvable', back: '#/sante/mesures', body: emptyState('Ce type de mesure n’existe plus.') };
  const list = entriesOf('measure', (e) => e.itemId === id);
  const outCount = list.filter((e) => isOut(e, t)).length;
  const ref = refText(t);
  return {
    title: t.name,
    back: '#/sante/mesures',
    actions: [{ icon: 'edit', label: 'Modifier le type de mesure', onClick: async () => (await editItem('measureType', t)) && refresh() }],
    body: [
      h('p', { class: 'muted' }, [t.mtype === 'bp' ? 'Tension artérielle (mmHg)' : t.unit, ref].filter(Boolean).join(' · ') || ' '),
      t.archived ? null : h('button', { type: 'button', class: 'btn btn-primary', onclick: () => measureForm(null, id) }, icon('add'), 'Nouvelle valeur'),
      outCount ? h('p', { class: 'warn' }, `${outCount} valeur${outCount > 1 ? 's' : ''} hors des valeurs de référence.`) : null,
      t.mtype === 'bp'
        ? lineChart({
            title: 'Évolution de la tension',
            unit: 'mmHg',
            series: [
              { name: 'Systolique', points: list.filter((e) => isNum(e.sys)).map((e) => ({ x: e.at, y: e.sys })) },
              { name: 'Diastolique', dashed: true, points: list.filter((e) => isNum(e.dia)).map((e) => ({ x: e.at, y: e.dia })) },
            ],
          })
        : lineChart({
            title: `Évolution — ${t.name}`,
            unit: t.unit || '',
            band: { min: t.refMin, max: t.refMax },
            series: [{ name: t.name, points: list.filter((e) => isNum(e.value)).map((e) => ({ x: e.at, y: e.value, out: isOut(e, t) })) }],
          }),
      list.length
        ? h(
            'div',
            { class: 'card list mt' },
            list.map((e) =>
              h(
                'button',
                { type: 'button', class: 'row' + (isOut(e, t) ? ' out' : ''), onclick: () => measureForm(e) },
                h(
                  'span',
                  { class: 'row-text' },
                  h('span', { class: 'row-title' }, measureValueText(e, t)),
                  h(
                    'span',
                    { class: 'row-sub' },
                    [fmtDateTime(e.at), e.bilanId ? 'bilan sanguin' : null, 'refMin' in e || 'refMax' in e ? refText(refsFor(e, t)) : null].filter(Boolean).join(' · '),
                  ),
                ),
                valueBadge(e, t),
              ),
            ),
          )
        : emptyState('Aucune valeur enregistrée.'),
    ],
  };
}
