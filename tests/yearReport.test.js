import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listCategories } from '../src/db/categories.js';
import { getYearTotals } from '../src/db/reports.js';
import { createTransaction } from '../src/db/transactions.js';
import { createTestDatabase } from './helpers/testDatabase.js';

// A time in 2026 by the phone's calendar (month 1-12).
const at = (month, day, hour = 12, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();

async function setup() {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const id = (name) => categories.find((c) => c.name === name).id;

  function add(amountPaise, direction, occurredAt, { loanType = null, shopEntry = null, category = 'Other' } = {}) {
    return createTransaction(db, {
      amountPaise,
      direction,
      loanType,
      shopEntry,
      merchant: loanType ? 'Ravi' : null,
      categoryId: id(loanType ? 'Loans' : category),
      occurredAt,
      paymentMethod: 'UPI',
      purpose: null,
      reference: null,
      notes: null,
    });
  }
  return { db, add };
}

test('year: 12 months, January first, with nothing in empty months', async () => {
  const { db } = await setup();
  const months = await getYearTotals(db, 2026);
  assert.equal(months.length, 12);
  assert.equal(months[0].monthKey, '2026-01');
  assert.equal(months[11].monthKey, '2026-12');
  for (const month of months) {
    assert.deepEqual(
      [month.spentPaise, month.receivedPaise, month.givenPaise, month.takenPaise, month.topCategoryName],
      [0, 0, 0, 0, null],
    );
  }
});

test('year: spent, received, given and taken add up per month; returns and shop payments are left out', async () => {
  const { db, add } = await setup();
  await add(30000, 'debit', at(3, 2), { category: 'Food & Dining' });
  await add(12000, 'debit', at(3, 20), { category: 'Food & Dining' });
  await add(100000, 'credit', at(3, 5), { category: 'Income' });
  await add(50000, 'debit', at(3, 6), { loanType: 'lent' });
  await add(20000, 'credit', at(3, 7), { loanType: 'borrowed' });
  await add(10000, 'credit', at(3, 8), { loanType: 'lent_repaid' }); // money back: not counted
  await add(5000, 'debit', at(3, 9), { loanType: 'borrowed_repaid' }); // paid back: not counted
  await add(70000, 'debit', at(3, 10), { shopEntry: 'payment' }); // paying a shop: not counted
  await add(8000, 'debit', at(7, 1), { category: 'Travel' });

  const months = await getYearTotals(db, 2026);
  const march = months[2];
  assert.equal(march.spentPaise, 42000);
  assert.equal(march.receivedPaise, 100000);
  assert.equal(march.givenPaise, 50000);
  assert.equal(march.takenPaise, 20000);
  assert.equal(months[6].spentPaise, 8000);
  assert.equal(months[3].spentPaise, 0, 'April had nothing');
});

test('year: the top category is the one with the most spending that month', async () => {
  const { db, add } = await setup();
  await add(30000, 'debit', at(5, 1), { category: 'Food & Dining' });
  await add(20000, 'debit', at(5, 2), { category: 'Travel' });
  await add(20000, 'debit', at(5, 3), { category: 'Travel' });
  await add(900000, 'credit', at(5, 4), { category: 'Income' }); // income never counts as top
  await add(900000, 'debit', at(5, 5), { loanType: 'lent' }); // nor money given
  await add(5000, 'debit', at(6, 1), { category: 'Food & Dining' });

  const months = await getYearTotals(db, 2026);
  assert.equal(months[4].topCategoryName, 'Travel');
  assert.equal(months[5].topCategoryName, 'Food & Dining');
  assert.equal(months[6].topCategoryName, null);
});

test('year: entries at month and year edges follow the phone calendar', async () => {
  const { db, add } = await setup();
  await add(100, 'debit', new Date(2025, 11, 31, 23, 59).getTime()); // last minute of 2025
  await add(200, 'debit', at(1, 1, 0, 0)); // first minute of January
  await add(400, 'debit', at(1, 31, 23, 59)); // last minute of January
  await add(800, 'debit', at(2, 1, 0, 0)); // first minute of February
  await add(1600, 'debit', at(12, 31, 23, 59)); // last minute of the year
  await add(3200, 'debit', new Date(2027, 0, 1, 0, 0).getTime()); // next year

  const months = await getYearTotals(db, 2026);
  assert.equal(months[0].spentPaise, 600);
  assert.equal(months[1].spentPaise, 800);
  assert.equal(months[11].spentPaise, 1600);
  assert.equal((await getYearTotals(db, 2025))[11].spentPaise, 100);
  assert.equal((await getYearTotals(db, 2027))[0].spentPaise, 3200);
});
