// Split a budget across the top-ranked pairs. Every chosen pair first gets one unit per line;
// the rest is shared by rank weight (rank 1 gets the most), so a small budget still covers many pairs.

/** @typedef {import('./stats.js').Mode} Mode */
/** @typedef {{rank:number, key:string, numbers:string[], perLine:number, perNumber:number, subtotal:number}} AllocItem */
/** @typedef {{mode:Mode, unit:number, items:AllocItem[], total:number, leftover:number,
 *   requestedCount:number, effectiveCount:number, error?:'NO_BUDGET'|'TOO_SMALL'}} Allocation */

export const MAX_PAIRS = 55;

/**
 * @param {{budget:number, count:number, mode:Mode, ranked:{key:string, numbers:string[], rank:number}[], unit?:number}} args
 * @returns {Allocation}
 */
export function allocate({ budget, count, mode, ranked, unit = 5 }) {
  const requestedCount = Math.max(1, Math.min(MAX_PAIRS, Math.floor(Number(count)) || 1));
  const base = { mode, unit, items: [], total: 0, leftover: 0, requestedCount, effectiveCount: 0 };
  const B = Math.floor(Number(budget));
  if (!Number.isFinite(B) || B <= 0) return { ...base, error: 'NO_BUDGET' };

  const L = mode === 'both' ? 2 : 1;
  const lines = (p) => p.numbers.length * L;

  // Largest K whose minimum (one unit on every line) fits the budget.
  let K = Math.min(requestedCount, ranked.length);
  const minCost = (k) => ranked.slice(0, k).reduce((s, p) => s + lines(p) * unit, 0);
  while (K >= 1 && minCost(K) > B) K--;
  if (K < 1) return { ...base, leftover: B, error: 'TOO_SMALL' };

  const picks = ranked.slice(0, K);
  const rest = B - minCost(K);
  const denom = picks.reduce((s, p, i) => s + (K - i) * lines(p), 0);
  const perLine = picks.map((p, i) => unit + Math.floor((rest * (K - i)) / denom / unit) * unit);

  let leftover = B - perLine.reduce((s, a, i) => s + a * lines(picks[i]), 0);
  // One pass from rank 1: hand out the rounding remainder without letting a lower rank overtake a higher one.
  for (let i = 0; i < K; i++) {
    const step = lines(picks[i]) * unit;
    if (leftover >= step && (i === 0 || perLine[i] + unit <= perLine[i - 1])) {
      perLine[i] += unit;
      leftover -= step;
    }
  }

  const items = picks.map((p, i) => ({
    rank: p.rank, key: p.key, numbers: p.numbers,
    perLine: perLine[i], perNumber: perLine[i] * L, subtotal: perLine[i] * lines(p),
  }));
  const total = items.reduce((s, it) => s + it.subtotal, 0);
  return { ...base, items, total, leftover, effectiveCount: K };
}
