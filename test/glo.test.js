import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGloResult, byDateBody, mergeDraws } from '../src/lib/glo.js';

const latest = JSON.parse(readFileSync(new URL('./fixtures/glo-latest.json', import.meta.url), 'utf8'));
const byDate = JSON.parse(readFileSync(new URL('./fixtures/glo-by-date.json', import.meta.url), 'utf8'));
const expected = { date: '2026-12-01', first: '272375', last2: '83', last3f: ['276', '866'], last3b: ['417', '792'] };

test('parses latest shape', () => assert.deepEqual(parseGloResult(latest), expected));

test('parses by-date shape', () => assert.deepEqual(parseGloResult(byDate), expected));

test('null response → null', () => assert.equal(parseGloResult({ status: true, response: null }), null));

test('partial results (live draw) → null', () => {
  const p = structuredClone(latest);
  delete p.response.data.last3b;
  assert.equal(parseGloResult(p), null);
  const q = structuredClone(latest);
  q.response.data.first.number[0].value = 'xxxxxx';
  assert.equal(parseGloResult(q), null);
});

test('byDateBody', () => assert.deepEqual(byDateBody('2026-12-01'), { date: '01', month: '12', year: '2026' }));

test('mergeDraws sorts, dedupes, reports added', () => {
  const a = { ...expected, date: '2026-11-16' };
  const r = mergeDraws([expected], [a, expected]);
  assert.deepEqual(r.draws.map((d) => d.date), ['2026-11-16', '2026-12-01']);
  assert.deepEqual(r.added, ['2026-11-16']);
});

test('mergeDraws replaces a same-date draw only when fields differ', () => {
  const fixed = { ...expected, last2: '84' };
  const r = mergeDraws([expected], [fixed]);
  assert.equal(r.draws[0].last2, '84');
  assert.deepEqual(r.added, ['2026-12-01']);
});
