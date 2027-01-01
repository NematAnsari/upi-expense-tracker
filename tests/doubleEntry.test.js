// Double entry check: a payment typed by hand and the same payment read from
// a bank message are saved once. Made-up names and messages, not real data.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listCategories } from '../src/db/categories.js';
import {
  dismissSamePaymentMatch,
  findWaitingMatch,
  linkDetectedToEntry,
  listPendingDetected,
  listRecentDetected,
  saveAsSamePayment,
  undoLinkDetected,
} from '../src/db/detected.js';
import { syncCapturedNotifications } from '../src/db/detectedCapture.js';
import { createTransaction, listTransactions } from '../src/db/transactions.js';
import { closestSamePayment, handSavedNote, mayBeSamePayment, samePaymentQuestion } from '../src/domain/doubleEntry.js';
import { canAddInBatch } from '../src/domain/reviewChoices.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const posted = new Date(2026, 9, 27, 15, 5).getTime();
const HOUR = 60 * 60 * 1000;

const sms = (id, rupees, name, postedAt = posted, ref = null) => ({
  id,
  packageName: 'com.google.android.apps.messaging',
  title: 'BOI',
  text: `Rs.${rupees}.00 debited A/cXX2222 and credited to ${name}${ref ? ` via UPI Ref No ${ref}` : ' via UPI'} on 27Oct26. Call 18000000000, if not done by you. -BOI`,
  postedAt,
});

/** A stand-in for the native notification queue. */
const queue = (items) => ({
  async getCapturedNotifications() {
    return items;
  },
  async removeCapturedNotifications() {},
});

async function setup() {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const food = categories.find((category) => category.name === 'Groceries').id;
  return { db, categories, food };
}

function typed(categoryId, fields = {}) {
  return {
    amountPaise: 50000,
    direction: 'debit',
    loanType: null,
    accountId: null,
    purpose: null,
    categoryId,
    occurredAt: posted,
    paymentMethod: 'UPI',
    merchant: 'Raju Tea',
    reference: null,
    notes: null,
    ...fields,
  };
}

const payment = (fields = {}) => ({ amountPaise: 50000, direction: 'debit', at: posted, reference: null, ...fields });

test('match rule: same amount and direction within a day', () => {
  const entry = payment();
  assert.equal(mayBeSamePayment(entry, payment({ at: posted + 23 * HOUR })), true);
  assert.equal(mayBeSamePayment(entry, payment({ at: posted - 24 * HOUR })), true);
  assert.equal(mayBeSamePayment(entry, payment({ at: posted + 25 * HOUR })), false);
  assert.equal(mayBeSamePayment(entry, payment({ amountPaise: 50100 })), false);
  assert.equal(mayBeSamePayment(entry, payment({ direction: 'credit' })), false);
  // Two different UPI references are always two payments.
  assert.equal(mayBeSamePayment(payment({ reference: '1' }), payment({ reference: '2' })), false);
  assert.equal(mayBeSamePayment(payment({ reference: '1' }), payment()), true);
});

test('match rule: the closest in time wins', () => {
  const far = payment({ id: 1, at: posted - 10 * HOUR });
  const near = payment({ id: 2, at: posted + HOUR });
  const other = payment({ id: 3, at: posted, amountPaise: 1 });
  assert.equal(closestSamePayment(payment(), [far, near, other]).id, 2);
  assert.equal(closestSamePayment(payment(), [other]), null);
});

test('wording: the question on Save and the Review note', () => {
  const now = new Date(2026, 9, 27, 18, 0);
  const question = samePaymentQuestion({ ...payment(), counterparty: 'RAJU TEA' }, now);
  assert.equal(question.title, 'Is this the same payment?');
  assert.equal(
    question.message,
    'A bank payment of ₹500.00 to RAJU TEA was detected today at 3:05 PM.\n\nYes: it is saved once (the bank payment leaves Review). No: both are kept.',
  );
  assert.match(samePaymentQuestion({ ...payment(), counterparty: null }, now).message, /to an unknown name was/);
  assert.match(samePaymentQuestion({ ...payment(), at: posted - 24 * HOUR }, now).message, /yesterday at 3:05 PM/);
  assert.match(samePaymentQuestion({ ...payment(), at: posted - 72 * HOUR }, now).message, /on 24 Oct at 3:05 PM/);

  const entryAt = new Date(2026, 9, 27, 14, 58).getTime();
  assert.equal(
    handSavedNote({ amountPaise: 50000, merchant: 'Raju Tea', at: entryAt }, posted),
    'You may have added this already: ₹500.00, Raju Tea, 2:58 PM',
  );
  // The date shows its year once it is from a past year (this test ran in 2027 too).
  const day = new Date().getFullYear() === 2026 ? '26 Oct' : '26 Oct 2026';
  assert.equal(
    handSavedNote({ amountPaise: 50000, merchant: null, purpose: 'Tea', at: entryAt - 24 * HOUR }, posted),
    `You may have added this already: ₹500.00, Tea, ${day}, 2:58 PM`,
  );
});

test('on Save: finds the waiting payment, never a dismissed or handled one', async () => {
  const { db } = await setup();
  await syncCapturedNotifications(
    db,
    queue([sms('far', 500, 'RAJU TEA', posted - 20 * HOUR), sms('near', 500, 'RAJU TEA', posted + HOUR)]),
  );
  const [near, far] = await listRecentDetected(db);
  const entry = { amountPaise: 50000, direction: 'debit', occurredAt: posted, reference: null };
  assert.equal((await findWaitingMatch(db, entry)).id, near.id);
  assert.equal(await findWaitingMatch(db, { ...entry, direction: 'credit' }), null);
  assert.equal(await findWaitingMatch(db, { ...entry, occurredAt: posted + 30 * HOUR }), null);

  await dismissSamePaymentMatch(db, near.id);
  assert.equal((await findWaitingMatch(db, entry)).id, far.id);
  await dismissSamePaymentMatch(db, far.id);
  assert.equal(await findWaitingMatch(db, entry), null);
});

test('Yes, same: saved once, the bank payment leaves Review and fills the reference', async () => {
  const { db, categories, food } = await setup();
  await syncCapturedNotifications(db, queue([sms('a', 500, 'RAJU TEA', posted + 5 * 60000, '600000000501')]));
  const match = await findWaitingMatch(db, typed(food));
  const id = await saveAsSamePayment(db, match.id, typed(food));

  assert.deepEqual(await listPendingDetected(db, categories), []);
  const [saved] = await listTransactions(db);
  assert.equal(saved.id, id);
  assert.equal(saved.reference, '600000000501');
  assert.notEqual(saved.accountId, null, 'bank account filled from the bank payment');
  const [detected] = await listRecentDetected(db);
  assert.equal(detected.status, 'added');
  assert.equal(detected.transactionId, id);
  // The bank's spelling now fills your spelling next time.
  await syncCapturedNotifications(db, queue([sms('b', 80, 'RAJU TEA', posted + 3 * HOUR)]));
  const [next] = await listPendingDetected(db, categories);
  assert.equal(next.counterparty, 'Raju Tea');
});

test('No, keep both: both are kept and the payment is never asked about again', async () => {
  const { db, categories, food } = await setup();
  await syncCapturedNotifications(db, queue([sms('a', 500, 'RAJU TEA', posted + 5 * 60000)]));
  const match = await findWaitingMatch(db, typed(food));
  await createTransaction(db, typed(food));
  await dismissSamePaymentMatch(db, match.id);

  assert.equal(await findWaitingMatch(db, typed(food)), null);
  const [item] = await listPendingDetected(db, categories);
  assert.equal(item.handMatch, null, 'no note on Review either');
  assert.equal(item.possibleDuplicate, 0, 'and no possible duplicate warning');
});

test('Review: a payment matching an entry typed by hand shows one note, not a duplicate warning', async () => {
  const { db, categories, food } = await setup();
  const entryId = await createTransaction(db, typed(food, { occurredAt: posted - 7 * 60000 }));
  await syncCapturedNotifications(db, queue([sms('a', 500, 'RAJU TEA')]));
  const [item] = await listPendingDetected(db, categories);
  assert.equal(item.possibleDuplicate, 0);
  assert.equal(item.original, null);
  assert.equal(item.handMatch.id, entryId);
  assert.equal(canAddInBatch(item, { types: {}, categories: {}, shops: {} }, { categories, shopAccounts: [] }), false);
  assert.equal(
    canAddInBatch(
      { ...item, handMatch: null },
      { types: {}, categories: {}, shops: {} },
      { categories, shopAccounts: [] },
    ),
    true,
  );
});

test('Review: entries from bank payments and from other days are not matched', async () => {
  const { db, categories, food } = await setup();
  await createTransaction(db, typed(food, { source: 'notification' }));
  await createTransaction(db, typed(food, { occurredAt: posted - 30 * HOUR }));
  await syncCapturedNotifications(db, queue([sms('a', 500, 'RAJU TEA')]));
  const [item] = await listPendingDetected(db, categories);
  assert.equal(item.handMatch, null);
});

test('Review Same: linked without a new entry; Undo puts it back', async () => {
  const { db, categories, food } = await setup();
  const entryId = await createTransaction(db, typed(food, { occurredAt: posted - 7 * 60000 }));
  await syncCapturedNotifications(db, queue([sms('a', 500, 'RAJU TEA', posted, '600000000502')]));
  const [item] = await listPendingDetected(db, categories);

  const filled = await linkDetectedToEntry(db, item.id, item.handMatch.id);
  assert.deepEqual(await listPendingDetected(db, categories), []);
  const entries = await listTransactions(db);
  assert.equal(entries.length, 1, 'no new entry');
  assert.equal(entries[0].reference, '600000000502');
  const [detected] = await listRecentDetected(db);
  assert.equal(detected.transactionId, entryId);

  // Once linked, the entry is no longer offered for another copy.
  await syncCapturedNotifications(db, queue([sms('b', 500, 'RAJU TEA', posted + HOUR)]));
  const [copy] = await listPendingDetected(db, categories);
  assert.equal(copy.handMatch, null);

  await undoLinkDetected(db, item.id, filled);
  const back = await listPendingDetected(db, categories);
  assert.equal(back.length, 2);
  const [entry] = await listTransactions(db);
  assert.equal(entry.reference, null, 'what the link filled is cleared');
  assert.equal(entry.accountId, null);
});

test('Review Not the same: the note goes away and the card stays to be added', async () => {
  const { db, categories, food } = await setup();
  await createTransaction(db, typed(food, { occurredAt: posted - 7 * 60000 }));
  await syncCapturedNotifications(db, queue([sms('a', 500, 'RAJU TEA')]));
  const [item] = await listPendingDetected(db, categories);
  await dismissSamePaymentMatch(db, item.id);
  const [after] = await listPendingDetected(db, categories);
  assert.equal(after.id, item.id);
  assert.equal(after.handMatch, null);
  assert.equal(after.possibleDuplicate, 0);
  assert.equal(canAddInBatch(after, { types: {}, categories: {}, shops: {} }, { categories, shopAccounts: [] }), true);
});
