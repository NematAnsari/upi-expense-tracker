import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listCategories } from '../src/db/categories.js';
import { checkPeopleChange, getPeopleBalances } from '../src/db/people.js';
import { getMonthlyReport } from '../src/db/reports.js';
import { createTransaction, getTransaction, updateTransaction } from '../src/db/transactions.js';
import { ACTIVITIES, categoryAfterTypeChange, categoryIdForSave } from '../src/domain/transactionForm.js';
import { validateTransactionForm } from '../src/domain/validation.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const oct = (day) => new Date(2026, 9, day, 12).getTime();
const activity = (key) => ACTIVITIES.find((one) => one.key === key);

/** What the Edit screen saves: the form checked, with Loans for money given or taken. */
function formValues(form, categories) {
  const result = validateTransactionForm(
    { ...form, categoryId: categoryIdForSave(form, categories) },
    new Date(2026, 9, 31).getTime(),
  );
  assert.deepEqual(result.errors, {});
  return result.values;
}

test('changing the type keeps a real category, but never Loans for an expense or income', async () => {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const id = (name) => categories.find((category) => category.name === name).id;

  // Expense <-> I gave: the expense category is kept for when it comes back.
  assert.equal(categoryAfterTypeChange(id('Food & Dining'), activity('gave'), categories), id('Food & Dining'));
  assert.equal(categoryAfterTypeChange(id('Food & Dining'), activity('paid'), categories), id('Food & Dining'));
  // Saved money given (category Loans) moved to an expense: choose a category.
  assert.equal(categoryAfterTypeChange(id('Loans'), activity('paid'), categories), null);
  // ...or to income: Income.
  assert.equal(categoryAfterTypeChange(id('Loans'), activity('received'), categories), id('Income'));
  assert.equal(categoryAfterTypeChange(null, activity('received'), categories), id('Income'));
  assert.equal(categoryAfterTypeChange(null, activity('paid'), categories), null);
});

test('an expense moved to Given & Taken and back again', async () => {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const food = categories.find((category) => category.name === 'Food & Dining').id;
  const base = {
    amountText: '500',
    direction: 'debit',
    loanType: null,
    categoryId: food,
    occurredAt: oct(10),
    paymentMethod: 'UPI',
    merchant: 'Ravi Kumar',
    purpose: 'Lunch',
    reference: '',
    notes: '',
    sourceText: '',
  };
  const entryId = await createTransaction(db, formValues(base, categories));
  assert.equal((await getMonthlyReport(db, '2026-10')).totalPaise, 50000);

  // Expense -> I gave: no longer spending; Ravi now has ₹500 to return.
  const gave = formValues({ ...base, loanType: 'lent' }, categories);
  assert.equal(await checkPeopleChange(db, { edit: { id: entryId, values: gave } }), null);
  await updateTransaction(db, entryId, gave);
  assert.equal((await getMonthlyReport(db, '2026-10')).totalPaise, 0);
  let ravi = (await getPeopleBalances(db)).people.find((person) => person.person === 'Ravi Kumar');
  assert.equal(ravi.status, 'toReceive');
  assert.equal(ravi.amountPaise, 50000);
  assert.equal((await getTransaction(db, entryId)).categoryName, 'Loans');

  // I gave -> Expense again: the form clears Loans, you pick Food & Dining.
  const back = {
    ...base,
    categoryId: categoryAfterTypeChange((await getTransaction(db, entryId)).categoryId, activity('paid'), categories),
  };
  assert.equal(back.categoryId, null, 'the hidden Loans category is not kept');
  const expense = formValues({ ...back, categoryId: food }, categories);
  assert.equal(await checkPeopleChange(db, { edit: { id: entryId, values: expense } }), null);
  await updateTransaction(db, entryId, expense);
  assert.equal((await getMonthlyReport(db, '2026-10')).totalPaise, 50000);
  ravi = (await getPeopleBalances(db)).people.find((person) => person.person === 'Ravi Kumar');
  assert.equal(ravi, undefined, 'Ravi leaves Given & Taken');
  assert.equal((await getTransaction(db, entryId)).categoryName, 'Food & Dining');
});

test('money given that was already paid back cannot be moved to an expense', async () => {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const food = categories.find((category) => category.name === 'Food & Dining').id;
  const loans = categories.find((category) => category.name === 'Loans').id;
  const common = {
    occurredAt: oct(10),
    paymentMethod: 'UPI',
    merchant: 'Ravi Kumar',
    purpose: null,
    reference: null,
    notes: null,
  };
  const gaveId = await createTransaction(db, {
    ...common,
    amountPaise: 50000,
    direction: 'debit',
    loanType: 'lent',
    categoryId: loans,
  });
  await createTransaction(db, {
    ...common,
    occurredAt: oct(12),
    amountPaise: 50000,
    direction: 'credit',
    loanType: 'lent_repaid',
    categoryId: loans,
  });
  const asExpense = { ...common, amountPaise: 50000, direction: 'debit', loanType: null, categoryId: food };
  assert.match(await checkPeopleChange(db, { edit: { id: gaveId, values: asExpense } }), /.+/);
});
