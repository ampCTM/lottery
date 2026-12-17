// Data for the stats section under the ranking. Every function uses only draws before targetDate
// (except sameSlotHistory, which looks at earlier years' draws of the same half-month slot).
import { slotOf } from './dates.js';
import { observationsBefore, pairOf } from './stats.js';

/** @typedef {import('./dates.js').Draw} Draw */
/** @typedef {import('./stats.js').Mode} Mode */

const two = (n) => String(n).padStart(2, '0');

/** Same half-month slot in previous years, newest first. */
export function sameSlotHistory(draws, targetDate, years) {
  const t = slotOf(targetDate);
  return draws
    .filter((d) => {
      const s = slotOf(d.date);
      return s.month === t.month && s.half === t.half && s.year < t.year && s.year >= t.year - years;
    })
    .reverse();
}

function windowObs(draws, mode, targetDate, window) {
  return observationsBefore(draws, mode, targetDate).slice(-window);
}

/** Per-number counts (index 0..99) over the last `window` draws. */
export function frequency(draws, mode, targetDate, window) {
  const obs = windowObs(draws, mode, targetDate, window);
  const counts = new Array(100).fill(0);
  for (const o of obs) for (const v of o.values) counts[Number(v)]++;
  const max = Math.max(...counts);
  const pick = (fn) => counts.map((c, i) => [c, two(i)]).filter(([c]) => fn(c)).map(([, s]) => s);
  return {
    counts,
    drawsUsed: obs.length,
    mostFrequent: max > 0 ? pick((c) => c === max) : [],
    once: pick((c) => c === 1),
    never: pick((c) => c === 0),
  };
}

/** Tens/units digit counts over the last `window` draws; expected = observations / 10. */
export function digitDistribution(draws, mode, targetDate, window) {
  const obs = windowObs(draws, mode, targetDate, window);
  const tens = new Array(10).fill(0);
  const units = new Array(10).fill(0);
  let n = 0;
  for (const o of obs) {
    for (const v of o.values) {
      tens[Number(v[0])]++;
      units[Number(v[1])]++;
      n++;
    }
  }
  return { tens, units, expected: n / 10 };
}

/** Last n draws before the target, newest first. */
export function recentResults(draws, targetDate, n = 20) {
  return draws
    .filter((d) => d.date < targetDate)
    .slice(-n)
    .reverse()
    .map((d) => ({ date: d.date, top: d.first.slice(-2), bottom: d.last2 }));
}

/** Free text → up to 5 unique 2-digit numbers. 1-digit tokens are padded, 3+ digit tokens ignored. */
export function parseCheckerInput(text) {
  const out = [];
  for (const token of String(text || '').split(/\D+/)) {
    if (!token || token.length > 2) continue;
    const n = token.padStart(2, '0');
    if (!out.includes(n)) out.push(n);
    if (out.length === 5) break;
  }
  return out;
}

/** @param {import('./stats.js').RankedPair[]} ranked */
export function checkNumbers(numbers, ranked) {
  return numbers.map((number) => {
    const key = pairOf(number);
    const pair = ranked.find((p) => p.key === key);
    return { number, key, rank: pair ? pair.rank : 0, pair };
  });
}
