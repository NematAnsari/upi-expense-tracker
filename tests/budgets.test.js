// Monthly budgets: limits per category and for all spending. Made-up amounts only.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colors } from '../src/constants/theme.js';
import { getBudgetProgress, listBudgets, setBudget } from '../src/db/budgets.js';
import { listCategories } from '../src/db/categories.js';
import { addShopPayment, addShopPurchase, createShopAccount, getShopAccount } from '../src/db/shopAccounts.js';
import { createTransaction } from '../src/db/transactions.js';
import {
  budgetColor,
  budgetLeftText,
  budgetRings,
  budgetShare,
  budgetTone,
  parseLimit,
} from '../src/domain/budgets.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const at = (month, day) => new Date(2026, month - 1, day, 10).getTime();

async function setup() {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const idOf = (name) => categories.find((category) => category.name === name).id;
  return { db, food: idOf('Food & Dining'), shopping: idOf('Shopping'), loans: idOf('Loans'), income: idOf('Income') };
}

const expense = (categoryId, amountPaise, occurredAt, extra = {}) => ({
  amountPaise,
  categoryId,
  occurredAt,
  paymentMethod: 'UPI',
  purpose: null,
  merchant: null,
  reference: null,
  notes: null,
  ...extra,
});

test('limits are saved, changed and cleared; the overall limit has no category', async () => {
  const { db, food } = await setup();
  assert.deepEqual(await listBudgets(db), []);

  await setBudget(db, null, 2500000);
  await setBudget(db, food, 500000);
  await setBudget(db, food, 600000);
  await setBudget(db, null, 3000000);
  const saved = (await listBudgets(db)).sort((a, b) => (a.categoryId ?? 0) - (b.categoryId ?? 0));
  assert.deepEqual(saved, [
    { categoryId: null, limitPaise: 3000000 },
    { categoryId: food, limitPaise: 600000 },
  ]);

  await setBudget(db, null, null);
  await setBudget(db, food, null);
  assert.deepEqual(await listBudgets(db), [], 'an empty box clears the limit');
});

test('spending in a month is counted like all spending', async () => {
  const { db, food, shopping, loans, income } = await setup();
  await setBudget(db, null, 1000000);
  await setBudget(db, food, 500000);
  await setBudget(db, shopping, 300000);

  await createTransaction(db, expense(food, 460000, at(11, 3)));
  await createTransaction(db, expense(shopping, 420000, at(11, 4)));
  // Another month is not counted.
  await createTransaction(db, expense(food, 99900, at(10, 30)));
  await createTransaction(db, expense(loans, 200000, at(11, 5), { loanType: 'lent', merchant: 'Test Person' }));
  await createTransaction(db, expense(income, 900000, at(11, 6), { direction: 'credit' }));
  // A shop item is spending on its day; paying the shop is not counted again.
  const shopId = await createShopAccount(db, { name: 'Test Tea', categoryId: food });
  await addShopPurchase(db, shopId, 4000, at(11, 7));
  const shop = await getShopAccount(db, shopId, new Date(2026, 10, 15));
  await addShopPayment(db, shop, expense(food, 4000, at(11, 8), { paymentMethod: 'Cash' }));

  const progress = await getBudgetProgress(db, '2026-11');
  assert.deepEqual(progress.overall, { limitPaise: 1000000, spentPaise: 884000 });
  assert.deepEqual(
    progress.categories.map((budget) => [budget.name, budget.spentPaise, budget.limitPaise]),
    [
      ['Food & Dining', 464000, 500000],
      ['Shopping', 420000, 300000],
    ],
  );

  // All first, then the most used share first (Shopping is over, Food is at 93%).
  assert.deepEqual(
    budgetRings(progress).map((ring) => [ring.key, ring.name]),
    [
      ['all', 'All'],
      [`category-${shopping}`, 'Shopping'],
      [`category-${food}`, 'Food & Dining'],
    ],
  );
  assert.equal(budgetRings({ overall: null, categories: [] }).length, 0, 'no limits, no rings');
});

test('colors and the left or over text', () => {
  assert.equal(budgetTone(100, 1000), 'fine');
  assert.equal(budgetTone(800, 1000), 'near', 'amber from 80%');
  assert.equal(budgetTone(1000, 1000), 'near', 'exactly at the limit is not over');
  assert.equal(budgetTone(1001, 1000), 'over');
  assert.equal(budgetColor(100, 1000), colors.primary);
  assert.equal(budgetColor(900, 1000), colors.warning);
  assert.equal(budgetColor(1200, 1000), colors.danger);

  assert.equal(budgetLeftText(440000, 500000), '₹600 left');
  assert.equal(budgetLeftText(420000, 300000), '₹1,200 over');
  assert.equal(budgetLeftText(5050, 10000), '₹49.50 left');
  assert.equal(budgetShare(420000, 300000), 1, 'a ring fills only once');
  assert.equal(budgetShare(150000, 300000), 0.5);
});

test('a limit box: empty or 0 clears the limit, an amount sets it', async () => {
  for (const text of ['', '   ', '0', '0.00', '₹0', '00', '.0']) {
    assert.deepEqual(parseLimit(text), { paise: null }, JSON.stringify(text));
  }
  assert.deepEqual(parseLimit('2000'), { paise: 200000 });
  assert.deepEqual(parseLimit('₹2,000.50'), { paise: 200050 });
  assert.ok(parseLimit('abc').error);
  assert.ok(parseLimit('-5').error);

  // Set ₹2,000 on a category, then clear it: no limit left.
  const { db } = await createTestDatabase();
  const food = (await listCategories(db)).find((category) => category.name === 'Food & Dining').id;
  await setBudget(db, food, parseLimit('2000').paise);
  assert.deepEqual(
    (await listBudgets(db)).map((budget) => budget.limitPaise),
    [200000],
  );
  await setBudget(db, food, parseLimit('').paise);
  assert.deepEqual(await listBudgets(db), []);
  await setBudget(db, food, parseLimit('2000').paise);
  await setBudget(db, food, parseLimit('0').paise);
  assert.deepEqual(await listBudgets(db), []);
});
