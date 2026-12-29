// Counts for the Filters sheet: how many entries each choice would show.
// A choice's count keeps the other filters that are on and leaves out its own
// group, so with Food picked, UPI shows how many Food entries were paid by UPI,
// and every other category shows what you would get by switching to it.

import { AMOUNT_RANGES, amountBounds, inAmountBounds } from './amountFilter.js';

const GROUPS = ['categoryId', 'paymentMethod', 'accountId', 'amount'];

/** All payment filters off. */
export const NO_FILTERS = { categoryId: null, paymentMethod: null, accountId: null };

/**
 * The filters without a bank account that is no longer saved (merged or
 * deleted on Bank accounts), or null when nothing needs to change.
 */
export function filtersWithoutGoneAccount(filters, accounts) {
  if (filters.accountId == null || accounts.some((account) => account.id === filters.accountId)) {
    return null;
  }
  return { ...filters, accountId: null };
}

/** How many of the payment filters are on (category, payment method, bank account). */
export function countFilters(filters) {
  return [filters.categoryId, filters.paymentMethod, filters.accountId].filter((value) => value != null).length;
}

/** True when the entry passes every filter that is on, except the group `skip`. */
function passes(entry, filters, bounds, skip) {
  return (
    (skip === 'categoryId' || filters.categoryId == null || entry.categoryId === filters.categoryId) &&
    (skip === 'paymentMethod' || filters.paymentMethod == null || entry.paymentMethod === filters.paymentMethod) &&
    (skip === 'accountId' || filters.accountId == null || entry.accountId === filters.accountId) &&
    (skip === 'amount' || inAmountBounds(entry.amountPaise, bounds))
  );
}

/**
 * True when the entry passes all the filters.
 * filters: { categoryId, paymentMethod, accountId }; amount: { range, minText, maxText }.
 */
export function matchesFilters(entry, filters, amount) {
  return passes(entry, filters, amountBounds(amount), null);
}

/**
 * How many entries each choice would show:
 * { categoryId: Map, paymentMethod: Map, accountId: Map, amount: Map } where the
 * amount Map has a count per AMOUNT_RANGES value, plus 'any' for no amount filter.
 * Read a count with countFor(counts, group, value); missing means 0.
 */
export function filterCounts(entries, filters, amount) {
  const bounds = amountBounds(amount);
  const counts = Object.fromEntries(GROUPS.map((group) => [group, new Map()]));
  const add = (group, value) => counts[group].set(value, (counts[group].get(value) ?? 0) + 1);
  for (const entry of entries) {
    for (const group of ['categoryId', 'paymentMethod', 'accountId']) {
      if (entry[group] != null && passes(entry, filters, bounds, group)) {
        add(group, entry[group]);
      }
    }
    if (passes(entry, filters, bounds, 'amount')) {
      add('amount', 'any');
      for (const range of AMOUNT_RANGES) {
        if (inAmountBounds(entry.amountPaise, range)) {
          add('amount', range.value);
        }
      }
    }
  }
  return counts;
}

/** One count from filterCounts; 0 when nothing matched. */
export function countFor(counts, group, value) {
  return counts[group].get(value) ?? 0;
}
