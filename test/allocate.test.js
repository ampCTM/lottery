import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate } from '../src/lib/allocate.js';

const R = (...keys) => keys.map((k, i) => ({ key: k, numbers: k[0] === k[1] ? [k] : [k, k[1] + k[0]], rank: i + 1 }));

test('user example, both', () => {
  const a = allocate({ budget: 60, count: 2, mode: 'both', ranked: R('06', '08') });
  assert.deepEqual(a.items.map((i) => [i.numbers, i.perLine, i.perNumber, i.subtotal]),
    [[['06', '60'], 10, 20, 40], [['08', '80'], 5, 10, 20]]);
  assert.equal(a.total, 60);
  assert.equal(a.leftover, 0);
  assert.equal(a.error, undefined);
});

test('user example, top', () => {
  const a = allocate({ budget: 60, count: 2, mode: 'top', ranked: R('06', '08') });
  assert.deepEqual(a.items.map((i) => i.perNumber), [20, 10]);
});

test('double number gets per-number price, money flows to others', () => {
  const a = allocate({ budget: 60, count: 2, mode: 'top', ranked: R('77', '06') });
  assert.deepEqual(a.items.map((i) => [i.perNumber, i.subtotal]), [[30, 30], [15, 30]]);
});

test('leftover goes to rank 1 first, remainder reported', () => {
  assert.deepEqual(allocate({ budget: 70, count: 2, mode: 'top', ranked: R('06', '08') }).items.map((i) => i.perNumber), [25, 10]);
  const b = allocate({ budget: 65, count: 2, mode: 'top', ranked: R('06', '08') });
  assert.equal(b.leftover, 5);
  assert.equal(b.total, 60);
});

test('small budget reduces count', () => {
  const a = allocate({ budget: 20, count: 5, mode: 'both', ranked: R('01', '02', '03', '04', '05') });
  assert.equal(a.effectiveCount, 1);
  assert.equal(a.requestedCount, 5);
  assert.equal(a.total, 20);
});

test('bad budgets never produce NaN', () => {
  for (const b of [0, NaN, -5, undefined, '', 'abc']) {
    assert.equal(allocate({ budget: b, count: 2, mode: 'top', ranked: R('06', '08') }).error, 'NO_BUDGET');
  }
  assert.equal(allocate({ budget: 15, count: 1, mode: 'both', ranked: R('06') }).error, 'TOO_SMALL');
  assert.equal(allocate({ budget: 12.9, count: 1, mode: 'top', ranked: R('06') }).total, 10);
  const big = allocate({ budget: 1e6, count: 10, mode: 'both', ranked: R('01', '02', '03', '04', '05', '06', '07', '08', '09', '12') });
  assert.ok(big.total <= 1e6 && big.total > 0);
  assert.ok(big.items.every((i) => Number.isFinite(i.perLine)));
});

const keys = (n) => ['01', '02', '03', '04', '05', '06', '07', '08', '09', '12', '13', '14', '15', '16', '17', '18', '19', '23', '24', '25'].slice(0, n);

test('every requested pair gets at least one unit when the budget allows', () => {
  const a = allocate({ budget: 60, count: 15, mode: 'both', ranked: R(...keys(15)), unit: 1 });
  assert.equal(a.effectiveCount, 15);
  assert.ok(a.items.every((i) => i.perLine === 1));
  assert.equal(a.total, 60);
});

test('1-baht unit keeps the user example and spreads the rest by rank', () => {
  const a = allocate({ budget: 60, count: 2, mode: 'both', ranked: R('06', '08'), unit: 1 });
  assert.deepEqual(a.items.map((i) => i.perLine), [10, 5]);
  assert.equal(a.total, 60);
  const b = allocate({ budget: 100, count: 10, mode: 'top', ranked: R(...keys(10)), unit: 1 });
  assert.equal(b.effectiveCount, 10);
  assert.equal(b.total + b.leftover, 100);
  assert.ok(b.items.at(-1).perLine >= 1);
  assert.ok(b.items[0].perLine > b.items.at(-1).perLine);
});

test('count can go up to 55', () => {
  const all = Array.from({ length: 55 }, (_, i) => ({ key: `k${i}`, numbers: ['x'], rank: i + 1 }));
  const a = allocate({ budget: 1000, count: 55, mode: 'top', ranked: all, unit: 1 });
  assert.equal(a.requestedCount, 55);
  assert.equal(a.effectiveCount, 55);
});

test('per-line amounts never increase with rank', () => {
  const a = allocate({ budget: 500, count: 5, mode: 'both', ranked: R('77', '01', '02', '33', '04') });
  for (let i = 1; i < a.items.length; i++) assert.ok(a.items[i - 1].perLine >= a.items[i].perLine);
  assert.equal(a.total + a.leftover, 500);
});
