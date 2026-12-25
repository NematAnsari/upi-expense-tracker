import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quickFacts, weekTotals, weekdayAverages } from '../src/domain/dayStats.js';

const NONE = { paise: 0, count: 0 };

/** Every day of a month in the shape getDailyTotals gives, with spending on some days. */
function monthDays(year, month, spentByDay = {}) {
  const count = new Date(year, month, 0).getDate();
  return Array.from({ length: count }, (_, index) => {
    const day = index + 1;
    const paise = spentByDay[day] ?? 0;
    return {
      day,
      startMs: new Date(year, month - 1, day).getTime(),
      spent: paise > 0 ? { paise, count: 1 } : NONE,
      received: NONE,
      given: NONE,
      taken: NONE,
    };
  });
}

// December 2026 starts on a Tuesday; the 5th is a Saturday. "Today" is the 10th.
const DECEMBER = monthDays(2026, 12, { 2: 100000, 5: 500000, 9: 200000, 20: 999900 });
const DEC_10 = new Date(2026, 11, 10).getTime();

test('quick facts count only the days up to today', () => {
  assert.deepEqual(quickFacts(DECEMBER, 'spent', DEC_10), {
    perDayPaise: 80000, // ₹8,000 over 10 days; the 20th has not come yet
    biggest: { startMs: new Date(2026, 11, 5).getTime(), paise: 500000 },
    emptyDays: 7,
    dayCount: 10,
  });
  // A past month counts every day.
  const later = new Date(2027, 0, 5).getTime();
  assert.equal(quickFacts(DECEMBER, 'spent', later).emptyDays, 27);
  assert.deepEqual(quickFacts(DECEMBER, 'received', DEC_10), {
    perDayPaise: 0,
    biggest: null,
    emptyDays: 10,
    dayCount: 10,
  });
  // Averages are to the rupee: ₹10 over 3 days is ₹3, not ₹3.33.
  const small = monthDays(2026, 12, { 1: 1000 });
  assert.equal(quickFacts(small, 'spent', new Date(2026, 11, 3).getTime()).perDayPaise, 300);
});

test('weekday averages: the average of each weekday so far, and the top one', () => {
  const { averages, top } = weekdayAverages(DECEMBER, 'spent', DEC_10);
  assert.equal(averages[3], 150000); // Wednesdays the 2nd and 9th: (₹1,000 + ₹2,000) / 2
  assert.equal(averages[6], 500000); // Saturday the 5th
  assert.equal(averages[0], 0);
  assert.equal(top, 6);
  assert.equal(weekdayAverages(DECEMBER, 'taken', DEC_10).top, null);
});

test('week totals: four weeks, the last to the end of the month, later weeks marked ahead', () => {
  const weeks = weekTotals(DECEMBER, 'spent', DEC_10);
  assert.deepEqual(
    weeks.map((week) => week.label),
    ['1 to 7 Dec', '8 to 14 Dec', '15 to 21 Dec', '22 to 31 Dec'],
  );
  assert.deepEqual(
    weeks.map((week) => [week.paise, week.count, week.ahead]),
    [
      [600000, 2, false],
      [200000, 1, false],
      [999900, 1, true],
      [0, 0, true],
    ],
  );
  assert.equal(weekTotals(monthDays(2026, 2), 'spent', DEC_10).at(-1).label, '22 to 28 Feb');
});
