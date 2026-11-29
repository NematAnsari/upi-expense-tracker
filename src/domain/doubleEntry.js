// Double entry check: a payment you typed by hand and the same payment read
// from a bank message should be saved once. These rules decide when the two
// may be the same payment and what the questions say. The database side is in
// src/db/detected.js (findWaitingMatch, findHandSavedMatch, link functions).

import { formatDayLabel, formatShortDate, formatTime, getDayKey } from '../utils/dates.js';
import { formatINR } from '../utils/money.js';

// Typed entries often have a rough time (or today's time), so a whole day either side counts.
export const SAME_PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * True when a typed entry and a bank payment may be one payment: same amount
 * and direction, within a day of each other, and not two different UPI
 * references (two references are always two payments).
 * entry: { amountPaise, direction, at, reference }, payment: the same fields.
 */
export function mayBeSamePayment(entry, payment) {
  return (
    entry.amountPaise === payment.amountPaise &&
    (entry.direction ?? 'debit') === (payment.direction ?? 'debit') &&
    Math.abs(entry.at - payment.at) <= SAME_PAYMENT_WINDOW_MS &&
    (!entry.reference || !payment.reference || entry.reference === payment.reference)
  );
}

/** Of the candidates that may be the same payment as `target`, the closest in time, or null. */
export function closestSamePayment(target, candidates) {
  let best = null;
  for (const candidate of candidates) {
    if (!mayBeSamePayment(target, candidate)) {
      continue;
    }
    if (!best || Math.abs(candidate.at - target.at) < Math.abs(best.at - target.at)) {
      best = candidate;
    }
  }
  return best;
}

/** "today at 3:05 PM", "yesterday at 3:05 PM" or "on 25 Oct at 3:05 PM". */
function whenText(ms, now) {
  const day = formatDayLabel(ms, now);
  const dayText = day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${formatShortDate(ms, now)}`;
  return `${dayText} at ${formatTime(ms)}`;
}

/** The question asked on Save when a waiting bank payment looks like the entry: { title, message }. */
export function samePaymentQuestion(payment, now = new Date()) {
  const name = payment.counterparty?.trim() || 'an unknown name';
  const toOrFrom = payment.direction === 'credit' ? 'from' : 'to';
  return {
    title: 'Is this the same payment?',
    message: `A bank payment of ${formatINR(payment.amountPaise)} ${toOrFrom} ${name} was detected ${whenText(
      payment.at,
      now,
    )}.\n\nYes: it is saved once (the bank payment leaves Review). No: both are kept.`,
  };
}

/**
 * The Review note for a bank payment that matches an entry you saved by hand:
 * "You may have added this already: ₹500.00, Raju Tea, 2:58 PM". The date is
 * added when the entry is on another day than the bank payment.
 * entry: { amountPaise, merchant, purpose, at }.
 */
export function handSavedNote(entry, paymentAt) {
  const name = entry.merchant?.trim() || entry.purpose?.trim() || null;
  const time =
    getDayKey(entry.at) === getDayKey(paymentAt)
      ? formatTime(entry.at)
      : `${formatShortDate(entry.at)}, ${formatTime(entry.at)}`;
  return `You may have added this already: ${[formatINR(entry.amountPaise), name, time].filter(Boolean).join(', ')}`;
}
