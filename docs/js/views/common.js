// Éléments partagés entre les écrans : lignes de liste, regroupement par jour,
// et formulaire de création / modification des éléments de listes.

import { h, icon, field, textInput, numInput, segmented, openSheet, toast, safe, buzz, longPress } from '../ui.js';
import { refresh } from '../nav.js';
import { item as currentItem } from '../store.js';
import { KINDS, fmtNum, parseNum, isNum, refText, normalizeOrder, reorder, firstGrapheme } from '../model.js';
import { itemsOf, saveItem, newId, entriesOf, commit } from '../store.js';
import { dayKey, dayLabel } from '../time.js';

export function emptyState(text, btnLabel, onClick) {
  return h(
    'div',
    { class: 'empty' },
    h('p', text),
    btnLabel && h('button', { type: 'button', class: 'btn btn-primary', onclick: onClick }, icon('add'), btnLabel),
  );
}

export function sectionLabel(text, extra) {
  return h('div', { class: 'section-label' }, h('span', text), extra);
}

/** Ligne cliquable d'une liste. */
export function row({ title, sub, right, onClick, href, cls = '' }) {
  const content = [
    h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, title), sub && h('span', { class: 'row-sub' }, sub)),
    right,
    icon('chevron', 'row-chev'),
  ];
  return href
    ? h('a', { class: `row ${cls}`, href }, content)
    : h('button', { type: 'button', class: `row ${cls}`, onclick: onClick }, content);
}

/** Regroupe des saisies (déjà triées) par jour, avec un titre par jour. */
export function dayGroups(entries, renderEntry, { title } = {}) {
  const groups = [];
  let cur = null;
  for (const e of entries) {
    const k = dayKey(e.at);
    if (!cur || cur.key !== k) {
      cur = { key: k, list: [] };
      groups.push(cur);
    }
    cur.list.push(e);
  }
  return groups.map((g) =>
    h('section', { class: 'day-group' }, h('h3', { class: 'day-title' }, title ? title(g.key) : dayLabel(g.key)), h('div', { class: 'card list' }, g.list.map(renderEntry))),
  );
}

export function addButton(label, onClick) {
  return h('button', { type: 'button', class: 'btn btn-ghost', onclick: onClick }, icon('add'), label);
}

// ---------- Icônes (emoji du téléphone : rien à télécharger) ----------

const ICON_SETS = [
  ['Sports', '🏃 🚶 🚴 🚲 🚣 🏊 🤽 🧗 🧘 🥾 🏋️ 🤸 🤾 ⛹️ 🏌️ ⛷️ 🏂 ⛸️ 🛹 🏄 🛶 🥋 🥊 🤺 🎾 🏓 🏸 ⚽ 🏀 🏐 🎯 🏹 💃 🐎 ⛰️ 🌊'],
  ['Corps', '💪 🦵 🦶 🦴 🧠 🫀 🫁 👁️ 👂 👃 🦷 ✋ 🩸 🫃'],
  ['Symptômes', '🤕 🤒 🤢 🤮 🤧 😴 🥱 😵‍💫 🥵 🥶 😣 😖 😰 🫨 😮‍💨 💤 🔥 ⚡ 💧 🌡️'],
  ['Traitements', '💊 💉 🩹 🧴 🧪 🩺 🌿 🍵 🧊 ♨️ 🛁 🌬️'],
  ['Mesures', '⚖️ ❤️ 💓 📏 📈 🍬 🥛 🍷 ⏱️ 🔋'],
  ['Divers', '⭐ ✅ 📍 🎵 ☀️ 🌙 🔵 🟢 🟡 🟠 🔴 🟣'],
].map(([title, list]) => [title, list.split(' ')]);

/** Choix d'une icône. Renvoie l'emoji, '' pour « aucune », ou undefined si fermé. */
export function pickIcon(current) {
  return new Promise((resolve) => {
    let chosen;
    const choose = (v) => {
      chosen = v;
      buzz(12);
      s.close();
    };
    const custom = textInput({ placeholder: 'Autre : tapez un emoji', maxlength: 16 });
    const s = openSheet({
      title: 'Icône',
      onClose: () => resolve(chosen),
      content: [
        h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => choose('') }, 'Aucune icône (afficher le nom en grand)'),
        ICON_SETS.map(([title, list]) => [
          sectionLabel(title),
          h(
            'div',
            { class: 'emoji-grid' },
            list.map((e) => h('button', { type: 'button', class: 'emoji-btn' + (e === current ? ' selected' : ''), 'aria-label': e, onclick: () => choose(e) }, e)),
          ),
        ]),
        sectionLabel('Autre emoji'),
        h(
          'div',
          { class: 'inline-add' },
          custom,
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary',
              onclick: () => {
                const g = firstGrapheme(custom.value);
                if (!g) return toast('Tapez un emoji avec le clavier du téléphone.', { error: true });
                choose(g);
              },
            },
            'OK',
          ),
        ),
      ],
    });
  });
}

/** Contenu d'un bouton de choix : grande icône + nom en petit, ou nom seul en grand. */
export function choiceContent(it, sub) {
  if (it.icon) {
    return [h('span', { class: 'choice-icon', 'aria-hidden': 'true' }, it.icon), h('span', { class: 'choice-name' }, it.name), sub ? h('small', sub) : null];
  }
  return [it.name, sub ? h('small', sub) : null];
}

/**
 * Supprime une ou plusieurs saisies, avec un bouton « Annuler » pendant quelques secondes.
 * L'annulation remet les saisies telles quelles (mêmes identifiants, mêmes dates).
 */
export async function deleteWithUndo(entries, message) {
  const list = [entries].flat().filter(Boolean).map((e) => ({ ...e }));
  if (!list.length) return;
  await commit(list.map((e) => ({ delEntry: e.id })));
  refresh();
  toast(message, {
    action: 'Annuler',
    duration: 8000,
    onAction: safe(async () => {
      await commit(list.map((e) => ({ entry: { ...e } })));
      buzz(20);
      toast('Suppression annulée.');
      refresh();
    }),
  });
}

/**
 * Catégorie d'un type de mesure : 'measure' (poids, tension…) ou 'blood' (analyse de bilan sanguin).
 * Les types créés avant cette distinction sont classés en analyse s'ils ont déjà servi dans un bilan.
 */
export function measureCategory(t) {
  if (!t) return 'measure';
  if (t.category) return t.category;
  return entriesOf('measure', (e) => e.itemId === t.id && e.bilanId).length ? 'blood' : 'measure';
}

/** Appui long sur un bouton : ouvre la fiche de l'élément (nom, icône…). Les saisies restent liées. */
export function editable(el, it) {
  return longPress(el, async () => {
    if (await editItem(it.kind, currentItem(it.id) || it)) refresh();
  });
}

export function editHint() {
  return h('p', { class: 'hint center' }, 'Appui long sur un bouton : modifier son nom ou son icône. L’historique est conservé.');
}

/** Nom précédé de l'icône, pour les listes et titres. */
export const labelOf = (it) => (it ? (it.icon ? `${it.icon} ${it.name}` : it.name) : 'Élément supprimé');

// ---------- Ordre personnalisé ----------

/** Éléments affichés ensemble (même liste, même onglet pour les exercices), dans l'ordre. */
export function siblings(it) {
  const list = itemsOf(it.kind);
  if (it.kind === 'exercise') return list.filter((e) => (e.tab || 'machine') === (it.tab || 'machine'));
  if (it.kind === 'measureType') return list.filter((t) => measureCategory(t) === measureCategory(it));
  return list;
}

/** Déplace un élément : -1 (avant), +1 (après) ou 'first'. */
export async function moveItem(it, move) {
  const changed = reorder(itemsOf(it.kind, { archived: 'all' }), siblings(it).map((x) => x.id), it.id, move);
  if (!changed.length) return false;
  await commit(changed.map((item) => ({ item })));
  buzz(10);
  return true;
}

/** Lien vers l'écran de gestion, où l'on change l'ordre. */
export function orderLink(kind, retour) {
  return h('a', { class: 'link-small', href: `#/listes/${kind}?retour=${encodeURIComponent(retour)}` }, 'Changer l’ordre');
}

export function itemSubtitle(it) {
  switch (it.kind) {
    case 'exercise':
      return it.tab === 'machine' ? `Machine · de ${fmtNum(it.min)} à ${fmtNum(it.max)} kg, par ${fmtNum(it.step)}` : 'Poids libres';
    case 'cardioMeasure':
      return it.unit ? `Unité : ${it.unit}` : '';
    case 'treatment':
      return it.dosage || '';
    case 'session': {
      const n = (it.exerciseIds || []).filter((id) => currentItem(id) && !currentItem(id).archived).length;
      return `${n} exercice${n > 1 ? 's' : ''}`;
    }
    case 'measureType': {
      if (it.mtype === 'bp') return 'Tension artérielle (mmHg), pouls facultatif';
      return [measureCategory(it) === 'blood' ? 'Analyse de sang' : null, it.unit, refText(it)].filter(Boolean).join(' · ');
    }
    default:
      return '';
  }
}

/**
 * Crée ou modifie un élément de liste (nom + champs propres au type).
 * Renvoie une promesse : l'élément enregistré, ou null si annulé.
 */
export function editItem(kind, existing = null, preset = {}) {
  return new Promise((resolve) => {
    const def = KINDS[kind];
    const it = existing ? { ...existing } : { id: newId(), kind, name: '', archived: false, createdAt: Date.now(), ...preset };
    let result = null;
    const nameIn = textInput({ value: it.name, placeholder: def.placeholder });
    const iconBtn = h('button', { type: 'button', class: 'icon-choose' });
    const drawIcon = () =>
      iconBtn.replaceChildren(
        it.icon ? h('span', { class: 'icon-choose-emoji' }, it.icon) : h('span', { class: 'icon-choose-none' }, '＋'),
        h('span', it.icon ? 'Changer l’icône' : 'Choisir une icône'),
      );
    drawIcon();
    iconBtn.addEventListener('click', async () => {
      const v = await pickIcon(it.icon || '');
      if (v !== undefined) {
        it.icon = v;
        drawIcon();
      }
    });
    const content = [
      field('Nom', nameIn),
      field('Icône (facultative)', iconBtn, 'Avec une icône, elle s’affiche en grand et le nom en petit dessous.'),
      existing ? h('p', { class: 'hint' }, 'Changer le nom ou l’icône ne touche pas aux saisies : tout l’historique suit.') : null,
    ];
    const collectors = [];

    if (kind === 'cardioMeasure') {
      const unit = textInput({ value: it.unit || '', placeholder: 'bpm, km, kcal…', maxlength: 20 });
      content.push(field('Unité', unit));
      collectors.push(() => {
        it.unit = unit.value.trim();
      });
    }

    if (kind === 'exercise') {
      it.tab = it.tab || 'machine';
      const min = numInput({ value: it.min, placeholder: '5' });
      const max = numInput({ value: it.max, placeholder: '80' });
      const step = numInput({ value: it.step, placeholder: '5' });
      const machineBox = h(
        'div',
        { class: 'subbox' },
        h('p', { class: 'hint' }, 'Poids disponibles sur la machine, en kg. Le sélecteur ne proposera que ces valeurs.'),
        h('div', { class: 'grid-3' }, field('Minimum', min), field('Maximum', max), field('Pas', step)),
      );
      const freeHint = h('p', { class: 'hint' }, 'Les poids proposés sont ceux de la liste commune « Poids libres disponibles » (Plus).');
      const sync = () => {
        machineBox.hidden = it.tab !== 'machine';
        freeHint.hidden = it.tab === 'machine';
      };
      const seg = segmented(
        [
          { value: 'machine', label: 'Machine' },
          { value: 'free', label: 'Poids libres' },
        ],
        it.tab,
        (v) => {
          it.tab = v;
          sync();
        },
      );
      sync();
      content.push(field('Onglet', seg), machineBox, freeHint);
      collectors.push(() => {
        if (it.tab !== 'machine') return;
        const a = parseNum(min.value);
        const b = parseNum(max.value);
        const s = parseNum(step.value);
        if (![a, b, s].every(isNum)) throw new Error('Indiquez le minimum, le maximum et le pas de la machine.');
        if (a < 0 || s <= 0 || b < a) throw new Error('Vérifiez les poids : minimum inférieur au maximum, pas supérieur à 0.');
        if ((b - a) / s > 300) throw new Error('Trop de valeurs possibles : augmentez le pas.');
        Object.assign(it, { min: a, max: b, step: s });
      });
    }

    if (kind === 'session') {
      it.exerciseIds = [...(it.exerciseIds || [])];
      const box = h('div', { class: 'stack' });
      const move = (a, b) => {
        const ids = it.exerciseIds;
        [ids[a], ids[b]] = [ids[b], ids[a]];
        drawEx();
      };
      const drawEx = () => {
        const all = itemsOf('exercise');
        // Index réels dans exerciseIds des exercices visibles (les archivés restent cachés).
        const shown = it.exerciseIds.map((id, idx) => ({ ex: currentItem(id), idx })).filter((x) => x.ex && !x.ex.archived);
        const others = all.filter((e) => !it.exerciseIds.includes(e.id));
        const addGroup = (tab, title) => {
          const list = others.filter((e) => (e.tab || 'machine') === tab);
          return list.length
            ? [
                h('div', { class: 'section-label' }, h('span', `Ajouter — ${title}`)),
                h(
                  'div',
                  { class: 'chips' },
                  list.map((e) =>
                    h(
                      'button',
                      {
                        type: 'button',
                        class: 'chip',
                        onclick: () => {
                          it.exerciseIds.push(e.id);
                          buzz(10);
                          drawEx();
                        },
                      },
                      `＋ ${labelOf(e)}`,
                    ),
                  ),
                ),
              ]
            : null;
        };
        box.replaceChildren(
          ...[
            shown.length
              ? h(
                  'div',
                  { class: 'card list' },
                  shown.map(({ ex, idx }, i) =>
                    h(
                      'div',
                      { class: 'row-pair ordered' },
                      h('span', { class: 'order-num' }, String(i + 1)),
                      h(
                        'span',
                        { class: 'row static' },
                        h('span', { class: 'row-text' }, h('span', { class: 'row-title' }, labelOf(ex)), h('span', { class: 'row-sub' }, ex.tab === 'free' ? 'Poids libres' : 'Machine')),
                      ),
                      h(
                        'span',
                        { class: 'move-btns' },
                        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Monter ${ex.name}`, disabled: i === 0, onclick: () => move(idx, shown[i - 1].idx) }, icon('up')),
                        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Descendre ${ex.name}`, disabled: i === shown.length - 1, onclick: () => move(idx, shown[i + 1].idx) }, icon('down')),
                        h(
                          'button',
                          {
                            type: 'button',
                            class: 'icon-btn remove',
                            'aria-label': `Retirer ${ex.name} de la séance`,
                            onclick: () => {
                              it.exerciseIds.splice(idx, 1);
                              drawEx();
                            },
                          },
                          icon('close'),
                        ),
                      ),
                    ),
                  ),
                )
              : h('p', { class: 'muted' }, 'Aucun exercice dans cette séance pour l’instant.'),
            addGroup('machine', 'Machines'),
            addGroup('free', 'Poids libres'),
            all.length ? null : h('p', { class: 'hint' }, 'Créez d’abord des exercices dans les onglets Machines ou Poids libres.'),
          ]
            .flat(Infinity)
            .filter(Boolean),
        );
      };
      drawEx();
      content.push(field('Exercices de la séance, dans l’ordre', box));
    }

    if (kind === 'treatment') {
      const dosage = textInput({ value: it.dosage || '', placeholder: 'Ex. : 500 mg, 1 comprimé matin et soir', maxlength: 120 });
      content.push(field('Dosage (facultatif)', dosage));
      collectors.push(() => {
        it.dosage = dosage.value.trim();
      });
    }

    if (kind === 'measureType') {
      it.mtype = it.mtype || 'simple';
      it.category = existing ? measureCategory(existing) : it.category || 'measure';
      const used = existing && entriesOf('measure', (e) => e.itemId === it.id).length > 0;
      const unit = textInput({ value: it.unit || '', placeholder: 'kg, g/L, µg/L…', maxlength: 20 });
      const refMin = numInput({ value: it.refMin });
      const refMax = numInput({ value: it.refMax });
      const refHint = h('p', { class: 'hint' });
      const simpleBox = h(
        'div',
        { class: 'subbox' },
        field('Unité', unit),
        refHint,
        h('div', { class: 'grid-2' }, field('Référence minimum', refMin), field('Référence maximum', refMax)),
      );
      const bpHint = h('p', { class: 'hint' }, 'Deux valeurs (systolique et diastolique, en mmHg) et le pouls facultatif.');
      const formField = h('div');
      const sync = () => {
        if (it.category === 'blood') it.mtype = 'simple';
        simpleBox.hidden = it.mtype === 'bp';
        bpHint.hidden = it.mtype !== 'bp';
        formField.hidden = it.category === 'blood';
        refHint.textContent =
          it.category === 'blood'
            ? 'Valeurs de référence du laboratoire (facultatives), modifiables aussi à chaque bilan. Une valeur en dehors sera signalée.'
            : 'Valeurs de référence (facultatives). Une valeur en dehors sera signalée.';
      };
      const formSeg = segmented(
        [
          { value: 'simple', label: 'Valeur simple', disabled: used },
          { value: 'bp', label: 'Tension artérielle', disabled: used },
        ],
        it.mtype,
        (v) => {
          it.mtype = v;
          sync();
        },
      );
      formField.append(field('Forme', formSeg, used ? 'La forme ne peut plus changer : des valeurs sont déjà saisies.' : null));
      const catSeg = segmented(
        [
          { value: 'measure', label: 'Mesure' },
          { value: 'blood', label: 'Analyse de sang', disabled: it.mtype === 'bp' },
        ],
        it.category,
        (v) => {
          it.category = v;
          sync();
        },
      );
      sync();
      content.push(field('Catégorie', catSeg, 'Les analyses de sang se saisissent dans « Bilan sanguin ».'), formField, simpleBox, bpHint);
      collectors.push(() => {
        if (it.mtype === 'bp') {
          it.unit = 'mmHg';
          it.refMin = null;
          it.refMax = null;
          return;
        }
        const a = parseNum(refMin.value);
        const b = parseNum(refMax.value);
        if (Number.isNaN(a) || Number.isNaN(b)) throw new Error('Valeur de référence illisible.');
        if (isNum(a) && isNum(b) && a > b) throw new Error('Le minimum de référence dépasse le maximum.');
        it.unit = unit.value.trim();
        it.refMin = a;
        it.refMax = b;
      });
    }

    const save = safe(async () => {
      const name = nameIn.value.trim().replace(/\s+/g, ' ');
      if (!name) throw new Error('Indiquez un nom.');
      const dup = itemsOf(kind, { archived: 'all' }).find((o) => o.id !== it.id && o.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'));
      if (dup) throw new Error(dup.archived ? 'Ce nom existe déjà parmi les éléments archivés (Plus › listes).' : 'Ce nom existe déjà.');
      it.name = name;
      for (const c of collectors) c();
      if (existing) await saveItem(it);
      else {
        // Nouvel élément : placé à la fin de la liste (l'utilisatrice le remonte si besoin).
        const all = itemsOf(kind, { archived: 'all' });
        const renumbered = normalizeOrder(all);
        it.order = all.length + 1;
        await commit([...renumbered.map((item) => ({ item })), { item: it }]);
      }
      result = it;
      await sheet.close();
    });

    const toggleArchive = safe(async () => {
      const next = { ...existing, archived: !existing.archived };
      await saveItem(next);
      result = next;
      await sheet.close();
      toast(next.archived ? 'Archivé : il disparaît des choix, son historique est conservé.' : 'Restauré dans les choix.');
    });

    const toFirst = safe(async () => {
      if (await moveItem(existing, 'first')) {
        result = existing;
        toast(`« ${existing.name} » est maintenant en premier.`);
      }
      await sheet.close();
    });
    const isFirst = existing && !existing.archived && siblings(existing)[0]?.id === existing.id;

    content.push(
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-big', onclick: save }, 'Enregistrer')),
      existing && !existing.archived && !isFirst && h('button', { type: 'button', class: 'btn btn-link', onclick: toFirst }, icon('top'), 'Mettre en premier'),
      existing &&
        h(
          'button',
          { type: 'button', class: 'btn btn-link' + (existing.archived ? '' : ' muted-link'), onclick: toggleArchive },
          existing.archived ? 'Restaurer dans les choix' : 'Archiver (garde l’historique)',
        ),
    );

    const sheet = openSheet({
      title: existing ? `Modifier « ${existing.name} »` : kind === 'measureType' && preset.category === 'blood' ? 'Nouvelle analyse de sang' : def.add,
      content,
      onClose: () => resolve(result),
    });
    if (!existing) setTimeout(() => nameIn.focus(), 260);
  });
}
