// Guards the hand-edited and auto-updated data files, so a bad edit on GitHub turns CI red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sanitizeSchedule } from '../src/lib/dates.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('data/schedule.json is valid', () => {
  const s = read('data/schedule.json');
  assert.ok(Array.isArray(s.draws), 'draws must be a list');
  assert.deepEqual(sanitizeSchedule(s.draws), [...s.draws].sort(), 'every entry must be a real date written as YYYY-MM-DD');
});

test('data/draws.json is valid, sorted and unique', () => {
  const { draws } = read('data/draws.json');
  assert.ok(draws.length > 300);
  for (let i = 0; i < draws.length; i++) {
    const d = draws[i];
    assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(d.first, /^\d{6}$/);
    assert.match(d.last2, /^\d{2}$/);
    assert.ok(d.last3f.every((v) => /^\d{3}$/.test(v)) && d.last3b.every((v) => /^\d{3}$/.test(v)));
    if (i > 0) assert.ok(draws[i - 1].date < d.date, `not sorted/unique at ${d.date}`);
  }
});
