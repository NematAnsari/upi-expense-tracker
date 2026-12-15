import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listCategories } from '../src/db/categories.js';
import {
  addDetectedAsTransaction,
  findDuplicateEntryId,
  getDetected,
  getPendingDetected,
  listRecentDetected,
} from '../src/db/detected.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { getTransaction } from '../src/db/transactions.js';
import { messageActions, quickAddValues, startKind } from '../src/domain/messageActions.js';
import { createTestDatabase } from './helpers/testDatabase.js';

// Made-up messages in the same format as real bank SMS. Not real data.
const BOI_DEBIT =
  'Rs.250.00 debited A/cXX2222 and credited to DMART STORE via UPI Ref No 600000000011 on 27Oct26. Call 18000000000, if not done by you. -BOI';
const posted = new Date(2026, 9, 27, 16, 26).getTime();

function fakeSource(items) {
  const queue = [...items];
  return {
    async getCapturedNotifications() {
      return [...queue];
    },
    async removeCapturedNotifications(ids) {
      for (const id of ids) {
        queue.splice(
          queue.findIndex((item) => item.id === id),
          1,
        );
      }
    },
  };
}

function captured(id, text, postedAt = posted) {
  return { id, packageName: 'com.google.android.apps.messaging', title: 'JX-BOIIND-S', text, postedAt };
}

test('each kind of bank message offers its own actions', () => {
  assert.deepEqual(messageActions({ status: 'pending' }), ['edit', 'ignore']);
  assert.deepEqual(messageActions({ status: 'pending' }, { id: 4 }), ['edit', 'link', 'ignore']);
  assert.deepEqual(messageActions({ status: 'added', transactionId: 7 }), ['open']);
  assert.deepEqual(messageActions({ status: 'added', transactionId: null }), [], 'its entry was deleted');
  assert.deepEqual(messageActions({ status: 'ignored' }), ['addNow', 'reviewAgain']);
  assert.deepEqual(messageActions({ status: 'duplicate' }), ['openFirst', 'addAnyway']);
  assert.deepEqual(messageActions({ status: 'unrecognized' }), ['addByHand']);
});

test('a waiting payment starts on the suggested kind, else Expense or Income', () => {
  assert.equal(startKind({ direction: 'debit' }), 'paid');
  assert.equal(startKind({ direction: 'credit' }), 'received');
  assert.equal(startKind({ direction: 'credit', suggestion: { loanType: 'lent_repaid' } }), 'back');
  assert.equal(startKind({ direction: 'debit', rememberedLoanType: 'lent' }), 'gave');
  assert.equal(startKind({ direction: 'debit', rememberedLoanType: 'lent', possibleDuplicate: 1 }), 'paid');
  // A remembered type for the other side is never used.
  assert.equal(startKind({ direction: 'credit', rememberedLoanType: 'lent' }), 'received');
});

test('adding from the sheet: category for expense or income, a name for given or taken', async () => {
  const { db } = await createTestDatabase();
  await syncCapturedNotifications(db, fakeSource([captured('a', BOI_DEBIT)]));
  const [message] = await listRecentDetected(db);
  const categories = await listCategories(db);
  const item = await getPendingDetected(db, message.id, categories);
  const food = categories.find((category) => category.name === 'Food & Dining').id;
  const loans = categories.find((category) => category.name === 'Loans').id;

  assert.deepEqual(quickAddValues(item, { kind: 'paid', categoryId: null, merchant: 'x' }, categories), {
    error: 'Choose a category.',
  });
  assert.deepEqual(quickAddValues(item, { kind: 'gave', categoryId: null, merchant: '  ' }, categories), {
    error: "Enter the person's name.",
  });
  assert.deepEqual(quickAddValues(item, { kind: 'took', categoryId: food, merchant: 'Amit' }, categories), {
    error: 'Choose what this payment is.',
  });

  const gave = quickAddValues(item, { kind: 'gave', categoryId: food, merchant: ' Amit   Kumar ' }, categories);
  assert.equal(gave.values.loanType, 'lent');
  assert.equal(gave.values.categoryId, loans, 'money given is saved under Loans');
  assert.equal(gave.values.merchant, 'Amit Kumar');

  const expense = quickAddValues(item, { kind: 'paid', categoryId: food, merchant: 'DMart' }, categories);
  assert.equal(expense.values.loanType, null);
  assert.equal(expense.values.categoryId, food);
  const id = await addDetectedAsTransaction(db, item.id, expense.values);
  const saved = await getTransaction(db, id);
  assert.equal(saved.merchant, 'DMart');
  assert.equal(saved.amountPaise, 25000);
  assert.equal(saved.reference, '600000000011');
  assert.equal((await getDetected(db, message.id)).status, 'added');
});

test('a duplicate leads to the entry it repeats', async () => {
  const { db } = await createTestDatabase();
  await syncCapturedNotifications(db, fakeSource([captured('a', BOI_DEBIT)]));
  const categories = await listCategories(db);
  const [first] = await listRecentDetected(db);
  const item = await getPendingDetected(db, first.id, categories);
  const other = categories.find((category) => category.name === 'Other').id;
  const entryId = await addDetectedAsTransaction(
    db,
    item.id,
    quickAddValues(item, { kind: 'paid', categoryId: other, merchant: '' }, categories).values,
  );

  // The same SMS again (another copy) is a duplicate of the saved entry.
  await syncCapturedNotifications(db, fakeSource([captured('b', BOI_DEBIT, posted + 1000)]));
  const copy = (await listRecentDetected(db)).find((row) => row.id !== first.id);
  assert.equal(copy.status, 'duplicate');
  assert.equal(await findDuplicateEntryId(db, copy), entryId);
  assert.equal(await findDuplicateEntryId(db, { reference: null, amountPaise: 25000 }), null);
  assert.equal(await findDuplicateEntryId(db, { reference: '999', amountPaise: 25000 }), null);
  assert.equal(await getDetected(db, 9999), null);
});
