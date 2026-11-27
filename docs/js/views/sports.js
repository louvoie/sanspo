// Autres sports : saisie courte (activité, date, intensité obligatoire, durée et note facultatives).

import { h, buzz, toast, safe, openSheet, confirmDialog, intensityRow, field, numInput, textArea, dateTimeInput } from '../ui.js';
import { itemsOf, entriesOf, commit, putEntry, newId, itemName, item } from '../store.js';
import { fmtTime, fmtDate, fmtDuration, fromInputDT } from '../time.js';
import { parseNum } from '../model.js';
import { refresh } from '../nav.js';
import { editItem, emptyState, dayGroups, sectionLabel, addButton, orderLink, choiceContent, labelOf, editable, editHint } from './common.js';

export function sportForm(entry, itemId) {
  const editing = !!entry;
  let id = entry?.itemId ?? itemId;
  const acts = itemsOf('sport');
  if (id && !acts.some((a) => a.id === id) && item(id)) acts.unshift(item(id));

  const actGrid = h('div', { class: 'choice-grid small' });
  const drawActs = () =>
    actGrid.replaceChildren(
      ...acts.map((a) =>
        h(
          'button',
          {
            type: 'button',
            class: 'choice' + (a.id === id ? ' selected' : ''),
            onclick: () => {
              id = a.id;
              drawActs();
            },
          },
          choiceContent(a),
        ),
      ),
    );
  drawActs();

  const when = dateTimeInput(entry?.at ?? Date.now());
  const intensity = intensityRow(entry?.intensity ?? null);
  const duration = numInput({ value: entry?.durationMin ?? null, integer: true, placeholder: 'minutes' });
  const note = textArea({ value: entry?.note || '', placeholder: 'Facultatif', rows: 2 });

  const save = safe(async () => {
    if (!id) throw new Error('Choisissez une activité.');
    const at = fromInputDT(when.value);
    if (!Number.isFinite(at)) throw new Error('Date illisible.');
    const v = intensity.getValue();
    if (!v) throw new Error('L’intensité ressentie est obligatoire.');
    const dur = parseNum(duration.value);
    if (Number.isNaN(dur) || (dur !== null && dur <= 0)) throw new Error('Durée illisible.');
    await putEntry({ ...(entry || { id: newId(), kind: 'sport' }), itemId: id, at, intensity: v, durationMin: dur, note: note.value.trim() });
    buzz(40);
    await sheet.close();
    toast(editing ? 'Séance modifiée.' : `${itemName(id)} : enregistré.`);
    refresh();
  });

  const del = safe(async () => {
    if (!(await confirmDialog('Supprimer cette séance ?', { ok: 'Supprimer', danger: true }))) return;
    await commit([{ delEntry: entry.id }]);
    await sheet.close();
    toast('Séance supprimée.');
    refresh();
  });

  const sheet = openSheet({
    title: editing ? 'Modifier la séance' : labelOf(item(id)),
    content: [
      editing || !id ? field('Activité', actGrid) : null,
      field('Intensité ressentie', intensity),
      field('Date et heure', when),
      field('Durée en minutes (facultative)', duration),
      field('Note (facultative)', note),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer')),
      editing && h('button', { type: 'button', class: 'btn btn-link danger', onclick: del }, 'Supprimer cette séance'),
    ],
  });
}

function sportRow(e) {
  const parts = [fmtTime(e.at), `intensité ${e.intensity}/7`];
  if (e.durationMin) parts.push(fmtDuration(e.durationMin * 60));
  return h(
    'button',
    { type: 'button', class: 'row', onclick: () => sportForm(e) },
    h(
      'span',
      { class: 'row-text' },
      h('span', { class: 'row-title' }, labelOf(item(e.itemId))),
      h('span', { class: 'row-sub' }, parts.join(' · ')),
      e.note ? h('span', { class: 'row-note' }, e.note) : null,
    ),
    h('span', { class: 'row-date' }, fmtDate(e.at).slice(0, 5)),
  );
}

export function sportsMain() {
  const acts = itemsOf('sport');
  const recent = entriesOf('sport').slice(0, 8);
  const newSport = async () => {
    const it = await editItem('sport');
    if (it) refresh();
  };
  return {
    title: 'Autres sports',
    actions: [
      { icon: 'history', label: 'Historique', href: '#/sports/historique' },
      { icon: 'list', label: 'Gérer les sports', href: '#/listes/sport?retour=sports' },
    ],
    body: [
      sectionLabel('Nouvelle séance', acts.length > 1 ? orderLink('sport', 'sports') : null),
      acts.length
        ? h(
            'div',
            { class: 'choice-grid' },
            acts.map((a) => editable(h('button', { type: 'button', class: 'choice', onclick: () => sportForm(null, a.id) }, choiceContent(a)), a)),
          )
        : emptyState('Aucun sport pour l’instant. Créez le premier (yoga, natation, randonnée…).', 'Créer un sport', newSport),
      acts.length ? addButton('Nouveau sport', newSport) : null,
      acts.length ? editHint() : null,
      recent.length ? sectionLabel('Dernières séances', h('a', { href: '#/sports/historique', class: 'link-small' }, 'Tout voir')) : null,
      recent.length ? h('div', { class: 'card list' }, recent.map(sportRow)) : null,
    ],
  };
}

export function sportsHistory() {
  const list = entriesOf('sport');
  return {
    title: 'Historique — autres sports',
    back: '#/sports',
    actions: [],
    body: list.length ? dayGroups(list, sportRow) : emptyState('Aucune séance enregistrée.'),
  };
}
