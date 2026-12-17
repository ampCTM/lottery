import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml, renderTabs, renderDrawHeader, renderControls, renderRanking, renderResult,
  renderStats, renderFooter, renderError, renderChecker, renderCheckerResults, renderAllRanks,
} from '../src/ui/views.js';
import { allocate } from '../src/lib/allocate.js';
import { DEFAULT_SETTINGS } from '../src/ui/settings.js';

const pair = (key, rank) => ({
  key, numbers: key[0] === key[1] ? [key] : [key, key[1] + key[0]], rank, score: 0.5,
  hotHits: 1, hotObs: 20, hotDraws: 20, gap: 3, everHit: true, dayHits: 2, dayObs: 50, dayDraws: 50, weekday: 4,
});
const ranked = ['06', '08', '12', '13', '14'].map((k, i) => pair(k, i + 1));
const upcoming = { date: '2026-12-17', status: 'upcoming', overdueDays: 0 };

test('escapeHtml', () => assert.equal(escapeHtml('<a&"\'>'), '&lt;a&amp;&quot;&#39;&gt;'));

test('renderTabs marks active and labels', () => {
  const html = renderTabs([{ date: '2026-12-01', status: 'done', overdueDays: 0 }, { date: '2026-12-17', status: 'today', overdueDays: 0 }], 1);
  assert.match(html, /17 ธ\.ค\./);
  assert.match(html, /<button[^>]*data-index="1"[^>]*aria-selected="true"|<button[^>]*aria-selected="true"[^>]*data-index="1"/);
  assert.match(html, /<button[^>]*data-index="0"[^>]*aria-selected="false"|<button[^>]*aria-selected="false"[^>]*data-index="0"/);
});

test('renderDrawHeader badges', () => {
  assert.match(renderDrawHeader({ date: '2026-12-17', status: 'today', overdueDays: 0 }), /ออกวันนี้ · รอผล/);
  assert.match(renderDrawHeader({ date: '2026-12-17', status: 'overdue', overdueDays: 1 }), /รอผล · อาจเลื่อนวัน/);
  assert.match(renderDrawHeader({ date: '2026-12-17', status: 'overdue', overdueDays: 2 }), /ข้อมูลอาจยังไม่อัปเดต/);
  assert.doesNotMatch(renderDrawHeader({ date: '2026-12-17', status: 'overdue', overdueDays: 1 }), /ข้อมูลอาจยังไม่อัปเดต/);
  assert.match(renderDrawHeader(upcoming), /วันพฤหัสบดีที่ 17 ธ\.ค\. 2569/);
});

test('renderControls reflects settings', () => {
  const html = renderControls({ ...DEFAULT_SETTINGS, budget: 60, mode: 'top' });
  assert.match(html, /id="budget"[^>]*value="60"|value="60"[^>]*id="budget"/);
  assert.match(html, /data-mode="top"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-mode="top"/);
  for (const id of ['count', 'unit', 'w-hot', 'w-gap', 'w-day']) assert.match(html, new RegExp(`id="${id}"`));
  assert.equal((html.match(/<option value="\d+"[^>]*>\d+<\/option>/g) || []).length, 55, 'count 1–55');
  assert.match(html, /<input id="unit" type="number"[^>]*value="1"/, 'unit is a typed number, not a dropdown');
  assert.doesNotMatch(html, /<select id="unit"/);
});

test('allocation works with any typed unit', () => {
  const a = allocate({ budget: 100, count: 3, mode: 'top', ranked, unit: 3 });
  assert.ok(a.items.every((i) => i.perLine % 3 === 0 && i.perLine >= 3));
  assert.equal(a.total + a.leftover, 100);
});

test('renderAllRanks lists all pairs with buy price, and marks hits on done tabs', () => {
  const all = Array.from({ length: 55 }, (_, i) => pair(['06', '08'][i] || `${String(10 + i).padStart(2, '0')}`, i + 1));
  const allocation = allocate({ budget: 60, count: 2, mode: 'both', ranked: all, unit: 5 });
  const html = renderAllRanks(all, allocation, upcoming);
  assert.equal((html.match(/<tr class="all-ranks__row/g) || []).length, 55);
  assert.match(html, /อันดับทั้งหมด 55 คู่/);
  assert.match(html, /06 · 60/);
  assert.match(html, /10×10/);
  const done = { date: '2026-12-01', status: 'done', overdueDays: 0,
    draw: { date: '2026-12-01', first: '272308', last2: '11', last3f: ['276', '866'], last3b: ['417', '792'] } };
  assert.match(renderAllRanks(all, allocation, done), /is-hit/);
  const noBudget = allocate({ budget: 0, count: 2, mode: 'both', ranked: all });
  assert.equal((renderAllRanks(all, noBudget, upcoming).match(/<tr class="all-ranks__row/g) || []).length, 55);
});

test('renderRanking shows pairs, prices and total', () => {
  const allocation = allocate({ budget: 60, count: 2, mode: 'both', ranked });
  const html = renderRanking(allocation, ranked, upcoming);
  assert.match(html, /06 · 60/);
  assert.match(html, /10×10/);
  assert.match(html, /5×5/);
  assert.match(html, /รวม 60 บาท/);
  assert.match(html, /data-action="copy"/);
  assert.match(html, /ออก 1 ครั้งใน 20 งวดล่าสุด/);
});

test('renderRanking notes: reduced count, leftover, no budget, too small', () => {
  assert.match(renderRanking(allocate({ budget: 20, count: 5, mode: 'both', ranked }), ranked, upcoming), /งบพอสำหรับ 1 คู่/);
  assert.match(renderRanking(allocate({ budget: 65, count: 2, mode: 'top', ranked }), ranked, upcoming), /เหลือ 5 บาท/);
  assert.match(renderRanking(allocate({ budget: 0, count: 2, mode: 'top', ranked }), ranked, upcoming), /ใส่งบเป็นจำนวนเงิน \(บาท\)/);
  assert.match(renderRanking(allocate({ budget: 15, count: 1, mode: 'both', ranked }), ranked, upcoming), /งบน้อยเกินไป ต้องมีอย่างน้อย 20 บาท/);
});

test('renderRanking marks hits on a done tab', () => {
  const done = { date: '2026-12-01', status: 'done', overdueDays: 0,
    draw: { date: '2026-12-01', first: '272360', last2: '80', last3f: ['276', '866'], last3b: ['417', '792'] } };
  const html = renderRanking(allocate({ budget: 60, count: 2, mode: 'both', ranked }), ranked, done);
  assert.match(html, /ออกบน/);
  assert.match(html, /ออกล่าง/);
});

test('renderResult shows actual rank', () => {
  const all = Array.from({ length: 55 }, (_, i) => pair(i === 36 ? '57' : `x${i}`, i + 1));
  const done = { date: '2026-12-01', status: 'done', overdueDays: 0,
    draw: { date: '2026-12-01', first: '272375', last2: '83', last3f: ['276', '866'], last3b: ['417', '792'] } };
  const html = renderResult(done, all, 'top');
  assert.match(html, /ผลจริง 75 อยู่อันดับ 37 จาก 55/);
  assert.match(html, /272375/);
  assert.equal(renderResult(upcoming, all, 'top'), '');
});

test('renderResult shows – for old-format draws without front 3-digit', () => {
  const done = { date: '2010-03-01', status: 'done', overdueDays: 0,
    draw: { date: '2010-03-01', first: '215227', last2: '97', last3f: [], last3b: ['374', '457', '470', '627'] } };
  const html = renderResult(done, ranked, 'bottom');
  assert.match(html, /–/);
  assert.match(html, /374 457 470 627/);
});

test('renderStats renders all sections', () => {
  const html = renderStats({
    history: [{ date: '2026-01-02', first: '837706', last2: '16', last3f: ['111', '222'], last3b: ['333', '444'] }],
    years: 10,
    freq: { counts: new Array(100).fill(0).map((_, i) => (i === 6 ? 3 : 0)), drawsUsed: 50, mostFrequent: ['06'], once: [], never: ['00'] },
    freqWindow: 50,
    digits: { tens: new Array(10).fill(1), units: new Array(10).fill(1), expected: 1 },
    recent: [{ date: '2026-12-01', top: '75', bottom: '83' }],
  });
  assert.match(html, /837706/);
  assert.match(html, /ออกบ่อยสุด/);
  assert.match(html, /หลักสิบ/);
  assert.match(html, /75/);
  // the checker lives outside the re-rendered stats so typing never loses the input
  assert.doesNotMatch(html, /id="checker"/);
  // expected-line position is a unitless fraction so CSS calc() can scale it
  assert.match(html, /--expected:1\.000/);
});

test('renderChecker: phone keypad with separators, escaped value, results slot', () => {
  const html = renderChecker('60<script>');
  assert.match(html, /id="checker"/);
  assert.match(html, /inputmode="decimal"/);
  assert.match(html, /id="checker-results"/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /60&lt;script&gt;/);
});

test('renderCheckerResults lists rank and reason', () => {
  const html = renderCheckerResults([{ number: '60', key: '06', rank: 1, pair: ranked[0] }]);
  assert.match(html, /<li>/);
  assert.match(html, /อันดับ 1 จาก 55/);
  assert.match(html, /06 · 60/);
  assert.equal(renderCheckerResults([]), '');
});

test('renderError', () => assert.match(renderError('โหลดข้อมูลผลหวยไม่สำเร็จ ลองรีเฟรชอีกครั้ง'), /โหลดข้อมูลผลหวยไม่สำเร็จ/));

test('footer disclaimer always present', () => {
  const html = renderFooter({ lastDrawDate: '2026-12-01', updatedAt: '2026-12-01T16:35:00+07:00' });
  assert.match(html, /สถิติจากผลย้อนหลังเพื่อศึกษาข้อมูล ผลแต่ละงวดสุ่มแยกกัน การจัดอันดับไม่ได้เพิ่มโอกาสถูกรางวัล/);
  assert.match(html, /อัปเดตเมื่อ 1 ธ\.ค\. 2569 16:35/);
});
