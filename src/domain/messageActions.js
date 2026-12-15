// What you can do with a bank message on the Payment detection screen, and
// the entry a waiting payment becomes when you add it from there.

import { cleanName } from '../utils/text.js';
import { detectedToTransaction } from './reviewChoices.js';
import { ACTIVITIES, categoryIdForSave } from './transactionForm.js';

/**
 * The actions for a message, in the order they show (the first is the main one):
 * waiting (added on its card, so these are the other options): edit (the full Add screen),
 * link (only when it may be an entry you typed), ignore;
 * added: open (when the entry still exists); ignored: addNow, reviewAgain;
 * duplicate: openFirst, addAnyway; not a payment: addByHand.
 * handMatch: the entry typed by hand it may repeat, or null.
 */
export function messageActions(message, handMatch = null) {
  switch (message.status) {
    case 'pending':
      return ['edit', ...(handMatch ? ['link'] : []), 'ignore'];
    case 'added':
      return message.transactionId != null ? ['open'] : [];
    case 'ignored':
      return ['addNow', 'reviewAgain'];
    case 'duplicate':
      return ['openFirst', 'addAnyway'];
    default:
      return ['addByHand'];
  }
}

/**
 * The kind a waiting payment starts on ("What is it?"): the money back
 * suggestion, else last time's choice for this name, else Expense or Income.
 * A possible duplicate always starts plain. Returns an ACTIVITIES key.
 */
export function startKind(item) {
  const loanType = item.suggestion?.loanType ?? (item.possibleDuplicate ? null : (item.rememberedLoanType ?? null));
  const match = ACTIVITIES.find((activity) => activity.direction === item.direction && activity.loanType === loanType);
  return match?.key ?? (item.direction === 'credit' ? 'received' : 'paid');
}

/**
 * The entry a waiting payment becomes from the choices on its card.
 * pick: { kind, categoryId, merchant }. Returns { values } or { error }.
 * Money given or taken needs a name and is saved under Loans; the rest needs a category.
 */
export function quickAddValues(item, pick, categories) {
  const activity = ACTIVITIES.find((one) => one.key === pick.kind && one.direction === item.direction);
  if (!activity) {
    return { error: 'Choose what this payment is.' };
  }
  const merchant = cleanName(pick.merchant) || null;
  if (activity.loanType && !merchant) {
    return { error: "Enter the person's name." };
  }
  const categoryId = categoryIdForSave({ loanType: activity.loanType, categoryId: pick.categoryId }, categories);
  if (categoryId == null) {
    return { error: 'Choose a category.' };
  }
  return { values: { ...detectedToTransaction(item, categoryId, activity.loanType), merchant } };
}
