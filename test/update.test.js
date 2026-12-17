import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runUpdate } from '../scripts/update.mjs';
import { GLO_LATEST_URL, GLO_BY_DATE_URL } from '../src/lib/glo.js';

const latest = JSON.parse(readFileSync(new URL('./fixtures/glo-latest.json', import.meta.url), 'utf8'));
const mk = (date, first = '123456', last2 = '78') => ({ date, first, last2, last3f: ['111', '222'], last3b: ['333', '444'] });

function harness(existingDraws, byDateHits = {}) {
  const files = {
    'data/draws.json': JSON.stringify({ updatedAt: '2026-01-01T00:00:00+07:00', draws: existingDraws }),
    'data/schedule.json': JSON.stringify({ draws: ['2026-12-17', '2027-01-02'] }),
  };
  const writes = [];
  const requested = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    requested.push([url, body]);
    let json;
    if (url === GLO_LATEST_URL) json = latest;
    else if (url === GLO_BY_DATE_URL) {
      const date = `${body.year}-${body.month}-${body.date}`;
      const hit = byDateHits[date];
      json = hit ? { status: true, response: { result: { date, data: {
        first: { number: [{ value: hit.first }] }, last2: { number: [{ value: hit.last2 }] },
        last3f: { number: hit.last3f.map((value) => ({ value })) },
        last3b: { number: hit.last3b.map((value) => ({ value })) } } } } }
        : { status: true, response: null };
    }
    return { ok: true, status: 200, json: async () => json };
  };
  return {
    files, writes, requested,
    deps: {
      fetchImpl,
      readText: async (p) => files[p],
      writeText: async (p, text) => { writes.push([p, text]); files[p] = text; },
      now: new Date('2026-12-01T10:30:00Z'),
    },
  };
}

test('adds new latest draw and writes file', async () => {
  const h = harness([mk('2026-11-16')]);
  const r = await runUpdate(h.deps);
  assert.deepEqual(r.added, ['2026-12-01']);
  assert.equal(h.writes.length, 1);
  const data = JSON.parse(h.files['data/draws.json']);
  assert.equal(data.draws.at(-1).first, '272375');
  assert.equal(data.updatedAt, '2026-12-01T17:30:00+07:00');
});

test('no change → does not write', async () => {
  const h = harness([mk('2026-11-16'), { date: '2026-12-01', first: '272375', last2: '83', last3f: ['276', '866'], last3b: ['417', '792'] }]);
  const r = await runUpdate(h.deps);
  assert.deepEqual(r.added, []);
  assert.equal(h.writes.length, 0);
});

test('fills a missed draw between last and latest via by-date', async () => {
  const h = harness([mk('2026-11-01')], { '2026-11-16': mk('2026-11-16', '654321', '21') });
  const r = await runUpdate(h.deps);
  assert.deepEqual(r.added, ['2026-11-16', '2026-12-01']);
  const data = JSON.parse(h.files['data/draws.json']);
  assert.deepEqual(data.draws.map((d) => d.date), ['2026-11-01', '2026-11-16', '2026-12-01']);
});

test('a broken schedule.json does not stop the update', async () => {
  const h = harness([mk('2026-11-16')]);
  h.files['data/schedule.json'] = '{"draws":["2026-12-17",]}';
  const r = await runUpdate(h.deps);
  assert.deepEqual(r.added, ['2026-12-01']);
});

test('HTTP error rejects', async () => {
  const h = harness([mk('2026-11-16')]);
  h.deps.fetchImpl = async () => ({ ok: false, status: 503, json: async () => ({}) });
  await assert.rejects(runUpdate(h.deps), /503/);
});
