import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_AMOUNT } from '../src/domain/amountFilter.js';
import { countFilters, countFor, filterCounts, matchesFilters, NO_FILTERS } from '../src/domain/filterCounts.js';

const NONE = NO_FILTERS;
const entry = (categoryId, paymentMethod, rupees, accountId = null) => ({
  categoryId,
  paymentMethod,
  accountId,
  amountPaise: rupees * 100,
});
const entries = [
  entry(1, 'UPI', 50, 7),
  entry(1, 'Cash', 300),
  entry(2, 'UPI', 1000, 7),
  entry(2, 'UPI', 5000),
  entry(3, 'Card', 250),
];

test('filterCounts: with nothing on, each choice counts all its entries', () => {
  const counts = filterCounts(entries, NONE, NO_AMOUNT);
  assert.equal(countFor(counts, 'categoryId', 1), 2);
  assert.equal(countFor(counts, 'categoryId', 2), 2);
  assert.equal(countFor(counts, 'paymentMethod', 'UPI'), 3);
  assert.equal(countFor(counts, 'accountId', 7), 2);
  assert.equal(countFor(counts, 'amount', 'any'), 5);
  assert.equal(countFor(counts, 'amount', 'under100'), 1);
  assert.equal(countFor(counts, 'amount', '100to500'), 2);
  assert.equal(countFor(counts, 'amount', '500to2000'), 1);
  assert.equal(countFor(counts, 'amount', 'over2000'), 1);
});

test('filterCounts: a count keeps the other filters but not its own group', () => {
  const filters = { ...NONE, categoryId: 2 };
  const counts = filterCounts(entries, filters, NO_AMOUNT);
  // Other categories still show what switching to them would give.
  assert.equal(countFor(counts, 'categoryId', 1), 2);
  assert.equal(countFor(counts, 'categoryId', 3), 1);
  // Payment modes count only category 2.
  assert.equal(countFor(counts, 'paymentMethod', 'UPI'), 2);
  assert.equal(countFor(counts, 'paymentMethod', 'Cash'), 0);
  assert.equal(countFor(counts, 'amount', 'over2000'), 1);

  const byAmount = filterCounts(entries, NONE, { ...NO_AMOUNT, minText: '200', maxText: '1000' });
  assert.equal(countFor(byAmount, 'categoryId', 1), 1);
  assert.equal(countFor(byAmount, 'paymentMethod', 'UPI'), 1);
  // The amount group itself ignores the typed amount.
  assert.equal(countFor(byAmount, 'amount', 'any'), 5);
});

test('filterCounts: an empty list counts 0 everywhere; matchesFilters combines every filter', () => {
  const counts = filterCounts([], NONE, NO_AMOUNT);
  assert.equal(countFor(counts, 'categoryId', 1), 0);
  assert.equal(countFor(counts, 'amount', 'any'), 0);

  const filters = { ...NONE, paymentMethod: 'UPI' };
  const amount = { ...NO_AMOUNT, range: '500to2000' };
  assert.deepEqual(
    entries.filter((item) => matchesFilters(item, filters, amount)),
    [entries[2]],
  );
  assert.equal(entries.filter((item) => matchesFilters(item, NONE, NO_AMOUNT)).length, 5);
});

test('countFilters counts the payment filters that are on', () => {
  assert.equal(countFilters(NO_FILTERS), 0);
  assert.equal(countFilters({ ...NO_FILTERS, categoryId: 2 }), 1);
  assert.equal(countFilters({ categoryId: 2, paymentMethod: 'UPI', accountId: 7 }), 3);
});
