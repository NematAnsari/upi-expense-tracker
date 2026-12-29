// Full code review fixes (2026-12-26): saves in one transaction keep foreign
// keys on, broken links are repaired, Undo puts remembered names back, the
// restore safety copy keeps waiting payments, and two repeat checks are
// tighter. Made-up names and messages, not real data.

import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildBackup, restoreBackup } from '../src/db/backup.js';
import { createCategory, deleteCategory, listCategories } from '../src/db/categories.js';
import {
  addDetectedAsTransaction,
  countPendingDetected,
  findHandSavedMatch,
  linkDetectedToEntry,
  listPendingDetected,
  undoAddDetected,
  undoLinkDetected,
} from '../src/db/detected.js';
import { findPossibleOriginal, syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { LATEST_VERSION, MIGRATIONS, migrateDbIfNeeded } from '../src/db/migrations.js';
import { listRememberedNames } from '../src/db/nameMemory.js';
import { addShopPurchase, createShopAccount } from '../src/db/shopAccounts.js';
import { createTransaction, listTransactions } from '../src/db/transactions.js';
import { withWriteTransaction } from '../src/db/writeTransaction.js';
import { detectedToTransaction } from '../src/domain/reviewChoices.js';
import { createTestDatabase, wrapDatabase } from './helpers/testDatabase.js';

const posted = new Date(2026, 11, 20, 10, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;

const DMART_1 = 'Rs.250.00 debited A/cXX2222 and credited to DMART STORE via UPI Ref No 600000000101 on 20Dec26. -BOI';
const DMART_2 = 'Rs.120.00 debited A/cXX2222 and credited to DMART STORE via UPI Ref No 600000000102 on 21Dec26. -BOI';

/** A stand-in for the native notification queue. */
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

const captured = (id, text, postedAt = posted) => ({
  id,
  packageName: 'com.google.android.apps.messaging',
  title: 'JX-BOIIND-S',
  text,
  postedAt,
});

async function waiting(db, items) {
  await syncCapturedNotifications(db, fakeSource(items));
  const categories = await listCategories(db);
  const pending = await listPendingDetected(db, categories);
  const id = (name) => categories.find((category) => category.name === name).id;
  return { pending, food: id('Food & Dining'), shopping: id('Shopping'), groceries: id('Groceries') };
}

/** An entry with every field createTransaction needs. */
const entry = (fields) => ({ purpose: null, merchant: null, reference: null, notes: null, ...fields });

const memoryOf = async (db, bankName) => (await listRememberedNames(db)).get(bankName.toLowerCase()) ?? null;

test('saves in one transaction have foreign keys on; the test database copies the phone, where they are off', async () => {
  const { db } = await createTestDatabase();
  let plain = null;
  await db.withExclusiveTransactionAsync(async (txn) => {
    plain = await txn.getFirstAsync('PRAGMA foreign_keys');
  });
  assert.equal(plain.foreign_keys, 0, 'like the second connection on a phone');
  const checked = await withWriteTransaction(db, (txn) => txn.getFirstAsync('PRAGMA foreign_keys'));
  assert.equal(checked.foreign_keys, 1);
});

test('Add with a category deleted meanwhile is refused, and the payment keeps waiting', async () => {
  const { db } = await createTestDatabase();
  const { pending } = await waiting(db, [captured('a', DMART_1)]);
  const gone = await createCategory(db, 'Gone soon');
  await deleteCategory(db, gone.id);

  await assert.rejects(
    addDetectedAsTransaction(db, pending[0].id, detectedToTransaction(pending[0], gone.id)),
    /FOREIGN KEY/,
  );
  assert.equal(await countPendingDetected(db), 1);
  assert.equal((await listTransactions(db)).length, 0);
});

test('upgrading to version 11 fixes rows older versions left pointing at deleted rows', async () => {
  const raw = new DatabaseSync(':memory:');
  const db = wrapDatabase(raw);
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const migrate of MIGRATIONS.slice(0, 10)) {
      await migrate(txn);
    }
    await txn.execAsync('PRAGMA user_version = 10');
  });
  // What a save on the phone's second connection could leave behind.
  raw.exec('PRAGMA foreign_keys = OFF');
  const now = Date.now();
  raw
    .prepare(
      `INSERT INTO transactions (amount_paise, direction, category_id, account_id, occurred_at, payment_method, created_at, updated_at)
       VALUES (900, 'debit', 999, 998, ?, 'UPI', ?, ?)`,
    )
    .run(now, now, now);
  raw
    .prepare(
      `INSERT INTO name_memory (bank_name, merchant, category_id, shop_account_id, updated_at)
       VALUES ('TEST SHOP', 'Test shop', 999, 997, ?)`,
    )
    .run(now);
  raw
    .prepare(
      `INSERT INTO detected_payments (capture_id, source_package, raw_text, posted_at, status, transaction_id, created_at)
       VALUES ('x', 'com.google.android.apps.messaging', 'text', ?, 'added', 996, ?)`,
    )
    .run(now, now);
  raw.exec('PRAGMA foreign_keys = ON');

  await migrateDbIfNeeded(db);
  assert.equal(raw.prepare('PRAGMA user_version').get().user_version, LATEST_VERSION);
  assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), []);
  const fixed = raw
    .prepare(
      'SELECT c.name AS category, t.account_id AS accountId FROM transactions t JOIN categories c ON c.id = t.category_id',
    )
    .get();
  assert.equal(fixed.category, 'Uncategorized', 'the hidden entry shows again');
  assert.equal(fixed.accountId, null);
  const memory = raw.prepare('SELECT category_id AS c, shop_account_id AS s FROM name_memory').get();
  assert.deepEqual({ ...memory }, { c: null, s: null });
  assert.equal(raw.prepare('SELECT transaction_id AS t FROM detected_payments').get().t, null);
});

test('restore fixes a file with rows pointing at rows it does not have', async () => {
  const { db } = await createTestDatabase();
  const { food } = await waiting(db, []);
  await createTransaction(
    db,
    entry({
      amountPaise: 5000,
      direction: 'debit',
      categoryId: food,
      occurredAt: posted,
      paymentMethod: 'Cash',
    }),
  );
  const backup = await buildBackup(db);
  backup.tables.transactions[0].category_id = 999;

  await restoreBackup(db, backup);
  const [restored] = await listTransactions(db);
  assert.equal(restored.categoryName, 'Uncategorized');
});

test('the safety copy keeps waiting payments so Undo of a restore brings them back; a shared backup never has them', async () => {
  const { db } = await createTestDatabase();
  await waiting(db, [captured('a', DMART_1)]);
  const shared = await buildBackup(db);
  assert.equal(shared.tables.detected_payments, undefined);
  const safetyCopy = await buildBackup(db, Date.now(), { withWaiting: true });
  assert.equal(safetyCopy.tables.detected_payments.length, 1);

  await restoreBackup(db, shared);
  assert.equal(await countPendingDetected(db), 0, 'a restore clears waiting payments');
  await restoreBackup(db, safetyCopy);
  assert.equal(await countPendingDetected(db), 1, 'Undo brings them back');
});

test('Undo of Add puts the remembered name back: forgotten when new, else as it was', async () => {
  const { db } = await createTestDatabase();
  const { pending, food, shopping } = await waiting(db, [captured('a', DMART_1), captured('b', DMART_2, posted + DAY)]);
  const [first, second] = pending.sort((a, b) => a.postedAt - b.postedAt);

  await addDetectedAsTransaction(db, first.id, detectedToTransaction(first, food));
  assert.equal((await memoryOf(db, 'DMART STORE')).categoryId, food);
  await addDetectedAsTransaction(db, second.id, detectedToTransaction(second, shopping));
  assert.equal((await memoryOf(db, 'DMART STORE')).categoryId, shopping);

  // Newest first, as Review undoes Add all.
  await undoAddDetected(db, second.id);
  assert.equal((await memoryOf(db, 'DMART STORE')).categoryId, food);
  await undoAddDetected(db, first.id);
  assert.equal(await memoryOf(db, 'DMART STORE'), null);
});

test('Undo of Add leaves a name remembered again since', async () => {
  const { db } = await createTestDatabase();
  const { pending, food, shopping } = await waiting(db, [captured('a', DMART_1), captured('b', DMART_2, posted + DAY)]);
  const [first, second] = pending.sort((a, b) => a.postedAt - b.postedAt);
  await addDetectedAsTransaction(db, first.id, detectedToTransaction(first, food));
  // Remembered again later (another payment from the same name, kept).
  await new Promise((resolve) => setTimeout(resolve, 5));
  await addDetectedAsTransaction(db, second.id, detectedToTransaction(second, shopping));

  await undoAddDetected(db, first.id);
  assert.equal((await memoryOf(db, 'DMART STORE')).categoryId, shopping);
});

test('Undo of Same forgets a name the link taught', async () => {
  const { db } = await createTestDatabase();
  const { pending, groceries } = await waiting(db, [captured('a', DMART_1)]);
  const entryId = await createTransaction(
    db,
    entry({
      amountPaise: 25000,
      direction: 'debit',
      merchant: 'DMart',
      categoryId: groceries,
      occurredAt: posted - 60000,
      paymentMethod: 'UPI',
    }),
  );
  const filled = await linkDetectedToEntry(db, pending[0].id, entryId);
  assert.equal((await memoryOf(db, 'DMART STORE')).merchant, 'DMart');

  await undoLinkDetected(db, pending[0].id, filled);
  assert.equal(await memoryOf(db, 'DMART STORE'), null);
  assert.equal(await countPendingDetected(db), 1);
});

test('an item taken at a shop is never "added already" for a bank payment; a typed entry is', async () => {
  const { db } = await createTestDatabase();
  const { food } = await waiting(db, []);
  const shop = await createShopAccount(db, { name: 'Test Tea', categoryId: food });
  await addShopPurchase(db, shop, 4000, posted);
  const payment = { amountPaise: 4000, direction: 'debit', postedAt: posted + 60000, reference: null };
  assert.equal(await findHandSavedMatch(db, payment), null);

  await createTransaction(
    db,
    entry({
      amountPaise: 4000,
      direction: 'debit',
      categoryId: food,
      occurredAt: posted,
      paymentMethod: 'UPI',
    }),
  );
  assert.notEqual(await findHandSavedMatch(db, payment), null);
});

test('a saved payment from another bank account is not a repeat', async () => {
  const { db } = await createTestDatabase();
  const { food } = await waiting(db, []);
  const now = Date.now();
  const account = (nickname, last4) =>
    db
      .runAsync('INSERT INTO accounts (bank_name, last4, nickname, created_at) VALUES (?, ?, ?, ?)', [
        'Test Bank',
        last4,
        nickname,
        now,
      ])
      .then((result) => result.lastInsertRowId);
  const hdfc = await account('HDFC', '1111');
  const sbi = await account('SBI', '2222');
  await createTransaction(
    db,
    entry({
      amountPaise: 50000,
      direction: 'debit',
      categoryId: food,
      accountId: hdfc,
      occurredAt: posted,
      paymentMethod: 'Card',
      source: 'notification',
    }),
  );
  const payment = { direction: 'debit', amountPaise: 50000, reference: null };
  const later = posted + 5 * 60000;

  assert.equal(await findPossibleOriginal(db, payment, sbi, later, null), null);
  assert.notEqual(await findPossibleOriginal(db, payment, hdfc, later, null), null);
  assert.notEqual(await findPossibleOriginal(db, payment, null, later, null), null, 'no account still matches');
});
