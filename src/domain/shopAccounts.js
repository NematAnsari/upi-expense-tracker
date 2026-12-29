// A shop account works like the diary you keep with a tea shop:
//   each tea adds to what is due (and is spending on its day),
//   paying the shop lowers what is due (and is not spending again),
//   whatever is left at the end of a month carries over to the next.
//   Oct: carried ₹0 + teas ₹3,000 − paid ₹2,000 = ₹1,000 due
//   Nov: carried ₹1,000 + teas ₹1,500 − paid ₹0 = ₹2,500 due

import { formatShortMonth, getDayRange, getMonthKey, shiftMonth } from '../utils/dates.js';
import { formatINR } from '../utils/money.js';

const EMPTY_MONTH = { purchasesPaise: 0, count: 0, paidPaise: 0 };

/** Oldest first; by id when two entries share a time. */
function oldestFirst(a, b) {
  return a.occurredAt - b.occurredAt || (a.id ?? 0) - (b.id ?? 0);
}

/**
 * The most that can be paid at a shop on `at` (ms) without what is due going
 * below zero then or on any later day (you pay after taking, never in
 * advance). entries: [{ shopEntry, amountPaise, occurredAt }] in time order.
 * Example: ₹500 taken on 20 Dec, nothing can be paid on 25 Nov.
 */
export function mostPayableOn(openingDuePaise, entries, at) {
  let due = openingDuePaise ?? 0;
  let least = null;
  for (const entry of entries) {
    if (least === null && entry.occurredAt > at) {
      least = due;
    }
    due += entry.shopEntry === 'payment' ? -entry.amountPaise : entry.amountPaise;
    if (least !== null) {
      least = Math.min(least, due);
    }
  }
  return least ?? due;
}

/**
 * The lowest the amount due ever gets, going through the entries in time
 * order from the amount already due. Below 0 means more was paid than taken
 * on some day. entries: [{ id, shopEntry, amountPaise, occurredAt }], any order.
 * Example: ₹500 paid on 10 Dec for a tea taken on 20 Dec gives −₹500.
 */
export function lowestDue(openingDuePaise, entries) {
  let due = openingDuePaise ?? 0;
  let lowest = due;
  for (const entry of [...entries].sort(oldestFirst)) {
    due += entry.shopEntry === 'payment' ? -entry.amountPaise : entry.amountPaise;
    lowest = Math.min(lowest, due);
  }
  return lowest;
}

/**
 * How far below zero the amount due goes, added up after each entry in time
 * order. 0 when more was never paid than taken. Compared before and after a
 * change, so old data that was already wrong can be fixed but not made worse.
 * Example: ₹500 paid on 10 Dec, a ₹500 tea on 20 Dec gives 500 (−₹500, then
 * ₹0); lowering that tea to ₹100 gives 900 (−₹500, then −₹400).
 */
export function paidAheadPaise(openingDuePaise, entries) {
  let due = openingDuePaise ?? 0;
  let total = 0;
  for (const entry of [...entries].sort(oldestFirst)) {
    due += entry.shopEntry === 'payment' ? -entry.amountPaise : entry.amountPaise;
    total += Math.max(-due, 0);
  }
  return total;
}

/**
 * When a payment made from the shop's page is saved. Today: the moment it is
 * made. An earlier day: the end of that day, so every item taken that day
 * counts before it (paying at 9 AM for yesterday must still cover
 * yesterday's 5 PM tea).
 */
export function shopPaymentTime(pickedAt, now = Date.now()) {
  if (pickedAt >= getDayRange(new Date(now)).startMs) {
    return pickedAt;
  }
  return getDayRange(new Date(pickedAt)).endMs - 1;
}

/**
 * Paying the shop: lowers what is due. `values` is a transaction (amount,
 * method, bank account, date...); the shop fields are set here.
 */
export function shopPaymentValues(account, values) {
  return {
    ...values,
    direction: 'debit',
    loanType: null,
    categoryId: account.categoryId,
    merchant: account.name,
    shopAccountId: account.id,
    shopEntry: 'payment',
  };
}

/**
 * Month by month, oldest first, up to `now`'s month. The amount already due
 * when the account was made counts as carried into the first month.
 * account: { openingDuePaise, createdAt }. entries: [{ shopEntry, amountPaise, occurredAt }].
 * Returns { duePaise, months: [{ monthKey, carriedInPaise, fromOpening, purchasesPaise, count, paidPaise, duePaise }] }.
 * fromOpening: true for the first month, whose carried amount is the one already due
 * when the account was made ("Already due"), not a month before it.
 */
export function shopStatement(account, entries, now = new Date()) {
  const byMonth = {};
  for (const entry of entries) {
    const key = getMonthKey(new Date(entry.occurredAt));
    const month = (byMonth[key] ??= { ...EMPTY_MONTH });
    if (entry.shopEntry === 'payment') {
      month.paidPaise += entry.amountPaise;
    } else {
      month.purchasesPaise += entry.amountPaise;
      month.count += 1;
    }
  }
  const keys = Object.keys(byMonth);
  if (account.createdAt != null) {
    keys.push(getMonthKey(new Date(account.createdAt)));
  }
  const lastKey = getMonthKey(now);
  // Month keys ("2026-11") sort in date order as plain text.
  const firstKey = keys.length > 0 ? keys.sort()[0] : lastKey;

  const months = [];
  let carried = account.openingDuePaise ?? 0;
  for (let key = firstKey > lastKey ? lastKey : firstKey; key <= lastKey; key = shiftMonth(key, 1)) {
    const month = byMonth[key] ?? EMPTY_MONTH;
    const due = carried + month.purchasesPaise - month.paidPaise;
    months.push({ monthKey: key, carriedInPaise: carried, fromOpening: months.length === 0, ...month, duePaise: due });
    carried = due;
  }
  return { duePaise: carried, months };
}

/**
 * What is due, in words: "₹500.00 due", "Nothing due", or "₹200.00 paid ahead"
 * when more was paid than taken (only data saved before the date checks of
 * 2026-12-28 can be). For screen readers; the screens show the same.
 */
export function dueText(duePaise) {
  if (duePaise > 0) {
    return `${formatINR(duePaise)} due`;
  }
  return duePaise < 0 ? `${formatINR(-duePaise)} paid ahead` : 'Nothing due';
}

/** The label of what a month starts with: "Already due" for the first month, else "From Oct". */
export function carriedLabel(month) {
  return month.fromOpening ? 'Already due' : `From ${formatShortMonth(shiftMonth(month.monthKey, -1))}`;
}
