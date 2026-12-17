// Ranking of 2-digit number pairs (a number together with its reverse) from past draws.
// Only draws strictly before the target date are ever used.
import { weekdayOf, weekdayName } from './dates.js';

/** @typedef {import('./dates.js').Draw} Draw */
/** @typedef {'top'|'bottom'|'both'} Mode */
/** @typedef {{key:string, numbers:string[], rank:number, score:number,
 *   hotHits:number, hotObs:number, hotDraws:number, gap:number, everHit:boolean,
 *   dayHits:number, dayObs:number, dayDraws:number, weekday:number}} RankedPair */

const two = (n) => String(n).padStart(2, '0');
const reverse = (s) => s[1] + s[0];

/** 45 pairs like {06, 60} plus 10 doubles like {77}. key = the smaller number. */
export const PAIRS = (() => {
  const out = [];
  for (let n = 0; n < 100; n++) {
    const s = two(n);
    const r = reverse(s);
    if (s < r) out.push({ key: s, numbers: [s, r] });
    else if (s === r) out.push({ key: s, numbers: [s] });
  }
  return out;
})();

export function pairOf(num) {
  const r = reverse(num);
  return num < r ? num : r;
}

/**
 * @param {Draw[]} draws sorted ascending
 * @param {Mode} mode
 * @returns {{date:string, values:string[]}[]} oldest → newest, only draws before targetDate
 */
export function observationsBefore(draws, mode, targetDate) {
  return draws
    .filter((d) => d.date < targetDate)
    .map((d) => {
      const top = d.first.slice(-2);
      const values = mode === 'top' ? [top] : mode === 'bottom' ? [d.last2] : [top, d.last2];
      return { date: d.date, values };
    });
}

/** Average-rank percentile (0..1) of each value, ties share their average rank. */
function percentiles(values) {
  const n = values.length;
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const pct = new Array(n);
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && order[j + 1][0] === order[i][0]) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) pct[order[k][1]] = n > 1 ? (avgRank - 1) / (n - 1) : 0;
    i = j + 1;
  }
  return pct;
}

/**
 * @param {Draw[]} draws
 * @param {Mode} mode
 * @param {string} targetDate
 * @param {{hot:number, gap:number, day:number}} [weights]
 * @param {{hotWindow?:number}} [opts]
 * @returns {RankedPair[]} all 55 pairs, rank 1 = best
 */
export function rankPairs(draws, mode, targetDate, weights = { hot: 1, gap: 1, day: 1 }, opts = {}) {
  const hotWindow = opts.hotWindow ?? 20;
  const obs = observationsBefore(draws, mode, targetDate);
  const weekday = weekdayOf(targetDate);
  const hot = obs.slice(-hotWindow);
  const sameDay = obs.filter((o) => weekdayOf(o.date) === weekday);
  const countIn = (list, set) => list.reduce((n, o) => n + o.values.filter((v) => set.has(v)).length, 0);
  const obsCount = (list) => list.reduce((n, o) => n + o.values.length, 0);

  const rows = PAIRS.map((p) => {
    const set = new Set(p.numbers);
    let gap = obs.length;
    let everHit = false;
    for (let i = obs.length - 1; i >= 0; i--) {
      if (obs[i].values.some((v) => set.has(v))) {
        gap = obs.length - 1 - i;
        everHit = true;
        break;
      }
    }
    return {
      key: p.key, numbers: p.numbers, rank: 0, score: 0,
      hotHits: countIn(hot, set), hotObs: obsCount(hot), hotDraws: hot.length,
      gap, everHit,
      dayHits: countIn(sameDay, set), dayObs: obsCount(sameDay), dayDraws: sameDay.length,
      weekday,
    };
  });

  const size = (r) => r.numbers.length;
  const hotPct = percentiles(rows.map((r) => r.hotHits / size(r)));
  const gapPct = percentiles(rows.map((r) => r.gap * size(r)));
  const dayPct = percentiles(rows.map((r) => (r.dayObs ? r.dayHits / r.dayObs / size(r) : 0)));

  let w = { hot: Number(weights.hot) || 0, gap: Number(weights.gap) || 0, day: Number(weights.day) || 0 };
  if (w.hot + w.gap + w.day <= 0) w = { hot: 1, gap: 1, day: 1 };
  const total = w.hot + w.gap + w.day;
  rows.forEach((r, i) => {
    r.score = (w.hot * hotPct[i] + w.gap * gapPct[i] + w.day * dayPct[i]) / total;
  });

  rows.sort((a, b) => b.score - a.score || a.gap - b.gap || (a.key < b.key ? -1 : 1));
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}

/** @param {RankedPair} p */
export function reasonText(p) {
  const gapText = !p.everHit ? 'ยังไม่เคยออก' : p.gap === 0 ? 'ออกงวดล่าสุด' : `หายไป ${p.gap} งวด`;
  return `ออก ${p.hotHits} ครั้งใน ${p.hotDraws} งวดล่าสุด · ${gapText} · วัน${weekdayName(p.weekday)}ออก ${p.dayHits} จาก ${p.dayDraws} งวด`;
}
