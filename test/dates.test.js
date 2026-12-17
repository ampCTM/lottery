import test from 'node:test';
import assert from 'node:assert/strict';
import {
  todayBangkok, formatThaiDate, slotOf, slotKey,
  fallbackDatesAfter, upcomingDraws, buildTabs, weekdayOf, addDays, daysBetween, sanitizeSchedule,
} from '../src/lib/dates.js';

test('sanitizeSchedule keeps only real YYYY-MM-DD dates, sorted and unique', () => {
  assert.deepEqual(sanitizeSchedule(['2027-01-02', '2026-12-17', '2027-01-02']), ['2026-12-17', '2027-01-02']);
  assert.deepEqual(sanitizeSchedule(['2027-1-2', '17/12/2026', '2027-02-30', 42, null, '2027-01-02']), ['2027-01-02']);
  assert.deepEqual(sanitizeSchedule('2027-01-02'), []);
  assert.deepEqual(sanitizeSchedule(undefined), []);
});

test('todayBangkok uses UTC+7', () => {
  assert.equal(todayBangkok(new Date('2026-12-16T18:30:00Z')), '2026-12-17');
  assert.equal(todayBangkok(new Date('2026-12-16T16:59:59Z')), '2026-12-16');
});

test('formatThaiDate', () => {
  assert.equal(formatThaiDate('2026-12-17', 'long'), 'วันพฤหัสบดีที่ 17 ธ.ค. 2569');
  assert.equal(formatThaiDate('2026-12-17', 'short'), '17 ธ.ค.');
  assert.equal(formatThaiDate('2027-01-02', 'slip'), '2 ม.ค. 70');
});

test('weekdayOf, addDays, daysBetween', () => {
  assert.equal(weekdayOf('2026-12-17'), 4);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-12-17', '2026-12-19'), 2);
});

test('slotOf', () => {
  assert.deepEqual(slotOf('2023-12-30'), { year: 2024, month: 1, half: 1 });
  assert.deepEqual(slotOf('2025-01-02'), { year: 2025, month: 1, half: 1 });
  assert.deepEqual(slotOf('2019-07-15'), { year: 2019, month: 7, half: 2 });
  assert.deepEqual(slotOf('2023-07-31'), { year: 2023, month: 8, half: 1 });
  assert.deepEqual(slotOf('2026-12-17'), { year: 2026, month: 12, half: 2 });
  assert.equal(slotKey('2023-12-30'), '2024-01-1');
});

test('fallbackDatesAfter applies holiday rules', () => {
  assert.deepEqual(fallbackDatesAfter('2026-12-01', 3), ['2026-12-16', '2027-01-02', '2027-01-17']);
  assert.deepEqual(fallbackDatesAfter('2027-04-16', 1), ['2027-05-02']);
});

const D = (date) => ({ date, first: '000000', last2: '00', last3f: ['000', '000'], last3b: ['000', '000'] });

test('upcomingDraws: schedule replaces fallback in same slot', () => {
  const draws = [D('2026-11-16'), D('2026-12-01')];
  const sched = ['2026-12-17', '2027-01-02'];
  assert.deepEqual(upcomingDraws(draws, sched, '2026-12-15').map((t) => [t.date, t.status]),
    [['2026-12-17', 'upcoming'], ['2027-01-02', 'upcoming']]);
  assert.equal(upcomingDraws(draws, sched, '2026-12-17')[0].status, 'today');
  const late = upcomingDraws(draws, sched, '2026-12-19')[0];
  assert.equal(late.status, 'overdue');
  assert.equal(late.overdueDays, 2);
});

test('upcomingDraws: unscheduled moved draw suppresses fallback of its slot', () => {
  // real case: 2019-07-15 replaced 2019-07-16, so 07-16 must not appear as upcoming
  const draws = [D('2019-07-01'), D('2019-07-15')];
  assert.equal(upcomingDraws(draws, [], '2019-07-20')[0].date, '2019-08-01');
});

test('buildTabs: 3 done + 2 upcoming, default is index 3', () => {
  const draws = [D('2026-11-01'), D('2026-11-16'), D('2026-12-01')];
  const { tabs, defaultIndex } = buildTabs(draws, ['2026-12-17', '2027-01-02'], '2026-12-15');
  assert.deepEqual(tabs.map((t) => t.date), ['2026-11-01', '2026-11-16', '2026-12-01', '2026-12-17', '2027-01-02']);
  assert.deepEqual(tabs.map((t) => t.status), ['done', 'done', 'done', 'upcoming', 'upcoming']);
  assert.equal(defaultIndex, 3);
  assert.equal(tabs[0].draw.date, '2026-11-01');
});

test('buildTabs after result arrives moves the window', () => {
  const draws = [D('2026-11-16'), D('2026-12-01'), D('2026-12-17')];
  const { tabs } = buildTabs(draws, ['2026-12-17', '2027-01-02'], '2026-12-18');
  assert.deepEqual(tabs.map((t) => t.date), ['2026-11-16', '2026-12-01', '2026-12-17', '2027-01-02', '2027-01-17']);
});
