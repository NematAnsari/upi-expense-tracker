// Merging and deleting bank accounts (More > Bank accounts, "Select", the
// owner's pick on 2026-12-29): entries and bank payments move or stay with no
// bank, and the digits of a merged or deleted account never make it again,
// not on the re-check of waiting payments and not with the next bank SMS.
// Made-up data only.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  createAccount,
  deleteAccounts,
  findOrCreateAccount,
  listAccountsToManage,
  mergeAccounts,
} from '../src/db/accounts.js';
import { buildBackup, checkBackup, restoreBackup } from '../src/db/backup.js';
import { listCategories } from '../src/db/categories.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { LATEST_VERSION } from '../src/db/migrations.js';
import { createTransaction } from '../src/db/transactions.js';
import { filtersWithoutGoneAccount, NO_FILTERS } from '../src/domain/filterCounts.js';
import {
  accountDetail,
  deleteAllQuestion,
  deleteQuestion,
  deleteTitle,
  mergeAllQuestion,
  mergeQuestion,
} from '../src/domain/manageAccounts.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SMS = 'com.google.android.apps.messaging';
let captureCount = 0;

/** Brings in made-up bank SMS (as the phone would hand them over) and re-checks waiting payments. */
async function sync(db, texts = []) {
  const items = texts.map((text) => {
    captureCount += 1;
    return { id: `test-${captureCount}`, packageName: SMS, title: 'VM-HDFCBK', text, postedAt: 1000 + captureCount };
  });
  await syncCapturedNotifications(db, {
    getCapturedNotifications: async () => items,
    removeCapturedNotifications: async () => {},
  });
}

const debit = (digits, amount = 500) =>
  `Rs ${amount}.00 debited from A/c XX${digits} to TEST SHOP. Ref no 123456${digits}`;

async function addEntry(db, accountId) {
  const [category] = await listCategories(db);
  return createTransaction(db, {
    amountPaise: 25000,
    direction: 'debit',
    purpose: 'Test',
    categoryId: category.id,
    occurredAt: new Date(2026, 11, 10).getTime(),
    paymentMethod: 'UPI',
    merchant: 'Test Shop',
    reference: null,
    notes: null,
    accountId,
  });
}

const accountOf = (db, digits) => db.getFirstAsync('SELECT id FROM accounts WHERE last4 = ?', [digits]);
const countAccounts = async (db) => (await db.getFirstAsync('SELECT COUNT(*) AS n FROM accounts')).n;

test('merge: entries and waiting payments move, and the digits never make the account again', async () => {
  const { db } = await createTestDatabase();
  const kept = await createAccount(db, 'Test Salary');
  await sync(db, [debit('5678')]);
  const card = await accountOf(db, '5678');
  assert.ok(card, 'the SMS made an account');
  const entryId = await addEntry(db, card.id);

  const before = await listAccountsToManage(db);
  assert.deepEqual(
    before.map((account) => [account.nickname.includes('5678'), account.entries, account.waiting]),
    [
      [true, 1, 1],
      [false, 0, 0],
    ],
  );

  await mergeAccounts(db, [card.id], kept.id);
  assert.equal(await accountOf(db, '5678'), null);
  assert.equal((await db.getFirstAsync('SELECT account_id AS a FROM transactions WHERE id = ?', [entryId])).a, kept.id);
  assert.equal(
    (await db.getFirstAsync("SELECT account_id AS a FROM detected_payments WHERE status = 'pending'")).a,
    kept.id,
  );

  // The re-check of waiting payments (it runs after any change) and a new SMS both go to the kept account.
  await sync(db, [debit('5678', 900)]);
  assert.equal(await countAccounts(db), 1);
  const waiting = await db.getAllAsync("SELECT account_id AS a FROM detected_payments WHERE status = 'pending'");
  assert.deepEqual(
    waiting.map((row) => row.a),
    [kept.id, kept.id],
  );
  assert.deepEqual(await listAccountsToManage(db), [
    { id: kept.id, bankName: null, last4: null, nickname: 'Test Salary', entries: 1, waiting: 2 },
  ]);
});

test('merge: a chain A into B into C, and refusals', async () => {
  const { db } = await createTestDatabase();
  const a = await findOrCreateAccount(db, { bankName: 'HDFC Bank', bankShort: 'HDFC', last4: '1111' });
  const b = await findOrCreateAccount(db, { bankName: 'HDFC Bank', bankShort: 'HDFC', last4: '2222' });
  const c = await findOrCreateAccount(db, { bankName: 'State Bank of India', bankShort: 'SBI', last4: '3333' });
  await mergeAccounts(db, [a], b);
  await mergeAccounts(db, [b], c);
  for (const last4 of ['1111', '2222']) {
    assert.equal(await findOrCreateAccount(db, { bankName: 'HDFC Bank', bankShort: 'HDFC', last4 }), c);
  }
  // Another bank with the same digits is a different account.
  const other = await findOrCreateAccount(db, { bankName: 'Axis Bank', bankShort: 'Axis', last4: '1111' });
  assert.notEqual(other, c);

  await assert.rejects(() => mergeAccounts(db, [c], c), /at least one other account/);
  await assert.rejects(() => mergeAccounts(db, [other], 9999), /no longer exists/);
  await assert.rejects(() => mergeAccounts(db, [9999], c), /no longer exists/);
  // Several at once.
  const d = await createAccount(db, 'Test Wallet');
  await mergeAccounts(db, [other, d.id], c);
  assert.equal(await countAccounts(db), 1);
});

test('delete: entries stay with no bank, and new SMS for those digits show with no bank', async () => {
  const { db } = await createTestDatabase();
  await sync(db, [debit('9999')]);
  const account = await accountOf(db, '9999');
  const entryId = await addEntry(db, account.id);
  const byHand = await createAccount(db, 'Test Cash Box');
  await addEntry(db, byHand.id);

  await deleteAccounts(db, [account.id, byHand.id]);
  assert.equal(await countAccounts(db), 0);
  assert.equal((await db.getFirstAsync('SELECT account_id AS a FROM transactions WHERE id = ?', [entryId])).a, null);
  assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM transactions')).n, 2, 'entries are kept');

  await sync(db, [debit('9999', 120)]);
  assert.equal(await countAccounts(db), 0, 'not made again');
  const rows = await db.getAllAsync("SELECT account_id AS a FROM detected_payments WHERE status = 'pending'");
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.a === null));
  // Only accounts with digits are remembered.
  assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM account_aliases')).n, 1);
  await deleteAccounts(db, []);
});

test('backup: the remembered digits travel with the accounts; an old file clears them', async () => {
  const { db } = await createTestDatabase();
  const kept = await createAccount(db, 'Test Salary');
  const gone = await findOrCreateAccount(db, { bankName: 'HDFC Bank', bankShort: 'HDFC', last4: '4444' });
  await mergeAccounts(db, [gone], kept.id);
  const backup = JSON.parse(JSON.stringify(await buildBackup(db)));
  assert.equal(backup.tables.account_aliases.length, 1);
  assert.equal(backup.schemaVersion, LATEST_VERSION);

  const { db: other } = await createTestDatabase();
  await restoreBackup(other, backup);
  assert.equal(await findOrCreateAccount(other, { bankName: 'HDFC Bank', bankShort: 'HDFC', last4: '4444' }), kept.id);

  // A file from before version 13 has no such table: the phone then has none either.
  const old = { ...backup, schemaVersion: 12, tables: { ...backup.tables } };
  delete old.tables.account_aliases;
  await restoreBackup(other, old);
  assert.equal((await other.getFirstAsync('SELECT COUNT(*) AS n FROM account_aliases')).n, 0);

  assert.match(checkBackup({ ...backup, schemaVersion: LATEST_VERSION + 1 }).error, /newer version/);
});

test('words: merge and delete questions, one account or several', () => {
  const hdfc = { nickname: 'HDFC ••5678', last4: '5678', entries: 6, waiting: 1 };
  const kept = { nickname: 'HDFC ••1234', last4: '1234', entries: 42, waiting: 0 };
  const byHand = { nickname: 'Test Salary', last4: null, entries: 1, waiting: 0 };
  const unused = { nickname: 'Old ••9999', last4: '9999', entries: 0, waiting: 0 };

  assert.equal(accountDetail(hdfc), '••5678 · 6 entries');
  assert.equal(accountDetail({ ...byHand, entries: 0 }), 'Added by you · Not used yet');
  assert.equal(
    mergeQuestion(hdfc, kept),
    'HDFC ••5678 moves to HDFC ••1234 with its 6 entries and 1 waiting payment. New SMS for ••5678 will go there too.',
  );
  assert.equal(mergeQuestion(byHand, kept), 'Test Salary moves to HDFC ••1234 with its 1 entry.');
  assert.equal(mergeAllQuestion([unused], kept), mergeQuestion(unused, kept));
  assert.equal(
    mergeAllQuestion([hdfc, byHand], kept),
    'HDFC ••5678, Test Salary move to HDFC ••1234, with 7 entries and 1 waiting payment. New SMS for them will go there too.',
  );

  assert.equal(deleteTitle([hdfc]), 'Delete HDFC ••5678?');
  assert.equal(deleteTitle([hdfc, byHand]), 'Delete 2 accounts?');
  assert.equal(
    deleteQuestion(hdfc),
    'Its 6 entries and 1 waiting payment stay, with no bank. New SMS for ••5678 will show with no bank.',
  );
  assert.equal(deleteQuestion(byHand), 'Its 1 entry stays, with no bank.');
  assert.equal(deleteQuestion(unused), 'Nothing uses it. New SMS for ••9999 will show with no bank.');
  assert.equal(
    deleteAllQuestion([hdfc, unused]),
    'Their 6 entries and 1 waiting payment stay, with no bank. New SMS for them will show with no bank.',
  );
  assert.equal(deleteAllQuestion([byHand, { ...byHand, entries: 0 }]), 'Their 1 entry stays, with no bank.');

  const words = read('src/domain/manageAccounts.js') + read('src/app/bank-accounts.js');
  const onScreen = [...words.matchAll(/'([^']*)'|`([^`]*)`/g)].map((match) => match[1] ?? match[2]).join(' ');
  assert.doesNotMatch(onScreen, /\b(loan|lend|borrow|owe|repay)/i);
});

test('filters: a bank that was merged or deleted stops filtering', () => {
  const accounts = [{ id: 1 }, { id: 2 }];
  assert.equal(filtersWithoutGoneAccount(NO_FILTERS, accounts), null);
  assert.equal(filtersWithoutGoneAccount({ ...NO_FILTERS, accountId: 2 }, accounts), null);
  assert.deepEqual(filtersWithoutGoneAccount({ ...NO_FILTERS, categoryId: 4, accountId: 3 }, accounts), {
    ...NO_FILTERS,
    categoryId: 4,
  });
  for (const screen of ['src/app/(tabs)/index.js', 'src/app/history.js']) {
    assert.match(read(screen), /filtersWithoutGoneAccount\(paymentFilters, data\.accounts\)/);
  }
});

test('screen: Select is on the real Bank accounts screen, and the practice screen is gone', () => {
  const screen = read('src/app/bank-accounts.js');
  assert.match(screen, /Select to merge or delete/);
  assert.match(screen, /mergeAccounts\(/);
  assert.match(screen, /deleteAccounts\(/);
  assert.equal(existsSync(new URL('../src/app/banks-manage-preview.js', import.meta.url)), false);
  assert.doesNotMatch(read('src/app/(tabs)/more.js'), /banks-manage-preview/);
  assert.doesNotMatch(read('src/app/_layout.js'), /banks-manage-preview/);
});
