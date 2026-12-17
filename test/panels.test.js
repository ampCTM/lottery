import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sameSlotHistory, frequency, digitDistribution, recentResults, parseCheckerInput, checkNumbers,
} from '../src/lib/panels.js';
import { rankPairs } from '../src/lib/stats.js';

const mk = (date, first, last2) => ({ date, first, last2, last3f: ['111', '222'], last3b: ['333', '444'] });

test('sameSlotHistory matches moved New Year draws', () => {
  const draws = [mk('2023-12-30', '000001', '01'), mk('2024-01-17', '000002', '02'),
    mk('2025-01-02', '000003', '03'), mk('2026-01-02', '000004', '04')];
  assert.deepEqual(sameSlotHistory(draws, '2027-01-02', 5).map((d) => d.date), ['2026-01-02', '2025-01-02', '2023-12-30']);
  assert.deepEqual(sameSlotHistory(draws, '2027-01-02', 1).map((d) => d.date), ['2026-01-02']);
  assert.deepEqual(sameSlotHistory(draws, '2026-01-02', 5).map((d) => d.date), ['2025-01-02', '2023-12-30']);
});

test('frequency and lists', () => {
  const draws = [mk('2026-11-01', '000006', '10'), mk('2026-11-16', '000006', '11'), mk('2026-12-01', '000060', '12')];
  const f = frequency(draws, 'top', '2026-12-17', 50);
  assert.equal(f.counts[6], 2);
  assert.equal(f.counts[60], 1);
  assert.equal(f.drawsUsed, 3);
  assert.deepEqual(f.mostFrequent, ['06']);
  assert.deepEqual(f.once, ['60']);
  assert.equal(f.never.length, 98);
});

test('frequency window counts draws and excludes the target', () => {
  const draws = [mk('2026-11-01', '000006', '10'), mk('2026-11-16', '000007', '11'), mk('2026-12-01', '000008', '12')];
  const f = frequency(draws, 'both', '2026-12-01', 1);
  assert.equal(f.drawsUsed, 1);
  assert.equal(f.counts[7], 1);
  assert.equal(f.counts[11], 1);
  assert.equal(f.counts[6], 0);
  assert.deepEqual(frequency([], 'top', '2026-12-01', 20).mostFrequent, []);
});

test('digitDistribution', () => {
  const draws = [mk('2026-11-01', '000006', '10'), mk('2026-11-16', '000061', '11')];
  const g = digitDistribution(draws, 'top', '2026-12-17', 50);
  assert.equal(g.tens[0], 1);
  assert.equal(g.tens[6], 1);
  assert.equal(g.units[6], 1);
  assert.equal(g.units[1], 1);
  assert.equal(g.expected, 0.2);
});

test('recentResults newest first, before target only', () => {
  const draws = [mk('2026-11-16', '123456', '78'), mk('2026-12-01', '272375', '83')];
  assert.deepEqual(recentResults(draws, '2026-12-01'), [{ date: '2026-11-16', top: '56', bottom: '78' }]);
});

test('parseCheckerInput cleans junk', () => {
  assert.deepEqual(parseCheckerInput('6, 60 abc 123 7 7'), ['06', '60', '07']);
  assert.deepEqual(parseCheckerInput('1 2 3 4 5 6 7'), ['01', '02', '03', '04', '05']);
  assert.deepEqual(parseCheckerInput(''), []);
});

test('checkNumbers maps to pair rank', () => {
  const draws = [mk('2026-11-04', '100006', '11'), mk('2026-11-11', '100060', '22')];
  const ranked = rankPairs(draws, 'top', '2026-12-02');
  const [r] = checkNumbers(['60'], ranked);
  assert.equal(r.number, '60');
  assert.equal(r.key, '06');
  assert.equal(r.rank, ranked.find((p) => p.key === '06').rank);
  assert.equal(r.pair.key, '06');
});
