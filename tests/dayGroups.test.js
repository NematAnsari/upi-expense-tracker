import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayTotals, groupByDay } from '../src/domain/dayGroups.js';

const now = new Date(2026, 11, 23, 18, 0);
const at = (day, hour) => new Date(2026, 11, day, hour).getTime();

test('groupByDay: Today, Yesterday, then dates, keeping the list order', () => {
  const items = [
    { id: 1, time: at(23, 15) },
    { id: 2, time: at(23, 9) },
    { id: 3, time: at(22, 20) },
    { id: 4, time: at(21, 11) },
    { id: 5, time: at(21, 8) },
  ];
  const sections = groupByDay(items, (item) => item.time, now);
  assert.deepEqual(
    sections.map((section) => section.title),
    ['Today', 'Yesterday', '21 Dec 2026'],
  );
  assert.deepEqual(
    sections.map((section) => section.data.map((item) => item.id)),
    [[1, 2], [3], [4, 5]],
  );
  assert.deepEqual(
    groupByDay([], (item) => item.time, now),
    [],
  );
});

test('dayTotals: money out and money in of entries and repeat groups', () => {
  const rows = [
    { direction: 'debit', amountPaise: 30000 },
    { direction: 'debit', totalPaise: 15000 },
    { direction: 'credit', amountPaise: 100000 },
  ];
  assert.deepEqual(dayTotals(rows), { outPaise: 45000, inPaise: 100000 });
  assert.deepEqual(dayTotals([]), { outPaise: 0, inPaise: 0 });
});
