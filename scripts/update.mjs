// Fetch new draw results from GLO and append them to data/draws.json.
// Used by GitHub Actions (scheduled) and runnable by hand: `npm run update`.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { GLO_LATEST_URL, GLO_BY_DATE_URL, byDateBody, parseGloResult, mergeDraws } from '../src/lib/glo.js';
import { fallbackDatesAfter, sanitizeSchedule } from '../src/lib/dates.js';

const DRAWS = 'data/draws.json';
const SCHEDULE = 'data/schedule.json';

export function bangkokIso(now) {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 19) + '+07:00';
}

export async function postJson(fetchImpl, url, body) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`GLO ${url} → HTTP ${res.status}`);
  return res.json();
}

/**
 * @param {{fetchImpl: typeof fetch, readText:(p:string)=>Promise<string>,
 *   writeText:(p:string, t:string)=>Promise<void>, now: Date}} deps
 * @returns {Promise<{added: string[]}>}
 */
export async function runUpdate({ fetchImpl, readText, writeText, now }) {
  const file = JSON.parse(await readText(DRAWS));
  let schedule = [];
  try {
    schedule = sanitizeSchedule(JSON.parse(await readText(SCHEDULE)).draws);
  } catch (err) {
    console.warn(`warning: ${SCHEDULE} is not valid JSON, ignoring it (${err.message})`);
  }
  const existing = file.draws || [];
  const lastDate = existing.length ? existing[existing.length - 1].date : '2010-02-28';

  const latest = parseGloResult(await postJson(fetchImpl, GLO_LATEST_URL, {}));
  const incoming = [];
  if (latest && latest.date > lastDate) {
    // Catch any draw that happened between our last stored draw and the latest one.
    const between = [...new Set([...fallbackDatesAfter(lastDate, 48), ...schedule])]
      .filter((d) => d > lastDate && d < latest.date)
      .sort();
    for (const date of between) {
      const draw = parseGloResult(await postJson(fetchImpl, GLO_BY_DATE_URL, byDateBody(date)));
      if (draw) incoming.push(draw);
    }
  }
  if (latest) incoming.push(latest);

  const { draws, added } = mergeDraws(existing, incoming);
  if (added.length) {
    const out = { updatedAt: bangkokIso(now), draws };
    await writeText(DRAWS, JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + '\n');
  }
  return { added };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { added } = await runUpdate({
    fetchImpl: fetch,
    readText: (p) => readFile(path.join(root, p), 'utf8'),
    writeText: (p, t) => writeFile(path.join(root, p), t, 'utf8'),
    now: new Date(),
  });
  console.log(added.length ? `added: ${added.join(', ')}` : 'no new draws');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
