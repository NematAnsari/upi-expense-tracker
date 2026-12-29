// Money rules (deep review, 2026-12-28): shop and people checks follow the
// dates, old data that was already wrong is never locked, day totals count
// like Spent, and a payment for an earlier day goes after that day's items.
// Made-up names and amounts, not real data.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listCategories } from '../src/db/categories.js';
import { checkPeopleChange, checkReturnAmount, getPeopleBalances, renamePerson } from '../src/db/people.js';
import {
  addShopPayment,
  addShopPurchase,
  checkShopChange,
  checkShopPayment,
  createShopAccount,
  getShopAccount,
  updateShopAccount,
} from '../src/db/shopAccounts.js';
import { createTransaction, listTransactions } from '../src/db/transactions.js';
import { dayTotals } from '../src/domain/dayGroups.js';
import { mostReturnableOn, returnExcessPaise } from '../src/domain/people.js';
import { groupRepeats } from '../src/domain/repeats.js';
import { lowestDue, paidAheadPaise, shopPaymentTime } from '../src/domain/shopAccounts.js';
import { createTestDatabase } from './helpers/testDatabase.js';

const dec = (date, hour = 12) => new Date(2026, 11, date, hour).getTime();

async function setup() {
  const { db } = await createTestDatabase();
  const categories = await listCategories(db);
  const id = (name) => categories.find((category) => category.name === name).id;

  /** Money given or taken, saved straight away (no checks), like old data. */
  function person(amountPaise, loanType, merchant, occurredAt) {
    const direction = loanType === 'lent' || loanType === 'borrowed_repaid' ? 'debit' : 'credit';
    return createTransaction(db, {
      amountPaise,
      direction,
      loanType,
      merchant,
      categoryId: id('Loans'),
      occurredAt,
      paymentMethod: 'UPI',
      purpose: null,
      reference: null,
      notes: null,
    });
  }

  async function shop(name, openingDuePaise = 0) {
    const shopId = await createShopAccount(db, { name, categoryId: id('Food & Dining'), openingDuePaise });
    return {
      id: shopId,
      take: (amountPaise, occurredAt) => addShopPurchase(db, shopId, amountPaise, occurredAt),
      // Saved straight away (no check), like old data.
      pay: async (amountPaise, occurredAt) =>
        addShopPayment(db, await getShopAccount(db, shopId), {
          amountPaise,
          accountId: null,
          purpose: null,
          occurredAt,
          paymentMethod: 'Cash',
          reference: null,
          notes: null,
        }),
    };
  }

  return { db, person, shop };
}

const taken = (id, occurredAt, amountPaise) => ({ id, shopEntry: 'purchase', amountPaise, occurredAt });
const paid = (id, occurredAt, amountPaise) => ({ id, shopEntry: 'payment', amountPaise, occurredAt });

test('paidAheadPaise: how far below zero the due goes, added up after each entry', () => {
  assert.equal(paidAheadPaise(0, [taken(1, dec(1), 50000), paid(2, dec(10), 50000)]), 0);
  assert.equal(paidAheadPaise(0, [paid(2, dec(10), 50000), taken(1, dec(20), 50000)]), 50000);
  // Lowering that tea to ₹100 is worse (−₹500, then −₹400), even though the lowest point is the same.
  assert.equal(paidAheadPaise(0, [paid(2, dec(10), 50000), taken(1, dec(20), 10000)]), 90000);
  assert.equal(paidAheadPaise(50000, [paid(2, dec(10), 50000), taken(1, dec(20), 10000)]), 0);
});

test('lowestDue: the lowest amount due on any day, in time order', () => {
  assert.equal(lowestDue(0, []), 0);
  assert.equal(lowestDue(0, [taken(1, dec(1), 50000), paid(2, dec(10), 50000)]), 0);
  // Paid on 10 Dec for a tea taken on 20 Dec: −₹500 in between, even though it ends at 0.
  assert.equal(lowestDue(0, [paid(2, dec(10), 50000), taken(1, dec(20), 50000)]), -50000);
  assert.equal(lowestDue(50000, [paid(2, dec(10), 50000), taken(1, dec(20), 50000)]), 0, 'already due covers it');
  // Any order in: sorted by date, then id.
  assert.equal(lowestDue(0, [taken(1, dec(20), 50000), paid(2, dec(10), 50000)]), -50000);
});

test('shopPaymentTime: today keeps the moment, an earlier day goes to its end', () => {
  const now = dec(21, 9);
  assert.equal(shopPaymentTime(now, now), now);
  const end = new Date(shopPaymentTime(dec(20, 9), now));
  assert.deepEqual(
    [end.getDate(), end.getHours(), end.getMinutes(), end.getSeconds(), end.getMilliseconds()],
    [20, 23, 59, 59, 999],
  );
});

test('a payment for yesterday covers the items taken later that day', async () => {
  const { db, shop } = await setup();
  const tea = await shop('Test Tea');
  await tea.take(10000, dec(20, 17));
  // Paying at 9 AM for yesterday: with 9 AM kept, the 5 PM tea did not count.
  assert.match(await checkShopPayment(db, tea.id, 10000, { at: dec(20, 9) }), /Nothing can be paid/);
  assert.equal(await checkShopPayment(db, tea.id, 10000, { at: shopPaymentTime(dec(20, 9), dec(21, 9)) }), null);
});

test('a shop item cannot move to a day after the payment that covered it', async () => {
  const { db, shop } = await setup();
  const tea = await shop('Test Tea');
  const teaId = await tea.take(50000, dec(1));
  await tea.pay(50000, dec(10));

  const move = (occurredAt, amountPaise = 50000) =>
    checkShopChange(db, { edit: { id: teaId, values: { amountPaise, occurredAt } } });
  assert.match(await move(dec(20)), /Test Tea would have more paid than taken/);
  assert.equal(await move(dec(5)), null, 'still before the payment');
  assert.match(await move(dec(20), 100000), /more paid than taken/, 'more on a later day is still too late');
  // No date in the change: the old date is kept (amount-only edits).
  assert.equal(await checkShopChange(db, { edit: { id: teaId, values: { amountPaise: 60000 } } }), null);
});

test('a shop that was already wrong is never locked, but cannot get worse', async () => {
  const { db, shop } = await setup();
  const tea = await shop('Old Tea');
  // Old data: paid ₹500 on 10 Dec for teas taken on 20 Dec.
  const paymentId = await tea.pay(50000, dec(10));
  const teaId = await tea.take(50000, dec(20));

  // Moving the tea earlier fixes it; lowering the payment helps too.
  assert.equal(
    await checkShopChange(db, { edit: { id: teaId, values: { amountPaise: 50000, occurredAt: dec(5) } } }),
    null,
  );
  assert.equal(await checkShopPayment(db, tea.id, 20000, { at: dec(10), excludeId: paymentId }), null);
  // Lowering the tea makes it worse.
  assert.match(
    await checkShopChange(db, { edit: { id: teaId, values: { amountPaise: 10000, occurredAt: dec(20) } } }),
    /more paid than taken/,
  );
  assert.match(await checkShopPayment(db, tea.id, 60000, { at: dec(10), excludeId: paymentId }), /Pick a later day/);
  // Its name can still change while already due stays the same.
  await updateShopAccount(db, tea.id, { name: 'Old Tea Stall', openingDuePaise: 0 });
});

test('already due cannot be lowered below what was paid ahead on any day', async () => {
  const { db, shop } = await setup();
  const tea = await shop('Test Tea', 50000);
  await tea.pay(50000, dec(10));
  await tea.take(50000, dec(20));
  // Due now is ₹500, but on 10-19 Dec it was ₹0: already due must stay ₹500.
  await assert.rejects(
    () => updateShopAccount(db, tea.id, { name: 'Test Tea', openingDuePaise: 0 }),
    /Already due cannot be less than ₹500\.00: that much is already paid/,
  );
  await updateShopAccount(db, tea.id, { name: 'Test Tea', openingDuePaise: 80000 });
  assert.equal((await getShopAccount(db, tea.id)).openingDuePaise, 80000);
});

test('mostReturnableOn: what can come back on a day, given what comes later', () => {
  const entry = (id, loanType, amountPaise, occurredAt) => ({ id, loanType, amountPaise, occurredAt });
  const gaveLate = [entry(1, 'lent', 100000, dec(20))];
  assert.equal(mostReturnableOn(gaveLate, 'lent_repaid', dec(10)), 0, 'nothing given yet');
  assert.equal(mostReturnableOn(gaveLate, 'lent_repaid', dec(21)), 100000);
  assert.equal(mostReturnableOn(gaveLate, 'lent_repaid', null), 100000, 'no date: all time');
  // A later ₹600 back still needs its amount: only ₹400 can come back on 10 Dec.
  const later = [
    entry(1, 'lent', 100000, dec(1)),
    entry(2, 'lent_repaid', 60000, dec(20)),
    entry(3, 'lent', 50000, dec(25)),
  ];
  assert.equal(mostReturnableOn(later, 'lent_repaid', dec(10)), 40000);
  assert.equal(mostReturnableOn(later, 'lent_repaid', dec(26)), 90000);
  // The other side: money taken on 20 Dec cannot be returned on 10 Dec.
  assert.equal(mostReturnableOn([entry(1, 'borrowed', 100000, dec(20))], 'borrowed_repaid', dec(10)), 0);
  assert.equal(returnExcessPaise(later), 0);
  assert.equal(returnExcessPaise([entry(1, 'lent_repaid', 30000, dec(1)), entry(2, 'lent', 100000, dec(2))]), 30000);
});

test('money back cannot be dated before there was anything to return', async () => {
  const { db, person } = await setup();
  await person(100000, 'lent', 'Amit Test', dec(20));
  await person(100000, 'borrowed', 'Ravi Test', dec(20));
  const back = (amountPaise, loanType, merchant, occurredAt) =>
    checkReturnAmount(db, { amountPaise, loanType, merchant, occurredAt });

  assert.equal(
    await back(50000, 'lent_repaid', 'Amit Test', dec(10)),
    'Amit Test had no money to return to you on that day. Pick a later day.',
  );
  assert.equal(await back(50000, 'lent_repaid', 'Amit Test', dec(21)), null);
  assert.equal(await back(50000, 'lent_repaid', 'Amit Test', undefined), null, 'no date: the all-time check only');
  assert.equal(
    await back(50000, 'borrowed_repaid', 'Ravi Test', dec(10)),
    'You had no money to return to Ravi Test on that day. Pick a later day.',
  );
  // The all-time message still comes first.
  assert.match(await back(200000, 'lent_repaid', 'Amit Test', dec(10)), /Remaining amount is ₹1,000\.00/);
});

test('money back cannot leave a later money back too large', async () => {
  const { db, person } = await setup();
  await person(100000, 'lent', 'Amit Test', dec(1));
  await person(60000, 'lent_repaid', 'Amit Test', dec(20));
  await person(50000, 'lent', 'Amit Test', dec(25));
  const back = (amountPaise, occurredAt) =>
    checkReturnAmount(db, { amountPaise, loanType: 'lent_repaid', merchant: 'Amit Test', occurredAt });

  // ₹900 is open now, but on 10 Dec only ₹400 can come back (₹600 comes back on 20 Dec).
  assert.equal(
    await back(50000, dec(10)),
    'Only ₹400.00 was remaining on that day. Enter ₹400.00 or less, or pick a later day.',
  );
  assert.equal(await back(40000, dec(10)), null);
  assert.equal(await back(90000, dec(26)), null);
});

test('a person who was already wrong is never locked, but cannot get worse', async () => {
  const { db, person } = await setup();
  // Old data: ₹300 back on 1 Dec, before the ₹1,000 given on 2 Dec; ₹700 back on 5 Dec.
  const earlyBack = await person(30000, 'lent_repaid', 'Old Friend', dec(1));
  const gave = await person(100000, 'lent', 'Old Friend', dec(2));
  await person(70000, 'lent_repaid', 'Old Friend', dec(5));
  await person(50000, 'lent', 'Old Friend', dec(10));
  const values = (amountPaise, occurredAt) => ({
    amountPaise,
    loanType: 'lent_repaid',
    merchant: 'Old Friend',
    occurredAt,
  });

  // Fixing it is fine: lower the early money back, move it later, or delete it.
  assert.equal(await checkReturnAmount(db, values(10000, dec(1)), earlyBack), null);
  assert.equal(await checkReturnAmount(db, values(30000, dec(3)), earlyBack), null);
  assert.equal(await checkPeopleChange(db, { removeIds: [earlyBack] }), null);
  // Making it worse is refused: more back on that day, or deleting what the 5 Dec money back needs.
  assert.match(await checkReturnAmount(db, values(10000, dec(1))), /had no money to return to you on that day/);
  assert.match(
    await checkPeopleChange(db, { removeIds: [gave] }),
    /Money received back from Old Friend would be more than they had to return to you/,
  );
});

test('combining two people is refused when their money back would no longer fit', async () => {
  const { db, person } = await setup();
  await person(50000, 'lent', 'Amit Test', dec(1));
  await person(50000, 'lent_repaid', 'Amit Test', dec(3));
  // Together: given ₹500, then took ₹1,000 on 2 Dec, so on 3 Dec Amit had nothing to return.
  await person(100000, 'borrowed', 'Amit T', dec(2));
  await assert.rejects(
    () => renamePerson(db, 'Amit Test', 'Amit T'),
    /Money received back from Amit T would be more than they had to return to you/,
  );
  assert.equal((await getPeopleBalances(db)).people.length, 2, 'nothing changed');

  // A new spelling of the same person is never a combine.
  assert.equal(await renamePerson(db, 'amit test', 'AMIT TEST'), 2);
  // Two people that fit together combine as before.
  await person(30000, 'lent', 'Ravi Test', dec(1));
  await person(20000, 'lent', 'Ravi T', dec(2));
  assert.equal(await renamePerson(db, 'Ravi T', 'Ravi Test'), 1);
});

test('day totals count like Spent: money given or taken and shop payments are left out', () => {
  const row = (amountPaise, direction, extra = {}) => ({
    id: amountPaise,
    amountPaise,
    direction,
    occurredAt: dec(5),
    ...extra,
  });
  const rows = [
    row(45000, 'debit'),
    row(100000, 'credit'),
    row(500000, 'debit', { loanType: 'lent', merchant: 'Amit Test' }),
    row(200000, 'credit', { loanType: 'borrowed', merchant: 'Ravi Test' }),
    row(4000, 'debit', { shopEntry: 'purchase', merchant: 'Test Tea', categoryId: 1 }),
    row(8000, 'debit', { shopEntry: 'payment', merchant: 'Test Tea', categoryId: 1 }),
  ];
  assert.deepEqual(dayTotals(rows), { outPaise: 49000, inPaise: 100000 });
  // Repeat groups (as History and Expenses draw them) are counted the same way.
  assert.deepEqual(dayTotals(groupRepeats(rows)), { outPaise: 49000, inPaise: 100000 });
});

test("History's month list loads shop items for Spent, not shop payments", async () => {
  const { db, shop } = await setup();
  const tea = await shop('Test Tea');
  await tea.take(4000, dec(5));
  await tea.pay(4000, dec(6));
  const month = { startMs: dec(1, 0), endMs: dec(31, 23) };
  const rows = await listTransactions(db, { ...month, kind: 'regular' });
  assert.deepEqual(
    rows.map((entry) => entry.shopEntry),
    ['purchase'],
  );
});
