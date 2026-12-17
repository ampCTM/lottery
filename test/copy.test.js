import test from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from '../src/ui/copy.js';

function fakeDoc(execResult) {
  const calls = { range: null, removed: false, appended: false };
  const ta = {
    value: '', style: {},
    setAttribute() {},
    select() {},
    focus() {},
    setSelectionRange(a, b) { calls.range = [a, b]; },
    remove() { calls.removed = true; },
  };
  return {
    calls,
    doc: {
      createElement: () => ta,
      body: { appendChild: () => { calls.appended = true; } },
      execCommand: (cmd) => { calls.cmd = cmd; return execResult; },
    },
  };
}

test('uses the Clipboard API when it works', async () => {
  let written = null;
  const { doc, calls } = fakeDoc(true);
  const ok = await copyText('slip', { clipboard: { writeText: async (t) => { written = t; } }, doc });
  assert.equal(ok, true);
  assert.equal(written, 'slip');
  assert.equal(calls.appended, false);
});

test('falls back to a selected textarea (iOS needs setSelectionRange)', async () => {
  const { doc, calls } = fakeDoc(true);
  const ok = await copyText('งวด 17 ธ.ค.', { clipboard: { writeText: async () => { throw new Error('NotAllowed'); } }, doc });
  assert.equal(ok, true);
  assert.equal(calls.cmd, 'copy');
  assert.deepEqual(calls.range, [0, 'งวด 17 ธ.ค.'.length]);
  assert.equal(calls.removed, true);
});

test('no Clipboard API and execCommand fails → false', async () => {
  const { doc } = fakeDoc(false);
  assert.equal(await copyText('slip', { clipboard: undefined, doc }), false);
});
