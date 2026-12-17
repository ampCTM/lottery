// Split a budget across the top-ranked pairs. Higher rank → more money per number.

/** @typedef {import('./stats.js').Mode} Mode */
/** @typedef {{rank:number, key:string, numbers:string[], perLine:number, perNumber:number, subtotal:number}} AllocItem */
/** @typedef {{mode:Mode, unit:number, items:AllocItem[], total:number, leftover:number,
 *   requestedCount:number, effectiveCount:number, error?:'NO_BUDGET'|'TOO_SMALL'}} Allocation */

/**
 * @param {{budget:number, count:number, mode:Mode, ranked:{key:string, numbers:string[], rank:number}[], unit?:number}} args
 * @returns {Allocation}
 */
export function allocate({ budget, count, mode, ranked, unit = 5 }) {
  const requestedCount = Math.max(1, Math.min(10, Math.floor(Number(count)) || 1));
  const base = { mode, unit, items: [], total: 0, leftover: 0, requestedCount, effectiveCount: 0 };
  const B = Math.floor(Number(budget));
  if (!Number.isFinite(B) || B <= 0) return { ...base, error: 'NO_BUDGET' };

  const L = mode === 'both' ? 2 : 1;
  let K = Math.min(requestedCount, ranked.length);
  let perLine = [];
  for (; K >= 1; K--) {
    const picks = ranked.slice(0, K);
    const denom = picks.reduce((s, p, i) => s + (K - i) * p.numbers.length * L, 0);
    perLine = picks.map((p, i) => Math.floor((B * (K - i)) / denom / unit) * unit);
    if (perLine[K - 1] > 0) break;
  }
  if (K < 1) return { ...base, leftover: B, error: 'TOO_SMALL' };

  const picks = ranked.slice(0, K);
  const cost = (i) => picks[i].numbers.length * L;
  let leftover = B - perLine.reduce((s, a, i) => s + a * cost(i), 0);
  // One pass from rank 1: hand out the rounding remainder without letting a lower rank overtake a higher one.
  for (let i = 0; i < K; i++) {
    const step = cost(i) * unit;
    if (leftover >= step && (i === 0 || perLine[i] + unit <= perLine[i - 1])) {
      perLine[i] += unit;
      leftover -= step;
    }
  }

  const items = picks.map((p, i) => ({
    rank: p.rank, key: p.key, numbers: p.numbers,
    perLine: perLine[i], perNumber: perLine[i] * L, subtotal: perLine[i] * cost(i),
  }));
  const total = items.reduce((s, it) => s + it.subtotal, 0);
  return { ...base, items, total, leftover, effectiveCount: K };
}
