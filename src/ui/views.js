// Pure HTML-string renderers. Every dynamic value goes through escapeHtml.
import { formatThaiDate } from '../lib/dates.js';
import { reasonText, pairOf } from '../lib/stats.js';

/** @typedef {import('../lib/dates.js').Tab} Tab */
/** @typedef {import('../lib/stats.js').RankedPair} RankedPair */
/** @typedef {import('../lib/allocate.js').Allocation} Allocation */

const MODE_LABEL = { top: 'บน', bottom: 'ล่าง', both: 'บน+ล่าง' };
const TAB_STATUS = { done: 'ออกแล้ว', today: 'วันนี้', upcoming: 'งวดหน้า', overdue: 'รอผล' };
export const DISCLAIMER = 'สถิติจากผลย้อนหลังเพื่อศึกษาข้อมูล ผลแต่ละงวดสุ่มแยกกัน การจัดอันดับไม่ได้เพิ่มโอกาสถูกรางวัล';

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const e = escapeHtml;

const pairLabel = (numbers) => numbers.join(' · ');

/** @param {Tab[]} tabs */
export function renderTabs(tabs, activeIndex) {
  const items = tabs.map((t, i) => `
    <button class="tab${i === activeIndex ? ' is-active' : ''} tab--${e(t.status)}" role="tab"
      data-action="tab" data-index="${i}" aria-selected="${i === activeIndex}">
      <span class="tab__date">${e(formatThaiDate(t.date, 'short'))}</span>
      <span class="tab__status">${e(TAB_STATUS[t.status])}</span>
    </button>`).join('');
  return `<nav class="tabs" role="tablist" aria-label="เลือกงวด">${items}</nav>`;
}

/** @param {Tab} tab */
export function renderDrawHeader(tab) {
  const badges = [];
  if (tab.status === 'today') badges.push('<span class="badge badge--today">ออกวันนี้ · รอผล</span>');
  if (tab.status === 'overdue') badges.push('<span class="badge badge--wait">รอผล · อาจเลื่อนวัน</span>');
  if (tab.status === 'overdue' && tab.overdueDays >= 2) badges.push('<span class="badge badge--warn">⚠ ข้อมูลอาจยังไม่อัปเดต</span>');
  if (tab.status === 'done') badges.push('<span class="badge badge--done">ออกผลแล้ว</span>');
  return `<header class="draw-head">
    <p class="draw-head__label">งวด</p>
    <h1 class="draw-head__date">${e(formatThaiDate(tab.date, 'long'))}</h1>
    <div class="draw-head__badges">${badges.join('')}</div>
  </header>`;
}

export function renderControls(s) {
  const modes = ['top', 'bottom', 'both'].map((m) => `
    <button class="seg__btn" data-action="mode" data-mode="${m}" aria-pressed="${s.mode === m}">${MODE_LABEL[m]}</button>`).join('');
  const weight = (id, label, v) => `
    <label class="weight">
      <span class="weight__label">${label}</span>
      <input type="range" id="w-${id}" min="0" max="3" step="1" value="${e(v)}" aria-label="น้ำหนัก ${label}">
      <span class="weight__value" data-weight-value="${id}">${e(v)}</span>
    </label>`;
  const counts = Array.from({ length: 55 }, (_, i) => i + 1)
    .map((n) => `<option value="${n}"${n === s.count ? ' selected' : ''}>${n}</option>`).join('');
  const units = [1, 5, 10]
    .map((u) => `<option value="${u}"${u === s.unit ? ' selected' : ''}>${u} บาท</option>`).join('');
  return `<section class="controls card">
    <div class="seg" role="group" aria-label="แทงแบบ">${modes}</div>
    <div class="controls__row">
      <label class="field">
        <span class="field__label">งบ (บาท)</span>
        <input id="budget" type="number" inputmode="numeric" min="0" step="5" value="${e(s.budget || '')}" placeholder="เช่น 100">
      </label>
      <label class="field">
        <span class="field__label">จำนวนคู่</span>
        <select id="count">${counts}</select>
      </label>
      <label class="field">
        <span class="field__label">ปัดทีละ</span>
        <select id="unit">${units}</select>
      </label>
    </div>
    <details class="weights">
      <summary>น้ำหนักการจัดอันดับ</summary>
      ${weight('hot', 'มาแรง', s.weights.hot)}
      ${weight('gap', 'ค้าง', s.weights.gap)}
      ${weight('day', 'ตามวัน', s.weights.day)}
    </details>
  </section>`;
}

function hitsOf(tab) {
  if (tab.status !== 'done' || !tab.draw) return { top: null, bottom: null };
  return { top: pairOf(tab.draw.first.slice(-2)), bottom: pairOf(tab.draw.last2) };
}

function priceText(item, mode) {
  if (mode === 'both') return `ตัวละ ${item.perLine}×${item.perLine}`;
  return `ตัวละ ${item.perLine} (${MODE_LABEL[mode]})`;
}

/**
 * @param {Allocation} allocation
 * @param {RankedPair[]} ranked
 * @param {Tab} tab
 */
export function renderRanking(allocation, ranked, tab) {
  const mode = allocation.mode;
  if (allocation.error === 'NO_BUDGET') {
    return `<section class="ranking card"><p class="note note--warn">ใส่งบเป็นจำนวนเงิน (บาท)</p></section>`;
  }
  if (allocation.error === 'TOO_SMALL') {
    const first = ranked[0];
    const min = (first ? first.numbers.length : 1) * (mode === 'both' ? 2 : 1) * allocation.unit;
    return `<section class="ranking card"><p class="note note--warn">งบน้อยเกินไป ต้องมีอย่างน้อย ${min} บาท</p></section>`;
  }
  const hits = hitsOf(tab);
  const byKey = new Map(ranked.map((p) => [p.key, p]));
  const rows = allocation.items.map((item) => {
    const p = byKey.get(item.key);
    const tags = [];
    if (hits.top === item.key) tags.push('<span class="hit">ออกบน</span>');
    if (hits.bottom === item.key) tags.push('<span class="hit">ออกล่าง</span>');
    return `<li class="rank-row${tags.length ? ' is-hit' : ''}">
      <span class="rank-row__rank">${item.rank}</span>
      <div class="rank-row__main">
        <div class="rank-row__line">
          <span class="rank-row__nums">${e(pairLabel(item.numbers))}</span>
          ${tags.join('')}
        </div>
        <div class="rank-row__price">${e(priceText(item, mode))} <span class="muted">(รวม ${item.subtotal})</span></div>
        ${p ? `<div class="rank-row__reason">${e(reasonText(p))}</div>` : ''}
      </div>
    </li>`;
  }).join('');
  const notes = [];
  if (allocation.effectiveCount < allocation.requestedCount) notes.push(`งบพอสำหรับ ${allocation.effectiveCount} คู่`);
  if (allocation.leftover > 0) notes.push(`เหลือ ${allocation.leftover} บาท`);
  return `<section class="ranking card">
    <ol class="rank-list">${rows}</ol>
    <div class="ranking__total">
      <span>รวม ${allocation.total} บาท</span>
      ${notes.map((n) => `<span class="note">${e(n)}</span>`).join('')}
    </div>
    <button class="btn btn--primary" data-action="copy">คัดลอกโพย</button>
    <p class="copy-status" role="status" aria-live="polite"></p>
  </section>`;
}

/**
 * Full ranking of all 55 pairs. Pairs in the buying list show their price; done tabs mark hits.
 * Always shown, even without a budget.
 * @param {RankedPair[]} ranked
 * @param {Allocation} allocation
 * @param {Tab} tab
 */
export function renderAllRanks(ranked, allocation, tab) {
  const hits = hitsOf(tab);
  const bought = new Map(allocation.items.map((it) => [it.key, it]));
  const mode = allocation.mode;
  const rows = ranked.map((p) => {
    const it = bought.get(p.key);
    const tags = [];
    if (hits.top === p.key) tags.push('<span class="hit">ออกบน</span>');
    if (hits.bottom === p.key) tags.push('<span class="hit">ออกล่าง</span>');
    const gap = !p.everHit ? 'ไม่เคย' : p.gap === 0 ? 'ล่าสุด' : `${p.gap} งวด`;
    const price = it ? (mode === 'both' ? `${it.perLine}×${it.perLine}` : `${it.perLine}`) : '';
    return `<tr class="all-ranks__row${tags.length ? ' is-hit' : ''}${it ? ' is-bought' : ''}">
      <td class="all-ranks__rank">${p.rank}</td>
      <td class="all-ranks__nums">${e(pairLabel(p.numbers))} ${tags.join('')}</td>
      <td>${p.hotHits}</td><td>${e(gap)}</td><td>${p.dayHits}/${p.dayDraws}</td>
      <td class="all-ranks__price">${e(price)}</td>
    </tr>`;
  }).join('');
  return `<section class="card all-ranks">
    <h2 class="card__title">อันดับทั้งหมด ${ranked.length} คู่</h2>
    <p class="muted all-ranks__hint">ออก = จำนวนครั้งใน ${ranked[0] ? ranked[0].hotDraws : 0} งวดล่าสุด · หายไป = งวดตั้งแต่ออกครั้งล่าสุด · ตามวัน = ออก/จำนวนงวดวันเดียวกัน · ซื้อ = ราคาต่อตัว${mode === 'both' ? ' (บน×ล่าง)' : ''}</p>
    <div class="table-wrap"><table class="table all-ranks__table">
      <thead><tr><th>#</th><th>คู่เลข</th><th>ออก</th><th>หายไป</th><th>ตามวัน</th><th>ซื้อ</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

/**
 * @param {Tab} tab
 * @param {RankedPair[]} ranked
 * @param {'top'|'bottom'|'both'} mode
 */
export function renderResult(tab, ranked, mode) {
  if (tab.status !== 'done' || !tab.draw) return '';
  const d = tab.draw;
  const top = d.first.slice(-2);
  const rankOf = (n) => {
    const p = ranked.find((r) => r.key === pairOf(n));
    return p ? p.rank : '–';
  };
  const lines = [];
  if (mode === 'top' || mode === 'both') lines.push(`${mode === 'both' ? 'บน · ' : ''}ผลจริง ${top} อยู่อันดับ ${rankOf(top)} จาก ${ranked.length}`);
  if (mode === 'bottom' || mode === 'both') lines.push(`${mode === 'both' ? 'ล่าง · ' : ''}ผลจริง ${d.last2} อยู่อันดับ ${rankOf(d.last2)} จาก ${ranked.length}`);
  const front = d.last3f.length ? d.last3f.join(' ') : '–';
  return `<section class="result card">
    <h2 class="card__title">ผลรางวัลงวดนี้</h2>
    <dl class="result__grid">
      <div><dt>รางวัลที่ 1</dt><dd class="result__first">${e(d.first)}</dd></div>
      <div><dt>2 ตัวบน</dt><dd class="result__big">${e(top)}</dd></div>
      <div><dt>2 ตัวล่าง</dt><dd class="result__big">${e(d.last2)}</dd></div>
      <div><dt>เลขหน้า 3 ตัว</dt><dd>${e(front)}</dd></div>
      <div><dt>เลขท้าย 3 ตัว</dt><dd>${e(d.last3b.join(' '))}</dd></div>
    </dl>
    ${lines.map((l) => `<p class="result__rank">${e(l)}</p>`).join('')}
  </section>`;
}

function choice(action, attr, values, current, suffix) {
  return `<div class="chips">${values.map((v) => `
    <button class="chip" data-action="${action}" data-${attr}="${v}" aria-pressed="${v === current}">${v} ${suffix}</button>`).join('')}</div>`;
}

function bars(title, values, expected) {
  const max = Math.max(expected, ...values, 1);
  const cols = values.map((v, i) => `
    <div class="bar"><div class="bar__fill" style="height:${((v / max) * 100).toFixed(1)}%"></div><span class="bar__label">${i}</span><span class="bar__value">${v}</span></div>`).join('');
  return `<div class="bars-block">
    <h3 class="bars__title">${title}</h3>
    <div class="bars" style="--expected:${(expected / max).toFixed(3)}">${cols}<div class="bars__expected" aria-hidden="true"></div></div>
  </div>`;
}

/** Number checker card. Rendered once per full render so typing never rebuilds the input. */
export function renderChecker(checkerText) {
  return `<article class="card">
      <h3 class="card__title">ตรวจคะแนนเลข</h3>
      <label class="field">
        <span class="field__label">ใส่ได้สูงสุด 5 เลข คั่นด้วยจุดหรือเว้นวรรค เช่น 06.45.89</span>
        <input id="checker" type="text" inputmode="decimal" autocomplete="off" value="${e(checkerText)}">
      </label>
      <ul class="checker" id="checker-results"></ul>
    </article>`;
}

/** @param {{number:string, key:string, rank:number, pair?:RankedPair}[]} checker */
export function renderCheckerResults(checker) {
  return checker.map((c) => `<li>
      <b>${e(c.number)}</b> → คู่ ${e(c.pair ? pairLabel(c.pair.numbers) : c.key)} อันดับ ${c.rank} จาก 55
      ${c.pair ? `<div class="muted">${e(reasonText(c.pair))}</div>` : ''}
    </li>`).join('');
}

/** @param {{history:any[], years:number, freq:any, freqWindow:number, digits:any, recent:any[]}} p */
export function renderStats(p) {
  const historyRows = p.history.length
    ? p.history.map((d) => `<tr>
        <td>${e(formatThaiDate(d.date, 'slip'))}</td><td>${e(d.first)}</td>
        <td><b>${e(d.first.slice(-2))}</b></td><td><b>${e(d.last2)}</b></td>
        <td>${e(d.last3f.length ? d.last3f.join(' ') : '–')}</td><td>${e(d.last3b.join(' '))}</td></tr>`).join('')
    : '<tr><td colspan="6" class="muted">ไม่มีงวดที่ตรงกันในช่วงนี้</td></tr>';
  const maxCount = Math.max(1, ...p.freq.counts);
  const cells = p.freq.counts.map((c, i) => `<div class="heat__cell" style="--a:${(c / maxCount).toFixed(2)}" title="${String(i).padStart(2, '0')}: ${c} ครั้ง"><span>${String(i).padStart(2, '0')}</span><small>${c}</small></div>`).join('');
  const list = (arr) => (arr.length ? arr.map(e).join(' · ') : '–');
  const recent = p.recent.map((r) => `<li><span class="muted">${e(formatThaiDate(r.date, 'short'))}</span><b>${e(r.top)}</b><b>${e(r.bottom)}</b></li>`).join('');
  return `<section class="stats">
    <h2 class="section-title">สถิติงวดนี้</h2>

    <article class="card">
      <h3 class="card__title">ผลย้อนหลังงวดเดียวกันของปีก่อน ๆ</h3>
      ${choice('years', 'years', [5, 10, 20], p.years, 'ปี')}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>งวด</th><th>รางวัลที่ 1</th><th>บน</th><th>ล่าง</th><th>หน้า 3</th><th>ท้าย 3</th></tr></thead>
        <tbody>${historyRows}</tbody>
      </table></div>
    </article>

    <article class="card">
      <h3 class="card__title">ความถี่ 00–99 <span class="muted">(${p.freq.drawsUsed} งวดล่าสุด)</span></h3>
      ${choice('freq', 'window', [20, 50, 100], p.freqWindow, 'งวด')}
      <div class="heat">${cells}</div>
      <dl class="freq-lists">
        <div><dt>ออกบ่อยสุด</dt><dd>${list(p.freq.mostFrequent)}</dd></div>
        <div><dt>ออก 1 ครั้ง</dt><dd>${list(p.freq.once)}</dd></div>
        <div><dt>ไม่เคยออก</dt><dd>${list(p.freq.never)}</dd></div>
      </dl>
    </article>

    <article class="card">
      <h3 class="card__title">หลักสิบ / หลักหน่วย <span class="muted">เส้นประ = ค่าที่คาดไว้ตามปกติ</span></h3>
      ${bars('หลักสิบ', p.digits.tens, p.digits.expected)}
      ${bars('หลักหน่วย', p.digits.units, p.digits.expected)}
    </article>

    <article class="card">
      <h3 class="card__title">ผล 20 งวดล่าสุด <span class="muted">(บน · ล่าง)</span></h3>
      <ol class="recent">${recent || '<li class="muted">–</li>'}</ol>
    </article>
  </section>`;
}

function formatUpdatedAt(iso) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
  if (!m) return '–';
  const be = Number(m[1].slice(0, 4)) + 543;
  return `${formatThaiDate(m[1], 'short')} ${be} ${m[2]}:${m[3]}`;
}

export function renderFooter({ lastDrawDate, updatedAt }) {
  return `<footer class="footer">
    <p>ข้อมูลล่าสุด: งวด${lastDrawDate ? e(formatThaiDate(lastDrawDate, 'long')) : ' –'} · อัปเดตเมื่อ ${e(formatUpdatedAt(updatedAt))}</p>
    <p>ที่มา: สำนักงานสลากกินแบ่งรัฐบาล</p>
    <p class="footer__disclaimer">${DISCLAIMER}</p>
  </footer>`;
}

export function renderError(message) {
  return `<section class="card error" role="alert"><p>${e(message)}</p></section>`;
}
