# LottoRank Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a mobile-first static site that ranks 2-digit lottery number pairs from official draw history, splits a budget across the top pairs (number + reversed number), produces a copyable betting slip, and keeps its data updated automatically from the Government Lottery Office (GLO) API.

**Architecture:** Plain HTML/CSS/ES-module JavaScript served by GitHub Pages, with no build step. All logic lives in pure modules under `src/lib/`, which run unchanged in the browser and in Node, and is tested with `node --test`. Data is two JSON files in `data/`. A Node script (`scripts/update.mjs`) fetches new results from GLO. GitHub Actions runs it on a schedule and commits the changes.

**Tech Stack:** Node 22 (built-in `node:test`, `fetch`, no npm dependencies), vanilla JS ES modules, CSS, GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-17-lottery-ranking-site-design.md` (Thai). Section numbers below (§) refer to it.

## Global Constraints

- No npm dependencies (runtime or dev). Node ≥ 22. `package.json` has `"type": "module"`.
- `src/lib/*.js` must not import Node built-ins. The browser loads these files directly.
- "Today" is always computed in Asia/Bangkok (UTC+7, no DST), whatever the device timezone.
- Dates are stored as `"YYYY-MM-DD"` (CE). Every date displayed to the user is Thai: Buddhist year (CE + 543), short month names `ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.`, weekday names `อาทิตย์ จันทร์ อังคาร พุธ พฤหัสบดี ศุกร์ เสาร์`.
- Data source is GLO only (`https://www.glo.or.th/api/lottery/getLatestLottery`, `https://www.glo.or.th/api/checking/getLotteryResult`). History starts at 2010-03-01. No other sources.
- No analytics or tracking scripts. No payout-rate field anywhere.
- Never use the words "แม่น", "เลขเด็ด" or "การันตี", and never claim that rankings raise the odds. The footer always shows: `สถิติจากผลย้อนหลังเพื่อศึกษาข้อมูล ผลแต่ละงวดสุ่มแยกกัน การจัดอันดับไม่ได้เพิ่มโอกาสถูกรางวัล`
- Site name: `LottoRank`. Never use "LottoLab" in the UI.
- Modes: `'top'` (บน = last 2 digits of first prize), `'bottom'` (ล่าง = `last2`), `'both'` (บน+ล่าง).
- Defaults: unit 5 baht per line, pair count K = 5 (range 1–10), weights `{hot:1, gap:1, day:1}` (each 0–3), hot window 20 draws, budget 100.
- Rankings for a draw date use only draws with `date < targetDate`. This rule has no exceptions.

## Review Focus

1. Budget input that is empty, `0`, non-numeric, decimal (`12.5`) or huge (`1000000`) → no crash, no `NaN`. Decimals are floored. Zero or invalid budget shows `ใส่งบเป็นจำนวนเงิน (บาท)`. (Test in Task 5 and Task 7.)
2. All three weights set to 0 → the ranking still works and treats the weights as equal. (Test in Task 4.)
3. `data/draws.json` fails to load (offline, 404, malformed JSON) → Thai error panel `โหลดข้อมูลผลหวยไม่สำเร็จ ลองรีเฟรชอีกครั้ง`, never a blank page. (Test of `renderError` in Task 7, plus a manual check in Task 8.)
4. Clipboard API unavailable (plain http, LINE in-app browser) → fallback copy via a hidden textarea. If that also fails, show the slip in a selectable `<pre>` with `กดค้างเพื่อคัดลอก`. (Manual check in Task 8.)
5. Number-checker input with junk (`"6, 60 abc 123 7 7"`) → 1–2 digit tokens are padded (`6` → `06`), 3+ digit tokens are ignored, duplicates removed, at most 5 kept. (Test in Task 6.)

---

## File Structure

| File | Responsibility |
|---|---|
| `package.json`, `.gitignore`, `.nojekyll` | project config (`.nojekyll` stops Pages from running Jekyll) |
| `src/lib/dates.js` | Bangkok today, Thai formatting, slots, fallback draw rules, upcoming draws, tabs |
| `src/lib/glo.js` | GLO request bodies, response parsing/validation, merging draws |
| `src/lib/stats.js` | pairs, observations, indicators, ranking, reason text |
| `src/lib/allocate.js` | budget split |
| `src/lib/slip.js` | slip text |
| `src/lib/panels.js` | stats-section data (same-slot history, frequency, digits, recent, checker) |
| `src/ui/settings.js` | load/save/clamp settings in `localStorage` |
| `src/ui/views.js` | pure HTML-string renderers + `escapeHtml` |
| `src/app.js` | bootstrap, state, events, hash routing, clipboard |
| `index.html`, `src/styles.css` | page shell and styles |
| `data/draws.json`, `data/schedule.json` | data |
| `scripts/update.mjs`, `scripts/backfill.mjs`, `scripts/serve.mjs` | data update, one-time history fill, local static server |
| `.github/workflows/test.yml`, `.github/workflows/update-data.yml` | CI tests, scheduled data update |
| `README.md` | Thai how-to (deploy, manual update, edit schedule, Task Scheduler fallback) |
| `test/*.test.js`, `test/fixtures/*` | tests |

## Shared Types (JSDoc in the owning file)

```js
/** @typedef {{date:string, first:string, last2:string, last3f:string[], last3b:string[]}} Draw */
/** @typedef {'top'|'bottom'|'both'} Mode */
/** @typedef {{date:string, status:'done'|'today'|'upcoming'|'overdue', overdueDays:number, draw?:Draw}} Tab */
/** @typedef {{key:string, numbers:string[], rank:number, score:number,
 *   hotHits:number, hotObs:number, hotDraws:number, gap:number, everHit:boolean,
 *   dayHits:number, dayObs:number, dayDraws:number, weekday:number}} RankedPair */
// *Obs = observations (2 per draw in 'both' mode); *Draws = draws. Reason text uses *Draws.
/** @typedef {{rank:number, key:string, numbers:string[], perLine:number, perNumber:number, subtotal:number}} AllocItem */
/** @typedef {{mode:Mode, unit:number, items:AllocItem[], total:number, leftover:number,
 *   requestedCount:number, effectiveCount:number, error?:'NO_BUDGET'|'TOO_SMALL'}} Allocation */
```

---

### Task 1: Project scaffold + dates module

**Files:**
- Create: `package.json`, `.gitignore`, `.nojekyll`, `src/lib/dates.js`, `test/dates.test.js`

**Interfaces:**
- Produces (all from `src/lib/dates.js`):
  - `todayBangkok(now?: Date): string`
  - `addDays(date: string, n: number): string`
  - `daysBetween(a: string, b: string): number` (b − a)
  - `weekdayOf(date: string): number` (0 = Sunday)
  - `formatThaiDate(date: string, style: 'short'|'long'|'slip'): string`
  - `slotOf(date: string): {year:number, month:number, half:1|2}`
  - `slotKey(date: string): string` (`"2027-01-1"`)
  - `fallbackDatesAfter(date: string, count: number): string[]`
  - `upcomingDraws(draws: Draw[], schedule: string[], today: string, count?: number): Tab[]`
  - `buildTabs(draws: Draw[], schedule: string[], today: string): {tabs: Tab[], defaultIndex: number}`

- [ ] **Step 1: Scaffold**

```bash
cd c:/Users/User/Desktop/lottery && git init -b main
```
- `package.json`: `{"name":"lottorank","private":true,"type":"module","scripts":{"test":"node --test","update":"node scripts/update.mjs","backfill":"node scripts/backfill.mjs","serve":"node scripts/serve.mjs"}}`
- `.gitignore`: `node_modules/`, `.DS_Store`, `*.log`
- `.nojekyll`: empty file

- [ ] **Step 2: Write the failing tests** in `test/dates.test.js` (`import test from 'node:test'; import assert from 'node:assert/strict';`)

```js
test('todayBangkok uses UTC+7', () => {
  assert.equal(todayBangkok(new Date('2026-12-16T18:30:00Z')), '2026-12-17');
  assert.equal(todayBangkok(new Date('2026-12-16T16:59:59Z')), '2026-12-16');
});
test('formatThaiDate', () => {
  assert.equal(formatThaiDate('2026-12-17', 'long'), 'วันพฤหัสบดีที่ 17 ธ.ค. 2569');
  assert.equal(formatThaiDate('2026-12-17', 'short'), '17 ธ.ค.');
  assert.equal(formatThaiDate('2027-01-02', 'slip'), '2 ม.ค. 70');
});
test('slotOf', () => {
  assert.deepEqual(slotOf('2023-12-30'), {year:2024, month:1, half:1});
  assert.deepEqual(slotOf('2025-01-02'), {year:2025, month:1, half:1});
  assert.deepEqual(slotOf('2019-07-15'), {year:2019, month:7, half:2});
  assert.deepEqual(slotOf('2023-07-31'), {year:2023, month:8, half:1});
  assert.deepEqual(slotOf('2026-12-17'), {year:2026, month:12, half:2});
  assert.equal(slotKey('2023-12-30'), '2024-01-1');
});
test('fallbackDatesAfter applies holiday rules', () => {
  assert.deepEqual(fallbackDatesAfter('2026-12-01', 3), ['2026-12-16', '2027-01-02', '2027-01-17']);
  assert.deepEqual(fallbackDatesAfter('2027-04-16', 1), ['2027-05-02']);
});
const D = (date) => ({date, first:'000000', last2:'00', last3f:['000','000'], last3b:['000','000']});
test('upcomingDraws: schedule replaces fallback in same slot', () => {
  const draws = [D('2026-11-16'), D('2026-12-01')];
  const sched = ['2026-12-17', '2027-01-02'];
  assert.deepEqual(upcomingDraws(draws, sched, '2026-12-15').map(t => [t.date, t.status]),
    [['2026-12-17','upcoming'], ['2027-01-02','upcoming']]);
  assert.equal(upcomingDraws(draws, sched, '2026-12-17')[0].status, 'today');
  const late = upcomingDraws(draws, sched, '2026-12-19')[0];
  assert.equal(late.status, 'overdue'); assert.equal(late.overdueDays, 2);
});
test('upcomingDraws: unscheduled moved draw suppresses fallback of its slot', () => {
  // real case: 2019-07-15 replaced 2019-07-16, so 07-16 must not appear as upcoming
  const draws = [D('2019-07-01'), D('2019-07-15')];
  assert.equal(upcomingDraws(draws, [], '2019-07-20')[0].date, '2019-08-01');
});
test('buildTabs: 3 done + 2 upcoming, default is index 3', () => {
  const draws = [D('2026-11-01'), D('2026-11-16'), D('2026-12-01')];
  const {tabs, defaultIndex} = buildTabs(draws, ['2026-12-17','2027-01-02'], '2026-12-15');
  assert.deepEqual(tabs.map(t => t.date), ['2026-11-01','2026-11-16','2026-12-01','2026-12-17','2027-01-02']);
  assert.deepEqual(tabs.map(t => t.status), ['done','done','done','upcoming','upcoming']);
  assert.equal(defaultIndex, 3);
  assert.equal(tabs[0].draw.date, '2026-11-01');
});
test('buildTabs after result arrives moves the window', () => {
  const draws = [D('2026-11-16'), D('2026-12-01'), D('2026-12-17')];
  const {tabs} = buildTabs(draws, ['2026-12-17','2027-01-02'], '2026-12-18');
  assert.deepEqual(tabs.map(t => t.date), ['2026-11-16','2026-12-01','2026-12-17','2027-01-02','2027-01-17']);
});
```
- [ ] **Step 3: Run to verify failure:** `npm test` → FAIL (module not found)

- [ ] **Step 4: Implement `src/lib/dates.js`**
  - Parse dates with `Date.UTC`. Never use local-time Date methods.
  - `todayBangkok`: shift `now` by +7h, then take the UTC date.
  - `fallbackDatesAfter`: walk the 1st and 16th of each month after `date`, then map exceptions:
    - Jan 1 → Jan 2 (only when year ≥ 2025; earlier years keep Jan 1)
    - Jan 16 → Jan 17
    - May 1 → May 2
  - `upcomingDraws`:
    1. Candidates are `fallbackDatesAfter(lastDrawDate, count+4)` plus the schedule dates later than the last draw.
    2. A schedule date removes any fallback date with the same `slotKey`.
    3. Remove candidates whose `slotKey` equals the slot of any existing draw.
    4. Sort and take `count`.
    5. Set `status`: `date > today` → `'upcoming'`, `date === today` → `'today'`, otherwise `'overdue'`, with `overdueDays = daysBetween(date, today)` (0 when not overdue).
  - `buildTabs`: the last 3 draws as `{status:'done', overdueDays:0, draw}`, then `upcomingDraws(..., 2)`. `defaultIndex` = number of done tabs.

- [ ] **Step 5: Run tests:** `npm test` → all PASS

- [ ] **Step 6: Commit** (includes the spec and plan)

```bash
git add -A && git commit -m "feat: scaffold project and draw-date logic"
```

---

### Task 2: GLO parsing, update script, schedule data

**Files:**
- Create: `src/lib/glo.js`, `scripts/update.mjs`, `data/schedule.json`, `test/glo.test.js`, `test/update.test.js`, `test/fixtures/glo-latest.json`, `test/fixtures/glo-by-date.json`

**Interfaces:**
- Consumes: `fallbackDatesAfter`, `slotKey`, `todayBangkok` (Task 1)
- Produces:
  - `GLO_LATEST_URL`, `GLO_BY_DATE_URL` (strings)
  - `byDateBody(date: string): {date:string, month:string, year:string}`
  - `parseGloResult(json: object): Draw|null`
  - `mergeDraws(existing: Draw[], incoming: Draw[]): {draws: Draw[], added: string[]}` (sorted ascending, no duplicate dates; an incoming draw with an existing date replaces it only if its fields differ)
  - `scripts/update.mjs` exports `runUpdate({fetchImpl, readText, writeText, now}): Promise<{added: string[]}>` and runs `main()` when executed directly

- [ ] **Step 1: Create fixtures** from the real API shape (values from the 2026-12-01 draw):
  - `glo-latest.json`: `{"status":true,"response":{"date":"2026-12-01","data":{"first":{"number":[{"round":1,"value":"272375"}]},"last2":{"number":[{"round":1,"value":"83"}]},"last3f":{"number":[{"round":1,"value":"276"},{"round":2,"value":"866"}]},"last3b":{"number":[{"round":1,"value":"417"},{"round":2,"value":"792"}]}}}}`
  - `glo-by-date.json`: same `data` wrapped as `{"status":true,"response":{"result":{"date":"2026-12-01","data":{...}}}}`

- [ ] **Step 2: Write failing tests** `test/glo.test.js`

```js
const expected = {date:'2026-12-01', first:'272375', last2:'83', last3f:['276','866'], last3b:['417','792']};
test('parses latest shape', () => assert.deepEqual(parseGloResult(latest), expected));
test('parses by-date shape', () => assert.deepEqual(parseGloResult(byDate), expected));
test('null response → null', () => assert.equal(parseGloResult({status:true, response:null}), null));
test('partial results (live draw) → null', () => {
  const p = structuredClone(latest); delete p.response.data.last3b;
  assert.equal(parseGloResult(p), null);
  const q = structuredClone(latest); q.response.data.first.number[0].value = 'xxxxxx';
  assert.equal(parseGloResult(q), null);
});
test('byDateBody', () => assert.deepEqual(byDateBody('2026-12-01'), {date:'01', month:'12', year:'2026'}));
test('mergeDraws sorts, dedupes, reports added', () => {
  const a = {...expected, date:'2026-11-16'};
  const r = mergeDraws([expected], [a, expected]);
  assert.deepEqual(r.draws.map(d => d.date), ['2026-11-16','2026-12-01']);
  assert.deepEqual(r.added, ['2026-11-16']);
});
```
`test/update.test.js`: fake `fetchImpl` (latest URL → fixture; by-date URL → `{status:true,response:null}`), in-memory `readText`/`writeText`.
```js
test('adds new latest draw and writes file', async () => { /* existing draws end 2026-11-16 → added ['2026-12-01'], written JSON has updatedAt with +07:00 */ });
test('no change → does not write', async () => { /* existing already has 2026-12-01 → writeText not called, added [] */ });
test('fills a missed draw between last and latest via by-date', async () => { /* existing ends 2026-11-01; by-date for 2026-11-16 returns a draw → added ['2026-11-16','2026-12-01'] */ });
```

- [ ] **Step 3: Run:** `npm test` → FAIL

- [ ] **Step 4: Implement**
  - `glo.js`:
    - Accept `json.response.data` or `json.response.result.data`, and take the date from the same level.
    - Validate `first` `/^\d{6}$/`, `last2` `/^\d{2}$/`, and `last3f` / `last3b` each as exactly 2 values matching `/^\d{3}$/`. Any failure → `null`.
  - `update.mjs`:
    1. Read `data/draws.json` and `data/schedule.json`.
    2. POST `{}` to latest. Then, for each candidate date (fallback dates plus schedule dates) strictly between the last stored date and the latest date, POST `byDateBody` to by-date.
    3. Merge. Write only if `added.length > 0`, with `updatedAt` = Bangkok ISO time `YYYY-MM-DDTHH:mm:ss+07:00` and `JSON.stringify(data, null, 0)` (one draw per line is fine but not required).
    4. Use the header `Content-Type: application/json`. Exit code 1 on network or HTTP error.
  - `data/schedule.json`: `{"note":"วันออกรางวัลตามประกาศสำนักงานสลากกินแบ่งรัฐบาล (แทนที่วันตามกฎในครึ่งเดือนเดียวกัน)","draws":["2026-12-17","2027-01-02"]}`

- [ ] **Step 5: Run:** `npm test` → PASS

- [ ] **Step 6: Commit** `git commit -m "feat: GLO result parsing and update script"`

---

### Task 3: Backfill history → `data/draws.json`

**Files:**
- Create: `scripts/backfill.mjs`, `data/draws.json`

**Interfaces:**
- Consumes: `byDateBody`, `parseGloResult`, `mergeDraws`, `GLO_BY_DATE_URL` (Task 2); `todayBangkok`, `addDays` (Task 1)
- Produces: `data/draws.json` in the format `{"updatedAt": string, "draws": Draw[]}`

- [ ] **Step 1: Implement `scripts/backfill.mjs`**
  - For each slot from 2010-03 half 1 up to today, try candidate days in order and stop at the first hit:
    - half 1: month day 1, day 2, previous month day 30, previous month day 31
    - half 2: day 16, day 17, day 15
  - Skip invalid dates (e.g. Feb 30) and dates after today.
  - Sequential requests with a 300 ms delay. Retry each request up to 3 times on network error.
  - Log progress every 12 slots. Merge into any existing file, so the script can be re-run.

- [ ] **Step 2: Run it** (about 10–20 min, in the background): `node scripts/backfill.mjs`

- [ ] **Step 3: Verify the data**

```bash
node -e "const d=JSON.parse(require('fs').readFileSync('data/draws.json','utf8')).draws; const f=x=>d.find(r=>r.date===x); console.log(d.length, d[0].date, d.at(-1).date); console.log(f('2010-03-01').first, f('2010-03-01').last2, f('2026-01-02').first, f('2026-01-02').last2, f('2026-12-01').first, f('2026-12-01').last2); console.log(d.some(r=>r.date==='2024-12-30'), d.some(r=>r.date==='2025-01-02'))"
```
Expected:
- First line: about 399–401 draws, first date `2010-03-01`, last date `2026-12-01` or `2026-12-17`
- Second line: `215227 97 837706 16 272375 83`
- Third line: `false true`

- [ ] **Step 4: Commit** `git add scripts/backfill.mjs data/draws.json && git commit -m "data: backfill official draw history since 2010"`

---

### Task 4: Ranking (`stats.js`)

**Files:**
- Create: `src/lib/stats.js`, `test/stats.test.js`

**Interfaces:**
- Consumes: `weekdayOf` (Task 1)
- Produces:
  - `PAIRS: {key:string, numbers:string[]}[]` (55 entries; key = smaller number; doubles have 1 number)
  - `pairOf(num: string): string`
  - `observationsBefore(draws: Draw[], mode: Mode, targetDate: string): {date:string, values:string[]}[]` (oldest → newest; top = `first.slice(-2)`, bottom = `last2`, both = `[top, bottom]`)
  - `rankPairs(draws: Draw[], mode: Mode, targetDate: string, weights?: {hot,gap,day}, opts?: {hotWindow?:number}): RankedPair[]` (all 55, rank 1..55)
  - `reasonText(p: RankedPair): string`

- [ ] **Step 1: Write failing tests** with a hand-checkable fixture:

```js
const mk = (date, first, last2) => ({date, first, last2, last3f:['000','000'], last3b:['000','000']});
// 2026-11-04 Wed, 11-11 Wed, 11-18 Wed, 11-25 Wed, 11-27 Fri
const draws = [mk('2026-11-04','100006','11'), mk('2026-11-11','100060','22'),
               mk('2026-11-18','100077','06'), mk('2026-11-25','100012','33'),
               mk('2026-11-27','100006','44'), mk('2026-12-02','999999','99')];
test('PAIRS and pairOf', () => {
  assert.equal(PAIRS.length, 55);
  assert.equal(pairOf('60'), '06'); assert.equal(pairOf('77'), '77');
  assert.deepEqual(PAIRS.find(p => p.key === '06').numbers, ['06','60']);
});
test('indicators for top mode (target 2026-12-02 is Wednesday)', () => {
  const r = rankPairs(draws, 'top', '2026-12-02');
  const p06 = r.find(p => p.key === '06');
  assert.equal(p06.hotHits, 3);  assert.equal(p06.hotObs, 5);
  assert.equal(p06.gap, 0);      assert.equal(p06.everHit, true);
  assert.equal(p06.dayHits, 2);  assert.equal(p06.dayObs, 4);
  // hand-computed scores (equal weights): 77 ≈ 0.667, 06 ≈ 0.664, 12 ≈ 0.651, never-hit pairs ≈ 0.518
  assert.deepEqual(r.slice(0, 3).map(p => p.key), ['77', '06', '12']);
  const p45 = r.find(p => p.key === '45');
  assert.equal(p45.everHit, false); assert.equal(p45.gap, 5);
});
test('both mode counts two observations per draw', () => {
  const p06 = rankPairs(draws, 'both', '2026-12-02').find(p => p.key === '06');
  assert.equal(p06.hotHits, 4); assert.equal(p06.hotObs, 10); assert.equal(p06.hotDraws, 5);
  assert.equal(p06.dayObs, 8); assert.equal(p06.dayDraws, 4);
  assert.equal(reasonText(p06), 'ออก 4 ครั้งใน 5 งวดล่าสุด · ออกงวดล่าสุด · วันพุธออก 3 จาก 4 งวด');
});
test('no leakage: target draw and later draws are ignored', () => {
  const a = rankPairs(draws, 'top', '2026-11-25');
  const b = rankPairs(draws.slice(0, 3), 'top', '2026-11-25');
  assert.deepEqual(a, b);
});
test('deterministic order, all-zero weights behave like equal weights', () => {
  const eq = rankPairs(draws, 'top', '2026-12-02', {hot:1, gap:1, day:1});
  const zero = rankPairs(draws, 'top', '2026-12-02', {hot:0, gap:0, day:0});
  assert.deepEqual(zero.map(p => p.key), eq.map(p => p.key));
  assert.deepEqual(eq.map(p => p.rank), Array.from({length:55}, (_, i) => i + 1));
  assert.ok(eq.every(p => Number.isFinite(p.score)));
});
test('reasonText', () => {
  const p06 = rankPairs(draws, 'top', '2026-12-02').find(p => p.key === '06');
  assert.equal(reasonText(p06), 'ออก 3 ครั้งใน 5 งวดล่าสุด · ออกงวดล่าสุด · วันพุธออก 2 จาก 4 งวด');
  const p45 = rankPairs(draws, 'top', '2026-12-02').find(p => p.key === '45');
  assert.equal(reasonText(p45), 'ออก 0 ครั้งใน 5 งวดล่าสุด · ยังไม่เคยออก · วันพุธออก 0 จาก 4 งวด');
});
```
(For `top` mode the hot-window obs count is the number of draws in the window. For `both` it is 2×. A gap of N ≥ 1 renders as `หายไป N งวด`.)

- [ ] **Step 2: Run:** `npm test` → FAIL

- [ ] **Step 3: Implement** using §6:
  - Raw values per pair, over the observations before the target:
    - `hotHits` / `hotObs` over the last `hotWindow` draws
    - `gap` = draws since the last hit (all draws if never hit)
    - `dayHits` / `dayObs` over draws whose `weekdayOf` equals the target's
  - Normalize by pair size `s`: `hot = hotHits/s`, `gapN = gap*s`, `day = dayObs ? dayHits/dayObs/s : 0`.
  - Percentile per indicator: average rank ascending with ties averaged, `(avgRank-1)/(55-1)`.
  - `score = Σ w·pct / Σ w`. If `Σ w === 0`, use equal weights.
  - Sort by score desc, then raw `gap` asc (more recent hit first), then key asc.

- [ ] **Step 4: Run:** `npm test` → PASS

- [ ] **Step 5: Commit** `git commit -m "feat: mixed-indicator pair ranking"`

---

### Task 5: Budget allocation + slip

**Files:**
- Create: `src/lib/allocate.js`, `src/lib/slip.js`, `test/allocate.test.js`, `test/slip.test.js`

**Interfaces:**
- Consumes: `RankedPair[]` (Task 4); `formatThaiDate` (Task 1)
- Produces:
  - `allocate({budget: number, count: number, mode: Mode, ranked: RankedPair[], unit?: number}): Allocation`
  - `formatSlip({drawDate: string, mode: Mode, allocation: Allocation}): string`

- [ ] **Step 1: Write failing tests**

```js
const R = (...keys) => keys.map((k, i) => ({key:k, numbers: k[0] === k[1] ? [k] : [k, k[1] + k[0]], rank:i+1}));
test('user example, both', () => {
  const a = allocate({budget:60, count:2, mode:'both', ranked:R('06','08')});
  assert.deepEqual(a.items.map(i => [i.numbers, i.perLine, i.perNumber, i.subtotal]),
    [[['06','60'],10,20,40], [['08','80'],5,10,20]]);
  assert.equal(a.total, 60); assert.equal(a.leftover, 0);
});
test('user example, top', () => {
  const a = allocate({budget:60, count:2, mode:'top', ranked:R('06','08')});
  assert.deepEqual(a.items.map(i => i.perNumber), [20, 10]);
});
test('double number gets per-number price, money flows to others', () => {
  const a = allocate({budget:60, count:2, mode:'top', ranked:R('77','06')});
  assert.deepEqual(a.items.map(i => [i.perNumber, i.subtotal]), [[30,30], [15,30]]);
});
test('leftover goes to rank 1 first, remainder reported', () => {
  assert.deepEqual(allocate({budget:70, count:2, mode:'top', ranked:R('06','08')}).items.map(i => i.perNumber), [25, 10]);
  const b = allocate({budget:65, count:2, mode:'top', ranked:R('06','08')});
  assert.equal(b.leftover, 5); assert.equal(b.total, 60);
});
test('small budget reduces count', () => {
  const a = allocate({budget:20, count:5, mode:'both', ranked:R('01','02','03','04','05')});
  assert.equal(a.effectiveCount, 1); assert.equal(a.requestedCount, 5); assert.equal(a.total, 20);
});
test('bad budgets never produce NaN', () => {
  for (const b of [0, NaN, -5, undefined]) assert.equal(allocate({budget:b, count:2, mode:'top', ranked:R('06','08')}).error, 'NO_BUDGET');
  assert.equal(allocate({budget:15, count:1, mode:'both', ranked:R('06')}).error, 'TOO_SMALL');
  assert.equal(allocate({budget:12.9, count:1, mode:'top', ranked:R('06')}).total, 10);
  assert.ok(allocate({budget:1e6, count:10, mode:'both', ranked:R('01','02','03','04','05','06','07','08','09','12')}).total <= 1e6);
});
test('slip text', () => {
  const allocation = allocate({budget:60, count:2, mode:'both', ranked:R('06','08')});
  assert.equal(formatSlip({drawDate:'2026-12-17', mode:'both', allocation}),
    'งวด 17 ธ.ค. 69 (บน+ล่าง)\n06 = 10×10\n60 = 10×10\n08 = 5×5\n80 = 5×5\nรวม 60 บาท');
  const top = allocate({budget:60, count:2, mode:'top', ranked:R('06','08')});
  assert.equal(formatSlip({drawDate:'2026-12-17', mode:'top', allocation:top}),
    'งวด 17 ธ.ค. 69 (บน)\n06 บน 20\n60 บน 20\n08 บน 10\n80 บน 10\nรวม 60 บาท');
});
```

- [ ] **Step 2: Run:** `npm test` → FAIL

- [ ] **Step 3: Implement** using §7.2:
  - `budget = Math.floor(Number(budget))`. Not finite or ≤ 0 → `{error:'NO_BUDGET', items:[], total:0, ...}`.
  - `L = mode==='both' ? 2 : 1`. Weights `w_i = K-i+1`. `perLine_i = floor(B*w_i / Σ(w_j*n_j*L) / unit) * unit`.
  - While K > 1 and `perLine_K === 0`, do K−1 and recompute. If K === 1 and perLine is 0 → `error:'TOO_SMALL'`.
  - One pass over i = 1..K: if `leftover ≥ n_i*L*unit`, add `unit` to `perLine_i`.
  - Slip footer is `รวม {total} บาท`. The mode label is `บน` / `ล่าง` / `บน+ล่าง`. Lines:
    - both: `NN = a×a`
    - top: `NN บน p`
    - bottom: `NN ล่าง p`

- [ ] **Step 4: Run:** `npm test` → PASS

- [ ] **Step 5: Commit** `git commit -m "feat: budget allocation and slip text"`

---

### Task 6: Stats panels data

**Files:**
- Create: `src/lib/panels.js`, `test/panels.test.js`

**Interfaces:**
- Consumes: `slotOf` (Task 1); `observationsBefore`, `pairOf` (Task 4)
- Produces:
  - `sameSlotHistory(draws: Draw[], targetDate: string, years: number): Draw[]` (newest first; slot month/half equal to the target's and slot year in `[targetYear-years, targetYear-1]`)
  - `frequency(draws, mode, targetDate, window: number): {counts:number[], drawsUsed:number, mostFrequent:string[], once:string[], never:string[]}` (counts indexed 0..99 per individual number)
  - `digitDistribution(draws, mode, targetDate, window): {tens:number[], units:number[], expected:number}`
  - `recentResults(draws, targetDate, n?: number): {date:string, top:string, bottom:string}[]` (newest first, default 20)
  - `parseCheckerInput(text: string): string[]`
  - `checkNumbers(numbers: string[], ranked: RankedPair[]): {number:string, key:string, rank:number, pair:RankedPair}[]`

- [ ] **Step 1: Write failing tests**

```js
const mk = (date, first, last2) => ({date, first, last2, last3f:['111','222'], last3b:['333','444']});
test('sameSlotHistory matches moved New Year draws', () => {
  const draws = [mk('2023-12-30','000001','01'), mk('2024-01-17','000002','02'),
                 mk('2025-01-02','000003','03'), mk('2026-01-02','000004','04')];
  assert.deepEqual(sameSlotHistory(draws, '2027-01-02', 5).map(d => d.date), ['2026-01-02','2025-01-02','2023-12-30']);
  assert.deepEqual(sameSlotHistory(draws, '2027-01-02', 1).map(d => d.date), ['2026-01-02']);
  assert.deepEqual(sameSlotHistory(draws, '2026-01-02', 5).map(d => d.date), ['2025-01-02','2023-12-30']);
});
test('frequency and lists', () => {
  const draws = [mk('2026-11-01','000006','10'), mk('2026-11-16','000006','11'), mk('2026-12-01','000060','12')];
  const f = frequency(draws, 'top', '2026-12-17', 50);
  assert.equal(f.counts[6], 2); assert.equal(f.counts[60], 1); assert.equal(f.drawsUsed, 3);
  assert.deepEqual(f.mostFrequent, ['06']); assert.deepEqual(f.once, ['60']);
  assert.equal(f.never.length, 98);
});
test('digitDistribution', () => {
  const draws = [mk('2026-11-01','000006','10'), mk('2026-11-16','000061','11')];
  const g = digitDistribution(draws, 'top', '2026-12-17', 50);
  assert.equal(g.tens[0], 1); assert.equal(g.tens[6], 1); assert.equal(g.units[6], 1); assert.equal(g.units[1], 1);
  assert.equal(g.expected, 0.2);
});
test('recentResults newest first, before target only', () => {
  const draws = [mk('2026-11-16','123456','78'), mk('2026-12-01','272375','83')];
  assert.deepEqual(recentResults(draws, '2026-12-01'), [{date:'2026-11-16', top:'56', bottom:'78'}]);
});
test('parseCheckerInput cleans junk', () => {
  assert.deepEqual(parseCheckerInput('6, 60 abc 123 7 7'), ['06','60','07']);
  assert.deepEqual(parseCheckerInput('1 2 3 4 5 6 7'), ['01','02','03','04','05']);
  assert.deepEqual(parseCheckerInput(''), []);
});
```

- [ ] **Step 2: Run:** `npm test` → FAIL
- [ ] **Step 3: Implement** (the `window` arguments count draws, not observations)
- [ ] **Step 4: Run:** `npm test` → PASS
- [ ] **Step 5: Commit** `git commit -m "feat: stats panel data"`

---

### Task 7: Settings + view renderers

**Files:**
- Create: `src/ui/settings.js`, `src/ui/views.js`, `test/settings.test.js`, `test/views.test.js`

**Interfaces:**
- Consumes: Tasks 1, 4, 5, 6 outputs
- Produces:
  - `DEFAULT_SETTINGS = {budget:100, count:5, mode:'both', weights:{hot:1, gap:1, day:1}}`
  - `loadSettings(storage: {getItem(k):string|null}): Settings`, `saveSettings(storage, s: Settings): void` (key `lottorank.settings.v1`)
  - `clampSettings(s: object): Settings` (budget: floored int ≥ 0, invalid → 0; count 1–10; mode one of 3, else `'both'`; each weight an integer 0–3)
  - `escapeHtml(s: string): string`
  - `renderTabs(tabs: Tab[], activeIndex: number): string`
  - `renderDrawHeader(tab: Tab): string`
  - `renderControls(s: Settings): string`
  - `renderResult(tab: Tab, ranked: RankedPair[], mode: Mode): string` (`''` unless status `'done'`)
  - `renderRanking(allocation: Allocation, ranked: RankedPair[], tab: Tab): string`
  - `renderStats(p: {history: Draw[], years:number, freq, freqWindow:number, digits, recent, checker, checkerText:string}): string`
  - `renderFooter(meta: {lastDrawDate:string, updatedAt:string}): string`
  - `renderError(message: string): string`

- [ ] **Step 1: Write failing tests**

```js
test('clampSettings', () => {
  assert.deepEqual(clampSettings({budget:'12.9', count:15, mode:'x', weights:{hot:5, gap:-1, day:'2'}}),
    {budget:12, count:10, mode:'both', weights:{hot:3, gap:0, day:2}});
  assert.equal(clampSettings({budget:'abc'}).budget, 0);
});
test('loadSettings survives bad JSON', () => {
  assert.deepEqual(loadSettings({getItem: () => '{oops'}), DEFAULT_SETTINGS);
});
test('escapeHtml', () => assert.equal(escapeHtml('<a&"\'>'), '&lt;a&amp;&quot;&#39;&gt;'));
test('renderTabs marks active and labels', () => {
  const html = renderTabs([{date:'2026-12-01', status:'done', overdueDays:0}, {date:'2026-12-17', status:'today', overdueDays:0}], 1);
  assert.match(html, /17 ธ\.ค\./); assert.match(html, /aria-selected="true"[^>]*data-index="1"|data-index="1"[^>]*aria-selected="true"/);
});
test('renderDrawHeader badges', () => {
  assert.match(renderDrawHeader({date:'2026-12-17', status:'today', overdueDays:0}), /ออกวันนี้ · รอผล/);
  assert.match(renderDrawHeader({date:'2026-12-17', status:'overdue', overdueDays:1}), /รอผล · อาจเลื่อนวัน/);
  assert.match(renderDrawHeader({date:'2026-12-17', status:'overdue', overdueDays:2}), /ข้อมูลอาจยังไม่อัปเดต/);
});
test('renderRanking shows pairs, prices and reduced-count note', () => { /* use allocate() user example → contains '06 · 60', '10×10', 'รวม 60 บาท'; a reduced allocation → 'งบพอสำหรับ 1 คู่'; leftover 5 → 'เหลือ 5 บาท'; NO_BUDGET → 'ใส่งบเป็นจำนวนเงิน (บาท)' */ });
test('renderResult shows actual rank', () => { /* done tab with draw first '272375' last2 '83', mode top, ranked where key '57' has rank 37 → contains 'ผลจริง 75 อยู่อันดับ 37 จาก 55' */ });
test('renderError', () => assert.match(renderError('โหลดข้อมูลผลหวยไม่สำเร็จ ลองรีเฟรชอีกครั้ง'), /โหลดข้อมูลผลหวยไม่สำเร็จ/));
test('footer disclaimer always present', () => {
  assert.match(renderFooter({lastDrawDate:'2026-12-01', updatedAt:'2026-12-01T16:35:00+07:00'}),
    /สถิติจากผลย้อนหลังเพื่อศึกษาข้อมูล ผลแต่ละงวดสุ่มแยกกัน การจัดอันดับไม่ได้เพิ่มโอกาสถูกรางวัล/);
});
```
Write the three `/* ... */` tests out with real assertions, using the values given inside them.

- [ ] **Step 2: Run:** `npm test` → FAIL

- [ ] **Step 3: Implement**
  - Every dynamic value goes through `escapeHtml`. Interactive elements carry `data-action` (`tab`, `mode`, `copy`, `years`, `freq`) and `data-*` values.
  - Inputs have ids: `budget`, `count`, `w-hot`, `w-gap`, `w-day`, `checker`.
  - Badges:
    - `today` → `ออกวันนี้ · รอผล`
    - `overdue` → `รอผล · อาจเลื่อนวัน`
    - `overdueDays ≥ 2` → also `⚠ ข้อมูลอาจยังไม่อัปเดต`
  - Done tabs: highlight ranked pairs containing the top or bottom result with `ออกบน` / `ออกล่าง`.
  - Footer: `ข้อมูลล่าสุด: งวด {formatThaiDate(lastDrawDate,'long')} · อัปเดตเมื่อ {Thai date + HH:mm}` plus the disclaimer.
  - Heatmap: a 10×10 grid of cells with an opacity scale. Digit charts: CSS bars with a dashed expected line.

- [ ] **Step 4: Run:** `npm test` → PASS
- [ ] **Step 5: Commit** `git commit -m "feat: settings and view renderers"`

---

### Task 8: App shell, styles, local server, browser check

**Files:**
- Create: `index.html`, `src/styles.css`, `src/app.js`, `scripts/serve.mjs`

**Interfaces:**
- Consumes: everything above
- Produces: a working page at `http://localhost:8080/`

- [ ] **Step 1: `scripts/serve.mjs`**: static server (node:http) on `PORT` or 8080, serving the repo root, with MIME types for html/js/css/json/svg/png, `Cache-Control: no-store`, and path traversal blocked.

- [ ] **Step 2: `index.html`**
  - `lang="th"`, viewport meta, title `LottoRank — จัดอันดับเลขและแบ่งเงินซื้อ`, `<main id="app">`, `<script type="module" src="src/app.js">`.
  - Load Noto Sans Thai from Google Fonts (weights 400/600/700).
  - No analytics.

- [ ] **Step 3: `src/app.js`**
  - Load `data/draws.json` and `data/schedule.json` with `fetch(url, {cache:'no-cache'})`. On any failure, render `renderError('โหลดข้อมูลผลหวยไม่สำเร็จ ลองรีเฟรชอีกครั้ง')`.
  - Compute `buildTabs(draws, schedule.draws, todayBangkok())`. The active tab comes from `location.hash` (`#YYYY-MM-DD`) if it matches a tab, else `defaultIndex`. Changing tab updates the hash.
  - Per render:
    - `ranked = rankPairs(draws, settings.mode, tab.date, settings.weights)`
    - `allocation = allocate({...settings, ranked})`
    - panels data with defaults: years 10, freq window 50
  - Save settings on every change (inputs debounced 250 ms). Re-render only the dynamic container, so focus in inputs is kept.
  - Copy button:
    1. Try `navigator.clipboard.writeText`.
    2. Fall back to a hidden textarea + `document.execCommand('copy')`.
    3. If both fail, show the slip in a `<pre>` with `กดค้างเพื่อคัดลอก`.
    4. On success, show `คัดลอกแล้ว` for 2 s.

- [ ] **Step 4: `src/styles.css`**: mobile-first (max-width 560px centered); light and dark via `prefers-color-scheme`. Tabs scroll horizontally on narrow screens. Tap targets ≥ 44px. Pair numbers large (≥ 28px).

- [ ] **Step 5: Run all tests:** `npm test` → PASS

- [ ] **Step 6: Browser check**: run `npm run serve` in the background, then use Claude in Chrome at a mobile width.
  - Default tab = upcoming draw (17 ธ.ค. or the next one, depending on data). 5 tabs.
  - Set budget 60, count 2, บน+ล่าง → total 60, each row shows `a×a`.
  - Switch to a done tab → result banner with rank. Switch modes → ranking changes.
  - Copy slip → `คัดลอกแล้ว`.
  - Budget `abc` / empty → `ใส่งบเป็นจำนวนเงิน (บาท)`, no errors in the console.
  - Rename `data/draws.json` temporarily → error panel, then restore it.
  - Checker `6, 60 abc` → 2 results.
  - Console has no errors.

- [ ] **Step 7: Commit** `git commit -m "feat: app shell, styles and interactions"`

---

### Task 9: CI workflows + README

**Files:**
- Create: `.github/workflows/test.yml`, `.github/workflows/update-data.yml`, `README.md`

- [ ] **Step 1: `test.yml`**: on `push` and `pull_request`; `actions/checkout@v4`, `actions/setup-node@v4` with `node-version: 22`, `npm test`.

- [ ] **Step 2: `update-data.yml`**
  - Triggers:
    - `schedule`: `'30 9 * * *'`, `'30 10 * * *'`, `'0 13 * * *'` (16:30 / 17:30 / 20:00 Bangkok)
    - `workflow_dispatch`
  - `permissions: contents: write`
  - Steps:
    1. checkout, setup-node 22
    2. `node scripts/update.mjs`
    3. `git add data/draws.json`, then `git diff --cached --quiet || (git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -m "data: update draw results" && git push)`

- [ ] **Step 3: `README.md` (Thai)**
  - What the site is (one paragraph + disclaimer)
  - Run locally (`npm run serve`)
  - Tests
  - How the update works
  - How to edit `data/schedule.json` when GLO announces a moved draw
  - Fallback if GLO blocks Actions: run `npm run update` and `git push` from the PC, plus Windows Task Scheduler steps (daily 17:30 and 20:00, action `node scripts/update.mjs` then `git push`, start-in = repo folder)
  - Deploy steps (Task 10)

- [ ] **Step 4: Verify YAML parses:** `node -e "for (const f of ['test','update-data']) { const t = require('fs').readFileSync('.github/workflows/'+f+'.yml','utf8'); if (!/^on:/m.test(t) || !/^jobs:/m.test(t)) throw f; } console.log('ok')"` → `ok`

- [ ] **Step 5: Commit** `git commit -m "ci: tests and scheduled data update; README"`

---

### Task 10: Publish to GitHub Pages (needs the user)

Every step here is outward-facing. Confirm each one with the user in chat before doing it.

- [ ] **Step 1:** Ask the user for their GitHub username and repo name (suggest `lottorank`). The user creates an empty **public** repo at github.com/new (no README).
- [ ] **Step 2:** With the user's OK: `git remote add origin https://github.com/<user>/<repo>.git && git push -u origin main`. The user completes sign-in in the Git Credential Manager window themselves.
- [ ] **Step 3:** User: Settings → Pages → Source "Deploy from a branch" → `main` / `/ (root)` → Save. Then Settings → Actions → General → Workflow permissions → "Read and write permissions".
- [ ] **Step 4:** User: Actions → "update-data" → Run workflow. Verify the run succeeds. If GLO blocks the runner (HTTP error or timeout), tell the user and switch to the README's PC fallback.
- [ ] **Step 5:** Open `https://<user>.github.io/<repo>/` in Chrome at a mobile width and repeat the Task 8 Step 6 checklist on the live site.
