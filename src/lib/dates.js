// Draw-date logic. Dates are "YYYY-MM-DD" strings (CE) and all arithmetic is done in UTC
// so results never depend on the device timezone.

/** @typedef {{date:string, first:string, last2:string, last3f:string[], last3b:string[]}} Draw */
/** @typedef {{date:string, status:'done'|'today'|'upcoming'|'overdue', overdueDays:number, draw?:Draw}} Tab */

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const DAY_MS = 86400000;
const BANGKOK_OFFSET_MS = 7 * 3600000;

const pad = (n) => String(n).padStart(2, '0');

function parts(date) {
  const [y, m, d] = date.split('-').map(Number);
  return { y, m, d };
}

function toMs(date) {
  const { y, m, d } = parts(date);
  return Date.UTC(y, m - 1, d);
}

function fromMs(ms) {
  const t = new Date(ms);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

export function weekdayName(n) {
  return WEEKDAYS[n];
}

/** @param {Date} [now] */
export function todayBangkok(now = new Date()) {
  return fromMs(now.getTime() + BANGKOK_OFFSET_MS);
}

export function addDays(date, n) {
  return fromMs(toMs(date) + n * DAY_MS);
}

/** b − a in days */
export function daysBetween(a, b) {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

/** 0 = Sunday */
export function weekdayOf(date) {
  return new Date(toMs(date)).getUTCDay();
}

/** @param {'short'|'long'|'slip'} style */
export function formatThaiDate(date, style) {
  const { y, m, d } = parts(date);
  const be = y + 543;
  if (style === 'short') return `${d} ${MONTHS[m - 1]}`;
  if (style === 'slip') return `${d} ${MONTHS[m - 1]} ${String(be).slice(-2)}`;
  return `วัน${WEEKDAYS[weekdayOf(date)]}ที่ ${d} ${MONTHS[m - 1]} ${be}`;
}

/**
 * Half-month slot a draw belongs to. Day ≤ 8 → first half of that month, 9–25 → second half,
 * ≥ 26 (e.g. 30 Dec) → first half of the next month.
 * @returns {{year:number, month:number, half:1|2}}
 */
export function slotOf(date) {
  const { y, m, d } = parts(date);
  if (d <= 8) return { year: y, month: m, half: 1 };
  if (d <= 25) return { year: y, month: m, half: 2 };
  return m === 12 ? { year: y + 1, month: 1, half: 1 } : { year: y, month: m + 1, half: 1 };
}

export function slotKey(date) {
  const s = slotOf(date);
  return `${s.year}-${pad(s.month)}-${s.half}`;
}

/** Rule-based draw date for a regular 1st/16th date, applying the holiday exceptions. */
function applyRules(y, m, d) {
  if (m === 1 && d === 1 && y >= 2025) return ymd(y, 1, 2);
  if (m === 1 && d === 16) return ymd(y, 1, 17);
  if (m === 5 && d === 1) return ymd(y, 5, 2);
  return ymd(y, m, d);
}

/**
 * Clean a hand-edited schedule: keep only real dates written as YYYY-MM-DD, sorted and unique.
 * Anything else (not a list, "2027-1-2", "17/12/2026", "2027-02-30") is dropped.
 * @returns {string[]}
 */
export function sanitizeSchedule(value) {
  if (!Array.isArray(value)) return [];
  const ok = value.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && fromMs(toMs(d)) === d);
  return [...new Set(ok)].sort();
}

/** The next `count` rule-based draw dates strictly after `date`. */
export function fallbackDatesAfter(date, count) {
  const out = [];
  let { y, m } = parts(date);
  while (out.length < count) {
    for (const d of [1, 16]) {
      const candidate = applyRules(y, m, d);
      if (candidate > date && out.length < count) out.push(candidate);
    }
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

/**
 * Upcoming draws after the last draw that has a result.
 * @param {Draw[]} draws sorted ascending
 * @param {string[]} schedule announced draw dates (override rule dates in the same slot)
 * @param {string} today Bangkok date
 * @returns {Tab[]}
 */
export function upcomingDraws(draws, schedule, today, count = 2) {
  const last = draws.length ? draws[draws.length - 1].date : addDays(today, -1);
  const usedSlots = new Set(draws.map((d) => slotKey(d.date)));
  const scheduled = schedule.filter((d) => d > last);
  const scheduledSlots = new Set(scheduled.map(slotKey));
  const fallback = fallbackDatesAfter(last, count + 4).filter((d) => !scheduledSlots.has(slotKey(d)));
  const dates = [...new Set([...scheduled, ...fallback])]
    .filter((d) => !usedSlots.has(slotKey(d)))
    .sort()
    .slice(0, count);
  return dates.map((date) => {
    if (date > today) return { date, status: 'upcoming', overdueDays: 0 };
    if (date === today) return { date, status: 'today', overdueDays: 0 };
    return { date, status: 'overdue', overdueDays: daysBetween(date, today) };
  });
}

/**
 * Tabs: last 3 draws with results, then the next 2 draws. Default = first upcoming.
 * @returns {{tabs: Tab[], defaultIndex: number}}
 */
export function buildTabs(draws, schedule, today) {
  const done = draws.slice(-3).map((draw) => ({ date: draw.date, status: 'done', overdueDays: 0, draw }));
  return { tabs: [...done, ...upcomingDraws(draws, schedule, today, 2)], defaultIndex: done.length };
}
