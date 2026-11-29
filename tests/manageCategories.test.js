// More > Categories & templates: rename, hide, merge and delete categories,
// and change or delete templates. Made-up names and amounts only.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listBudgets, setBudget } from '../src/db/budgets.js';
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
import { createRepeatingEntry, getRepeatingEntry } from '../src/db/repeating.js';
import { createShopAccount, getShopAccount } from '../src/db/shopAccounts.js';
import { deleteTemplate, getTemplate, listTemplates, saveTemplate, updateTemplate } from '../src/db/templates.js';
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

const template = (name, categoryId, amountPaise = 1500) => ({
  name,
  amountPaise,
  categoryId,
  purpose: null,
  merchant: null,
  paymentMethod: 'UPI',
});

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
  await saveTemplate(db, template('Tea', food));
  const list = await listCategoriesToManage(db);
  assert.ok(!list.some((category) => category.name === 'Loans'));
  const row = list.find((category) => category.id === food);
  assert.deepEqual([row.entries, row.templates, row.repeating, row.shops], [2, 1, 0, 0]);
});

test('merge moves every reference to the target and deletes the category', async () => {
  const { db, idOf } = await setup();
  const groceries = idOf('Groceries');
  const food = idOf('Food & Dining');
  const shopping = idOf('Shopping');

  const entry = await createTransaction(db, expense(groceries));
  await saveTemplate(db, template('Milk', groceries));
  await setBudget(db, groceries, 300000);
  const repeatingId = await createRepeatingEntry(db, {
    name: 'Milk delivery',
    amountPaise: 90000,
    categoryId: groceries,
    paymentMethod: 'UPI',
    dayOfMonth: 1,
  });
  const shopId = await createShopAccount(db, { name: 'Corner Store', categoryId: groceries });
  await rememberName(db, 'CORNER STORE', { merchant: 'Corner Store', categoryId: groceries, loanType: null });

  await mergeCategory(db, groceries, food);

  assert.equal((await getTransaction(db, entry)).categoryId, food);
  assert.equal((await listTemplates(db)).find((item) => item.name === 'Milk').categoryId, food);
  assert.deepEqual(await listBudgets(db), [{ categoryId: food, limitPaise: 300000 }], 'the budget moved');
  assert.equal((await getRepeatingEntry(db, repeatingId)).categoryId, food);
  assert.equal((await getShopAccount(db, shopId)).categoryId, food);
  assert.equal((await listRememberedNames(db)).get('corner store').categoryId, food);
  assert.ok(!(await listCategories(db)).some((category) => category.id === groceries), 'deleted');

  // When both have a budget, the target's is kept.
  await setBudget(db, shopping, 100000);
  await mergeCategory(db, food, shopping);
  assert.deepEqual(await listBudgets(db), [{ categoryId: shopping, limitPaise: 100000 }]);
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
  const gifts = await createCategory(db, 'Gifts');
  await setBudget(db, gifts.id, 50000);
  await deleteCategory(db, gifts.id);
  assert.ok(!(await listCategories(db)).some((category) => category.name === 'Gifts'));
  assert.deepEqual(await listBudgets(db), [], 'its budget went with it');

  const health = idOf('Health');
  await saveTemplate(db, template('Medicine', health));
  await assert.rejects(() => deleteCategory(db, health), /in use/);
  await assert.rejects(() => deleteCategory(db, idOf('Loans')), /built-in/);
});

test('menu words: entries, uses, delete label and the move question', () => {
  assert.equal(entriesText(0), 'Not used yet');
  assert.equal(entriesText(48), '48 entries');
  const uses = { entries: 21, templates: 0, repeating: 0, shops: 0 };
  assert.equal(deleteLabel(uses), 'Delete (moves its 21 entries first)');
  assert.equal(deleteLabel({ entries: 0, templates: 0, repeating: 0, shops: 0 }), 'Delete');
  assert.equal(
    moveQuestion('Groceries', 'Food & Dining', uses),
    'Move 21 entries from Groceries to Food & Dining and delete Groceries?',
  );
  assert.equal(
    usesText({ entries: 1, templates: 2, repeating: 1, shops: 0 }),
    '1 entry, 2 templates and 1 repeating entry',
  );
  for (const text of [
    deleteLabel(uses),
    moveQuestion('A', 'B', uses),
    usesText({ entries: 0, templates: 0, repeating: 0, shops: 3 }),
  ]) {
    assert.doesNotMatch(text, /loan|lend|borrow|owe|repay/i);
  }
});

test('templates can be renamed, changed and deleted', async () => {
  const { db, idOf } = await setup();
  const food = idOf('Food & Dining');
  const travel = idOf('Travel');
  const tea = await saveTemplate(db, template('Tea', food));
  await saveTemplate(db, template('Petrol', travel, null));

  let saved = await updateTemplate(db, tea.id, { name: '  Masala   Tea ', amountPaise: 2000, categoryId: food });
  assert.equal(saved.name, 'Masala Tea');
  assert.equal(saved.amountPaise, 2000);

  saved = await updateTemplate(db, tea.id, { name: 'Masala Tea', amountPaise: null, categoryId: travel });
  assert.equal(saved.amountPaise, null, 'amount typed each time');
  assert.equal(saved.categoryName, 'Travel');

  await assert.rejects(
    () => updateTemplate(db, tea.id, { name: 'petrol', amountPaise: null, categoryId: travel }),
    /already exists/,
  );
  await assert.rejects(
    () => updateTemplate(db, tea.id, { name: ' ', amountPaise: null, categoryId: travel }),
    /Enter a template name/,
  );
  await assert.rejects(
    () => updateTemplate(db, tea.id, { name: 'Tea', amountPaise: 0, categoryId: travel }),
    /more than/,
  );

  await deleteTemplate(db, tea.id);
  assert.equal(await getTemplate(db, tea.id), null);
  assert.deepEqual(
    (await listTemplates(db)).map((item) => item.name),
    ['Petrol'],
  );
});
