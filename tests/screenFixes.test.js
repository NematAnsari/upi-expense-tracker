// Full code review, second round (2026-12-26): one title rule for rows and
// repeat groups, shop payments that cannot be dated before what they pay
// for, old backups with double-spaced names, renaming a person, and account
// names that must differ. Made-up names, not real data.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccount, listAccounts, renameAccount } from '../src/db/accounts.js';
import { buildBackup, restoreBackup } from '../src/db/backup.js';
import { listCategories } from '../src/db/categories.js';
import { renamePerson } from '../src/db/people.js';
import {
  addShopPayment,
  addShopPurchase,
  checkShopPayment,
  createShopAccount,
  getShopAccount,
} from '../src/db/shopAccounts.js';
import { createTransaction, listTransactions } from '../src/db/transactions.js';
import { entryTitle } from '../src/domain/entryTypes.js';
import { mostPayableOn } from '../src/domain/shopAccounts.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const day = (month, date) => new Date(2026, month - 1, date, 10).getTime();

/** An entry with every field createTransaction needs. */
const entry = (fields) => ({
  direction: 'debit',
  purpose: null,
  merchant: null,
  reference: null,
  notes: null,
  paymentMethod: 'Cash',
  ...fields,
});

async function categoryIds(db) {
  const categories = await listCategories(db);
  const id = (name) => categories.find((category) => category.name === name).id;
  return { food: id('Food & Dining'), loans: id('Loans') };
}

test('entryTitle: one rule for a row and a group of repeats', () => {
  assert.equal(
    entryTitle({ shopEntry: 'payment', merchant: 'XYZ Tea', categoryName: 'Food & Dining' }),
    'Payment to XYZ Tea',
  );
  assert.equal(entryTitle({ shopEntry: 'purchase', merchant: 'XYZ Tea', categoryName: 'Food & Dining' }), 'XYZ Tea');
  assert.equal(
    entryTitle({ loanType: 'lent', direction: 'debit', merchant: 'Test Person' }),
    'Gave money to Test Person',
  );
  assert.equal(entryTitle({ merchant: null, purpose: 'Tea', categoryName: 'Food & Dining' }), 'Tea');
  assert.equal(entryTitle({ merchant: null, purpose: null, categoryName: 'Food & Dining' }), 'Food & Dining');
});

test('mostPayableOn: what is due on that day and every day after, never below zero', () => {
  const taken = (at, amountPaise) => ({ shopEntry: 'purchase', amountPaise, occurredAt: at });
  const paid = (at, amountPaise) => ({ shopEntry: 'payment', amountPaise, occurredAt: at });
  assert.equal(mostPayableOn(0, [taken(day(12, 20), 50000)], day(11, 25)), 0, 'nothing taken yet');
  assert.equal(mostPayableOn(0, [taken(day(12, 20), 50000)], day(12, 21)), 50000);
  assert.equal(mostPayableOn(10000, [taken(day(12, 20), 50000)], day(11, 25)), 10000, 'the amount already due counts');
  // A later payment already uses up what was due on 5 Dec.
  const entries = [taken(day(12, 1), 50000), paid(day(12, 10), 50000), taken(day(12, 25), 50000)];
  assert.equal(mostPayableOn(0, entries, day(12, 5)), 0);
  assert.equal(mostPayableOn(0, entries, day(12, 26)), 50000);
  assert.equal(mostPayableOn(0, entries, Infinity), 50000, 'with no date: what is due now');
});

test('a shop payment cannot be dated before what it pays for', async () => {
  const { db } = await createTestDatabase();
  const { food } = await categoryIds(db);
  const id = await createShopAccount(db, { name: 'Test Tea', categoryId: food });
  await addShopPurchase(db, id, 50000, day(12, 20));

  assert.match(
    await checkShopPayment(db, id, 50000, { at: day(11, 25) }),
    /Nothing can be paid at Test Tea on that day/,
  );
  assert.equal(await checkShopPayment(db, id, 50000, { at: day(12, 21) }), null);
  assert.match(await checkShopPayment(db, id, 60000, { at: day(12, 21) }), /Enter ₹500.00 or less/);

  // Editing a payment: its own old amount and date do not count.
  const account = await getShopAccount(db, id);
  const paymentId = await addShopPayment(
    db,
    account,
    entry({ amountPaise: 50000, accountId: null, occurredAt: day(12, 22), paymentMethod: 'UPI' }),
  );
  assert.equal(await checkShopPayment(db, id, 50000, { at: day(12, 23), excludeId: paymentId }), null);
  assert.match(await checkShopPayment(db, id, 50000, { at: day(12, 1), excludeId: paymentId }), /Pick a later day/);
});

test('restoring a backup from before version 7 tidies names with two spaces inside', async () => {
  const { db } = await createTestDatabase();
  const { loans } = await categoryIds(db);
  await createTransaction(
    db,
    entry({ amountPaise: 20000, loanType: 'lent', categoryId: loans, merchant: 'Test Person', occurredAt: day(12, 1) }),
  );
  const backup = await buildBackup(db);
  backup.schemaVersion = 6;
  backup.tables.transactions[0].merchant = 'Test  Person';

  await restoreBackup(db, backup);
  const [restored] = await listTransactions(db, { kind: 'all' });
  assert.equal(restored.merchant, 'Test Person');
});

test('renaming a person changes their remembered name, not an expense with the same spelling', async () => {
  const { db } = await createTestDatabase();
  const { food, loans } = await categoryIds(db);
  await createTransaction(
    db,
    entry({ amountPaise: 20000, loanType: 'lent', categoryId: loans, merchant: 'Test P', occurredAt: day(12, 1) }),
  );
  await db.runAsync(
    `INSERT INTO name_memory (bank_name, merchant, category_id, loan_type, updated_at)
     VALUES ('TEST P GAVE', 'Test P', NULL, 'lent', 1), ('TEST P BACK', 'Test P', NULL, NULL, 1),
            ('TEST P STORE', 'Test P', ?, NULL, 1)`,
    [food],
  );

  assert.equal(await renamePerson(db, 'Test P', 'Test Person'), 1);
  const merchant = async (bankName) =>
    (await db.getFirstAsync('SELECT merchant FROM name_memory WHERE bank_name = ?', [bankName])).merchant;
  assert.equal(await merchant('TEST P GAVE'), 'Test Person');
  assert.equal(await merchant('TEST P BACK'), 'Test Person', 'money back keeps no type but is the person');
  assert.equal(await merchant('TEST P STORE'), 'Test P', 'an expense keeps its name');
});

test('an account cannot be renamed to a name another account has', async () => {
  const { db } = await createTestDatabase();
  const hdfc = await createAccount(db, 'HDFC');
  const sbi = await createAccount(db, 'SBI');
  await assert.rejects(() => renameAccount(db, sbi.id, 'hdfc'), /already have an account/);
  await renameAccount(db, hdfc.id, 'Hdfc');
  assert.deepEqual((await listAccounts(db)).map((account) => account.nickname).sort(), ['Hdfc', 'SBI']);
});
