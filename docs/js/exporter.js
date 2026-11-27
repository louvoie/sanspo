// Export lisible (Markdown) pour Claude coach. Fonction pure : données en entrée, texte en sortie.
// Ce n'est pas une sauvegarde : il n'est pas fait pour être réimporté.

import { dayKey, fmtKey, fmtTime, fmtDuration } from './time.js';
import {
  strengthLine,
  setLines,
  treatmentLabel,
  treatmentOverlaps,
  measureValueText,
  refText,
  outOfRange,
  cardioMeasureText,
  isNum,
  fmtNum,
  refsFor,
  isBloodEntry,
} from './model.js';

export const EXPORT_SECTIONS = [
  { key: 'cardio', label: 'Cardio' },
  { key: 'strength', label: 'Musculation' },
  { key: 'sport', label: 'Autres sports' },
  { key: 'symptom', label: 'Symptômes' },
  { key: 'treatment', label: 'Traitements' },
  { key: 'measure', label: 'Mesures' },
];

// Ordre des rubriques à l'intérieur d'une journée.
const BUCKETS = [
  ['machine', 'Musculation — Machines'],
  ['free', 'Musculation — Poids libres'],
  ['cardio', 'Cardio'],
  ['sport', 'Autres sports'],
  ['symptom', 'Symptômes'],
  ['treatment', 'Traitements'],
  ['measure', 'Mesures'],
  ['bilan', 'Bilan sanguin'],
];

/**
 * @param {{items: object[], entries: object[], from: string, to: string, sections: string[]}} p
 *   from/to : clés de jour "AAAA-MM-JJ" (incluses)
 */
export function buildExport({ items, entries, from, to, sections }) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const nameOf = (id) => byId.get(id)?.name ?? 'Élément supprimé';
  const sel = new Set(sections);
  const inRange = (k) => k >= from && k <= to;
  const days = new Map();
  const push = (key, bucket, lines) => {
    if (!days.has(key)) days.set(key, new Map());
    const d = days.get(key);
    if (!d.has(bucket)) d.set(bucket, []);
    d.get(bucket).push(...lines);
  };

  const sorted = [...entries].sort((a, b) => a.at - b.at);
  const preamble = [];

  for (const e of sorted) {
    if (!sel.has(e.kind)) continue;
    const key = dayKey(e.at);
    switch (e.kind) {
      case 'strength': {
        if (!inRange(key)) break;
        const ex = byId.get(e.itemId);
        const lines = [`- ${strengthLine(nameOf(e.itemId), e)}`];
        for (const l of setLines(e)) lines.push(`  - ${l}`);
        if (e.note) lines.push(`  - Difficultés : ${oneLine(e.note)}`);
        push(key, ex?.tab === 'free' ? 'free' : 'machine', lines);
        break;
      }
      case 'cardio': {
        if (!inRange(key)) break;
        let s = `- ${nameOf(e.itemId)} : ${fmtDuration(e.durationSec)}`;
        if (e.intensity) s += `, intensité ${e.intensity}/7`;
        for (const m of e.measures || []) s += `, ${cardioMeasureText(m, byId.get(m.typeId))}`;
        push(key, 'cardio', [s]);
        break;
      }
      case 'sport': {
        if (!inRange(key)) break;
        let s = `- ${nameOf(e.itemId)} : intensité ${e.intensity}/7`;
        if (e.durationMin) s += `, ${fmtDuration(e.durationMin * 60)}`;
        const lines = [s];
        if (e.note) lines.push(`  - Note : ${oneLine(e.note)}`);
        push(key, 'sport', lines);
        break;
      }
      case 'symptom': {
        if (!inRange(key)) break;
        const lines = [`- ${nameOf(e.itemId)} à ${fmtTime(e.at)}`];
        if (e.note) lines.push(`  - Note : ${oneLine(e.note)}`);
        push(key, 'symptom', lines);
        break;
      }
      case 'treatment': {
        const label = treatmentLabel(byId.get(e.itemId));
        if (e.mode === 'once') {
          if (inRange(key)) push(key, 'treatment', [`- ${label} : prise à ${fmtTime(e.at)}`]);
          break;
        }
        if (inRange(e.start)) {
          const txt =
            e.mode === 'period'
              ? `début de la période (jusqu'au ${fmtKey(e.end)})`
              : e.end
                ? `début (au long cours, fin le ${fmtKey(e.end)})`
                : 'début, au long cours';
          push(e.start, 'treatment', [`- ${label} : ${txt}`]);
        }
        if (e.end && e.end !== e.start && inRange(e.end)) {
          push(e.end, 'treatment', [`- ${label} : fin (commencé le ${fmtKey(e.start)})`]);
        }
        if (treatmentOverlaps(e, from, to)) {
          const span =
            e.end != null
              ? `du ${fmtKey(e.start)} au ${fmtKey(e.end)}`
              : `au long cours depuis le ${fmtKey(e.start)}`;
          preamble.push(`- ${label} : ${span}`);
        }
        break;
      }
      case 'measure': {
        if (!inRange(key)) break;
        const t = byId.get(e.itemId);
        const refs = refsFor(e, t);
        let s = `- ${nameOf(e.itemId)} : ${measureValueText(e, t)}`;
        const ref = refText(refs);
        if (ref) s += ` (${ref})`;
        if (outOfRange(refs, e.value)) s += ' — hors valeurs de référence';
        push(key, isBloodEntry(e, t) ? 'bilan' : 'measure', [s]);
        break;
      }
      default:
        break;
    }
  }

  const out = [`# Suivi sport et santé — du ${fmtKey(from)} au ${fmtKey(to)}`, ''];

  const summary = buildSummary(sorted, sel, inRange, byId, nameOf);
  if (summary.length) out.push('## Résumé de la période', ...summary, '');

  if (preamble.length) {
    out.push('## Traitements en cours sur la période', ...preamble, '');
  }

  if (sel.has('symptom')) {
    const counts = new Map();
    for (const e of sorted) {
      if (e.kind === 'symptom' && inRange(dayKey(e.at))) counts.set(e.itemId, (counts.get(e.itemId) || 0) + 1);
    }
    if (counts.size) {
      out.push('## Symptômes : nombre sur la période');
      [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), 'fr'))
        .forEach(([id, n]) => out.push(`- ${nameOf(id)} : ${n} fois`));
      out.push('');
    }
  }

  const keys = [...days.keys()].sort();
  for (const k of keys) {
    out.push(`## ${fmtKey(k)}`);
    const d = days.get(k);
    for (const [b, title] of BUCKETS) {
      if (d.has(b)) out.push(`### ${title}`, ...d.get(b));
    }
    out.push('');
  }

  if (!keys.length && !preamble.length) out.push('Aucune saisie sur cette période pour les sections choisies.', '');

  return out.join('\n').trimEnd() + '\n';
}

/** Chiffres clés de la période : nombre de séances, durées, évolution des poids. */
function buildSummary(sorted, sel, inRange, byId, nameOf) {
  const lines = [];
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const of = (kind) => sorted.filter((e) => e.kind === kind && inRange(dayKey(e.at)));

  if (sel.has('strength')) {
    const list = of('strength');
    if (list.length) {
      const days = new Set(list.map((e) => dayKey(e.at))).size;
      lines.push(`- Musculation : ${plural(days, 'séance', 'séances')}, ${plural(list.length, 'exercice saisi', 'exercices saisis')}`);
      const byEx = new Map();
      for (const e of list) if (isNum(e.weight)) (byEx.get(e.itemId) || byEx.set(e.itemId, []).get(e.itemId)).push(e.weight);
      const changes = [];
      for (const [id, ws] of byEx) {
        if (ws.length > 1 && ws[0] !== ws[ws.length - 1]) changes.push(`${nameOf(id)} ${fmtNum(ws[0])} → ${fmtNum(ws[ws.length - 1])} kg`);
      }
      if (changes.length) lines.push(`- Évolution des poids : ${changes.join(' ; ')}`);
      const hard = list.filter((e) => (e.feel || []).includes('hard')).length;
      const easy = list.filter((e) => (e.feel || []).length && (e.feel || []).slice(0, e.sets).every((f) => f === 'easy')).length;
      if (hard || easy) {
        lines.push(`- Ressenti : ${plural(hard, 'exercice avec au moins une série difficile', 'exercices avec au moins une série difficile')}, ${plural(easy, 'exercice entièrement facile', 'exercices entièrement faciles')}`);
      }
    }
  }
  if (sel.has('cardio')) {
    const list = of('cardio');
    if (list.length) {
      const total = list.reduce((s, e) => s + (e.durationSec || 0), 0);
      lines.push(`- Cardio : ${plural(list.length, 'séance', 'séances')}, ${fmtDuration(total)} au total`);
    }
  }
  if (sel.has('sport')) {
    const list = of('sport');
    if (list.length) lines.push(`- Autres sports : ${plural(list.length, 'séance', 'séances')}`);
  }
  if (sel.has('symptom')) {
    const list = of('symptom');
    if (list.length) lines.push(`- Symptômes : ${plural(list.length, 'occurrence notée', 'occurrences notées')}`);
  }
  if (sel.has('measure')) {
    const list = of('measure');
    const out = list.filter((e) => outOfRange(refsFor(e, byId.get(e.itemId)), e.value)).length;
    if (list.length) lines.push(`- Mesures : ${plural(list.length, 'valeur', 'valeurs')}${out ? `, dont ${out} hors des valeurs de référence` : ''}`);
  }
  return lines;
}

function oneLine(s) {
  return String(s).replace(/\s*\n+\s*/g, ' / ').trim();
}
