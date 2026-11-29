import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overdueReturnItems, returnReminders, RETURN_REMINDER_PREFIX } from '../src/domain/returnReminders.js';

const nov = (day, hour = 12, minute = 0) => new Date(2026, 10, day, hour, minute).getTime();
// "Return by" dates are saved at 23:59 of the chosen day.
const dueOn = (day) => nov(day, 23, 59);

function person(name, status, amountPaise, dueAt) {
  return { person: name, status, amountPaise, netPaise: status === 'toReturn' ? -amountPaise : amountPaise, dueAt };
}

test('two reminders at 9 AM: the day before and on the day', () => {
  const list = returnReminders([person('Kiran', 'toReceive', 50000, dueOn(17))], nov(15, 10));
  assert.deepEqual(
    list.map((r) => r.at),
    [nov(16, 9), nov(17, 9)],
  );
  assert.deepEqual(list[0], {
    id: `${RETURN_REMINDER_PREFIX}kiran:2026-11-17:before`,
    at: nov(16, 9),
    title: 'Money to receive tomorrow',
    body: 'Kiran · ₹500 · return by Tue, 17 Nov',
    personName: 'Kiran',
  });
  assert.equal(list[1].title, 'Money to receive today');
  assert.equal(list[1].body, 'Kiran · ₹500 · return by today');
  assert.equal(list[1].personName, 'Kiran');
});

test('money to return uses its own wording and the amount left', () => {
  const list = returnReminders([person('Meera Test', 'toReturn', 200050, dueOn(20))], nov(15, 10));
  assert.deepEqual(
    list.map((r) => r.title),
    ['Money to return tomorrow', 'Money to return today'],
  );
  assert.equal(list[0].body, 'Meera Test · ₹2,000.50 · return by Fri, 20 Nov');
});

test('times already past are skipped', () => {
  // 10 AM the day before: the "tomorrow" reminder has gone, the "today" one is still to come.
  const dayBefore = returnReminders([person('Kiran', 'toReceive', 50000, dueOn(17))], nov(16, 10));
  assert.deepEqual(
    dayBefore.map((r) => r.title),
    ['Money to receive today'],
  );
  // 9:30 AM on the day: both have gone.
  assert.deepEqual(returnReminders([person('Kiran', 'toReceive', 50000, dueOn(17))], nov(17, 9, 30)), []);
});

test('settled people, people with no date and late dates give nothing to schedule', () => {
  const people = [
    person('Settled One', 'settled', 0, dueOn(20)),
    person('No Date', 'toReceive', 10000, null),
    person('Late Person', 'toReturn', 10000, dueOn(12)),
  ];
  assert.deepEqual(returnReminders(people, nov(15, 10)), []);
});

test('reminders come soonest first across people', () => {
  const people = [person('Later', 'toReceive', 100, dueOn(25)), person('Sooner', 'toReturn', 100, dueOn(18))];
  const list = returnReminders(people, nov(15, 10));
  assert.deepEqual(
    list.map((r) => r.personName),
    ['Sooner', 'Sooner', 'Later', 'Later'],
  );
});

test('no reminder text uses the words loan, lend, borrow, owe or repay', () => {
  const people = [person('Kiran', 'toReceive', 100, dueOn(20)), person('Meera', 'toReturn', 100, dueOn(20))];
  for (const reminder of returnReminders(people, nov(15, 10))) {
    assert.doesNotMatch(`${reminder.title} ${reminder.body}`, /loan|lend|borrow|owe|repay/i);
  }
});

test('overdue list: only open people past their date, most days late first', () => {
  const people = [
    person('Two Days', 'toReceive', 50000, dueOn(13)),
    person('Five Days', 'toReturn', 120000, dueOn(10)),
    person('Due Today', 'toReceive', 100, dueOn(15)),
    person('Settled Late', 'settled', 0, dueOn(1)),
    person('No Date', 'toReturn', 100, null),
  ];
  assert.deepEqual(overdueReturnItems(people, nov(15, 10)), [
    { personName: 'Five Days', leftPaise: 120000, status: 'toReturn', daysOverdue: 5 },
    { personName: 'Two Days', leftPaise: 50000, status: 'toReceive', daysOverdue: 2 },
  ]);
});

test('overdue counts at least 1 day right after the date ends', () => {
  const items = overdueReturnItems([person('Just Late', 'toReceive', 100, dueOn(14))], nov(15, 0, 1));
  assert.equal(items[0].daysOverdue, 1);
});
