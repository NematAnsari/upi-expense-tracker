// Lists split by day ("Today", "Yesterday", "21 Dec 2026"), as on Review and
// the Expenses list.

import { formatDayLabel } from '../utils/dates.js';

/**
 * Splits a list that is already in date order (newest or oldest first) into days, keeping its order:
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
 * Spending and income of one day's rows: { outPaise, inPaise }, counted like
 * Spent and Received. A row is an entry (amountPaise) or a repeat group
 * (totalPaise, items), with its direction. Money given or taken and payments
 * to a shop are listed on a day but not counted (a shop payment pays for
 * items already counted as spending).
 */
export function dayTotals(rows) {
  let outPaise = 0;
  let inPaise = 0;
  for (const row of rows) {
    // A repeat group's entries are all of one kind: its first entry tells which.
    const entry = row.items?.[0] ?? row;
    if (entry.loanType || entry.shopEntry === 'payment') {
      continue;
    }
    const paise = row.totalPaise ?? row.amountPaise ?? 0;
    if (row.direction === 'credit') {
      inPaise += paise;
    } else {
      outPaise += paise;
    }
  }
  return { outPaise, inPaise };
}
