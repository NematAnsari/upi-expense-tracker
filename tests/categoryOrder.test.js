// The order categories are offered in on the Review full card.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderCategories } from '../src/domain/categoryOrder.js';

const CATEGORIES = [
  { id: 1, name: 'Bills & Utilities', lastUsedAt: null },
  { id: 2, name: 'Food & Dining', lastUsedAt: 300 },
  { id: 3, name: 'Income', lastUsedAt: 900 },
  { id: 4, name: 'Shopping', lastUsedAt: 100 },
  { id: 5, name: 'groceries', lastUsedAt: null },
  { id: 6, name: 'Health', lastUsedAt: 300 },
];
const names = (list) => list.map((category) => category.name);

test('money paid: picked first, then recently used, then A to Z, Income last', () => {
  assert.deepEqual(names(orderCategories(CATEGORIES, { pickedId: 4, direction: 'debit' })), [
    'Shopping',
    'Food & Dining',
    'Health',
    'Bills & Utilities',
    'groceries',
    'Income',
  ]);
});

test('money received: Income right after the picked one', () => {
  assert.deepEqual(names(orderCategories(CATEGORIES, { pickedId: 2, direction: 'credit' })).slice(0, 3), [
    'Food & Dining',
    'Income',
    'Health',
  ]);
  assert.equal(orderCategories(CATEGORIES, { direction: 'credit' })[0].name, 'Income', 'nothing picked yet');
});

test('nothing is left out and the list given is not changed', () => {
  const copy = [...CATEGORIES];
  const ordered = orderCategories(CATEGORIES);
  assert.equal(ordered.length, CATEGORIES.length);
  assert.deepEqual(CATEGORIES, copy);
  assert.equal(ordered.at(-1).name, 'Income', 'money paid by default');
});
