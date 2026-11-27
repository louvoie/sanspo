// Tests de la logique pure. Lancer : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as T from '../docs/js/time.js';
import * as M from '../docs/js/model.js';
import { buildExport } from '../docs/js/exporter.js';
import { makeBackup, parseBackup, backupFileName, APP_ID } from '../docs/js/backup.js';
import { SCHEMA_VERSION } from '../docs/js/migrations.js';

const at = (y, m, d, h = 12, mi = 0) => T.parisToTs(y, m, d, h, mi);

// ---------- Heure de Paris ----------

test('heure de Paris : hiver (UTC+1) et été (UTC+2)', () => {
  assert.equal(T.parisToTs(2026, 1, 15, 10, 0), Date.UTC(2026, 0, 15, 9, 0));
  assert.equal(T.parisToTs(2026, 7, 15, 10, 0), Date.UTC(2026, 6, 15, 8, 0));
});

test('clé de jour à Paris autour de minuit', () => {
  // 23:30 UTC le 26/11 = 00:30 à Paris le 27/11
  assert.equal(T.dayKey(Date.UTC(2026, 10, 26, 23, 30)), '2026-11-27');
  assert.equal(T.fmtDate(Date.UTC(2026, 10, 26, 23, 30)), '27/11/2026');
});

test('aller-retour champ datetime-local', () => {
  const ts = at(2026, 3, 29, 14, 5); // jour du passage à l'heure d'été
  assert.equal(T.toInputDT(ts), '2026-03-29T14:05');
  assert.equal(T.fromInputDT('2026-03-29T14:05'), ts);
  assert.ok(Number.isNaN(T.fromInputDT('')));
});

test('calcul de jours', () => {
  assert.equal(T.addDays('2026-11-27', -6), '2026-11-21');
  assert.equal(T.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(T.daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(T.fmtKey('2026-01-05'), '05/01/2026');
});

test('minuteur et durées', () => {
  assert.equal(T.fmtTimer(0), '00:00');
  assert.equal(T.fmtTimer(65_400), '01:05');
  assert.equal(T.fmtTimer(3_725_000), '1:02:05');
  assert.equal(T.fmtDuration(45), '45 s');
  assert.equal(T.fmtDuration(32 * 60), '32 min');
  assert.equal(T.fmtDuration(65 * 60), '1 h 05');
});

// ---------- Nombres ----------

test('nombres à la française', () => {
  assert.equal(M.fmtNum(2.5), '2,5');
  assert.equal(M.parseNum('2,5'), 2.5);
  assert.equal(M.parseNum(' 142 '), 142);
  assert.equal(M.parseNum(''), null);
  assert.ok(Number.isNaN(M.parseNum('abc')));
  assert.ok(Number.isNaN(M.parseNum('1,2,3')));
});

// ---------- Musculation ----------

test('poids disponibles d’une machine', () => {
  assert.deepEqual(M.machineWeights({ min: 5, max: 20, step: 5 }), [5, 10, 15, 20]);
  assert.deepEqual(M.machineWeights({ min: 2.5, max: 10, step: 2.5 }), [2.5, 5, 7.5, 10]);
  assert.deepEqual(M.machineWeights({ min: 5, max: 22, step: 5 }), [5, 10, 15, 20]);
  assert.deepEqual(M.weightOptions({ tab: 'free' }, [6, 2, 4, 4]), [2, 4, 6]);
});

test('réglages par défaut = dernière saisie, sinon valeurs initiales', () => {
  const ex = { tab: 'machine', min: 5, max: 80, step: 5 };
  assert.deepEqual(M.strengthDefaults(ex, [], []), { weight: 5, sets: 3, reps: 10 });
  const entries = [
    { weight: 40, sets: 4, reps: 'instinct', marks: ['', 'lighter', '', ''] },
    { weight: 35, sets: 3, reps: 12 },
  ];
  // Un repère « − » ne change jamais le poids par défaut.
  assert.deepEqual(M.strengthDefaults(ex, entries, []), { weight: 40, sets: 4, reps: 'instinct' });
});

test('repères : sens selon le mode de répétitions', () => {
  assert.equal(M.markCode('+', 12), 'heavier');
  assert.equal(M.markCode('-', 12), 'lighter');
  assert.equal(M.markCode('+', 'instinct'), 'longer');
  assert.equal(M.markCode('-', 'instinct'), 'shorter');
  assert.equal(M.markCode('', 12), '');
  assert.equal(M.nextSign(''), '+');
  assert.equal(M.nextSign('+'), '-');
  assert.equal(M.nextSign('-'), '');
});

// ---------- Ressenti par série ----------

test('ressenti : Normal en premier, puis Facile, Difficile, non évalué', () => {
  assert.equal(M.nextFeel(''), 'normal');
  assert.equal(M.nextFeel('normal'), 'easy');
  assert.equal(M.nextFeel('easy'), 'hard');
  assert.equal(M.nextFeel('hard'), '');
  assert.equal(M.nextFeel(undefined), 'normal');
});

test('poids du corps', () => {
  assert.equal(M.fmtWeight(M.BODYWEIGHT), 'Poids du corps');
  assert.equal(M.strengthLine('Pompes', { weight: M.BODYWEIGHT, sets: 3, reps: 12 }), 'Pompes : poids du corps, 3 séries × 12 rép.');
  assert.equal(M.strengthSummary({ weight: M.BODYWEIGHT, sets: 3, reps: 'instinct' }), 'Poids du corps · 3 × Instinct');
});

test('semaine commençant le lundi', () => {
  assert.equal(T.weekStart('2026-11-27'), '2026-11-23'); // vendredi → lundi
  assert.equal(T.weekStart('2026-11-23'), '2026-11-23');
  assert.equal(T.weekStart('2026-11-29'), '2026-11-23'); // dimanche
});

test('ressenti : lignes par série combinées aux repères', () => {
  const e = { sets: 3, reps: 10, marks: ['', '', 'heavier'], feel: ['normal', '', 'hard'] };
  assert.deepEqual(M.setLines(e), ['Série 1 : ressentie normale', 'Série 3 : poids tenté plus lourd, ressentie difficile']);
  const same = { sets: 3, marks: ['', 'lighter', ''], feel: ['normal', 'normal', 'normal'] };
  assert.deepEqual(M.setLines(same), ['Ressenti : toutes les séries normales', 'Série 2 : a dû baisser le poids']);
  assert.deepEqual(M.setLines({ sets: 3, marks: [] }), [], 'ancienne saisie sans ressenti');
});

test('icône : premier caractère visible, emoji composé compris', () => {
  assert.equal(M.firstGrapheme(' 🏋️ salle'), '🏋️');
  assert.equal(M.firstGrapheme('😵‍💫'), '😵‍💫');
  assert.equal(M.firstGrapheme('   '), '');
});

// ---------- Ordre des listes ----------

const names = (list) => list.map((x) => x.name).join(',');
const apply = (all, changed) => all.map((it) => changed.find((c) => c.id === it.id) || it).sort(M.byOrder);

test('ordre : les éléments sans numéro viennent après, par ordre alphabétique', () => {
  const list = [{ name: 'Zumba' }, { name: 'Yoga', order: 2 }, { name: 'Aviron' }, { name: 'Natation', order: 1 }];
  assert.equal(names([...list].sort(M.byOrder)), 'Natation,Yoga,Aviron,Zumba');
});

test('ordre : monter, descendre, mettre en premier', () => {
  let all = ['A', 'B', 'C', 'D'].map((n) => ({ id: n, name: n }));
  const ids = () => all.map((x) => x.id);
  all = apply(all, M.reorder(all, ids(), 'C', -1));
  assert.equal(names(all), 'A,C,B,D');
  all = apply(all, M.reorder(all, ids(), 'A', 1));
  assert.equal(names(all), 'C,A,B,D');
  all = apply(all, M.reorder(all, ids(), 'D', 'first'));
  assert.equal(names(all), 'D,C,A,B');
  assert.deepEqual(M.reorder(all, ids(), 'D', -1), [], 'déjà en premier');
  assert.deepEqual(M.reorder(all, ids(), 'B', 1), [], 'déjà en dernier');
});

test('ordre : un déplacement dans un sous-ensemble ne bouge pas les autres', () => {
  // Machines : M1, M2 ; poids libres : L1 ; archivé : X
  let all = [
    { id: 'M1', name: 'M1', order: 1 },
    { id: 'L1', name: 'L1', order: 2 },
    { id: 'X', name: 'X', order: 3, archived: true },
    { id: 'M2', name: 'M2', order: 4 },
  ];
  all = apply(all, M.reorder(all, ['M1', 'M2'], 'M2', -1));
  assert.equal(names(all), 'M2,L1,X,M1');
  assert.equal(names(M.normalizeOrder(all).length ? apply(all, M.normalizeOrder(all)) : all), 'M2,L1,X,M1');
});

// ---------- Traitements et mesures ----------

test('traitements en cours', () => {
  const period = { mode: 'period', start: '2026-11-20', end: '2026-11-27' };
  const ongoing = { mode: 'ongoing', start: '2026-01-01', end: null };
  const once = { mode: 'once', at: at(2026, 11, 27) };
  assert.ok(M.treatmentActiveOn(period, '2026-11-27'));
  assert.ok(!M.treatmentActiveOn(period, '2026-11-28'));
  assert.ok(M.treatmentActiveOn(ongoing, '2030-05-01'));
  assert.ok(!M.treatmentActiveOn(once, '2026-11-27'));
});

test('valeurs de référence', () => {
  const t = { mtype: 'simple', unit: 'µg/L', refMin: 30, refMax: 300 };
  assert.ok(M.outOfRange(t, 12));
  assert.ok(!M.outOfRange(t, 30));
  assert.ok(M.outOfRange(t, 301));
  assert.equal(M.refText(t), 'réf. 30–300');
  assert.ok(!M.outOfRange({ mtype: 'simple' }, 1e9));
});

// ---------- Export pour Claude coach ----------

function sampleData() {
  const items = [
    { id: 'presse', kind: 'exercise', name: 'Presse à cuisses', tab: 'machine', min: 5, max: 80, step: 5, info: 'NE PAS EXPORTER' },
    { id: 'curl', kind: 'exercise', name: 'Curl haltères', tab: 'free' },
    { id: 'velo', kind: 'cardio', name: 'Vélo' },
    { id: 'fcm', kind: 'cardioMeasure', name: 'FC moyenne', unit: 'bpm' },
    { id: 'yoga', kind: 'sport', name: 'Yoga' },
    { id: 'migraine', kind: 'symptom', name: 'Migraine' },
    { id: 'para', kind: 'treatment', name: 'Paracétamol', dosage: '500 mg' },
    { id: 'levo', kind: 'treatment', name: 'Levothyrox' },
    { id: 'ferri', kind: 'measureType', name: 'Ferritine', unit: 'µg/L', refMin: 30, refMax: 300, mtype: 'simple' },
    { id: 'ta', kind: 'measureType', name: 'Tension', unit: 'mmHg', mtype: 'bp' },
  ];
  const entries = [
    { id: 'e1', kind: 'strength', itemId: 'presse', at: at(2026, 11, 26, 18), weight: 40, sets: 3, reps: 12, marks: ['', '', 'heavier'], note: 'gêne au genou droit en fin de série' },
    { id: 'e2', kind: 'strength', itemId: 'curl', at: at(2026, 11, 26, 18, 20), weight: 6, sets: 3, reps: 'instinct', marks: ['', 'shorter', ''], feel: ['', '', ''], note: '' },
    { id: 'e3', kind: 'cardio', itemId: 'velo', at: at(2026, 11, 26, 17), durationSec: 32 * 60, intensity: 5, measures: [{ typeId: 'fcm', value: 142 }] },
    { id: 'e4', kind: 'sport', itemId: 'yoga', at: at(2026, 11, 25, 9), intensity: 3, durationMin: 45, note: '' },
    { id: 'e5', kind: 'symptom', itemId: 'migraine', at: at(2026, 11, 25, 8, 15), note: 'au réveil' },
    { id: 'e6', kind: 'treatment', itemId: 'para', mode: 'once', at: at(2026, 11, 25, 8, 30), start: null, end: null },
    { id: 'e7', kind: 'treatment', itemId: 'levo', mode: 'ongoing', at: at(2026, 1, 1, 0), start: '2026-01-01', end: null },
    { id: 'e8', kind: 'measure', itemId: 'ferri', at: at(2026, 11, 24, 8), value: 12, bilanId: 'b1' },
    { id: 'e9', kind: 'measure', itemId: 'ta', at: at(2026, 11, 24, 9), sys: 125, dia: 82, pulse: 70, bilanId: null },
    { id: 'old', kind: 'strength', itemId: 'presse', at: at(2026, 10, 1, 18), weight: 30, sets: 3, reps: 10, marks: [], note: '' },
  ];
  return { items, entries };
}

const ALL = ['cardio', 'strength', 'sport', 'symptom', 'treatment', 'measure'];

test('export : format attendu par le cahier des charges', () => {
  const { items, entries } = sampleData();
  const md = buildExport({ items, entries, from: '2026-11-20', to: '2026-11-26', sections: ALL });
  const expected = [
    '## 26/11/2026',
    '### Musculation — Machines',
    '- Presse à cuisses : 40 kg, 3 séries × 12 rép.',
    '  - Série 3 : poids tenté plus lourd',
    '  - Difficultés : gêne au genou droit en fin de série',
    '### Musculation — Poids libres',
    "- Curl haltères : 6 kg, 3 séries, répétitions à l'instinct",
    '  - Série 2 : série ressentie plus courte',
    '### Cardio',
    '- Vélo : 32 min, intensité 5/7, FC moyenne 142 bpm',
  ].join('\n');
  assert.ok(md.includes(expected), md);
});

test('export : autres sections, ordre des dates, notes Information exclues', () => {
  const { items, entries } = sampleData();
  const md = buildExport({ items, entries, from: '2026-11-20', to: '2026-11-26', sections: ALL });
  assert.ok(md.startsWith('# Suivi sport et santé — du 20/11/2026 au 26/11/2026'));
  assert.ok(md.indexOf('## 24/11/2026') < md.indexOf('## 25/11/2026'));
  assert.ok(md.includes('- Yoga : intensité 3/7, 45 min'));
  assert.ok(md.includes('- Migraine à 08:15\n  - Note : au réveil'));
  assert.ok(md.includes('- Migraine : 1 fois'));
  assert.ok(md.includes('- Paracétamol (500 mg) : prise à 08:30'));
  assert.ok(md.includes('## Traitements en cours sur la période\n- Levothyrox : au long cours depuis le 01/01/2026'));
  assert.ok(md.includes('### Bilan sanguin\n- Ferritine : 12 µg/L (réf. 30–300) — hors valeurs de référence'));
  assert.ok(md.includes('### Mesures\n- Tension : 125/82 mmHg, pouls 70 bpm'));
  assert.ok(!md.includes('NE PAS EXPORTER'));
  assert.ok(!md.includes('30 kg'), 'saisie hors période exclue');
});

test('export : résumé de la période', () => {
  const { items, entries } = sampleData();
  const extra = [...entries, { id: 'e10', kind: 'strength', itemId: 'presse', at: at(2026, 11, 22, 18), weight: 35, sets: 3, reps: 12, marks: [], feel: ['easy', 'easy', 'easy'] }];
  const md = buildExport({ items, entries: extra, from: '2026-11-20', to: '2026-11-26', sections: ALL });
  assert.ok(md.includes('## Résumé de la période'), md);
  assert.ok(md.includes('- Musculation : 2 séances, 3 exercices saisis'), md);
  assert.ok(md.includes('- Évolution des poids : Presse à cuisses 35 → 40 kg'), md);
  assert.ok(md.includes('1 exercice entièrement facile'), md);
  assert.ok(md.includes('- Cardio : 1 séance, 32 min au total'), md);
  assert.ok(md.includes('- Mesures : 2 valeurs, dont 1 hors des valeurs de référence'), md);
});

test('références propres à chaque bilan', () => {
  const t = { mtype: 'simple', unit: 'µg/L', refMin: 30, refMax: 300, category: 'blood' };
  const old = { value: 25, refMin: 20, refMax: 250 }; // ancien labo : 25 était normal
  const now = { value: 25 }; // sans références notées : celles du type
  assert.ok(!M.isOut(old, t));
  assert.ok(M.isOut(now, t));
  assert.equal(M.refText(M.refsFor(old, t)), 'réf. 20–250');
  assert.ok(M.isBloodEntry({ bilanId: null }, t), 'analyse saisie seule = bilan sanguin');
  assert.ok(!M.isBloodEntry({ bilanId: 'b' }, { category: 'measure' }));
  assert.ok(M.isBloodEntry({ bilanId: 'b' }, {}), 'ancien type sans catégorie : déduit du bilan');
});

test('export : analyse avec références du jour', () => {
  const items = [{ id: 'f', kind: 'measureType', name: 'Ferritine', unit: 'µg/L', refMin: 30, refMax: 300, category: 'blood', mtype: 'simple' }];
  const entries = [{ id: 'x', kind: 'measure', itemId: 'f', at: at(2026, 11, 20, 9), value: 25, bilanId: null, refMin: 20, refMax: 250 }];
  const md = buildExport({ items, entries, from: '2026-11-20', to: '2026-11-20', sections: ['measure'] });
  assert.ok(md.includes('### Bilan sanguin\n- Ferritine : 25 µg/L (réf. 20–250)\n'), md);
  assert.ok(!md.includes('hors valeurs'), md);
});

test('export : seulement les sections choisies', () => {
  const { items, entries } = sampleData();
  const md = buildExport({ items, entries, from: '2026-11-20', to: '2026-11-26', sections: ['cardio'] });
  assert.ok(md.includes('### Cardio'));
  assert.ok(!md.includes('Musculation'));
  assert.ok(!md.includes('Migraine'));
  const empty = buildExport({ items, entries, from: '2025-01-01', to: '2025-01-02', sections: ALL });
  assert.ok(empty.includes('Aucune saisie'));
});

// ---------- Sauvegarde ----------

test('sauvegarde : nom de fichier daté et aller-retour', () => {
  assert.equal(backupFileName(at(2026, 11, 27, 10)), 'suivi-sport-2026-11-27.json');
  const { items, entries } = sampleData();
  const data = { items, entries, settings: { freeWeights: [2, 4], activeCardio: { itemId: 'velo', start: 1 }, lastBackup: 5 } };
  const obj = makeBackup(data, at(2026, 11, 27, 10), '1.0.0');
  assert.equal(obj.app, APP_ID);
  assert.equal(obj.format, SCHEMA_VERSION);
  assert.ok(!('activeCardio' in obj.settings), 'la séance en cours n’est pas sauvegardée');
  const back = parseBackup(JSON.stringify(obj));
  assert.deepEqual(back.data.items, items);
  assert.deepEqual(back.data.entries, entries);
  assert.deepEqual(back.data.settings, { freeWeights: [2, 4] });
  assert.equal(back.counts.entries, entries.length);
});

test('sauvegarde : fichiers refusés avec un message clair', () => {
  assert.throws(() => parseBackup('pas du json'), /illisible/);
  assert.throws(() => parseBackup('{"app":"autre"}'), /pas une sauvegarde/);
  assert.throws(() => parseBackup(JSON.stringify({ app: APP_ID, format: 999, items: [], entries: [] })), /plus récente/);
  assert.throws(() => parseBackup(JSON.stringify({ app: APP_ID, format: 1, items: [{}], entries: [] })), /abîmée/);
});
