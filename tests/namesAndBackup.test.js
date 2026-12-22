// Split payment, remembered names, return-by date and backup / restore.
// Made-up names and messages, not real data.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBackup, checkBackup, restoreBackup } from '../src/db/backup.js';
import { listCategories } from '../src/db/categories.js';
import { addDetectedAsTransaction, listPendingDetected, undoAddDetected } from '../src/db/detected.js';
import { getSpendingTotals } from '../src/db/reports.js';
import { createTransaction, listTransactions, updateTransaction } from '../src/db/transactions.js';
import { validateTransactionForm } from '../src/domain/validation.js';
import { createTestDatabase } from './helpers/testDatabase.js';
import { renamePerson, getPeopleBalances } from '../src/db/people.js';
import { rememberEditedName } from '../src/db/nameMemory.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { detectedToTransaction } from '../src/domain/reviewChoices.js';

const posted = new Date(2026, 10, 4, 10, 0).getTime();
const DEBIT = (ref) =>
  `Rs.1000.00 debited A/cXX2222 and credited to TEST PERSON K via UPI Ref No ${ref} on 04Nov26. Call 18000000000, if not done by you. -BOI`;

function source(items) {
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

const sms = (id, text, postedAt = posted) => ({
  id,
  packageName: 'com.google.android.apps.messaging',
  title: 'BOI',
  text,
  postedAt,
});

async function categoryIds(db) {
  const categories = await listCategories(db);
  const id = (name) => categories.find((category) => category.name === name).id;
  return { categories, travel: id('Travel'), loans: id('Loans') };
}

function expense(categoryId, fields = {}) {
  return {
    amountPaise: 100000,
    direction: 'debit',
    loanType: null,
    accountId: null,
    purpose: 'Train ticket',
    categoryId,
    occurredAt: posted,
    paymentMethod: 'UPI',
    merchant: 'IRCTC',
    reference: null,
    notes: null,
    ...fields,
  };
}

test('remembered names: the next payment comes in with your spelling, category and type', async () => {
  const { db } = await createTestDatabase();
  const { categories, travel } = await categoryIds(db);
  await syncCapturedNotifications(db, source([sms('m1', DEBIT('600000000201'))]));
  const [first] = await listPendingDetected(db, categories);
  assert.equal(first.counterparty, 'TEST PERSON K');
  assert.equal(first.rememberedLoanType, null);
  // Saved from Review details as money given to "Test Person".
  await addDetectedAsTransaction(db, first.id, {
    ...detectedToTransaction(first, travel, 'lent'),
    merchant: 'Test Person',
  });

  await syncCapturedNotifications(db, source([sms('m2', DEBIT('600000000202'), posted + 86400000)]));
  const [second] = await listPendingDetected(db, categories);
  assert.equal(second.bankName, 'TEST PERSON K');
  assert.equal(second.counterparty, 'Test Person');
  assert.equal(second.rememberedLoanType, 'lent');

  // Saving it as an expense next time updates what is remembered.
  await addDetectedAsTransaction(db, second.id, detectedToTransaction(second, travel));
  await syncCapturedNotifications(db, source([sms('m3', DEBIT('600000000203'), posted + 2 * 86400000)]));
  const [third] = await listPendingDetected(db, categories);
  assert.equal(third.rememberedLoanType, null);
  assert.equal(third.suggestedCategoryId, travel);
  assert.equal(third.counterparty, 'Test Person');
});

test('backup and restore bring everything back, and bad files are refused', async () => {
  const { db } = await createTestDatabase();
  const { travel, loans } = await categoryIds(db);
  await db.runAsync("INSERT INTO categories (name, created_at) VALUES ('Test Custom', 0)");
  await createTransaction(db, expense(travel, { amountPaise: 20000 }));
  await createTransaction(db, {
    ...expense(loans, { amountPaise: 40000, merchant: 'A' }),
    loanType: 'lent',
  });
  const backup = JSON.parse(JSON.stringify(await buildBackup(db)));
  assert.equal(checkBackup(backup).summary.entries, 2);

  const { db: fresh } = await createTestDatabase();
  await createTransaction(fresh, expense(travel, { merchant: 'Will be replaced' }));
  await restoreBackup(fresh, backup);
  const rows = await listTransactions(fresh);
  assert.deepEqual(rows.map((row) => row.merchant).sort(), ['A', 'IRCTC']);
  assert.ok((await listCategories(fresh)).some((category) => category.name === 'Test Custom'));

  assert.match(checkBackup({ app: 'other' }).error, /not a backup/);
  assert.match(checkBackup({ ...backup, schemaVersion: 999 }).error, /newer version/);
  await assert.rejects(() => restoreBackup(fresh, { ...backup, tables: { transactions: 'x' } }), /damaged/);
  assert.equal((await listTransactions(fresh)).length, 2, 'a refused file changes nothing');
});

test('remembered names follow a rename and a later edit of the saved entry', async () => {
  const { db } = await createTestDatabase();
  const { categories, travel, loans } = await categoryIds(db);
  await syncCapturedNotifications(db, source([sms('r1', DEBIT('600000000301'))]));
  const [first] = await listPendingDetected(db, categories);
  const id = await addDetectedAsTransaction(db, first.id, {
    ...detectedToTransaction(first, loans, 'lent'),
    merchant: 'Test P',
  });
  await renamePerson(db, 'Test P', 'Test Person');
  await syncCapturedNotifications(db, source([sms('r2', DEBIT('600000000302'), posted + 86400000)]));
  let [next] = await listPendingDetected(db, categories);
  assert.equal(next.counterparty, 'Test Person', 'rename is remembered');

  // Editing the first entry into an expense is remembered too.
  const saved = (await listTransactions(db)).find((row) => row.id === id);
  const edited = { ...saved, loanType: null, categoryId: travel, merchant: 'Test Shop' };
  await updateTransaction(db, id, edited);
  await rememberEditedName(db, id, edited);
  [next] = await listPendingDetected(db, categories);
  assert.equal(next.counterparty, 'Test Shop');
  assert.equal(next.rememberedLoanType, null);
  assert.equal(next.suggestedCategoryId, travel);
});
