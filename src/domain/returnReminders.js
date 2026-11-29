// "Return by" reminders: which phone notifications to schedule for people
// whose money is not settled yet, and who is past their date. Pure: no Expo
// here, so it can be tested with Node.

import { daysBetween, formatWeekdayDate, getDayKey } from '../utils/dates.js';
import { formatINRShort } from '../utils/money.js';
import { BALANCE_TEXT } from './people.js';

/** Every reminder id starts with this, so we only ever cancel our own. */
export const RETURN_REMINDER_PREFIX = 'return-by:';

/** The hour of day (phone time) the reminders show. */
export const REMINDER_HOUR = 9;

/** 9 AM on the calendar day `dayOffset` days from the given time. */
function reminderTimeOn(ms, dayOffset) {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + dayOffset, REMINDER_HOUR).getTime();
}

/** True for someone with money still open and a "return by" date. */
function hasOpenDate(person) {
  return person.status !== 'settled' && person.amountPaise > 0 && person.dueAt != null;
}

/**
 * The reminders to schedule: 9 AM the day before the "return by" date and
 * 9 AM on the date, for everyone still open. Times already past are left out.
 * people: getPeopleBalances(db).people. Returns [{ id, at, title, body, personName }].
 *   title "Money to receive tomorrow", body "Ravi · ₹500 · return by Sat, 16 Nov"
 */
export function returnReminders(people, now = Date.now()) {
  const reminders = [];
  for (const person of people) {
    if (!hasOpenDate(person)) {
      continue;
    }
    const what = BALANCE_TEXT[person.status];
    const start = `${person.person} · ${formatINRShort(person.amountPaise)}`;
    // The day key keeps ids apart if the date changes, and the same if it does not.
    const idBase = `${RETURN_REMINDER_PREFIX}${person.person.trim().toLowerCase()}:${getDayKey(person.dueAt)}`;
    const options = [
      {
        id: `${idBase}:before`,
        at: reminderTimeOn(person.dueAt, -1),
        title: `${what} tomorrow`,
        body: `${start} · return by ${formatWeekdayDate(person.dueAt)}`,
      },
      {
        id: `${idBase}:day`,
        at: reminderTimeOn(person.dueAt, 0),
        title: `${what} today`,
        body: `${start} · return by today`,
      },
    ];
    for (const reminder of options) {
      if (reminder.at > now) {
        reminders.push({ ...reminder, personName: person.person });
      }
    }
  }
  return reminders.sort((a, b) => a.at - b.at);
}

/**
 * People past their "return by" date, most days late first, for the Expenses
 * to-do card. Late means the same as dueText in people.js (after the date's end).
 * Returns [{ personName, leftPaise, status, daysOverdue }].
 */
export function overdueReturnItems(people, now = Date.now()) {
  return people
    .filter((person) => hasOpenDate(person) && now > person.dueAt)
    .map((person) => ({
      personName: person.person,
      leftPaise: person.amountPaise,
      status: person.status,
      daysOverdue: Math.max(daysBetween(person.dueAt, now), 1),
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
}
