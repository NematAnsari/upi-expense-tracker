// Repeating entry rules: fixed monthly expenses such as rent, a phone recharge
// or a subscription. No React or database code here, so they can be tested alone.

import { PAYMENT_METHODS } from '../constants/categories.js';
import {
  daysBetween,
  formatShortDate,
  getMonthKey,
  MONTH_NAMES,
  ordinal,
  parseMonthKey,
  shiftMonth,
} from '../utils/dates.js';
import { formatINR, paiseToInputString, parseAmountToPaise } from '../utils/money.js';
import { cleanName } from '../utils/text.js';

export const MAX_REPEATING_NAME_LENGTH = 40;

// A bank payment this many days either side of the due day can be the repeating entry.
const MATCH_DAYS = 3;

/** The day it is due in a month: its own day, or the last day of a shorter month (31st in Feb is the 28th). */
export function dueDayIn(dayOfMonth, monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  return Math.min(dayOfMonth, new Date(year, month, 0).getDate());
}

/** Start of the due day in a month, in milliseconds. */
export function dueDateMs(dayOfMonth, monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  return new Date(year, month - 1, dueDayIn(dayOfMonth, monthKey)).getTime();
}

/** "Every month on the 1st" */
export function repeatingWhenText(dayOfMonth) {
  return `Every month on the ${ordinal(dayOfMonth)}`;
}

/** One key per entry and month, for quick "already done?" checks. */
export function monthRecordKey(repeatingId, monthKey) {
  return `${repeatingId}|${monthKey}`;
}

/**
 * Each repeating entry's line on the Expenses card for one month, by due day.
 * records: what happened this month [{ repeatingId, status, addedAt }].
 * status: 'added', 'skipped', 'due' (its day is today or passed: Skip and Add)
 * or 'later'. note: "Added 1 Nov", "Skipped", "Due today", "Due tomorrow", "Due in 5 days".
 */
export function repeatingMonthRows(entries, records, monthKey, now = Date.now()) {
  const byId = new Map(records.map((record) => [record.repeatingId, record]));
  return entries
    .map((entry) => {
      const day = dueDayIn(entry.dayOfMonth, monthKey);
      const record = byId.get(entry.id);
      const daysLeft = daysBetween(now, dueDateMs(entry.dayOfMonth, monthKey));
      let status = 'later';
      let note = daysLeft === 1 ? 'Due tomorrow' : `Due in ${daysLeft} days`;
      if (record?.status === 'added') {
        status = 'added';
        note = `Added ${formatShortDate(record.addedAt ?? now, new Date(now))}`;
      } else if (record?.status === 'skipped') {
        status = 'skipped';
        note = 'Skipped';
      } else if (daysLeft <= 0) {
        status = 'due';
        note = daysLeft === 0 ? 'Due today' : `Due on the ${ordinal(day)}`;
      }
      return { entry, day, status, note, detail: `${formatINR(entry.amountPaise)} · ${ordinal(day)}` };
    })
    .sort((a, b) => a.day - b.day || a.entry.name.localeCompare(b.entry.name));
}

/** "1 of 3 added" */
export function addedSummary(rows) {
  return `${rows.filter((row) => row.status === 'added').length} of ${rows.length} added`;
}

/**
 * The repeating entry a waiting bank payment looks like, or null: money paid,
 * the exact amount, within 3 days of its due day, and not yet added or skipped
 * for that month. The due day is looked for in the payment's month and the
 * months either side, so rent paid on 30 Oct still matches the 1st of November.
 * payment: { direction, amountPaise, postedAt }. doneKeys: a Set of monthRecordKey.
 * Returns { entry, monthKey }, the closest due day winning.
 */
export function findRepeatingMatch(payment, entries, doneKeys) {
  if (payment.direction !== 'debit' || !(payment.amountPaise > 0)) {
    return null;
  }
  const paymentMonth = getMonthKey(new Date(payment.postedAt));
  const months = [shiftMonth(paymentMonth, -1), paymentMonth, shiftMonth(paymentMonth, 1)];
  let best = null;
  for (const entry of entries) {
    if (entry.amountPaise !== payment.amountPaise) {
      continue;
    }
    for (const monthKey of months) {
      const gap = Math.abs(daysBetween(dueDateMs(entry.dayOfMonth, monthKey), payment.postedAt));
      if (gap <= MATCH_DAYS && !doneKeys.has(monthRecordKey(entry.id, monthKey)) && (!best || gap < best.gap)) {
        best = { entry, monthKey, gap };
      }
    }
  }
  return best ? { entry: best.entry, monthKey: best.monthKey } : null;
}

/** "Looks like your Rent. Adding it marks Rent as done for November." */
export function repeatingMatchNote(match) {
  const monthName = MONTH_NAMES[parseMonthKey(match.monthKey).month - 1];
  return `Looks like your ${match.entry.name}. Adding it marks ${match.entry.name} as done for ${monthName}.`;
}

/** Only a plain expense can be a repeating entry (not money given or taken, not a shop payment). */
export function isPlainExpense(values) {
  return (values.direction ?? 'debit') === 'debit' && !values.loanType && !values.shopEntry;
}

/** Fills the add form from a repeating entry: amount, category, name (as name and purpose), method, account. */
export function formFromRepeating(form, entry) {
  return {
    ...form,
    amountText: paiseToInputString(entry.amountPaise),
    direction: 'debit',
    loanType: null,
    categoryId: entry.categoryId,
    merchant: entry.name,
    purpose: entry.name,
    paymentMethod: entry.paymentMethod,
    accountId: entry.accountId ?? null,
  };
}

/** An empty setup form, or one filled from a saved entry. */
export function repeatingForm(entry = null) {
  return {
    name: entry?.name ?? '',
    amountText: entry ? paiseToInputString(entry.amountPaise) : '',
    dayText: entry ? String(entry.dayOfMonth) : '',
    categoryId: entry?.categoryId ?? null,
    paymentMethod: entry?.paymentMethod ?? 'UPI',
    accountId: entry?.accountId ?? null,
  };
}

/**
 * Checks the setup form. Returns { values } ready to save, or { errors } with
 * a message per field: name, amount, day, category, paymentMethod.
 */
export function validateRepeatingForm(form) {
  const errors = {};
  const name = cleanName(form.name);
  if (!name) {
    errors.name = 'Enter a name, like Rent.';
  } else if (name.length > MAX_REPEATING_NAME_LENGTH) {
    errors.name = `Keep it under ${MAX_REPEATING_NAME_LENGTH} characters.`;
  }
  const amount = parseAmountToPaise(form.amountText);
  if (amount.error) {
    errors.amount = amount.error;
  }
  const dayText = String(form.dayText ?? '').trim();
  const day = Number(dayText);
  if (!/^\d{1,2}$/.test(dayText) || day < 1 || day > 31) {
    errors.day = 'Enter a day from 1 to 31.';
  }
  if (form.categoryId == null) {
    errors.category = 'Pick a category.';
  }
  if (!PAYMENT_METHODS.includes(form.paymentMethod)) {
    errors.paymentMethod = 'Pick a payment method.';
  }
  if (Object.keys(errors).length > 0) {
    return { errors };
  }
  return {
    values: {
      name,
      amountPaise: amount.paise,
      dayOfMonth: day,
      categoryId: form.categoryId,
      paymentMethod: form.paymentMethod,
      accountId: form.accountId ?? null,
    },
  };
}
