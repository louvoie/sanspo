// Graphiques en SVG, dessinés ici (aucune bibliothèque externe). Couleurs = variables du thème.
// Toucher ou survoler le graphique affiche la valeur la plus proche au-dessus du tracé.

import { h } from './ui.js';
import { fmtNum } from './model.js';
import { fmtDate } from './time.js';

const NS = 'http://www.w3.org/2000/svg';
const W = 340;

function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
}

export function niceTicks(min, max, count = 4) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const r = raw / mag;
  const step = (r >= 7.5 ? 10 : r >= 3.5 ? 5 : r >= 1.5 ? 2 : 1) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi, ticks };
}

const shortDate = (ts) => fmtDate(ts).slice(0, 6) + fmtDate(ts).slice(8);

/**
 * Courbe(s) dans le temps.
 * series : [{ name, points: [{ x: instant, y: nombre, out?: booléen }], dashed? }]
 * band : { min, max } zone de référence facultative.
 */
export function lineChart({ title, series, band, unit = '' }) {
  const H = 190;
  const pad = { l: 42, r: series.length > 1 ? 70 : 14, t: 14, b: 26 };
  const all = series.flatMap((se) => se.points);
  if (all.length < 2) return null;
  let x0 = Math.min(...all.map((p) => p.x));
  let x1 = Math.max(...all.map((p) => p.x));
  if (x0 === x1) {
    x0 -= 86400000;
    x1 += 86400000;
  }
  const ys = all.map((p) => p.y);
  if (band) {
    // Une borne de référence proche des valeurs entre dans l'échelle ; trop loin, elle est coupée
    // au bord pour ne pas écraser la courbe.
    const dMin = Math.min(...ys);
    const dMax = Math.max(...ys);
    const reach = Math.max(dMax - dMin, Math.abs(dMax) * 0.1, 1);
    for (const b of [band.min, band.max]) if (Number.isFinite(b) && b >= dMin - reach && b <= dMax + reach) ys.push(b);
  }
  const { lo, hi, ticks } = niceTicks(Math.min(...ys), Math.max(...ys));
  const X = (x) => pad.l + ((x - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const Y = (y) => pad.t + (1 - (y - lo) / (hi - lo)) * (H - pad.t - pad.b);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title, class: 'chart-svg' });

  // Zone de référence en fond (neutre), puis grille discrète.
  if (band && (Number.isFinite(band.min) || Number.isFinite(band.max))) {
    const clamp = (v) => Math.min(hi, Math.max(lo, v));
    const top = Y(clamp(Number.isFinite(band.max) ? band.max : hi));
    const bottom = Y(clamp(Number.isFinite(band.min) ? band.min : lo));
    if (bottom - top > 1) {
      svg.append(s('rect', { x: pad.l, y: top, width: W - pad.l - pad.r, height: bottom - top, class: 'chart-band' }));
      svg.append(s('text', { x: W - pad.r - 4, y: top + 12, 'text-anchor': 'end', class: 'chart-band-label' }, 'zone de référence'));
    }
  }
  for (const t of ticks) {
    svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: Y(t), y2: Y(t), class: 'chart-grid' }));
    svg.append(s('text', { x: pad.l - 6, y: Y(t) + 4, 'text-anchor': 'end', class: 'chart-axis' }, fmtNum(t)));
  }
  const xLabels = [x0, x1];
  if (x1 - x0 > 20 * 86400000) xLabels.splice(1, 0, (x0 + x1) / 2);
  xLabels.forEach((x, i) =>
    svg.append(s('text', { x: X(x), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle', class: 'chart-axis' }, shortDate(x))),
  );

  // Tracés
  for (const se of series) {
    const pts = [...se.points].sort((a, b) => a.x - b.x);
    if (!pts.length) continue;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
    svg.append(s('path', { d, class: 'chart-line' + (se.dashed ? ' dashed' : '') }));
    const many = pts.length > 40;
    pts.forEach((p, i) => {
      if (many && !p.out && i !== pts.length - 1) return;
      svg.append(s('circle', { cx: X(p.x), cy: Y(p.y), r: 4, class: 'chart-dot' + (p.out ? ' out' : '') }));
    });
    if (series.length > 1) {
      const last = pts[pts.length - 1];
      svg.append(s('text', { x: X(last.x) + 8, y: Y(last.y) + 4, class: 'chart-series-label' }, se.name));
    }
  }

  // Lecture au toucher : ligne verticale + points mis en évidence + valeur au-dessus.
  const guide = s('line', { y1: pad.t, y2: H - pad.b, class: 'chart-guide', visibility: 'hidden' });
  const marks = series.map(() => s('circle', { r: 6, class: 'chart-focus', visibility: 'hidden' }));
  svg.append(guide, ...marks);
  const readout = h('div', { class: 'chart-readout', 'aria-live': 'polite' });
  const xsAll = [...new Set(all.map((p) => p.x))].sort((a, b) => a - b);
  const show = (x) => {
    const parts = [];
    guide.setAttribute('x1', X(x));
    guide.setAttribute('x2', X(x));
    guide.setAttribute('visibility', 'visible');
    series.forEach((se, i) => {
      const p = se.points.find((q) => q.x === x);
      if (!p) {
        marks[i].setAttribute('visibility', 'hidden');
        return;
      }
      marks[i].setAttribute('cx', X(p.x));
      marks[i].setAttribute('cy', Y(p.y));
      marks[i].setAttribute('visibility', 'visible');
      parts.push(`${series.length > 1 ? se.name + ' ' : ''}${fmtNum(p.y)}${unit ? ' ' + unit : ''}${p.out ? ' (hors réf.)' : ''}`);
    });
    readout.textContent = `${fmtDate(x)} · ${parts.join(' · ')}`;
  };
  const hit = s('rect', { x: pad.l - 10, y: 0, width: W - pad.l - pad.r + 20, height: H, class: 'chart-hit' });
  const onPointer = (ev) => {
    const box = svg.getBoundingClientRect();
    const vx = ((ev.clientX - box.left) / box.width) * W;
    let best = xsAll[0];
    for (const x of xsAll) if (Math.abs(X(x) - vx) < Math.abs(X(best) - vx)) best = x;
    show(best);
  };
  hit.addEventListener('pointerdown', onPointer);
  hit.addEventListener('pointermove', onPointer);
  svg.append(hit);
  show(xsAll[xsAll.length - 1]);

  const legend =
    series.length > 1
      ? h(
          'div',
          { class: 'chart-legend' },
          series.map((se) => h('span', { class: 'chart-key' + (se.dashed ? ' dashed' : '') }, h('span', { class: 'chart-swatch' }), se.name)),
        )
      : null;

  return h('div', { class: 'card pad chart' }, h('div', { class: 'chart-title' }, title), legend, readout, svg);
}

/**
 * Barres (ex. : occurrences par semaine).
 * bars : [{ label: "03/11", detail: "Semaine du 03/11/2026", value: nombre }]
 */
export function barChart({ title, bars, unitLabel = '' }) {
  const H = 160;
  const pad = { l: 30, r: 8, t: 12, b: 24 };
  const max = Math.max(1, ...bars.map((b) => b.value));
  const { hi, ticks } = niceTicks(0, max, Math.min(4, max));
  const intTicks = ticks.filter((t) => Number.isInteger(t));
  const slot = (W - pad.l - pad.r) / bars.length;
  const bw = Math.max(4, slot - 2);
  const Y = (v) => pad.t + (1 - v / hi) * (H - pad.t - pad.b);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title, class: 'chart-svg' });
  for (const t of intTicks) {
    svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: Y(t), y2: Y(t), class: 'chart-grid' }));
    svg.append(s('text', { x: pad.l - 6, y: Y(t) + 4, 'text-anchor': 'end', class: 'chart-axis' }, String(t)));
  }
  const readout = h('div', { class: 'chart-readout', 'aria-live': 'polite' });
  const rects = [];
  const show = (i) => {
    rects.forEach((r, j) => r?.classList.toggle('focus', j === i));
    const b = bars[i];
    readout.textContent = `${b.detail} : ${b.value} ${unitLabel}`.trim();
  };
  bars.forEach((b, i) => {
    const x = pad.l + i * slot + 1;
    if (b.value > 0) {
      const y = Y(b.value);
      const bottom = Y(0);
      const r = Math.min(4, bw / 2, bottom - y);
      // Barre aux coins supérieurs arrondis, posée sur la ligne de base.
      const d = `M${x},${bottom} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${bottom} Z`;
      const p = s('path', { d, class: 'chart-bar' });
      rects[i] = p;
      svg.append(p);
    }
    if (i % 3 === bars.length % 3 || i === bars.length - 1) {
      svg.append(s('text', { x: x + bw / 2, y: H - 6, 'text-anchor': 'middle', class: 'chart-axis' }, b.label));
    }
    const hit = s('rect', { x: pad.l + i * slot, y: 0, width: slot, height: H, class: 'chart-hit' });
    hit.addEventListener('pointerdown', () => show(i));
    hit.addEventListener('pointermove', () => show(i));
    svg.append(hit);
  });
  svg.append(s('line', { x1: pad.l, x2: W - pad.r, y1: Y(0), y2: Y(0), class: 'chart-baseline' }));
  show(bars.length - 1);
  return h('div', { class: 'card pad chart' }, h('div', { class: 'chart-title' }, title), readout, svg);
}
