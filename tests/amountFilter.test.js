import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listCategories } from '../src/db/categories.js';
import { createTransaction, listTransactions } from '../src/db/transactions.js';
import { AMOUNT_RANGES, amountBounds, inAmountBounds, isAmountOn, NO_AMOUNT } from '../src/domain/amountFilter.js';
import { createTestDatabase } from './helpers/testDatabase.js';

test('amount filter: quick ranges sit next to each other, so an amount is in exactly one', () => {
  for (const paise of [1, 9999, 10000, 50000, 50001, 200000, 200001, 900000]) {
    const matches = AMOUNT_RANGES.filter((option) =>
      inAmountBounds(paise, amountBounds({ ...NO_AMOUNT, range: option.value })),
    );
    assert.equal(matches.length, 1, `${paise} paise`);
  }
  assert.deepEqual(amountBounds({ ...NO_AMOUNT, range: 'under100' }), { minPaise: null, maxPaise: 9999 });
  assert.deepEqual(amountBounds({ ...NO_AMOUNT, range: 'over2000' }), { minPaise: 200001, maxPaise: null });
});

test('amount filter: typed Min and Max in rupees, either one alone, swapped when reversed', () => {
  assert.equal(isAmountOn(NO_AMOUNT), false);
  assert.deepEqual(amountBounds({ ...NO_AMOUNT, minText: '500' }), { minPaise: 50000, maxPaise: null });
  assert.deepEqual(amountBounds({ ...NO_AMOUNT, maxText: '1,000.50' }), { minPaise: null, maxPaise: 100050 });
  assert.deepEqual(amountBounds({ range: null, minText: '2000', maxText: '500' }), {
    minPaise: 50000,
    maxPaise: 200000,
  });
  // A box that is not an amount (or 0) is left out, not an error.
  assert.equal(isAmountOn({ range: null, minText: 'abc', maxText: '0' }), false);
  // Both ends are included.
  const bounds = amountBounds({ range: null, minText: '100', maxText: '200' });
  assert.equal(inAmountBounds(10000, bounds), true);
  assert.equal(inAmountBounds(20000, bounds), true);
  assert.equal(inAmountBounds(20001, bounds), false);
});

test('history list: minPaise and maxPaise keep only entries in the amount range', async () => {
  const { db } = await createTestDatabase();
  const [category] = await listCategories(db);
  for (const amountPaise of [5000, 10000, 50000, 250000]) {
    await createTransaction(db, {
      amountPaise,
      direction: 'debit',
      categoryId: category.id,
      occurredAt: Date.now(),
      paymentMethod: 'UPI',
      purpose: null,
      merchant: null,
      reference: null,
      notes: null,
    });
  }
  const amounts = async (filters) =>
    (await listTransactions(db, filters)).map((t) => t.amountPaise).sort((a, b) => a - b);
  assert.deepEqual(await amounts({ minPaise: 10000 }), [10000, 50000, 250000]);
  assert.deepEqual(await amounts({ maxPaise: 50000 }), [5000, 10000, 50000]);
  assert.deepEqual(await amounts(amountBounds({ ...NO_AMOUNT, range: '100to500' })), [10000, 50000]);
  assert.deepEqual(await amounts(amountBounds(NO_AMOUNT)), [5000, 10000, 50000, 250000]);
});
