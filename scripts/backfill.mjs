// One-time (re-runnable) fill of data/draws.json with official GLO history since 2010-03.
// Draw dates move around holidays, so for every half-month slot we probe the possible days
// in order and keep the first one that has a result.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { GLO_BY_DATE_URL, byDateBody, parseGloResult, mergeDraws } from '../src/lib/glo.js';
import { todayBangkok, slotKey } from '../src/lib/dates.js';
import { postJson, bangkokIso } from './update.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(root, 'data', 'draws.json');
const pad = (n) => String(n).padStart(2, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function validDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function candidates(y, m, half) {
  const list = [];
  if (half === 1) {
    const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
    list.push([y, m, 1], [y, m, 2], [py, pm, 30], [py, pm, 31]);
  } else {
    list.push([y, m, 16], [y, m, 17], [y, m, 15]);
  }
  return list.filter(([a, b, c]) => validDate(a, b, c)).map(([a, b, c]) => `${a}-${pad(b)}-${pad(c)}`);
}

async function fetchDraw(date) {
  for (let attempt = 1; ; attempt++) {
    try {
      return parseGloResult(await postJson(fetch, GLO_BY_DATE_URL, byDateBody(date)));
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(2000 * attempt);
    }
  }
}

async function load() {
  try { return JSON.parse(await readFile(FILE, 'utf8')).draws || []; } catch { return []; }
}

async function save(draws) {
  const out = { updatedAt: bangkokIso(new Date()), draws };
  await writeFile(FILE, JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + '\n', 'utf8');
}

async function main() {
  const today = todayBangkok();
  let draws = await load();
  const have = new Set(draws.map((d) => slotKey(d.date)));
  const [ty, tm] = today.split('-').map(Number);
  let found = 0;
  let slots = 0;
  for (let y = 2010; y <= ty; y++) {
    for (let m = y === 2010 ? 3 : 1; m <= 12 && (y < ty || m <= tm); m++) {
      for (const half of [1, 2]) {
        const key = `${y}-${pad(m)}-${half}`;
        slots++;
        if (have.has(key)) continue;
        for (const date of candidates(y, m, half)) {
          if (date > today) continue;
          const draw = await fetchDraw(date);
          await sleep(300);
          if (draw) {
            draws = mergeDraws(draws, [draw]).draws;
            have.add(key);
            found++;
            break;
          }
        }
        if (slots % 12 === 0) {
          console.log(`${key}: ${draws.length} draws (+${found})`);
          await save(draws);
        }
      }
    }
  }
  await save(draws);
  console.log(`done: ${draws.length} draws (+${found})`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
