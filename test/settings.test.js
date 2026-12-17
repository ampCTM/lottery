import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, clampSettings } from '../src/ui/settings.js';

test('clampSettings', () => {
  assert.deepEqual(clampSettings({ budget: '12.9', count: 99, mode: 'x', unit: 0, weights: { hot: 5, gap: -1, day: '2' } }),
    { budget: 12, count: 55, mode: 'both', unit: 1, weights: { hot: 3, gap: 0, day: 2 } });
  assert.equal(clampSettings({ count: 15 }).count, 15);
  // the rounding unit is typed freely: any whole number of baht from 1 to 1000
  assert.equal(clampSettings({ unit: '3' }).unit, 3);
  assert.equal(clampSettings({ unit: 17.8 }).unit, 17);
  assert.equal(clampSettings({ unit: 'abc' }).unit, 1);
  assert.equal(clampSettings({ unit: '' }).unit, 1);
  assert.equal(clampSettings({ unit: 5000 }).unit, 1000);
  assert.equal(DEFAULT_SETTINGS.unit, 1);
  assert.equal(clampSettings({ budget: 'abc' }).budget, 0);
  assert.equal(clampSettings({ budget: -50 }).budget, 0);
  assert.equal(clampSettings({ count: 0 }).count, 1);
  assert.deepEqual(clampSettings({}).weights, { hot: 1, gap: 1, day: 1 });
});

test('loadSettings survives bad JSON and missing storage', () => {
  assert.deepEqual(loadSettings({ getItem: () => '{oops' }), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings({ getItem: () => null }), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings({ getItem: () => { throw new Error('denied'); } }), DEFAULT_SETTINGS);
});

test('save then load round-trips', () => {
  const store = {};
  const storage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  const s = { budget: 60, count: 2, mode: 'top', unit: 5, weights: { hot: 2, gap: 0, day: 1 } };
  saveSettings(storage, s);
  assert.ok('lottorank.settings.v1' in store);
  assert.deepEqual(loadSettings(storage), s);
});
