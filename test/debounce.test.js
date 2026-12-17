import test from 'node:test';
import assert from 'node:assert/strict';
import { createDebouncer } from '../src/ui/debounce.js';

function fakeTimers() {
  let id = 0;
  const pending = new Map();
  return {
    set: (fn) => { pending.set(++id, fn); return id; },
    clear: (t) => { pending.delete(t); },
    fireAll: () => { const fns = [...pending.values()]; pending.clear(); fns.forEach((f) => f()); },
    count: () => pending.size,
  };
}

test('each field has its own timer, so one edit never cancels another', () => {
  const t = fakeTimers();
  const d = createDebouncer(250, t.set, t.clear);
  const ran = [];
  d.schedule('budget', () => ran.push('budget'));
  d.schedule('w-hot', () => ran.push('w-hot'));
  t.fireAll();
  assert.deepEqual(ran.sort(), ['budget', 'w-hot']);
});

test('re-scheduling a field replaces its pending run', () => {
  const t = fakeTimers();
  const d = createDebouncer(250, t.set, t.clear);
  const ran = [];
  d.schedule('budget', () => ran.push(1));
  d.schedule('budget', () => ran.push(2));
  t.fireAll();
  assert.deepEqual(ran, [2]);
});

test('flush runs pending work now and the old timers do nothing later', () => {
  const t = fakeTimers();
  const d = createDebouncer(250, t.set, t.clear);
  const ran = [];
  d.schedule('budget', () => ran.push('budget'));
  d.flush();
  assert.deepEqual(ran, ['budget']);
  assert.equal(t.count(), 0);
  t.fireAll();
  assert.deepEqual(ran, ['budget']);
  d.flush();
  assert.deepEqual(ran, ['budget']);
});
