// Lists split by day ("Today", "Yesterday", "21 Dec 2026"), as on Review and
// the Expenses list.

import { formatDayLabel } from '../utils/dates.js';

/**
 * Splits a list that is already newest first into days, keeping its order:
 * [{ title: 'Today', data: [...] }, { title: 'Yesterday', data: [...] }, ...].
 * timeOf(item): the item's time in ms. now: for Today and Yesterday.
 */
export function groupByDay(items, timeOf, now = new Date()) {
  const sections = [];
  for (const item of items) {
    const title = formatDayLabel(timeOf(item), now);
    const last = sections.at(-1);
    if (last?.title === title) {
      last.data.push(item);
    } else {
      sections.push({ title, data: [item] });
    }
  }
  return sections;
}

/**
 * Money out and money in of one day's rows: { outPaise, inPaise }. A row is an
 * entry (amountPaise) or a repeat group (totalPaise), with its direction.
 */
export function dayTotals(rows) {
  let outPaise = 0;
  let inPaise = 0;
  for (const row of rows) {
    const paise = row.totalPaise ?? row.amountPaise ?? 0;
    if (row.direction === 'credit') {
      inPaise += paise;
    } else {
      outPaise += paise;
    }
  }
  return { outPaise, inPaise };
}
