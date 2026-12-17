// Government Lottery Office (GLO) API helpers: request bodies, response parsing, merging.

/** @typedef {import('./dates.js').Draw} Draw */

export const GLO_LATEST_URL = 'https://www.glo.or.th/api/lottery/getLatestLottery';
export const GLO_BY_DATE_URL = 'https://www.glo.or.th/api/checking/getLotteryResult';

/** @returns {{date:string, month:string, year:string}} */
export function byDateBody(date) {
  const [year, month, day] = date.split('-');
  return { date: day, month, year };
}

const values = (prize) => (prize && Array.isArray(prize.number) ? prize.number.map((n) => String(n.value)) : []);

/**
 * Parse either API shape into a Draw. Returns null when there is no draw on that date
 * or when the result is incomplete (e.g. still being announced live).
 * @returns {Draw|null}
 */
export function parseGloResult(json) {
  const res = json && json.response;
  if (!res) return null;
  const level = res.result || res;
  const data = level && level.data;
  const date = level && level.date;
  if (!data || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [first] = values(data.first);
  const [last2] = values(data.last2);
  const last3f = values(data.last3f);
  const last3b = values(data.last3b);
  // Two complete formats exist: since 2015-09-01 front 3-digit ×2 + back 3-digit ×2;
  // before that no front 3-digit and back 3-digit ×4. Anything else is a partial (live) result.
  const threeDigits = last3f.every((v) => /^\d{3}$/.test(v)) && last3b.every((v) => /^\d{3}$/.test(v));
  const complete = (last3f.length === 2 && last3b.length === 2) || (last3f.length === 0 && last3b.length === 4);
  const ok = /^\d{6}$/.test(first || '') && /^\d{2}$/.test(last2 || '') && threeDigits && complete;
  return ok ? { date, first, last2, last3f, last3b } : null;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Merge incoming draws into existing ones (sorted ascending, unique by date).
 * @returns {{draws: Draw[], added: string[]}} added = dates that are new or changed
 */
export function mergeDraws(existing, incoming) {
  const byDate = new Map(existing.map((d) => [d.date, d]));
  const added = [];
  for (const d of incoming) {
    const prev = byDate.get(d.date);
    if (!prev || !same(prev, d)) {
      byDate.set(d.date, d);
      if (!added.includes(d.date)) added.push(d.date);
    }
  }
  return { draws: [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), added: added.sort() };
}
