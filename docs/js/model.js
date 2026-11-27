// Règles métier pures (sans accès au stockage ni à l'écran), testées par tests/*.test.mjs.

export const KINDS = {
  cardio: { label: 'Activités cardio', add: 'Nouvelle activité cardio', placeholder: 'Course, vélo, rameur…' },
  cardioMeasure: { label: 'Mesures cardio', add: 'Nouvelle mesure cardio', placeholder: 'FC moyenne, FC max, distance…' },
  exercise: { label: 'Exercices de musculation', add: 'Nouvel exercice', placeholder: 'Presse à cuisses, curl haltères…' },
  session: { label: 'Séances types (musculation)', add: 'Nouvelle séance type', placeholder: 'Jambes, haut du corps…' },
  sport: { label: 'Autres sports', add: 'Nouveau sport', placeholder: 'Yoga, natation, randonnée…' },
  symptom: { label: 'Symptômes', add: 'Nouveau symptôme', placeholder: 'Migraine, douleur au genou…' },
  treatment: { label: 'Traitements', add: 'Nouveau traitement', placeholder: 'Nom du traitement' },
  measureType: { label: 'Mesures et analyses', add: 'Nouveau type de mesure', placeholder: 'Poids, glycémie, ferritine…' },
};

// ---------- Ordre des listes ----------
// Chaque élément peut porter un numéro `order` choisi par l'utilisatrice.
// Les éléments sans numéro (créés avant cette fonction) viennent après, par ordre alphabétique.

export function byOrder(a, b) {
  const ao = isNum(a.order);
  const bo = isNum(b.order);
  if (ao && bo && a.order !== b.order) return a.order - b.order;
  if (ao !== bo) return ao ? -1 : 1;
  return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
}

/** Numérote 1, 2, 3… tous les éléments d'un type selon l'ordre actuel. Renvoie ceux qui changent. */
export function normalizeOrder(allOfKind) {
  return [...allOfKind]
    .sort(byOrder)
    .map((it, i) => (it.order === i + 1 ? null : { ...it, order: i + 1 }))
    .filter(Boolean);
}

/**
 * Déplace un élément dans une liste visible (ex. : exercices d'un onglet, éléments non archivés).
 * move : -1 (avant), +1 (après) ou 'first'. Les autres éléments du type gardent leur place.
 * Renvoie les éléments dont le numéro change (à enregistrer).
 */
export function reorder(allOfKind, visibleIds, id, move) {
  const sorted = [...allOfKind].sort(byOrder);
  const pos = new Map(sorted.map((it, i) => [it.id, i + 1]));
  const vis = sorted.map((it) => it.id).filter((x) => visibleIds.includes(x));
  const i = vis.indexOf(id);
  if (i < 0) return [];
  const j = move === 'first' ? 0 : i + move;
  if (j < 0 || j >= vis.length || j === i) return [];
  const seq = [...vis];
  seq.splice(i, 1);
  seq.splice(j, 0, id);
  const slots = vis.map((v) => pos.get(v)).sort((a, b) => a - b);
  seq.forEach((v, k) => pos.set(v, slots[k]));
  return sorted.filter((it) => it.order !== pos.get(it.id)).map((it) => ({ ...it, order: pos.get(it.id) }));
}

// ---------- Nombres ----------

const round2 = (x) => Math.round(x * 100) / 100;

/** 2.5 → "2,5" */
export function fmtNum(n) {
  if (n == null || !Number.isFinite(n)) return '';
  return String(round2(n)).replace('.', ',');
}

/** "2,5" → 2.5 ; "" → null ; texte invalide → NaN */
export function parseNum(s) {
  if (s == null) return null;
  const t = String(s).trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return NaN;
  return Number(t);
}

export const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

// ---------- Musculation ----------

// Poids : un nombre de kg, ou BODYWEIGHT pour un exercice au poids du corps.
export const BODYWEIGHT = 'bw';
export const fmtWeight = (w) => (w === BODYWEIGHT ? 'Poids du corps' : w == null || !Number.isFinite(w) ? '—' : `${fmtNum(w)} kg`);
export const fmtReps = (r) => (r === 'instinct' ? 'Instinct' : String(r));

/** Poids proposés pour une machine : du minimum au maximum, par pas. */
export function machineWeights(ex) {
  const { min, max, step } = ex || {};
  if (!isNum(min)) return [];
  if (!isNum(max) || !isNum(step) || step <= 0 || max < min) return [min];
  const n = Math.floor((max - min) / step + 1e-9);
  const out = [];
  for (let i = 0; i <= n && i <= 500; i++) out.push(round2(min + i * step));
  return out;
}

export function weightOptions(ex, freeWeights) {
  if (ex?.tab === 'machine') return machineWeights(ex);
  return [...new Set((freeWeights || []).filter(isNum))].sort((a, b) => a - b);
}

/**
 * Réglages par défaut d'un exercice : ceux de la saisie la plus récente
 * (poids, séries, répétitions). Les repères ne changent jamais le poids.
 * @param entries saisies de l'exercice, triées de la plus récente à la plus ancienne
 */
export function strengthDefaults(ex, entries, freeWeights) {
  const last = entries && entries[0];
  if (last) return { weight: last.weight, sets: last.sets, reps: last.reps };
  const opts = weightOptions(ex, freeWeights);
  return { weight: opts.length ? opts[0] : null, sets: 3, reps: 10 };
}

export function strengthSummary(d) {
  return `${fmtWeight(d.weight)} · ${d.sets} × ${fmtReps(d.reps)}`;
}

// Repères par série. En interne, chaque pastille vaut '', '+' ou '-'.
// À l'enregistrement, on stocke le sens du repère (selon le mode de répétitions).
export const MARKS = {
  heavier: { sign: '+', text: 'poids tenté plus lourd' },
  lighter: { sign: '-', text: 'a dû baisser le poids' },
  longer: { sign: '+', text: 'série ressentie plus longue' },
  shorter: { sign: '-', text: 'série ressentie plus courte' },
};

export function markCode(sign, reps) {
  if (sign !== '+' && sign !== '-') return '';
  const instinct = reps === 'instinct';
  if (sign === '+') return instinct ? 'longer' : 'heavier';
  return instinct ? 'shorter' : 'lighter';
}
export const markSign = (code) => MARKS[code]?.sign || '';
export const markText = (code) => MARKS[code]?.text || '';
export const nextSign = (s) => (s === '' ? '+' : s === '+' ? '-' : '');
export const signGlyph = (s) => (s === '+' ? '+' : s === '-' ? '−' : '');

// Ressenti de chaque série. '' = non évalué (seul un choix explicite compte, « normal » compris).
export const FEELS = {
  easy: { short: 'Fac.', label: 'facile', plural: 'faciles' },
  normal: { short: 'Norm.', label: 'normale', plural: 'normales' },
  hard: { short: 'Diff.', label: 'difficile', plural: 'difficiles' },
};
// « Normal » vient en premier : c'est le plus fréquent, un seul toucher suffit.
export const nextFeel = (f) => ({ '': 'normal', normal: 'easy', easy: 'hard', hard: '' })[f || ''] ?? '';

/**
 * Lignes texte par série (repères + ressenti) :
 * ["Série 3 : poids tenté plus lourd, ressentie difficile", …].
 * Si toutes les séries ont le même ressenti, une seule ligne le résume.
 */
export function setLines(e) {
  const n = e.sets || 0;
  const marks = e.marks || [];
  const feel = e.feel || [];
  const allSame = n > 1 && feel.slice(0, n).length === n && feel.slice(0, n).every((f) => FEELS[f] && f === feel[0]);
  const out = [];
  if (allSame) out.push(`Ressenti : toutes les séries ${FEELS[feel[0]].plural}`);
  for (let i = 0; i < n; i++) {
    const parts = [];
    if (MARKS[marks[i]]) parts.push(MARKS[marks[i]].text);
    if (!allSame && FEELS[feel[i]]) parts.push(`ressentie ${FEELS[feel[i]].label}`);
    if (parts.length) out.push(`Série ${i + 1} : ${parts.join(', ')}`);
  }
  return out;
}

/** Garde le premier caractère visible (un emoji, même composé). */
export function firstGrapheme(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  if (typeof Intl.Segmenter === 'function') {
    for (const { segment } of new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(t)) return segment;
  }
  return [...t][0];
}

export function strengthLine(name, e) {
  const s = e.sets > 1 ? 'séries' : 'série';
  const w = e.weight === BODYWEIGHT ? 'poids du corps' : fmtWeight(e.weight);
  if (e.reps === 'instinct') return `${name} : ${w}, ${e.sets} ${s}, répétitions à l'instinct`;
  return `${name} : ${w}, ${e.sets} ${s} × ${e.reps} rép.`;
}

// ---------- Traitements ----------

export function treatmentActiveOn(e, key) {
  if (!e || e.mode === 'once' || !e.start) return false;
  return e.start <= key && (!e.end || e.end >= key);
}

export function treatmentOverlaps(e, from, to) {
  if (!e || e.mode === 'once' || !e.start) return false;
  return e.start <= to && (!e.end || e.end >= from);
}

export function treatmentLabel(item) {
  if (!item) return 'Traitement supprimé';
  return item.dosage ? `${item.name} (${item.dosage})` : item.name;
}

// ---------- Mesures ----------

export function outOfRange(type, v) {
  if (!type || type.mtype === 'bp' || !isNum(v)) return false;
  return (isNum(type.refMin) && v < type.refMin) || (isNum(type.refMax) && v > type.refMax);
}

export function refText(type) {
  if (!type || type.mtype === 'bp') return '';
  const a = isNum(type.refMin);
  const b = isNum(type.refMax);
  if (a && b) return `réf. ${fmtNum(type.refMin)}–${fmtNum(type.refMax)}`;
  if (a) return `réf. ≥ ${fmtNum(type.refMin)}`;
  if (b) return `réf. ≤ ${fmtNum(type.refMax)}`;
  return '';
}

export function measureValueText(e, type) {
  if (type?.mtype === 'bp') {
    let s = `${fmtNum(e.sys)}/${fmtNum(e.dia)} mmHg`;
    if (isNum(e.pulse)) s += `, pouls ${fmtNum(e.pulse)} bpm`;
    return s;
  }
  return `${fmtNum(e.value)}${type?.unit ? ' ' + type.unit : ''}`;
}

/**
 * Références applicables à une valeur : celles notées avec la valeur (bilan sanguin, propres au
 * laboratoire du jour), sinon celles du type de mesure.
 */
export function refsFor(e, type) {
  if (!type || type.mtype === 'bp') return type;
  if (e && ('refMin' in e || 'refMax' in e)) return { ...type, refMin: e.refMin ?? null, refMax: e.refMax ?? null };
  return type;
}

export const isOut = (e, type) => outOfRange(refsFor(e, type), e.value);

/** Catégorie connue sans consulter l'historique (pour l'export) : 'blood' ou 'measure'. */
export const isBloodEntry = (e, type) => (type?.category ? type.category === 'blood' : !!e.bilanId);

export function cardioMeasureText(m, type) {
  const name = type?.name ?? 'Mesure';
  return `${name} ${fmtNum(m.value)}${type?.unit ? ' ' + type.unit : ''}`;
}
