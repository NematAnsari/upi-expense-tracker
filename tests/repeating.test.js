// Repeating entries (rent, recharge, subscriptions), their months, the Review
// match, the version 9 upgrade and backups. Made-up names and amounts only.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildBackup, restoreBackup } from '../src/db/backup.js';
import { listBudgets, setBudget } from '../src/db/budgets.js';
import { listCategories } from '../src/db/categories.js';
import { addDetectedAsTransaction, addDetectedBatch, undoAddDetected } from '../src/db/detected.js';
import { LATEST_VERSION, MIGRATIONS, migrateDbIfNeeded } from '../src/db/migrations.js';
import {
  createRepeatingEntry,
  deleteRepeatingEntry,
  getRepeatingEntry,
  listRepeatingEntries,
  listRepeatingMonths,
  markRepeatingAdded,
  markRepeatingSkipped,
  saveRepeatingTransaction,
  unskipRepeating,
  updateRepeatingEntry,
} from '../src/db/repeating.js';
import { createTransaction, deleteTransactions } from '../src/db/transactions.js';
import {
  addedSummary,
  dueDayIn,
  findRepeatingMatch,
  formFromRepeating,
  isPlainExpense,
  monthRecordKey,
  repeatingMatchNote,
  repeatingMonthRows,
  repeatingWhenText,
  validateRepeatingForm,
} from '../src/domain/repeating.js';
import { createTestDatabase, wrapDatabase } from './helpers/testDatabase.js';

const at = (month, day, hour = 10) => new Date(2026, month - 1, day, hour).getTime();

async function setup() {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const rent = categories.find((category) => category.name === 'Rent').id;
  const bills = categories.find((category) => category.name === 'Bills & Utilities').id;
  const rentId = await createRepeatingEntry(db, {
    name: 'Rent',
    amountPaise: 800000,
    categoryId: rent,
    paymentMethod: 'UPI',
    accountId: null,
    dayOfMonth: 1,
  });
  const rechargeId = await createRepeatingEntry(db, {
    name: 'Phone recharge',
    amountPaise: 29900,
    categoryId: bills,
    paymentMethod: 'Card',
    accountId: null,
    dayOfMonth: 31,
  });
  return { db, rent, bills, rentId, rechargeId };
}

const expenseValues = (entry, occurredAt) => ({
  amountPaise: entry.amountPaise,
  categoryId: entry.categoryId,
  occurredAt,
  paymentMethod: entry.paymentMethod,
  purpose: entry.name,
  merchant: entry.name,
  reference: null,
  notes: null,
});

test('the due day: the 31st falls on the last day of a shorter month', () => {
  assert.equal(dueDayIn(31, '2026-02'), 28);
  assert.equal(dueDayIn(31, '2028-02'), 29, 'leap year');
  assert.equal(dueDayIn(31, '2026-04'), 30);
  assert.equal(dueDayIn(31, '2026-01'), 31);
  assert.equal(dueDayIn(15, '2026-02'), 15);
  assert.equal(repeatingWhenText(1), 'Every month on the 1st');
  assert.equal(repeatingWhenText(22), 'Every month on the 22nd');
});

test('the setup form is checked before saving', () => {
  const good = validateRepeatingForm({
    name: '  Rent  ',
    amountText: '8,000',
    dayText: '1',
    categoryId: 6,
    paymentMethod: 'UPI',
    accountId: null,
  });
  assert.deepEqual(good.values, {
    name: 'Rent',
    amountPaise: 800000,
    dayOfMonth: 1,
    categoryId: 6,
    paymentMethod: 'UPI',
    accountId: null,
  });
  const bad = validateRepeatingForm({
    name: ' ',
    amountText: '0',
    dayText: '32',
    categoryId: null,
    paymentMethod: 'UPI',
  });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['amount', 'category', 'day', 'name']);
  assert.ok(validateRepeatingForm({ ...good.values, amountText: '1', dayText: '1.5', name: 'X' }).errors.day);
});

test('saved, edited and listed by day of the month', async () => {
  const { db, rentId, rechargeId, bills } = await setup();
  assert.deepEqual(
    (await listRepeatingEntries(db)).map((entry) => entry.id),
    [rentId, rechargeId],
  );
  await updateRepeatingEntry(db, rechargeId, {
    name: 'Phone recharge',
    amountPaise: 34900,
    categoryId: bills,
    paymentMethod: 'UPI',
    accountId: null,
    dayOfMonth: 15,
  });
  const recharge = await getRepeatingEntry(db, rechargeId);
  assert.equal(recharge.amountPaise, 34900);
  assert.equal(recharge.categoryName, 'Bills & Utilities');
  await assert.rejects(() => updateRepeatingEntry(db, 999, { ...recharge }), /no longer exists/);
});

test('this month: added, skipped, due and later', async () => {
  const { db, rentId, rechargeId } = await setup();
  const rent = await getRepeatingEntry(db, rentId);
  const now = at(11, 15, 12);

  let rows = repeatingMonthRows(
    await listRepeatingEntries(db),
    await listRepeatingMonths(db, ['2026-11']),
    '2026-11',
    now,
  );
  assert.deepEqual(
    rows.map((row) => [row.entry.name, row.status, row.note, row.detail]),
    [
      ['Rent', 'due', 'Due on the 1st', '₹8,000.00 · 1st'],
      ['Phone recharge', 'later', 'Due in 15 days', '₹299.00 · 30th'],
    ],
    'November has 30 days, so the 31st is the 30th',
  );

  // Add opens the form filled in; saving marks the month added with that entry.
  const form = formFromRepeating({ amountText: '', merchant: '', purpose: '' }, rent);
  assert.equal(form.amountText, '8000');
  assert.equal(form.merchant, 'Rent');
  assert.equal(form.purpose, 'Rent');
  const transactionId = await saveRepeatingTransaction(
    db,
    { repeatingId: rentId, monthKey: '2026-11' },
    expenseValues(rent, at(11, 1)),
  );
  await markRepeatingSkipped(db, rechargeId, '2026-11');
  rows = repeatingMonthRows(await listRepeatingEntries(db), await listRepeatingMonths(db, ['2026-11']), '2026-11', now);
  assert.deepEqual(
    rows.map((row) => [row.status, row.note]),
    [
      ['added', 'Added 1 Nov'],
      ['skipped', 'Skipped'],
    ],
  );
  assert.equal(addedSummary(rows), '1 of 2 added');
  const [record] = await listRepeatingMonths(db, ['2026-11']);
  assert.equal(record.transactionId, transactionId);

  // A Skip can be taken back; an added month keeps its first entry.
  await unskipRepeating(db, rechargeId, '2026-11');
  await markRepeatingAdded(db, rentId, '2026-11', await createTransaction(db, expenseValues(rent, at(11, 2))));
  const records = await listRepeatingMonths(db, ['2026-11']);
  assert.equal(records.length, 1);
  assert.equal(records[0].transactionId, transactionId);

  // Due tomorrow, and due today.
  const recharge = await getRepeatingEntry(db, rechargeId);
  const [tomorrow] = repeatingMonthRows([recharge], [], '2026-11', at(11, 29));
  assert.equal(tomorrow.note, 'Due tomorrow');
  const [today] = repeatingMonthRows([recharge], [], '2026-11', at(11, 30, 20));
  assert.deepEqual([today.status, today.note], ['due', 'Due today']);
});

test('deleting the added entry shows the month as due again', async () => {
  const { db, rentId } = await setup();
  const rent = await getRepeatingEntry(db, rentId);
  const transactionId = await saveRepeatingTransaction(
    db,
    { repeatingId: rentId, monthKey: '2026-11' },
    expenseValues(rent, at(11, 1)),
  );
  await deleteTransactions(db, [transactionId]);
  assert.deepEqual(await listRepeatingMonths(db), []);

  // Deleting the repeating entry keeps entries already saved from it.
  const againId = await saveRepeatingTransaction(
    db,
    { repeatingId: rentId, monthKey: '2026-11' },
    expenseValues(rent, at(11, 1)),
  );
  await deleteRepeatingEntry(db, rentId);
  assert.equal(await getRepeatingEntry(db, rentId), null);
  assert.deepEqual(await listRepeatingMonths(db), []);
  assert.ok(await db.getFirstAsync('SELECT id FROM transactions WHERE id = ?', [againId]));
});

test('the Review match: money paid, the same amount, within 3 days, not done yet', async () => {
  const { db, rentId, rechargeId } = await setup();
  const entries = await listRepeatingEntries(db);
  const none = new Set();
  const payment = { direction: 'debit', amountPaise: 800000, postedAt: at(11, 3) };

  const match = findRepeatingMatch(payment, entries, none);
  assert.equal(match.entry.id, rentId);
  assert.equal(match.monthKey, '2026-11');
  assert.equal(repeatingMatchNote(match), 'Looks like your Rent. Adding it marks Rent as done for November.');

  assert.equal(findRepeatingMatch({ ...payment, postedAt: at(11, 5) }, entries, none), null, '4 days is too far');
  assert.equal(findRepeatingMatch({ ...payment, amountPaise: 800001 }, entries, none), null, 'exact amount only');
  assert.equal(findRepeatingMatch({ ...payment, direction: 'credit' }, entries, none), null, 'money paid only');
  assert.equal(findRepeatingMatch(payment, entries, new Set([monthRecordKey(rentId, '2026-11')])), null, 'done');
  // Paid a little early, at the end of the month before.
  const early = findRepeatingMatch({ ...payment, postedAt: at(10, 30) }, entries, none);
  assert.deepEqual([early.entry.id, early.monthKey], [rentId, '2026-11']);
  // The 31st in February is the 28th.
  const february = findRepeatingMatch({ direction: 'debit', amountPaise: 29900, postedAt: at(2, 27) }, entries, none);
  assert.deepEqual([february.entry.id, february.monthKey], [rechargeId, '2026-02']);

  assert.equal(isPlainExpense({ direction: 'debit' }), true);
  assert.equal(isPlainExpense({ direction: 'debit', loanType: 'lent' }), false);
  assert.equal(isPlainExpense({ direction: 'debit', shopEntry: 'payment' }), false);
});

test('adding a matched bank payment marks the month; Undo takes it back', async () => {
  const { db, rent, rentId } = await setup();
  const detected = async (captureId, postedAt) =>
    (
      await db.runAsync(
        `INSERT INTO detected_payments (capture_id, raw_text, posted_at, direction, amount_paise, counterparty, status,
           created_at)
         VALUES (?, 'Test message', ?, 'debit', 800000, 'TEST LANDLORD', 'pending', 0)`,
        [captureId, postedAt],
      )
    ).lastInsertRowId;
  const firstId = await detected('a', at(11, 1));
  const values = { ...expenseValues({ ...(await getRepeatingEntry(db, rentId)), categoryId: rent }, at(11, 1)) };
  const link = { repeatingId: rentId, monthKey: '2026-11' };

  await addDetectedAsTransaction(db, firstId, values, null, link);
  assert.equal((await listRepeatingMonths(db)).length, 1);
  await undoAddDetected(db, firstId);
  assert.deepEqual(await listRepeatingMonths(db), [], 'Undo deletes the entry, so the month is due again');

  const result = await addDetectedBatch(db, [{ id: firstId, values, repeating: link }]);
  assert.equal(result.error, null);
  const [record] = await listRepeatingMonths(db);
  assert.equal(record.status, 'added');
});

test('upgrading a version 8 database keeps the data and adds the new tables', async () => {
  const raw = new DatabaseSync(':memory:');
  const db = wrapDatabase(raw);
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const migrate of MIGRATIONS.slice(0, 8)) {
      await migrate(txn);
    }
    await txn.execAsync('PRAGMA user_version = 8');
  });
  const food = (await db.getFirstAsync("SELECT id FROM categories WHERE name = 'Food & Dining'")).id;
  await db.runAsync(
    `INSERT INTO transactions (amount_paise, direction, category_id, occurred_at, payment_method, created_at, updated_at)
     VALUES (5000, 'debit', ?, 0, 'Cash', 0, 0)`,
    [food],
  );

  await migrateDbIfNeeded(db);
  assert.ok(LATEST_VERSION >= 9);
  assert.equal(raw.prepare('PRAGMA user_version').get().user_version, LATEST_VERSION);
  assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS count FROM transactions')).count, 1);
  await setBudget(db, food, 100000);
  assert.equal((await listBudgets(db)).length, 1);
  assert.deepEqual(await listRepeatingEntries(db), []);
});

test('a backup carries budgets and repeating entries; an older backup without them still restores', async () => {
  const { db, rent, rentId } = await setup();
  await setBudget(db, null, 2500000);
  await setBudget(db, rent, 800000);
  const transactionId = await saveRepeatingTransaction(
    db,
    { repeatingId: rentId, monthKey: '2026-11' },
    expenseValues(await getRepeatingEntry(db, rentId), at(11, 1)),
  );
  const backup = JSON.parse(JSON.stringify(await buildBackup(db)));
  assert.equal(backup.tables.budgets.length, 2);
  assert.equal(backup.tables.repeating_entries.length, 2);
  assert.equal(backup.tables.repeating_months.length, 1);

  const { db: other } = await createTestDatabase();
  await setBudget(other, null, 100);
  await restoreBackup(other, backup);
  assert.equal((await listBudgets(other)).length, 2);
  assert.deepEqual(
    (await listRepeatingEntries(other)).map((entry) => entry.name),
    ['Rent', 'Phone recharge'],
  );
  const [record] = await listRepeatingMonths(other);
  assert.deepEqual([record.repeatingId, record.transactionId, record.status], [rentId, transactionId, 'added']);

  // A backup made before version 9 has none of these tables.
  const old = { ...backup, schemaVersion: 8, tables: { ...backup.tables } };
  delete old.tables.budgets;
  delete old.tables.repeating_entries;
  delete old.tables.repeating_months;
  await restoreBackup(other, old);
  assert.deepEqual(await listBudgets(other), []);
  assert.deepEqual(await listRepeatingEntries(other), []);
});
