import test from 'node:test';
import assert from 'node:assert/strict';
import { PAIRS, pairOf, rankPairs, reasonText, observationsBefore } from '../src/lib/stats.js';

const mk = (date, first, last2) => ({ date, first, last2, last3f: ['000', '000'], last3b: ['000', '000'] });
// 2026-11-04 Wed, 11-11 Wed, 11-18 Wed, 11-25 Wed, 11-27 Fri, 12-02 Wed (target)
const draws = [mk('2026-11-04', '100006', '11'), mk('2026-11-11', '100060', '22'),
  mk('2026-11-18', '100077', '06'), mk('2026-11-25', '100012', '33'),
  mk('2026-11-27', '100006', '44'), mk('2026-12-02', '999999', '99')];

test('PAIRS and pairOf', () => {
  assert.equal(PAIRS.length, 55);
  assert.equal(pairOf('60'), '06');
  assert.equal(pairOf('77'), '77');
  assert.deepEqual(PAIRS.find((p) => p.key === '06').numbers, ['06', '60']);
  assert.deepEqual(PAIRS.find((p) => p.key === '77').numbers, ['77']);
});

test('observationsBefore per mode', () => {
  assert.deepEqual(observationsBefore(draws, 'top', '2026-11-18').map((o) => o.values), [['06'], ['60']]);
  assert.deepEqual(observationsBefore(draws, 'bottom', '2026-11-18').map((o) => o.values), [['11'], ['22']]);
  assert.deepEqual(observationsBefore(draws, 'both', '2026-11-11').map((o) => o.values), [['06', '11']]);
});

test('indicators for top mode (target 2026-12-02 is Wednesday)', () => {
  const r = rankPairs(draws, 'top', '2026-12-02');
  const p06 = r.find((p) => p.key === '06');
  assert.equal(p06.hotHits, 3);
  assert.equal(p06.hotObs, 5);
  assert.equal(p06.gap, 0);
  assert.equal(p06.everHit, true);
  assert.equal(p06.dayHits, 2);
  assert.equal(p06.dayObs, 4);
  // hand-computed scores (equal weights): 77 ≈ 0.667, 06 ≈ 0.664, 12 ≈ 0.651, never-hit pairs ≈ 0.518
  assert.deepEqual(r.slice(0, 3).map((p) => p.key), ['77', '06', '12']);
  const p45 = r.find((p) => p.key === '45');
  assert.equal(p45.everHit, false);
  assert.equal(p45.gap, 5);
});

test('both mode counts two observations per draw', () => {
  const p06 = rankPairs(draws, 'both', '2026-12-02').find((p) => p.key === '06');
  assert.equal(p06.hotHits, 4);
  assert.equal(p06.hotObs, 10);
  assert.equal(p06.hotDraws, 5);
  assert.equal(p06.dayObs, 8);
  assert.equal(p06.dayDraws, 4);
  assert.equal(reasonText(p06), 'ออก 4 ครั้งใน 5 งวดล่าสุด · ออกงวดล่าสุด · วันพุธออก 3 จาก 4 งวด');
});

test('hot window limits to the last N draws', () => {
  const p06 = rankPairs(draws, 'top', '2026-12-02', undefined, { hotWindow: 2 }).find((p) => p.key === '06');
  assert.equal(p06.hotHits, 1);
  assert.equal(p06.hotDraws, 2);
});

test('no leakage: target draw and later draws are ignored', () => {
  const a = rankPairs(draws, 'top', '2026-11-25');
  const b = rankPairs(draws.slice(0, 3), 'top', '2026-11-25');
  assert.deepEqual(a, b);
});

test('deterministic order, all-zero weights behave like equal weights', () => {
  const eq = rankPairs(draws, 'top', '2026-12-02', { hot: 1, gap: 1, day: 1 });
  const zero = rankPairs(draws, 'top', '2026-12-02', { hot: 0, gap: 0, day: 0 });
  assert.deepEqual(zero.map((p) => p.key), eq.map((p) => p.key));
  assert.deepEqual(eq.map((p) => p.rank), Array.from({ length: 55 }, (_, i) => i + 1));
  assert.ok(eq.every((p) => Number.isFinite(p.score)));
});

test('weights change the order', () => {
  const hotOnly = rankPairs(draws, 'top', '2026-12-02', { hot: 3, gap: 0, day: 0 });
  assert.equal(hotOnly[0].key, '06');
});

test('empty history does not crash', () => {
  const r = rankPairs([], 'both', '2026-12-02');
  assert.equal(r.length, 55);
  assert.ok(r.every((p) => Number.isFinite(p.score)));
});

test('reasonText', () => {
  const r = rankPairs(draws, 'top', '2026-12-02');
  assert.equal(reasonText(r.find((p) => p.key === '06')), 'ออก 3 ครั้งใน 5 งวดล่าสุด · ออกงวดล่าสุด · วันพุธออก 2 จาก 4 งวด');
  assert.equal(reasonText(r.find((p) => p.key === '45')), 'ออก 0 ครั้งใน 5 งวดล่าสุด · ยังไม่เคยออก · วันพุธออก 0 จาก 4 งวด');
  assert.equal(reasonText(r.find((p) => p.key === '77')), 'ออก 1 ครั้งใน 5 งวดล่าสุด · หายไป 2 งวด · วันพุธออก 1 จาก 4 งวด');
});
