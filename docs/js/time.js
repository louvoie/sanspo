// Dates et heures, toujours exprimées à l'heure de Paris,
// quel que soit le fuseau réglé sur l'appareil.
// Les instants sont stockés en millisecondes (epoch UTC) ; les jours en clés "AAAA-MM-JJ".

export const TZ = 'Europe/Paris';

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
const weekdayFmt = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, weekday: 'long' });

export const pad = (n, len = 2) => String(n).padStart(len, '0');

/** Composantes date/heure à Paris d'un instant. */
export function parisParts(ts) {
  const o = {};
  for (const p of partsFmt.formatToParts(new Date(ts))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
}

/** Instant correspondant à une heure murale de Paris. */
export function parisToTs(y, m, d, h = 0, mi = 0) {
  const target = Date.UTC(y, m - 1, d, h, mi);
  let ts = target;
  for (let i = 0; i < 4; i++) {
    const p = parisParts(ts);
    const diff = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - target;
    if (diff === 0) return ts;
    ts -= diff;
  }
  return ts;
}

export function dayKey(ts) {
  const p = parisParts(ts);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}
export const todayKey = () => dayKey(Date.now());

export function parseKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}
export function isKey(key) {
  return parseKey(key) !== null;
}
export function keyToTs(key, h = 0, mi = 0) {
  const k = parseKey(key);
  return k ? parisToTs(k.y, k.m, k.d, h, mi) : NaN;
}
export function addDays(key, n) {
  const k = parseKey(key);
  const dt = new Date(Date.UTC(k.y, k.m - 1, k.d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
export function daysBetween(a, b) {
  const ka = parseKey(a);
  const kb = parseKey(b);
  return Math.round((Date.UTC(kb.y, kb.m - 1, kb.d) - Date.UTC(ka.y, ka.m - 1, ka.d)) / 86400000);
}

/** Lundi de la semaine d'un jour (clé). */
export function weekStart(key) {
  const k = parseKey(key);
  const dow = new Date(Date.UTC(k.y, k.m - 1, k.d)).getUTCDay(); // 0 = dimanche
  return addDays(key, -((dow + 6) % 7));
}

/** "AAAA-MM-JJ" → "JJ/MM/AAAA" */
export function fmtKey(key) {
  const k = parseKey(key);
  return k ? `${pad(k.d)}/${pad(k.m)}/${k.y}` : '';
}
export const fmtDate = (ts) => fmtKey(dayKey(ts));
export function fmtTime(ts) {
  const p = parisParts(ts);
  return `${pad(p.h)}:${pad(p.mi)}`;
}
export const fmtDateTime = (ts) => `${fmtDate(ts)} à ${fmtTime(ts)}`;

/** Valeur pour <input type="datetime-local">, à l'heure de Paris. */
export function toInputDT(ts) {
  const p = parisParts(ts);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
}
export function fromInputDT(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(str || '');
  return m ? parisToTs(+m[1], +m[2], +m[3], +m[4], +m[5]) : NaN;
}

export function weekday(key) {
  const w = weekdayFmt.format(keyToTs(key, 12));
  return w.charAt(0).toUpperCase() + w.slice(1);
}
export function dayLabel(key) {
  const t = todayKey();
  if (key === t) return `Aujourd’hui · ${fmtKey(key)}`;
  if (key === addDays(t, -1)) return `Hier · ${fmtKey(key)}`;
  return `${weekday(key)} ${fmtKey(key)}`;
}

/** Affichage du minuteur : "05:07" ou "1:05:07". */
export function fmtTimer(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Durée lisible : "45 s", "32 min", "1 h 05". */
export function fmtDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return '';
  if (sec < 60) return `${Math.round(sec)} s`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${pad(min % 60)}`;
}
