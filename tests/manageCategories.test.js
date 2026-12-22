// More > Categories & templates: rename, hide, merge and delete categories,
// and change or delete templates. Made-up names and amounts only.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createCategory,
  deleteCategory,
  listCategories,
  listCategoriesToManage,
  mergeCategory,
  renameCategory,
  setCategoryHidden,
} from '../src/db/categories.js';
import { listRememberedNames, rememberName } from '../src/db/nameMemory.js';
import { createShopAccount, getShopAccount } from '../src/db/shopAccounts.js';
import { createTransaction, getTransaction } from '../src/db/transactions.js';
import { suggestCategoryName } from '../src/domain/categorize.js';
import { deleteLabel, entriesText, moveQuestion, usesText } from '../src/domain/manageCategories.js';
import { findCategory, pickableCategories, pickableCategoryId } from '../src/domain/transactionForm.js';
import { createTestDatabase } from './helpers/testDatabase.js';

async function setup() {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const idOf = (name) => categories.find((category) => category.name === name).id;
  return { db, idOf };
}

const expense = (categoryId, extra = {}) => ({
  amountPaise: 10000,
  categoryId,
  occurredAt: new Date(2026, 9, 10, 12).getTime(),
  paymentMethod: 'UPI',
  purpose: null,
  merchant: null,
  reference: null,
  notes: null,
  ...extra,
});

// A template row left in older data (templates were removed from the app).
const addOldTemplate = (db, name, categoryId) =>
  db.runAsync("INSERT INTO templates (name, category_id, payment_method, created_at) VALUES (?, ?, 'UPI', 0)", [
    name,
    categoryId,
  ]);

test('rename cleans the name, keeps it unique ignoring case, and refuses built-in categories', async () => {
  const { db, idOf } = await setup();
  const groceries = idOf('Groceries');

  assert.deepEqual(await renameCategory(db, groceries, '  Daily   Groceries '), {
    id: groceries,
    name: 'Daily Groceries',
  });
  await assert.rejects(() => renameCategory(db, groceries, '   '), /Enter a category name/);
  await assert.rejects(() => renameCategory(db, groceries, 'food & dining'), /already exists/);
  // Changing only the case of its own name is fine.
  await renameCategory(db, groceries, 'daily groceries');

  for (const name of ['Income', 'Uncategorized', 'Loans']) {
    await assert.rejects(() => renameCategory(db, idOf(name), 'Something'), /built-in/);
  }
  const names = (await listCategories(db)).map((category) => category.name);
  assert.ok(names.includes('daily groceries'));
  assert.ok(names.includes('Income') && names.includes('Uncategorized') && names.includes('Loans'));
});

test('a renamed default still gets keyword suggestions', async () => {
  const { db, idOf } = await setup();
  await renameCategory(db, idOf('Groceries'), 'Kirana');
  const categories = await listCategories(db);
  const suggested = findCategory(categories, suggestCategoryName('DMART SUPERMARKET', 'debit'));
  assert.equal(suggested.name, 'Kirana');
  // A custom category is never mistaken for a default.
  const custom = await createCategory(db, 'Gifts');
  assert.equal(findCategory(await listCategories(db), 'Food & Dining').name, 'Food & Dining');
  assert.equal(findCategory(await listCategories(db), 'Gifts').id, custom.id);
});

test('hidden categories leave the pickers but keep their entries; the edited one still shows', async () => {
  const { db, idOf } = await setup();
  const travel = idOf('Travel');
  const id = await createTransaction(db, expense(travel));

  await setCategoryHidden(db, travel, true);
  let categories = await listCategories(db);
  assert.ok(!pickableCategories(categories).some((category) => category.id === travel));
  assert.equal(pickableCategoryId(categories, travel), null, 'never suggested');
  assert.equal(findCategory(categories, 'Travel'), undefined, 'keyword suggestions skip it');
  assert.ok(
    pickableCategories(categories, [travel]).some((category) => category.id === travel),
    'kept when in use',
  );
  assert.equal((await getTransaction(db, id)).categoryName, 'Travel');

  const managed = (await listCategoriesToManage(db)).find((category) => category.id === travel);
  assert.equal(managed.isHidden, 1);
  assert.equal(managed.entries, 1);

  await setCategoryHidden(db, travel, false);
  categories = await listCategories(db);
  assert.ok(pickableCategories(categories).some((category) => category.id === travel));

  await assert.rejects(() => setCategoryHidden(db, idOf('Income'), true), /built-in/);
  await assert.rejects(() => setCategoryHidden(db, idOf('Uncategorized'), true), /built-in/);
});

test('the manage list leaves out Loans and counts what uses each category', async () => {
  const { db, idOf } = await setup();
  const food = idOf('Food & Dining');
  await createTransaction(db, expense(food));
  await createTransaction(db, expense(food));
  await createShopAccount(db, { name: 'Tea Stall', categoryId: food });
  const list = await listCategoriesToManage(db);
  assert.ok(!list.some((category) => category.name === 'Loans'));
  const row = list.find((category) => category.id === food);
  assert.deepEqual([row.entries, row.shops], [2, 1]);
});

test('merge moves every reference to the target and deletes the category', async () => {
  const { db, idOf } = await setup();
  const groceries = idOf('Groceries');
  const food = idOf('Food & Dining');

  const entry = await createTransaction(db, expense(groceries));
  await addOldTemplate(db, 'Milk', groceries);
  const shopId = await createShopAccount(db, { name: 'Corner Store', categoryId: groceries });
  await rememberName(db, 'CORNER STORE', { merchant: 'Corner Store', categoryId: groceries, loanType: null });

  await mergeCategory(db, groceries, food);

  assert.equal((await getTransaction(db, entry)).categoryId, food);
  assert.equal((await db.getFirstAsync("SELECT category_id AS id FROM templates WHERE name = 'Milk'")).id, food);
  assert.equal((await getShopAccount(db, shopId)).categoryId, food);
  assert.equal((await listRememberedNames(db)).get('corner store').categoryId, food);
  assert.ok(!(await listCategories(db)).some((category) => category.id === groceries), 'deleted');
});

test('merge refuses built-in categories, itself and Loans as the target', async () => {
  const { db, idOf } = await setup();
  await assert.rejects(() => mergeCategory(db, idOf('Income'), idOf('Other')), /built-in/);
  await assert.rejects(() => mergeCategory(db, idOf('Uncategorized'), idOf('Other')), /built-in/);
  await assert.rejects(() => mergeCategory(db, idOf('Other'), idOf('Other')), /different/);
  await assert.rejects(() => mergeCategory(db, idOf('Other'), idOf('Loans')), /another category/);
  assert.ok(
    (await listCategories(db)).some((category) => category.name === 'Other'),
    'nothing changed',
  );
});

test('delete removes an unused category and refuses one in use', async () => {
  const { db, idOf } = await setup();
  // Rows of removed features (here an old template) do not count as a use.
  const gifts = await createCategory(db, 'Gifts');
  await addOldTemplate(db, 'Flowers', gifts.id);
  await deleteCategory(db, gifts.id);
  assert.ok(!(await listCategories(db)).some((category) => category.name === 'Gifts'));
  assert.equal((await db.getFirstAsync('SELECT COUNT(*) AS n FROM templates')).n, 0, 'its old template went too');

  const health = idOf('Health');
  await createTransaction(db, expense(health));
  await assert.rejects(() => deleteCategory(db, health), /in use/);
  await assert.rejects(() => deleteCategory(db, idOf('Loans')), /built-in/);
});

test('menu words: entries, uses, delete label and the move question', () => {
  assert.equal(entriesText(0), 'Not used yet');
  assert.equal(entriesText(48), '48 entries');
  const uses = { entries: 21, shops: 0 };
  assert.equal(deleteLabel(uses), 'Delete (moves its 21 entries first)');
  assert.equal(deleteLabel({ entries: 0, shops: 0 }), 'Delete');
  assert.equal(
    moveQuestion('Groceries', 'Food & Dining', uses),
    'Move 21 entries from Groceries to Food & Dining and delete Groceries?',
  );
  assert.equal(usesText({ entries: 1, shops: 2 }), '1 entry and 2 shop accounts');
  for (const text of [deleteLabel(uses), moveQuestion('A', 'B', uses), usesText({ entries: 0, shops: 3 })]) {
    assert.doesNotMatch(text, /loan|lend|borrow|owe|repay/i);
  }
});
